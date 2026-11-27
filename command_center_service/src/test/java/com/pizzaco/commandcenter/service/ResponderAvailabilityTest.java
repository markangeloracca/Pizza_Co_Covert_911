package com.pizzaco.commandcenter.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.pizzaco.commandcenter.messaging.CommandCenterKafkaProducer;
import com.pizzaco.commandcenter.messaging.RealtimeEventBroadcaster;
import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.IncidentState;
import com.pizzaco.commandcenter.model.KafkaEvents.Coordinates;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchStatusChangedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchWithdrawnEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.EmergencyContact;
import com.pizzaco.commandcenter.model.KafkaEvents.IncidentDecodedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.ResponderPresenceEvent;
import com.pizzaco.commandcenter.model.ResponderState;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/** Responder availability rules for GitHub #46 (mid-call transfer) and #42 (silent devices). */
class ResponderAvailabilityTest {

    private static final double LAT = 51.0534;
    private static final double LNG = -114.0841;

    private CommandCenterService service;
    private CommandCenterKafkaProducer publisher;

    @BeforeEach
    void setUp() {
        publisher = mock(CommandCenterKafkaProducer.class);
        service = new CommandCenterService(
            publisher,
            new HaversineNearestResponderStrategy(),
            mock(RealtimeEventBroadcaster.class)
        );
    }

    private void heartbeat(String responderId, double lat, double lng) {
        service.handleResponderPresence(new ResponderPresenceEvent(
            "p-" + responderId + "-" + System.nanoTime(), "RESPONDER_PRESENCE_UPDATED", Instant.now(),
            responderId, responderId.toUpperCase(), "AVAILABLE", lat, lng
        ));
    }

    private void ready(String responderId) {
        service.handleResponderPresence(new ResponderPresenceEvent(
            "r-" + responderId, "RESPONDER_PRESENCE_UPDATED", Instant.now(),
            responderId, responderId.toUpperCase(), "AVAILABLE", LAT, LNG, true
        ));
    }

    private Incident status(String incidentId, String responderId, String status, String reason) {
        return service.handleDispatchStatusChanged(new DispatchStatusChangedEvent(
            "s-" + System.nanoTime(), "DISPATCH_STATUS_CHANGED", Instant.now(),
            incidentId, "ord-" + incidentId, responderId, status, reason, LAT, LNG
        ));
    }

    private ResponderUnit unit(String responderId) {
        return service.getResponders().stream()
            .filter(r -> r.responderId().equals(responderId))
            .findFirst().orElseThrow();
    }

    private Incident report(String incidentId, String victimId) {
        return decoded(incidentId, victimId, "NEW_REPORT");
    }

    private Incident cancelWithSafePin(String victimId) {
        return decoded("cancel-" + victimId, victimId, "CANCELLATION_REQUESTED");
    }

    private DispatchWithdrawnEvent withdrawal() {
        ArgumentCaptor<DispatchWithdrawnEvent> sent = ArgumentCaptor.forClass(DispatchWithdrawnEvent.class);
        verify(publisher).publishDispatchWithdrawn(sent.capture());
        return sent.getValue();
    }

    private Incident decoded(String incidentId, String victimId, String incidentStatus) {
        return service.handleDecodedIncident(new IncidentDecodedEvent(
            "evt-" + incidentId, "INCIDENT_DECODED", Instant.now(), incidentId, "src-" + incidentId,
            "ORDER_PLACED", "ord-" + incidentId, victimId, "+14035550101", "Test Caller",
            "1 Test St, Calgary, AB", new EmergencyContact("Contact", "+14035550191", "Sibling"),
            "MEDICAL_EMERGENCY", "PRIORITY_3_LOW", "SUSPECT_FLED_SCENE", List.of(), List.of(),
            new Coordinates(LAT, LNG, 5.0, Instant.now()), "1 Test St, Calgary, AB", "",
            incidentStatus, Instant.now()
        ));
    }

    @Nested
    class MidCallTransfer {

        @BeforeEach
        void enRouteNearUnit() {
            heartbeat("near", LAT, LNG);
            heartbeat("far", LAT + 0.05, LNG);
            Incident incident = report("inc-1", "caller-1");
            assertThat(incident.assignedResponderId()).isEqualTo("near");
            status("inc-1", "near", "ACCEPTED", null);
            status("inc-1", "near", "EN_ROUTE", null);
        }

