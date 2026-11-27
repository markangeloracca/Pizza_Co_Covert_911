package com.pizzaco.responder.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pizzaco.responder.messaging.ResponderKafkaProducer;
import com.pizzaco.responder.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchDecisionRequest;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusUpdateRequest;
import com.pizzaco.responder.model.ResponderModels.DispatchWithdrawnEvent;
import com.pizzaco.responder.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceEvent;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceRequest;
import com.pizzaco.responder.model.ResponderModels.StatusChange;
import com.pizzaco.responder.repository.ResponderDispatchRepository;
import java.time.Instant;
import java.util.List;
import java.util.NoSuchElementException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;

/** Defaults, malformed input and restore-from-database paths of {@link ResponderDispatchService}. */
class ResponderDispatchServiceBranchTest {

    private final ResponderKafkaProducer publisher = mock(ResponderKafkaProducer.class);
    private final ResponderDispatchService service = new ResponderDispatchService(publisher);

    private static DispatchAssignedEvent assignment(String incidentId, String responderId, Instant occurredAt,
                                                    List<String> flags) {
        return new DispatchAssignedEvent("evt-" + Math.random(), "dispatches.assigned", occurredAt, incidentId,
            "ord-" + incidentId, responderId, null, null, null, flags, null, null);
    }

