package com.pizzaco.responder.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import com.pizzaco.responder.messaging.EventRelayException;
import com.pizzaco.responder.messaging.ResponderKafkaProducer;
import com.pizzaco.responder.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchDecisionRequest;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusUpdateRequest;
import com.pizzaco.responder.model.ResponderModels.DispatchWithdrawnEvent;
import com.pizzaco.responder.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceRequest;
import com.pizzaco.responder.model.ResponderModels.StatusChange;

class ResponderDispatchServiceTest {

    private ResponderKafkaProducer publisher;
    private RecordingNotifier notifier;
    private ResponderDispatchService service;

    @BeforeEach
    void setUp() {
        publisher = mock(ResponderKafkaProducer.class);
        notifier = new RecordingNotifier();
        service = new ResponderDispatchService(publisher, publisher, notifier);
    }

    @Test
    void newDispatchIsPushedToTheAssignedResponderOnly() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of("INDICATOR_BLEEDING")));

        assertThat(notifier.events).containsExactly("assigned:responder1:inc-1:DISPATCHED");
        assertThat(service.getDispatchesForResponder("responder1")).singleElement().satisfies(d -> {
            assertThat(d.status()).isEqualTo("DISPATCHED");
            assertThat(d.tacticalFlags()).containsExactly("INDICATOR_BLEEDING");
            assertThat(d.subject()).containsEntry("name", "Jane Doe");
        });
        assertThat(service.getDispatchesForResponder("responder2")).isEmpty();
    }

    @Test
    void responderWalksTheLifecycleAndEachStepIsRelayedToTheCommandCenter() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of()));

        service.acceptDispatch("responder1", "inc-1", new DispatchDecisionRequest(null, 51.05, -114.07));
        service.updateDispatchStatus("responder1", "inc-1", new DispatchStatusUpdateRequest("EN_ROUTE", 51.06, -114.08));
        service.updateDispatchStatus("responder1", "inc-1", new DispatchStatusUpdateRequest("on scene", 51.07, -114.09));
        service.updateDispatchStatus("responder1", "inc-1", new DispatchStatusUpdateRequest("RESOLVED", null, null));

        ArgumentCaptor<DispatchStatusChangedEvent> relayed = ArgumentCaptor.forClass(DispatchStatusChangedEvent.class);
        verify(publisher, times(4)).publishDispatchStatusChanged(relayed.capture());
        assertThat(relayed.getAllValues()).extracting(DispatchStatusChangedEvent::status)
            .containsExactly("ACCEPTED", "EN_ROUTE", "ON_SCENE", "RESOLVED");
        assertThat(relayed.getAllValues()).allSatisfy(e -> {
            assertThat(e.incidentId()).isEqualTo("inc-1");
            assertThat(e.responderId()).isEqualTo("responder1");
        });
        assertThat(service.getDispatchesForResponder("responder1").get(0).statusHistory())
            .extracting(StatusChange::status)
            .containsExactly("DISPATCHED", "ACCEPTED", "EN_ROUTE", "ON_SCENE", "RESOLVED");
    }

    @Test
    void statusOnlyMovesForwardAndMustBeAcceptedFirst() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of()));

        assertThatThrownBy(() -> update("inc-1", "EN_ROUTE")).isInstanceOf(DispatchTransitionException.class);
        service.acceptDispatch("responder1", "inc-1", null);
        update("inc-1", "ON_SCENE");
        assertThatThrownBy(() -> update("inc-1", "EN_ROUTE")).isInstanceOf(DispatchTransitionException.class);
        assertThatThrownBy(() -> service.declineDispatch("responder1", "inc-1", null))
            .isInstanceOf(DispatchTransitionException.class);
        update("inc-1", "RESOLVED");
        assertThatThrownBy(() -> update("inc-1", "RESOLVED")).isInstanceOf(DispatchTransitionException.class);
    }

    @Test
    void unknownOrBogusStatusesAreRejected() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of()));
        service.acceptDispatch("responder1", "inc-1", null);

        assertThatThrownBy(() -> update("inc-1", "PIZZA")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> update("inc-1", "DISPATCHED")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> update("inc-1", "TRIAGED")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void aResponderCannotTouchSomeoneElsesOrAMadeUpDispatch() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of()));

        assertThatThrownBy(() -> service.updateDispatchStatus("responder2", "inc-1",
            new DispatchStatusUpdateRequest("RESOLVED", null, null))).isInstanceOf(NoSuchElementException.class);
        assertThatThrownBy(() -> service.acceptDispatch("responder1", "does-not-exist", null))
            .isInstanceOf(NoSuchElementException.class);
        verify(publisher, never()).publishDispatchStatusChanged(any());
    }

    @Test
    void ifKafkaRejectsTheUpdateNothingChangesAndTheResponderCanRetry() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of()));
        doThrow(new EventRelayException("down", null)).when(publisher).publishDispatchStatusChanged(any());

        assertThatThrownBy(() -> service.acceptDispatch("responder1", "inc-1", null))
            .isInstanceOf(EventRelayException.class);
        assertThat(service.getDispatchesForResponder("responder1").get(0).status()).isEqualTo("DISPATCHED");
    }

    @Test
    void followUpInformationOnTheSameIncidentIsPushedAsAnUpdateKeepingProgress() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of("INDICATOR_BLEEDING")));
        service.acceptDispatch("responder1", "inc-1", null);
        notifier.events.clear();

        service.recordAssignedDispatch(assignment("inc-1", "responder1",
            List.of("INDICATOR_BLEEDING", "COERCION_DURESS_ALERT")));

        assertThat(notifier.events).containsExactly("updated:responder1:inc-1:ACCEPTED");
        assertThat(service.getDispatchesForResponder("responder1").get(0).tacticalFlags())
            .contains("COERCION_DURESS_ALERT");
    }

    @Test
    void declineThenReassignmentGoesToTheNextResponder() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of()));
        service.declineDispatch("responder1", "inc-1", new DispatchDecisionRequest("Too far", null, null));
        service.recordAssignedDispatch(assignment("inc-1", "responder2", List.of()));

        assertThat(service.getDispatchesForResponder("responder1").get(0).status()).isEqualTo("DECLINED");
        assertThat(service.getDispatchesForResponder("responder2").get(0).status()).isEqualTo("DISPATCHED");
        assertThat(notifier.events).doesNotContain("revoked:responder1:inc-1:REASSIGNED");
    }

    @Test
    void enRouteResponderCanRequestATransferAndItGoesToTheNextResponder() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of()));
        service.acceptDispatch("responder1", "inc-1", null);
        update("inc-1", "EN_ROUTE");

        service.declineDispatch("responder1", "inc-1", new DispatchDecisionRequest("Vehicle or equipment issue", null, null));
        service.recordAssignedDispatch(assignment("inc-1", "responder2", List.of()));

        assertThat(service.getDispatchesForResponder("responder1").get(0).status()).isEqualTo("DECLINED");
        assertThat(service.getDispatchesForResponder("responder2").get(0).status()).isEqualTo("DISPATCHED");
    }

    @Test
    void whenTheCommandCenterReassignsAnActiveDispatchThePreviousResponderIsTold() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of()));
        service.acceptDispatch("responder1", "inc-1", null);

        service.recordAssignedDispatch(assignment("inc-1", "responder3", List.of()));

        assertThat(notifier.events).contains("revoked:responder1:inc-1:REASSIGNED", "assigned:responder3:inc-1:DISPATCHED");
        assertThatThrownBy(() -> update("inc-1", "EN_ROUTE")).isInstanceOf(DispatchTransitionException.class);
    }

    @Test
    void whenTheCommandCenterWithdrawsACallTheResponderIsStoodDown() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of()));
        service.acceptDispatch("responder1", "inc-1", null);

        service.recordWithdrawnDispatch(withdrawal("inc-1", "responder1", "CALLER_CANCELLED"));

        assertThat(service.getDispatchesForResponder("responder1").get(0).status()).isEqualTo("WITHDRAWN");
        assertThat(notifier.events).contains("revoked:responder1:inc-1:WITHDRAWN");
        // A withdrawal is final: the responder can no longer report progress on the call.
        assertThatThrownBy(() -> update("inc-1", "EN_ROUTE")).isInstanceOf(DispatchTransitionException.class);
        // The command center already knows, so nothing beyond the earlier accept is sent back to it.
        verify(publisher, times(1)).publishDispatchStatusChanged(any());
    }

    @Test
    void aWithdrawalForACallAlreadyClosedChangesNothing() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of()));
        service.recordAssignedDispatch(assignment("inc-1", "responder2", List.of()));

        service.recordWithdrawnDispatch(withdrawal("inc-1", "responder1", "RESPONDER_OFF_DUTY"));

        assertThat(service.getDispatchesForResponder("responder1").get(0).status()).isEqualTo("REASSIGNED");
        assertThat(service.getDispatchesForResponder("responder2").get(0).status()).isEqualTo("DISPATCHED");
        assertThat(notifier.events).doesNotContain("revoked:responder1:inc-1:WITHDRAWN");
    }

    @Test
    void aWithdrawalOnlyTouchesTheNamedResponder() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1", List.of()));

        service.recordWithdrawnDispatch(withdrawal("inc-1", "responder2", "RELEASED"));

        assertThat(service.getDispatchesForResponder("responder1").get(0).status()).isEqualTo("DISPATCHED");
    }

    @Test
    void activeDispatchesAreListedBeforeFinishedOnes() {
        service.recordAssignedDispatch(assignment("inc-old", "responder1", List.of()));
        service.declineDispatch("responder1", "inc-old", null);
        service.recordAssignedDispatch(assignment("inc-new", "responder1", List.of()));

        assertThat(service.getDispatchesForResponder("responder1")).extracting(ResponderDispatchView::incidentId)
            .containsExactly("inc-new", "inc-old");
    }

    @Test
    void presenceIsAvailableOrOffDutyOnly() {
        assertThat(service.updatePresence("responder1", "UNIT-101", new ResponderPresenceRequest("off_duty", 51.0, -114.0))
            .status()).isEqualTo("OFF_DUTY");
        assertThatThrownBy(() -> service.updatePresence("responder1", "UNIT-101",
            new ResponderPresenceRequest("BUSY", null, null))).isInstanceOf(IllegalArgumentException.class);
    }

    private void update(String incidentId, String status) {
        service.updateDispatchStatus("responder1", incidentId, new DispatchStatusUpdateRequest(status, null, null));
    }

    private static DispatchWithdrawnEvent withdrawal(String incidentId, String responderId, String reason) {
        return new DispatchWithdrawnEvent("wd-" + Math.random(), "dispatches.withdrawn", Instant.now(), incidentId,
            "order-" + incidentId, responderId, reason);
    }

    private static DispatchAssignedEvent assignment(String incidentId, String responderId, List<String> flags) {
        return new DispatchAssignedEvent("evt-" + Math.random(), "dispatches.assigned", Instant.now(), incidentId,
            "order-" + incidentId, responderId, "PRIORITY_1_CRITICAL_IMMEDIATE", "VIOLENT_ASSAULT",
            "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER", flags,
            Map.of("lat", 51.0784, "lng", -114.1305, "fullAddress", "2500 University Dr NW"),
            Map.of("name", "Jane Doe", "phone", "+14035550100"));
    }

    private static final class RecordingNotifier implements ResponderDispatchNotifier {
        final List<String> events = new ArrayList<>();

        @Override
        public void dispatchAssigned(ResponderDispatchView d) {
            events.add("assigned:" + d.responderId() + ":" + d.incidentId() + ":" + d.status());
        }

        @Override
        public void dispatchUpdated(ResponderDispatchView d) {
            events.add("updated:" + d.responderId() + ":" + d.incidentId() + ":" + d.status());
        }

        @Override
        public void dispatchRevoked(ResponderDispatchView d) {
            events.add("revoked:" + d.responderId() + ":" + d.incidentId() + ":" + d.status());
        }
    }
}