        @Test
        void declineWhileEnRouteMakesTheUnitUnavailableWithItsReasonAndReassigns() {
            Incident reassigned = status("inc-1", "near", "DECLINED", "Vehicle or equipment issue");

            assertThat(reassigned.assignedResponderId()).isEqualTo("far");
            ResponderUnit near = unit("near");
            assertThat(near.state()).isEqualTo(ResponderState.UNAVAILABLE);
            assertThat(near.unavailableReason()).isEqualTo("Vehicle or equipment issue");
            assertThat(near.unavailableUntil()).isAfter(Instant.now().plus(Duration.ofMinutes(29)));
        }

        @Test
        void heartbeatsDoNotClearIt() {
            status("inc-1", "near", "DECLINED", "Safety concern");
            heartbeat("near", LAT, LNG);
            heartbeat("near", LAT, LNG);
            assertThat(unit("near").state()).isEqualTo(ResponderState.UNAVAILABLE);
        }

        @Test
        void anUnavailableUnitIsNeverMatched() {
            status("inc-1", "near", "DECLINED", "Safety concern");
            status("inc-1", "far", "ACCEPTED", null); // far is now busy with inc-1
            Incident next = report("inc-2", "caller-2");
            assertThat(next.assignedResponderId()).isNull();
            assertThat(next.state()).isEqualTo(IncidentState.AWAITING_RESPONDER);
        }