    // ------------------------------------------------------------------ presence

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = "  ")
    void aMissingDutyStatusMeansAvailable(String status) {
        ResponderPresenceEvent event = service.updatePresence("r1", "CS-1",
            new ResponderPresenceRequest(status, 51.0, -114.0, false));

        assertThat(event.status()).isEqualTo("AVAILABLE");
        assertThat(event.ready()).isNull();
        assertThat(event.lat()).isEqualTo(51.0);
    }

    @Test
    void aPresenceUpdateWithoutABodyIsAvailableWithNoLocation() {
        ResponderPresenceEvent event = service.updatePresence("r1", null, null);

        assertThat(event.status()).isEqualTo("AVAILABLE");
        assertThat(event.lat()).isNull();
        assertThat(event.lng()).isNull();
        assertThat(event.ready()).isNull();
    }

    @Test
    void readyIsOnlySentWhenTrueAndOffDutyIsAccepted() {
        assertThat(service.updatePresence("r1", null, new ResponderPresenceRequest(" off_duty ", null, null, true)).ready())
            .isTrue();
        assertThatThrownBy(() -> service.updatePresence("r1", null, new ResponderPresenceRequest("BUSY", null, null)))
            .isInstanceOf(IllegalArgumentException.class);
    }

    // ------------------------------------------------------------------ assignments and withdrawals

    @Test
    void incompleteAssignmentsAndWithdrawalsAreIgnored() {
        service.recordAssignedDispatch(null);
        service.recordAssignedDispatch(assignment(null, "r1", null, null));
        service.recordAssignedDispatch(assignment("inc-1", null, null, null));
        service.recordWithdrawnDispatch(null);
        service.recordWithdrawnDispatch(new DispatchWithdrawnEvent("w", null, null, null, null, "r1", null));
        service.recordWithdrawnDispatch(new DispatchWithdrawnEvent("w", null, null, "inc-1", null, null, null));
        service.recordWithdrawnDispatch(new DispatchWithdrawnEvent("w", null, null, "unknown", null, "r1", null));

        assertThat(service.getDispatchesForResponder("r1")).isEmpty();
    }

    @Test
    void anAssignmentWithoutTimeOrFlagsIsStampedNowWithNoFlags() {
        service.recordAssignedDispatch(assignment("inc-1", "r1", null, null));

        ResponderDispatchView view = service.getDispatchesForResponder("r1").get(0);
        assertThat(view.tacticalFlags()).isEmpty();
        assertThat(view.statusHistory().get(0).at()).isNotNull();
    }

    @Test
    void aNewAssignmentAfterTheOldOneFinishedStartsAFreshDispatch() {
        service.recordAssignedDispatch(assignment("inc-1", "r1", Instant.now(), List.of()));
        service.declineDispatch("r1", "inc-1", null);

        service.recordAssignedDispatch(assignment("inc-1", "r1", Instant.now(), List.of()));

        ResponderDispatchView view = service.getDispatchesForResponder("r1").get(0);
        assertThat(view.status()).isEqualTo("DISPATCHED");
        assertThat(view.statusHistory()).extracting(StatusChange::status).containsExactly("DISPATCHED");
    }

    @ParameterizedTest
    @ValueSource(strings = {"CALLER_CANCELLED", "RESPONDER_OFF_DUTY", "RELEASED"})
    void everyWithdrawalReasonStandsTheResponderDown(String reason) {
        service.recordAssignedDispatch(assignment("inc-1", "r1", Instant.now(), List.of()));

        service.recordWithdrawnDispatch(new DispatchWithdrawnEvent("w", "dispatches.withdrawn", Instant.now(), "inc-1",
            "ord-inc-1", "r1", reason));

        assertThat(service.getDispatchesForResponder("r1").get(0).status()).isEqualTo("WITHDRAWN");
    }

    // ------------------------------------------------------------------ decisions

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = " ")
    void aDeclineWithoutAReasonGetsTheDefaultOne(String reason) {
        service.recordAssignedDispatch(assignment("inc-1", "r1", Instant.now(), List.of()));

        DispatchStatusChangedEvent event = service.declineDispatch("r1", "inc-1",
            new DispatchDecisionRequest(reason, 1.0, 2.0));

        assertThat(event.reason()).isEqualTo("DECLINED_BY_RESPONDER");
        assertThat(event.lat()).isEqualTo(1.0);
    }

    @Test
    void aDeclineReasonIsTrimmed() {
        service.recordAssignedDispatch(assignment("inc-1", "r1", Instant.now(), List.of()));

        assertThat(service.declineDispatch("r1", "inc-1", new DispatchDecisionRequest(" vehicle ", null, null)).reason())
            .isEqualTo("vehicle");
    }

    @Test
    void acceptingWithoutABodyHasNoLocation() {
        service.recordAssignedDispatch(assignment("inc-1", "r1", Instant.now(), List.of()));

        DispatchStatusChangedEvent event = service.acceptDispatch("r1", "inc-1", null);

        assertThat(event.status()).isEqualTo("ACCEPTED");
        assertThat(event.lat()).isNull();
    }

    @Test
    void aStatusUpdateNeedsABodyAndAKnownDispatch() {
        assertThatThrownBy(() -> service.updateDispatchStatus("r1", "inc-1", null))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.acceptDispatch("r1", null, null))
            .isInstanceOf(NoSuchElementException.class);
    }

    // ------------------------------------------------------------------ restore

    @Test
    void dispatchesAreRestoredFromTheDatabaseOnStartup() {
        ResponderDispatchRepository repository = mock(ResponderDispatchRepository.class);
        ResponderDispatchView saved = new ResponderDispatchView("e", "dispatches.assigned", Instant.now(), "inc-9",
            "ord-9", "r1", null, null, null, List.of(), null, null, "ACCEPTED",
            List.of(new StatusChange("DISPATCHED", Instant.now()), new StatusChange("ACCEPTED", Instant.now())),
            Instant.now(), Instant.now());
        ResponderDispatchView noHistory = new ResponderDispatchView("e2", "dispatches.assigned", null, "inc-8", "ord-8",
            "r1", null, null, null, null, null, null, "DISPATCHED", null, Instant.now().minusSeconds(60), null);
        when(repository.findAll()).thenReturn(List.of(saved, noHistory));

        ResponderDispatchService restored = new ResponderDispatchService(publisher, publisher,
            ResponderDispatchNotifier.NONE, repository, null);

        assertThat(restored.getDispatchesForResponder("r1")).extracting(ResponderDispatchView::incidentId)
            .containsExactly("inc-9", "inc-8");
        restored.updateDispatchStatus("r1", "inc-9", new DispatchStatusUpdateRequest("EN_ROUTE", null, null));
        ArgumentCaptor<ResponderDispatchView> savedView = ArgumentCaptor.forClass(ResponderDispatchView.class);
        verify(repository).save(savedView.capture());
        assertThat(savedView.getValue().statusHistory()).extracting(StatusChange::status)
            .containsExactly("DISPATCHED", "ACCEPTED", "EN_ROUTE");
        verify(publisher, never()).publishResponderPresence(any());
    }

    @Test
    void theNoOpNotifierAcceptsEveryEvent() {
        ResponderDispatchView view = mock(ResponderDispatchView.class);
        ResponderDispatchNotifier.NONE.dispatchAssigned(view);
        ResponderDispatchNotifier.NONE.dispatchUpdated(view);
        ResponderDispatchNotifier.NONE.dispatchRevoked(view);
    }

    // ------------------------------------------------------------------ lifecycle rules

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "DISPATCHED", "REASSIGNED", "WITHDRAWN", "flying"})
    void onlyResponderStatusesAreAccepted(String raw) {
        assertThatThrownBy(() -> DispatchLifecycle.fromResponderStatus(raw)).isInstanceOf(IllegalArgumentException.class);
    }

    @ParameterizedTest
    @EnumSource(DispatchLifecycle.class)
    void nothingMovesBackToDispatchedOrIntoCommandCenterOnlyStates(DispatchLifecycle from) {
        assertThat(from.canMoveTo(DispatchLifecycle.DISPATCHED)).isFalse();
        assertThat(from.canMoveTo(DispatchLifecycle.REASSIGNED)).isFalse();
        assertThat(from.canMoveTo(DispatchLifecycle.ACCEPTED)).isEqualTo(from == DispatchLifecycle.DISPATCHED);
        assertThat(from.canMoveTo(DispatchLifecycle.DECLINED)).isEqualTo(
            from == DispatchLifecycle.DISPATCHED || from == DispatchLifecycle.ACCEPTED || from == DispatchLifecycle.EN_ROUTE);
    }
}