        @Test
        void anUnavailableUnitCannotBeAssignedByHand() {
            status("inc-1", "near", "DECLINED", "Safety concern");
            Incident next = report("inc-2", "caller-2");
            assertThatThrownBy(() -> service.manualAssignResponder(next.incidentId(), "near"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("unavailable");
        }

        @Test
        void theResponderSayingTheyAreReadyClearsItAndPicksUpWaitingWork() {
            status("inc-1", "near", "DECLINED", "Safety concern");
            status("inc-1", "far", "ACCEPTED", null);
            Incident waiting = report("inc-2", "caller-2");
            assertThat(waiting.state()).isEqualTo(IncidentState.AWAITING_RESPONDER);

            ready("near");

            assertThat(unit("near").unavailableReason()).isNull();
            assertThat(service.getIncidentById("inc-2").assignedResponderId()).isEqualTo("near");
        }

        @Test
        void theWindowElapsingClearsIt() {
            service.configureResponderPresence(Duration.ofSeconds(45), Duration.ZERO);
            status("inc-1", "near", "DECLINED", "Safety concern");
            service.sweepResponderPresence();
            assertThat(unit("near").state()).isEqualTo(ResponderState.AVAILABLE);
        }
    }

    @Nested
    class PlainDecline {

        @Test
        void decliningAnOfferStillReturnsTheUnitToAvailable() {
            heartbeat("near", LAT, LNG);
            heartbeat("far", LAT + 0.05, LNG);
            report("inc-1", "caller-1");
            status("inc-1", "near", "DECLINED", "Too far / unable to reach in time");
            assertThat(unit("near").state()).isEqualTo(ResponderState.AVAILABLE);
            assertThat(unit("near").unavailableReason()).isNull();
        }
    }

    @Nested
    class SilentDevice {

        @Test
        void aUnitNotHeardFromWithinTheTimeoutIsTakenOffDutyAndNotMatched() throws InterruptedException {
            service.configureResponderPresence(Duration.ofMillis(200), Duration.ofMinutes(30));
            heartbeat("silent", LAT, LNG);
            Thread.sleep(300);
            heartbeat("live", LAT + 0.05, LNG);

            service.sweepResponderPresence();

            assertThat(unit("silent").state()).isEqualTo(ResponderState.OFF_DUTY);
            assertThat(unit("live").state()).isEqualTo(ResponderState.AVAILABLE);
            Incident incident = report("inc-1", "caller-1");
            assertThat(incident.assignedResponderId()).isEqualTo("live");
        }

        @Test
        void aSilentUnitIsSkippedByMatchingEvenBeforeTheSweepRuns() throws InterruptedException {
            service.configureResponderPresence(Duration.ofMillis(200), Duration.ofMinutes(30));
            heartbeat("silent", LAT, LNG);
            Thread.sleep(300);
            heartbeat("live", LAT + 0.05, LNG);

            Incident incident = report("inc-1", "caller-1");
            assertThat(incident.assignedResponderId()).isEqualTo("live");
        }

        @Test
        void aSilentUnitBeingOfferedAnIncidentLosesItToALiveUnit() throws InterruptedException {
            service.configureResponderPresence(Duration.ofMillis(300), Duration.ofMinutes(30));
            heartbeat("silent", LAT, LNG);
            report("inc-1", "caller-1");
            assertThat(unit("silent").state()).isEqualTo(ResponderState.RESERVED);
            Thread.sleep(400);
            heartbeat("live", LAT + 0.05, LNG);

            service.sweepResponderPresence();

            assertThat(unit("silent").state()).isEqualTo(ResponderState.OFF_DUTY);
            assertThat(service.getIncidentById("inc-1").assignedResponderId()).isEqualTo("live");
        }

        @Test
        void aBusyUnitOnAnAcceptedCallIsNotPulledForGoingQuiet() throws InterruptedException {
            service.configureResponderPresence(Duration.ofMillis(200), Duration.ofMinutes(30));
            heartbeat("busy", LAT, LNG);
            report("inc-1", "caller-1");
            status("inc-1", "busy", "ACCEPTED", null);
            Thread.sleep(300);

            service.sweepResponderPresence();

            assertThat(unit("busy").state()).isEqualTo(ResponderState.BUSY);
            assertThat(service.getIncidentById("inc-1").state()).isEqualTo(IncidentState.ACCEPTED);
        }

        @Test
        void aSilentUnitCannotBeAssignedByHand() throws InterruptedException {
            service.configureResponderPresence(Duration.ofMillis(200), Duration.ofMinutes(30));
            Incident waiting = report("inc-1", "caller-1");
            heartbeat("silent", LAT + 0.5, LNG);
            // matched immediately; free it again so it is AVAILABLE but silent
            status(waiting.incidentId(), "silent", "DECLINED", "Too far / unable to reach in time");
            Thread.sleep(300);
            assertThatThrownBy(() -> service.manualAssignResponder("inc-1", "silent"))
                .isInstanceOf(IllegalStateException.class);
        }
    }

    /** The dashboard's view of a unit must match what the unit's own app shows. */
    @Nested
    class Reassignment {

        @Test
        void reassigningByHandFreesTheUnitThatWasOfferedTheCall() {
            heartbeat("responder1", LAT, LNG);
            heartbeat("responder2", LAT + 0.05, LNG);
            report("inc-1", "caller-1");
            assertThat(unit("responder1").state()).isEqualTo(ResponderState.RESERVED);

            Incident reassigned = service.manualAssignResponder("inc-1", "responder2");

            assertThat(reassigned.assignedResponderId()).isEqualTo("responder2");
            assertThat(unit("responder2").state()).isEqualTo(ResponderState.RESERVED);
            assertThat(unit("responder1").state()).isEqualTo(ResponderState.AVAILABLE);
            assertThat(unit("responder1").assignedIncidentId()).isNull();
            assertThat(service.getAssignments())
                .anyMatch(a -> a.responderId().equals("responder1") && a.status().equals("REASSIGNED"));
        }

        @Test
        void reassigningByHandFreesAUnitThatHadAlreadyAccepted() {
            heartbeat("responder1", LAT, LNG);
            heartbeat("responder2", LAT + 0.05, LNG);
            report("inc-1", "caller-1");
            status("inc-1", "responder1", "ACCEPTED", null);
            assertThat(unit("responder1").state()).isEqualTo(ResponderState.BUSY);

            service.manualAssignResponder("inc-1", "responder2");

            assertThat(unit("responder1").state()).isEqualTo(ResponderState.AVAILABLE);
            assertThat(unit("responder1").assignedIncidentId()).isNull();
        }

        @Test
        void theFreedUnitCanBeMatchedToTheNextIncident() {
            heartbeat("responder1", LAT, LNG);
            heartbeat("responder2", LAT + 0.05, LNG);
            report("inc-1", "caller-1");
            service.manualAssignResponder("inc-1", "responder2");

            Incident next = report("inc-2", "caller-2");

            assertThat(next.assignedResponderId()).isEqualTo("responder1");
        }

        @Test
        void aLateUpdateFromTheReplacedUnitIsIgnored() {
            heartbeat("responder1", LAT, LNG);
            heartbeat("responder2", LAT + 0.05, LNG);
            report("inc-1", "caller-1");
            service.manualAssignResponder("inc-1", "responder2");

            status("inc-1", "responder1", "ACCEPTED", null);
            status("inc-1", "responder1", "DECLINED", "Too far / unable to reach in time");

            Incident incident = service.getIncidentById("inc-1");
            assertThat(incident.assignedResponderId()).isEqualTo("responder2");
            assertThat(incident.state()).isEqualTo(IncidentState.DISPATCHED);
            assertThat(unit("responder1").state()).isEqualTo(ResponderState.AVAILABLE);
            assertThat(unit("responder2").state()).isEqualTo(ResponderState.RESERVED);
        }

        @Test
        void theReplacedUnitSigningOffDoesNotPullTheCallFromItsNewUnit() {
            heartbeat("responder1", LAT, LNG);
            heartbeat("responder2", LAT + 0.05, LNG);
            report("inc-1", "caller-1");
            service.manualAssignResponder("inc-1", "responder2");

            service.handleResponderPresence(new ResponderPresenceEvent(
                "off-responder1", "RESPONDER_PRESENCE_UPDATED", Instant.now(),
                "responder1", "RESPONDER1", "OFF_DUTY", LAT, LNG
            ));

            Incident incident = service.getIncidentById("inc-1");
            assertThat(incident.assignedResponderId()).isEqualTo("responder2");
            assertThat(incident.state()).isEqualTo(IncidentState.DISPATCHED);
        }

        @Test
        void aUnitOnAnotherCallCannotBeAssignedByHand() {
            heartbeat("responder1", LAT, LNG);
            report("inc-1", "caller-1");
            heartbeat("responder2", LAT, LNG);
            Incident second = report("inc-2", "caller-2");
            assertThat(second.assignedResponderId()).isEqualTo("responder2");

            assertThatThrownBy(() -> service.manualAssignResponder("inc-2", "responder1"))
                .isInstanceOf(IllegalStateException.class);
            assertThat(unit("responder1").assignedIncidentId()).isEqualTo("inc-1");
            assertThat(unit("responder2").assignedIncidentId()).isEqualTo("inc-2");
        }
    }

    /** The unit's own app is told whenever the command center takes a call away from it. */
    @Nested
    class Withdrawal {

        @Test
        void aSafePinCancelStandsTheUnitDownOnItsDevice() {
            heartbeat("responder1", LAT, LNG);
            report("inc-1", "caller-1");
            status("inc-1", "responder1", "ACCEPTED", null);

            cancelWithSafePin("caller-1");

            DispatchWithdrawnEvent sent = withdrawal();
            assertThat(sent.incidentId()).isEqualTo("inc-1");
            assertThat(sent.responderId()).isEqualTo("responder1");
            assertThat(sent.reason()).isEqualTo("CALLER_CANCELLED");
            assertThat(sent.eventType()).isEqualTo("dispatches.withdrawn");
            assertThat(unit("responder1").state()).isEqualTo(ResponderState.AVAILABLE);
        }

        @Test
        void aCancelBeforeAnyUnitWasAssignedWithdrawsNothing() {
            report("inc-1", "caller-1");
            cancelWithSafePin("caller-1");
            verify(publisher, never()).publishDispatchWithdrawn(any());
        }

        @Test
        void aUnitTakenOffDutyForSilenceIsToldItNoLongerHasTheCall() throws InterruptedException {
            service.configureResponderPresence(Duration.ofMillis(200), Duration.ofMinutes(30));
            heartbeat("responder1", LAT, LNG);
            report("inc-1", "caller-1");
            Thread.sleep(300);

            service.sweepResponderPresence();

            DispatchWithdrawnEvent sent = withdrawal();
            assertThat(sent.responderId()).isEqualTo("responder1");
            assertThat(sent.reason()).isEqualTo("RESPONDER_OFF_DUTY");
            assertThat(service.getIncidentById("inc-1").assignedResponderId()).isNull();
        }

        @Test
        void aReassignmentNeedsNoWithdrawalBecauseTheNewAssignmentCarriesIt() {
            heartbeat("responder1", LAT, LNG);
            heartbeat("responder2", LAT + 0.05, LNG);
            report("inc-1", "caller-1");
            service.manualAssignResponder("inc-1", "responder2");
            verify(publisher, never()).publishDispatchWithdrawn(any());
        }
    }
}
