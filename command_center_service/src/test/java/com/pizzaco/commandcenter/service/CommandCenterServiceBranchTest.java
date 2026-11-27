package com.pizzaco.commandcenter.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pizzaco.commandcenter.messaging.DispatchEventPublisher;
import com.pizzaco.commandcenter.messaging.RealtimeEventBroadcaster;
import com.pizzaco.commandcenter.model.DomainModels.DispatchAssignment;
import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.DomainModels.SimulateIncidentRequest;
import com.pizzaco.commandcenter.model.DomainModels.TriageOverrideRequest;
import com.pizzaco.commandcenter.model.IncidentCategory;
import com.pizzaco.commandcenter.model.IncidentState;
import com.pizzaco.commandcenter.model.IncidentStatus;
import com.pizzaco.commandcenter.model.KafkaEvents.CallerCoordinates;
import com.pizzaco.commandcenter.model.KafkaEvents.CallerLocationUpdatedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.Coordinates;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchAssignedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchStatusChangedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchWithdrawnEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.EmergencyContact;
import com.pizzaco.commandcenter.model.KafkaEvents.IncidentDecodedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.ResponderPresenceEvent;
import com.pizzaco.commandcenter.model.PriorityLevel;
import com.pizzaco.commandcenter.model.ResponderState;
import com.pizzaco.commandcenter.model.SuspectStatus;
import com.pizzaco.commandcenter.repository.DispatchAssignmentRepository;
import com.pizzaco.commandcenter.repository.IncidentRepository;
import com.pizzaco.commandcenter.repository.ResponderRepository;
import java.lang.reflect.Field;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/**
 * Edge cases and defaults across {@link CommandCenterService}. Every scenario runs twice: once
 * in memory only, and once with (mocked) repositories, so both sides of each persistence step run.
 */
class CommandCenterServiceBranchTest {

    static final double LAT = 51.0447;
    static final double LNG = -114.0719;

    abstract static class Scenarios {

        DispatchEventPublisher publisher;
        RealtimeEventBroadcaster broadcaster;
        CommandCenterService service;

        abstract CommandCenterService create(DispatchEventPublisher publisher, RealtimeEventBroadcaster broadcaster);

        @BeforeEach
        void setUp() {
            publisher = mock(DispatchEventPublisher.class);
            broadcaster = mock(RealtimeEventBroadcaster.class);
            service = create(publisher, broadcaster);
        }

        // -------------------------------------------------------------- helpers

        IncidentDecodedEvent report(String incidentId, String victimId, String category, String status) {
            return new IncidentDecodedEvent("e-" + System.nanoTime(), "incidents.decoded", Instant.now(), incidentId,
                "src", "ORDER_PLACED", "ord-" + victimId, victimId, "555", "Caller", "1 Home",
                new EmergencyContact("C", "556", "Friend"), category, "PRIORITY_2_URGENT", "SUSPECT_FLED_SCENE",
                List.of("MULTIPLE_VICTIMS"), List.of(), new Coordinates(LAT, LNG, 5.0, Instant.now()), "1 Main St",
                "notes", status, Instant.now());
        }

        Incident newReport(String incidentId, String victimId) {
            return service.handleDecodedIncident(report(incidentId, victimId, "MEDICAL_EMERGENCY", "NEW_REPORT"));
        }

        ResponderUnit heartbeat(String responderId, Double lat, Double lng) {
            return service.handleResponderPresence(new ResponderPresenceEvent("p-" + System.nanoTime(),
                "RESPONDER_PRESENCE_UPDATED", Instant.now(), responderId, responderId.toUpperCase(), "AVAILABLE",
                lat, lng));
        }

        ResponderUnit offDuty(String responderId) {
            return service.handleResponderPresence(new ResponderPresenceEvent("o-" + System.nanoTime(),
                "RESPONDER_PRESENCE_UPDATED", Instant.now(), responderId, null, "OFF_DUTY", null, null));
        }

        Incident status(String incidentId, String responderId, String status, String reason, Double lat, Double lng) {
            return service.handleDispatchStatusChanged(new DispatchStatusChangedEvent("s-" + System.nanoTime(),
                "dispatches.status-changed", Instant.now(), incidentId, "ord", responderId, status, reason, lat, lng));
        }

        ResponderUnit unit(String responderId) {
            return service.getResponders().stream().filter(u -> u.responderId().equals(responderId)).findFirst()
                .orElseThrow();
        }

        @SuppressWarnings("unchecked")
        void putUnit(ResponderUnit unit) throws Exception {
            Field f = CommandCenterService.class.getDeclaredField("respondersById");
            f.setAccessible(true);
            ((Map<String, ResponderUnit>) f.get(service)).put(unit.responderId(), unit);
        }

        List<DispatchWithdrawnEvent> withdrawals() {
            ArgumentCaptor<DispatchWithdrawnEvent> captor = ArgumentCaptor.forClass(DispatchWithdrawnEvent.class);
            verify(publisher, atLeastOnce()).publishDispatchWithdrawn(captor.capture());
            return captor.getAllValues();
        }

        // -------------------------------------------------------------- input validation

        @Test
        void malformedEventsAreRejectedOrIgnored() {
            assertThatThrownBy(() -> service.handleDecodedIncident(null)).isInstanceOf(IllegalArgumentException.class);
            assertThatThrownBy(() -> service.handleResponderPresence(null)).isInstanceOf(IllegalArgumentException.class);
            assertThatThrownBy(() -> service.handleResponderPresence(new ResponderPresenceEvent("e", "t", null, null,
                null, null, null, null))).isInstanceOf(IllegalArgumentException.class);
            assertThatThrownBy(() -> service.handleResponderPresence(new ResponderPresenceEvent("e", "t", null, " ",
                null, null, null, null))).isInstanceOf(IllegalArgumentException.class);
            assertThatThrownBy(() -> service.handleDispatchStatusChanged(null)).isInstanceOf(IllegalArgumentException.class);
            assertThatThrownBy(() -> status(null, "r1", "ACCEPTED", null, null, null))
                .isInstanceOf(IllegalArgumentException.class);
            assertThat(status("unknown", "r1", "ACCEPTED", null, null, null)).isNull();
        }

        // -------------------------------------------------------------- new reports

        @Test
        void aBareReportGetsAnIdAndIsFlaggedWhenUnclassified() {
            Incident incident = service.handleDecodedIncident(new IncidentDecodedEvent("e", "t", null, " ", null, null,
                null, null, null, null, null, null, null, null, null, null, null, null, null, " ", null, null));

            assertThat(incident.incidentId()).isNotBlank();
            assertThat(incident.incidentCategory()).isEqualTo(IncidentCategory.UNCLASSIFIED_SILENT_ALARM);
            assertThat(incident.state()).isEqualTo(IncidentState.NEEDS_REVIEW);
            assertThat(incident.tacticalFlags()).isEmpty();
            assertThat(incident.unrecognized()).isEmpty();
            assertThat(incident.covertNotesHistory()).isEmpty();
        }

        @Test
        void aDuressReportIsCriticalAndFlagged() {
            Incident incident = service.handleDecodedIncident(
                report("inc-d", "v-d", "MEDICAL_EMERGENCY", "COERCION_DURESS_ESCALATION"));

            assertThat(incident.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
            assertThat(incident.tacticalFlags()).contains("COERCION_DURESS_ALERT");
            assertThat(incident.needsOperatorReview()).isTrue();
        }

        @Test
        void aReportWithUnknownItemsNeedsReview() {
            IncidentDecodedEvent r = report("inc-u", "v-u", "MEDICAL_EMERGENCY", "NEW_REPORT");
            IncidentDecodedEvent withUnknown = new IncidentDecodedEvent(r.eventId(), r.eventType(), r.occurredAt(),
                r.incidentId(), r.sourceEventId(), r.sourceEventType(), r.sourceOrderId(), r.victimId(), r.victimPhone(),
                r.victimName(), r.homeAddress(), r.emergencyContact(), r.incidentCategory(), r.priorityLevel(),
                r.suspectStatus(), r.tacticalFlags(), List.of("HAWAIIAN"), r.coordinates(), r.fullAddress(),
                r.rawCovertNotes(), r.incidentStatus(), r.decodedAt());

            assertThat(service.handleDecodedIncident(withUnknown).state()).isEqualTo(IncidentState.NEEDS_REVIEW);
        }

        // -------------------------------------------------------------- situation updates

        @Test
        void anUpdateFillsInWhatTheFirstReportLacked() {
            service.handleDecodedIncident(report("inc-1", "v1", "NOT_A_CATEGORY", "NEW_REPORT"));
            IncidentDecodedEvent update = new IncidentDecodedEvent("e2", "t", null, "ignored", null, null, null, "v1",
                null, null, null, null, "VIOLENT_ASSAULT", "PRIORITY_3_LOW", "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
                List.of("CHILDREN_PRESENT_IN_RESIDENCE"), List.of("PINEAPPLE"),
                new Coordinates(LAT + 0.01, LNG, null, null), "2 New St", " more ", "SITUATION_UPDATE", null);

            Incident merged = service.handleDecodedIncident(update);

            assertThat(merged.incidentId()).isEqualTo("inc-1");
            assertThat(merged.incidentCategory()).isEqualTo(IncidentCategory.VIOLENT_ASSAULT);
            assertThat(merged.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_2_URGENT);
            assertThat(merged.suspectStatus()).isEqualTo(SuspectStatus.SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER);
            assertThat(merged.tacticalFlags()).contains("MULTIPLE_VICTIMS", "CHILDREN_PRESENT_IN_RESIDENCE");
            assertThat(merged.unrecognized()).containsExactly("PINEAPPLE");
            assertThat(merged.needsOperatorReview()).isTrue();
            assertThat(merged.fullAddress()).isEqualTo("2 New St");
            assertThat(merged.sourceOrderId()).isEqualTo("ord-v1");
            assertThat(merged.covertNotesHistory()).containsExactly("notes", "more");
            assertThat(merged.locationHistory()).hasSize(2);
        }

        @Test
        void anEmptyUpdateKeepsEverythingAndADuressUpdateEscalates() {
            newReport("inc-1", "v1");
            IncidentDecodedEvent empty = new IncidentDecodedEvent("e2", "t", null, null, null, null, "ord-new", "v1",
                null, null, null, null, "UNCLASSIFIED_SILENT_ALARM", "PRIORITY_3_LOW", "UNKNOWN", null, null,
                new Coordinates(null, null, null, null), " ", " ", "SITUATION_UPDATE", null);

            Incident merged = service.handleDecodedIncident(empty);
            assertThat(merged.incidentCategory()).isEqualTo(IncidentCategory.MEDICAL_EMERGENCY);
            assertThat(merged.suspectStatus()).isEqualTo(SuspectStatus.SUSPECT_FLED_SCENE);
            assertThat(merged.fullAddress()).isEqualTo("1 Main St");
            assertThat(merged.sourceOrderId()).isEqualTo("ord-new");
            assertThat(merged.covertNotesHistory()).containsExactly("notes");
            assertThat(merged.locationHistory()).hasSize(1);

            IncidentDecodedEvent duress = new IncidentDecodedEvent("e3", "t", null, null, null, null, null, "v1",
                null, null, null, null, null, null, null, null, List.of(), null, null, null,
                "COERCION_DURESS_ESCALATION", null);
            Incident escalated = service.handleDecodedIncident(duress);
            assertThat(escalated.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
            assertThat(escalated.tacticalFlags()).contains("COERCION_DURESS_ALERT");
            assertThat(escalated.locationHistory()).hasSize(1);
        }

        @Test
        void anUpdateToAnAssignedIncidentIsResentToTheSameUnit() {
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");

            Incident merged = service.handleDecodedIncident(report("x", "v1", "MEDICAL_EMERGENCY", "SITUATION_UPDATE"));

            assertThat(merged.assignedResponderId()).isEqualTo("r1");
            ArgumentCaptor<DispatchAssignedEvent> sent = ArgumentCaptor.forClass(DispatchAssignedEvent.class);
            verify(publisher, org.mockito.Mockito.times(2)).publishDispatchAssigned(sent.capture());
            assertThat(sent.getAllValues()).extracting(DispatchAssignedEvent::responderId).containsOnly("r1");
        }

        @Test
        void aCancelForAnUnassignedIncidentClosesItWithoutAWithdrawal() {
            newReport("inc-1", "v1");

            Incident cancelled = service.handleDecodedIncident(report("x", "v1", null, "CANCELLATION_REQUESTED"));

            assertThat(cancelled.state()).isEqualTo(IncidentState.RESOLVED);
            verify(publisher, never()).publishDispatchWithdrawn(any());
            assertThat(service.getAssignments()).extracting(DispatchAssignment::responderId).contains("UNASSIGNED");
        }

        @Test
        void aCancelWithNoOpenIncidentStartsANewOne() {
            Incident incident = service.handleDecodedIncident(report("inc-c", "v9", "MEDICAL_EMERGENCY",
                "CANCELLATION_REQUESTED"));

            assertThat(incident.state().isOpen()).isTrue();
        }

        // -------------------------------------------------------------- presence

        @Test
        void presenceFillsInMissingDetailsFromWhatWasKnown() {
            ResponderUnit first = service.handleResponderPresence(new ResponderPresenceEvent("e", "t", null, " r1 ",
                null, null, null, null));
            assertThat(first.responderId()).isEqualTo("r1");
            assertThat(first.callsign()).isEqualTo("r1");
            assertThat(first.state()).isEqualTo(ResponderState.AVAILABLE);

            heartbeat("r1", LAT, LNG);
            ResponderUnit again = service.handleResponderPresence(new ResponderPresenceEvent("e", "t", null, "r1",
                null, "available", null, null));
            assertThat(again.callsign()).isEqualTo("R1");
            assertThat(again.lat()).isEqualTo(LAT);
            assertThat(again.lng()).isEqualTo(LNG);
        }

        @Test
        void goingOffDutyKeepsTheLastKnownDetails() {
            ResponderUnit never = offDuty("r-new");
            assertThat(never.callsign()).isEqualTo("r-new");
            assertThat(never.lat()).isNull();

            heartbeat("r1", LAT, LNG);
            ResponderUnit off = offDuty("r1");
            assertThat(off.callsign()).isEqualTo("R1");
            assertThat(off.lat()).isEqualTo(LAT);
            assertThat(off.lng()).isEqualTo(LNG);
            assertThat(off.state()).isEqualTo(ResponderState.OFF_DUTY);

            ResponderUnit withDetails = service.handleResponderPresence(new ResponderPresenceEvent("e", "t", null, "r1",
                "CS", "OFF_DUTY", 1.0, 2.0));
            assertThat(withDetails.callsign()).isEqualTo("CS");
            assertThat(withDetails.lat()).isEqualTo(1.0);
        }

        @Test
        void aTimedOutUnitWithNoHistoryHasNoLastSeen() {
            ResponderUnit off = service.handleResponderPresence(new ResponderPresenceEvent("e",
                "RESPONDER_PRESENCE_TIMED_OUT", null, "r-ghost", null, "OFF_DUTY", null, null));

            assertThat(off.lastSeenAt()).isNull();
        }

        @Test
        void aHeartbeatFromAReservedUnitKeepsItReserved() {
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");

            ResponderUnit still = heartbeat("r1", LAT + 0.001, LNG);

            assertThat(still.state()).isEqualTo(ResponderState.RESERVED);
            assertThat(still.assignedIncidentId()).isEqualTo("inc-1");
        }

        @Test
        void goingOffDutyAfterTheCallWasClosedOrReassignedWithdrawsNothing() throws Exception {
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");
            status("inc-1", "r1", "RESOLVED", null, null, null);
            putUnit(new ResponderUnit("r1", "R1", ResponderState.BUSY, LAT, LNG, "inc-1", Instant.now(), Instant.now(),
                null, null));
            offDuty("r1");

            putUnit(new ResponderUnit("r2", "R2", ResponderState.BUSY, LAT, LNG, "missing-incident", Instant.now(),
                Instant.now(), null, null));
            offDuty("r2");

            verify(publisher, never()).publishDispatchWithdrawn(any());
        }

        @Test
        void anUnavailableUnitWhoseWindowPassedIsAvailableOnItsNextHeartbeat() {
            service.configureResponderPresence(Duration.ofSeconds(90), Duration.ofSeconds(-1));
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");
            status("inc-1", "r1", "ACCEPTED", null, null, null);
            status("inc-1", "r1", "EN_ROUTE", null, null, null);
            status("inc-1", "r1", "DECLINED", " ", null, null);
            assertThat(unit("r1").state()).isEqualTo(ResponderState.UNAVAILABLE);
            assertThat(unit("r1").unavailableReason()).isEqualTo("Mid-call transfer requested");

            assertThat(heartbeat("r1", LAT, LNG).state()).isEqualTo(ResponderState.AVAILABLE);
        }

        @Test
        void anUnavailableUnitThatSaysItIsReadyIsAvailableAtOnce() {
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");
            status("inc-1", "r1", "ACCEPTED", null, null, null);
            status("inc-1", "r1", "ON_SCENE", null, null, null);
            status("inc-1", "r1", "DECLINED", "Flat tyre", 1.0, 2.0);
            assertThat(unit("r1").unavailableReason()).isEqualTo("Flat tyre");
            assertThat(unit("r1").lat()).isEqualTo(1.0);

            ResponderUnit back = service.handleResponderPresence(new ResponderPresenceEvent("e", "t", null, "r1", null,
                "AVAILABLE", null, null, true));
            assertThat(back.state()).isEqualTo(ResponderState.AVAILABLE);
        }

        // -------------------------------------------------------------- dispatch status updates

        @Test
        void anUnknownOrMissingStatusChangesNothing() {
            newReport("inc-1", "v1");

            assertThat(status("inc-1", null, null, null, null, null).state()).isEqualTo(IncidentState.AWAITING_RESPONDER);
            assertThat(status("inc-1", null, "flying", null, null, null).state())
                .isEqualTo(IncidentState.AWAITING_RESPONDER);
        }

        @Test
        void statusUpdatesWithoutAResponderUseTheAssignedOne() {
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");

            assertThat(status("inc-1", null, "ACCEPTED", null, null, null).assignedResponderId()).isEqualTo("r1");
            assertThat(status("inc-1", null, "EN_ROUTE", null, LAT, null).state()).isEqualTo(IncidentState.EN_ROUTE);
            assertThat(status("inc-1", null, "ON_SCENE", null, null, LNG).state()).isEqualTo(IncidentState.ON_SCENE);
            assertThat(status("inc-1", null, "RESOLVED", null, null, null).state()).isEqualTo(IncidentState.RESOLVED);
            assertThat(unit("r1").state()).isEqualTo(ResponderState.AVAILABLE);
        }

        @Test
        void statusUpdatesForAnUnassignedIncidentWithNoResponderStillAdvanceIt() {
            newReport("inc-1", "v1");

            assertThat(status("inc-1", null, "ACCEPTED", null, null, null).state()).isEqualTo(IncidentState.ACCEPTED);
            assertThat(status("inc-1", null, "EN_ROUTE", null, null, null).state()).isEqualTo(IncidentState.EN_ROUTE);
            assertThat(status("inc-1", null, "ON_SCENE", null, null, null).state()).isEqualTo(IncidentState.ON_SCENE);
            assertThat(status("inc-1", null, "DECLINED", null, null, null).state())
                .isEqualTo(IncidentState.AWAITING_RESPONDER);
            assertThat(status("inc-1", null, "RESOLVED", null, null, null).state()).isEqualTo(IncidentState.RESOLVED);
        }

        @Test
        void aUnitReportingOnAnUnassignedIncidentTakesItOn() {
            newReport("inc-1", "v1");
            heartbeat("r1", null, null);

            Incident accepted = status("inc-1", "r1", "ACCEPTED", null, LAT, LNG);

            assertThat(accepted.assignedResponderId()).isEqualTo("r1");
            assertThat(unit("r1").state()).isEqualTo(ResponderState.BUSY);
        }

        @Test
        void progressWithoutCoordinatesLeavesTheUnitAlone() {
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");
            status("inc-1", "r1", "ACCEPTED", null, null, null);

            status("inc-1", "r1", "EN_ROUTE", null, null, null);
            status("inc-1", "r1", "ON_SCENE", null, null, null);

            assertThat(unit("r1").lat()).isEqualTo(LAT);
        }

        @Test
        void aStatusFromAnUnknownDeviceIsNotASighting() {
            newReport("inc-1", "v1");
            status("inc-1", "nobody", "DECLINED", null, null, null);

            assertThat(service.getResponders()).extracting(ResponderUnit::responderId).contains("nobody");
        }

        // -------------------------------------------------------------- queries

        @Test
        void incidentsCanBeFilteredByStatePriorityAndReview() {
            newReport("inc-1", "v1");
            service.handleDecodedIncident(report("inc-2", "v2", "NOT_A_CATEGORY", "NEW_REPORT"));

            assertThat(service.getIncidents(null, null, null)).hasSize(2);
            assertThat(service.getIncidents(" ", " ", null)).hasSize(2);
            assertThat(service.getIncidents(" awaiting_responder ", null, null)).extracting(Incident::incidentId)
                .containsExactly("inc-1");
            assertThat(service.getIncidents(null, "priority_2_urgent", true)).extracting(Incident::incidentId)
                .containsExactly("inc-2");
            assertThat(service.getIncidents(null, "PRIORITY_3_LOW", null)).isEmpty();
            assertThat(service.getIncidents(null, null, false)).extracting(Incident::incidentId).containsExactly("inc-1");
        }

        // -------------------------------------------------------------- manual assignment

        @Test
        void manualAssignmentRefusesUnitsThatCannotTakeTheCall() {
            newReport("inc-1", "v1");
            newReport("inc-2", "v2");

            assertThatThrownBy(() -> service.manualAssignResponder("inc-1", "nobody"))
                .isInstanceOf(NoSuchElementException.class);
            offDuty("r-off");
            assertThatThrownBy(() -> service.manualAssignResponder("inc-1", "r-off"))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("off duty");

            heartbeat("r1", LAT, LNG); // matched to the older waiting incident, inc-1, straight away
            assertThat(unit("r1").assignedIncidentId()).isEqualTo("inc-1");
            assertThatThrownBy(() -> service.manualAssignResponder("inc-2", "r1"))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("already on incident inc-1");
        }

        @Test
        void manualAssignmentRefusesASilentUnit() throws Exception {
            newReport("inc-1", "v1");
            putUnit(new ResponderUnit("r-quiet", "Q", ResponderState.AVAILABLE, LAT, LNG, null, Instant.now(),
                Instant.now().minusSeconds(3600), null, null));

            assertThatThrownBy(() -> service.manualAssignResponder("inc-1", "r-quiet"))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("not been heard from");
        }

        @Test
        void reassigningToTheSameUnitOrFromAUnitThatMovedOnFreesNobody() throws Exception {
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");

            Incident same = service.manualAssignResponder("inc-1", "r1");
            assertThat(same.assignedResponderId()).isEqualTo("r1");
            assertThat(unit("r1").state()).isEqualTo(ResponderState.RESERVED);

            // r1's record says it is on another call; reassigning inc-1 away from it must not free it.
            putUnit(new ResponderUnit("r1", "R1", ResponderState.BUSY, LAT, LNG, "inc-other", Instant.now(),
                Instant.now(), null, null));
            heartbeat("r2", LAT, LNG);
            service.manualAssignResponder("inc-1", "r2");
            assertThat(unit("r1").state()).isEqualTo(ResponderState.BUSY);

            // r2 is already AVAILABLE again; reassigning away from it leaves it AVAILABLE.
            putUnit(new ResponderUnit("r2", "R2", ResponderState.AVAILABLE, LAT, LNG, "inc-1", Instant.now(),
                Instant.now(), null, null));
            heartbeat("r3", LAT, LNG);
            service.manualAssignResponder("inc-1", "r3");
            assertThat(unit("r2").state()).isEqualTo(ResponderState.AVAILABLE);
        }

        @Test
        void reassigningFromAUnitNoLongerTrackedIsFine() throws Exception {
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");
            Field f = CommandCenterService.class.getDeclaredField("respondersById");
            f.setAccessible(true);
            ((Map<?, ?>) f.get(service)).remove("r1");
            heartbeat("r2", LAT, LNG);

            assertThat(service.manualAssignResponder("inc-1", "r2").assignedResponderId()).isEqualTo("r2");
        }

        // -------------------------------------------------------------- triage override

        @Test
        void anEmptyOverrideKeepsTheTriage() {
            Incident before = newReport("inc-1", "v1");

            Incident after = service.triageOverride("inc-1", null);

            assertThat(after.incidentCategory()).isEqualTo(before.incidentCategory());
            assertThat(after.priorityLevel()).isEqualTo(before.priorityLevel());
            assertThat(after.suspectStatus()).isEqualTo(before.suspectStatus());

            Incident blankNote = service.triageOverride("inc-1", new TriageOverrideRequest(null, null, null, false, " "));
            assertThat(blankNote.covertNotesHistory()).isEqualTo(before.covertNotesHistory());
        }

        @Test
        void clearingReviewAcknowledgesUnknownItemsAndReMatches() {
            IncidentDecodedEvent r = report("inc-1", "v1", "MEDICAL_EMERGENCY", "NEW_REPORT");
            service.handleDecodedIncident(new IncidentDecodedEvent(r.eventId(), r.eventType(), r.occurredAt(),
                r.incidentId(), r.sourceEventId(), r.sourceEventType(), r.sourceOrderId(), r.victimId(), r.victimPhone(),
                r.victimName(), r.homeAddress(), r.emergencyContact(), r.incidentCategory(), r.priorityLevel(),
                r.suspectStatus(), r.tacticalFlags(), List.of("HAWAIIAN"), r.coordinates(), r.fullAddress(),
                r.rawCovertNotes(), r.incidentStatus(), r.decodedAt()));
            heartbeat("r1", LAT, LNG);
            status("inc-1", "r1", "DECLINED", null, null, null);

            Incident cleared = service.triageOverride("inc-1", new TriageOverrideRequest("VIOLENT_ASSAULT",
                "PRIORITY_1_CRITICAL_IMMEDIATE", "SUSPECT_ON_SCENE_UNARMED", true, " check ", true));

            assertThat(cleared.incidentCategory()).isEqualTo(IncidentCategory.VIOLENT_ASSAULT);
            assertThat(cleared.unrecognized()).isEmpty();
            assertThat(cleared.covertNotesHistory()).contains(
                "[OPERATOR] Acknowledged unrecognized menu items: HAWAIIAN", "[OPERATOR] check");
            assertThat(cleared.assignedResponderId()).isEqualTo("r1");
            assertThat(cleared.state()).isEqualTo(IncidentState.DISPATCHED);
        }

        @Test
        void clearingReviewWithNothingUnknownAddsNoAcknowledgement() {
            service.handleDecodedIncident(report("inc-1", "v1", "NOT_A_CATEGORY", "NEW_REPORT"));

            Incident cleared = service.triageOverride("inc-1", new TriageOverrideRequest(null, null, null, true, null));

            assertThat(cleared.state()).isEqualTo(IncidentState.AWAITING_RESPONDER);
            assertThat(cleared.covertNotesHistory()).containsExactly("notes");
        }

        @Test
        void overridingAnAssignedIncidentDoesNotReMatchIt() {
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");

            Incident updated = service.triageOverride("inc-1", new TriageOverrideRequest(null, "PRIORITY_3_LOW", null,
                null, null, false));

            assertThat(updated.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_3_LOW);
            assertThat(updated.assignedResponderId()).isEqualTo("r1");
        }

        // -------------------------------------------------------------- simulate

        @Test
        void simulatingWithoutARequestUsesTheDemoIncident() {
            Incident sim = service.simulateIncident(null);

            assertThat(sim.incidentId()).startsWith("inc-calgary-");
            assertThat(sim.victimName()).isEqualTo("Jordan Vance");
            assertThat(sim.coordinates().lat()).isEqualTo(51.0379);
        }

        @Test
        void simulatingWithBlankFieldsUsesTheDemoDefaults() {
            SimulateIncidentRequest blank = new SimulateIncidentRequest(" ", " ", " ", " ", " ", " ", null, " ", " ",
                " ", null, null, new Coordinates(1.0, null, null, null), " ", " ", " ");

            Incident sim = service.simulateIncident(blank);

            assertThat(sim.sourceOrderId()).startsWith("ord-sim-");
            assertThat(sim.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
            assertThat(sim.coordinates().lat()).isEqualTo(51.0379);
        }

        @Test
        void simulatingWithEveryFieldUsesThem() {
            SimulateIncidentRequest full = new SimulateIncidentRequest(" inc-s ", " ord-s ", " v-s ", " Name ",
                " 555 ", " Home ", new EmergencyContact("C", "1", "R"), "MEDICAL_EMERGENCY", "PRIORITY_3_LOW",
                "SUSPECT_FLED_SCENE", List.of(), List.of(), new Coordinates(1.0, 2.0, null, null), " Addr ",
                " notes ", "NEW_REPORT");

            Incident sim = service.simulateIncident(full);

            assertThat(sim.incidentId()).isEqualTo("inc-s");
            assertThat(sim.victimName()).isEqualTo("Name");
            assertThat(sim.fullAddress()).isEqualTo("Addr");
            assertThat(sim.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_3_LOW);
            assertThat(sim.coordinates().lat()).isEqualTo(1.0);
            assertThat(sim.tacticalFlags()).isEmpty();
        }

        @Test
        void presenceCanBeRegisteredDirectly() {
            assertThat(service.registerResponderPresence(new ResponderPresenceEvent("e", "t", null, "r1", null,
                "AVAILABLE", LAT, LNG)).state()).isEqualTo(ResponderState.AVAILABLE);
        }

        // -------------------------------------------------------------- caller location

        CallerLocationUpdatedEvent ping(String userId, String orderId, Double lat, Double lng, Instant at) {
            return new CallerLocationUpdatedEvent("l-" + System.nanoTime(), "callers.location-updated", Instant.now(),
                userId, orderId, new CallerCoordinates(lat, lng, 5.0, null, null, at));
        }

        @Test
        void pingsWithoutUsableCoordinatesOrAnOpenIncidentAreIgnored() {
            newReport("inc-1", "v1");

            assertThat(service.handleCallerLocationUpdated(null)).isEmpty();
            assertThat(service.handleCallerLocationUpdated(new CallerLocationUpdatedEvent("e", "t", null, "v1", null,
                null))).isEmpty();
            assertThat(service.handleCallerLocationUpdated(ping("v1", null, null, LNG, null))).isEmpty();
            assertThat(service.handleCallerLocationUpdated(ping("v1", null, LAT, null, null))).isEmpty();
            assertThat(service.handleCallerLocationUpdated(ping("stranger", null, LAT, LNG, null))).isEmpty();
            assertThat(service.handleCallerLocationUpdated(ping("stranger", " ", LAT, LNG, null))).isEmpty();
            assertThat(service.handleCallerLocationUpdated(ping("stranger", "other-order", LAT, LNG, null))).isEmpty();
        }

        @Test
        void aPingIsMatchedByOrderWhenTheCallerIsUnknown() {
            newReport("inc-1", "v1");
            status("inc-1", null, "RESOLVED", null, null, null);
            newReport("inc-2", "v2");

            Optional<Incident> moved = service.handleCallerLocationUpdated(ping(null, "ord-v2", LAT + 0.02, LNG, null));

            assertThat(moved).map(Incident::incidentId).contains("inc-2");
        }

        @Test
        void tinyMovementsReplaceTheLastBreadcrumbAndTheTrailIsCapped() {
            newReport("inc-1", "v1");

            Incident nudged = service.handleCallerLocationUpdated(ping("v1", null, LAT + 0.00001, LNG, Instant.now()))
                .orElseThrow();
            assertThat(nudged.locationHistory()).hasSize(1);

            Incident last = nudged;
            for (int i = 1; i <= 55; i++) {
                last = service.handleCallerLocationUpdated(ping("v1", null, LAT + i * 0.001, LNG, null)).orElseThrow();
            }
            assertThat(last.locationHistory()).hasSize(50);
        }

        @Test
        void aCallerWhoMovedFarIsResentToTheAssignedUnit() throws Exception {
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");

            service.handleCallerLocationUpdated(ping("v1", null, LAT + 0.01, LNG, null));
            Field f = CommandCenterService.class.getDeclaredField("respondersById");
            f.setAccessible(true);
            ((Map<?, ?>) f.get(service)).remove("r1");
            service.handleCallerLocationUpdated(ping("v1", null, LAT + 0.02, LNG, null));

            verify(publisher, org.mockito.Mockito.times(3)).publishDispatchAssigned(any());
        }

        @Test
        void anIncidentWithoutCoordinatesTakesTheFirstPing() {
            heartbeat("r1", LAT, LNG);
            service.handleDecodedIncident(new IncidentDecodedEvent("e", "t", null, "inc-1", null, null, "ord-1", "v1",
                null, null, null, null, "MEDICAL_EMERGENCY", "PRIORITY_2_URGENT", "UNKNOWN", null, null,
                null, "1 Main", null, "NEW_REPORT", null));

            Incident located = service.handleCallerLocationUpdated(ping("v1", null, LAT, LNG, null)).orElseThrow();

            assertThat(located.coordinates().lat()).isEqualTo(LAT);
            verify(publisher, org.mockito.Mockito.times(2)).publishDispatchAssigned(any());
        }

        // -------------------------------------------------------------- presence sweep

        @Test
        void theSweepReleasesUnitsHoldingNothing() throws Exception {
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");
            status("inc-1", "r1", "RESOLVED", null, null, null);
            Instant now = Instant.now();
            putUnit(new ResponderUnit("r-closed", "C", ResponderState.BUSY, LAT, LNG, "inc-1", now, now, null, null));
            putUnit(new ResponderUnit("r-gone", "G", ResponderState.RESERVED, LAT, LNG, "missing", now, now, null, null));
            putUnit(new ResponderUnit("r-none", "N", ResponderState.RESERVED, LAT, LNG, null, now, now, null, null));
            newReport("inc-2", "v2");
            putUnit(new ResponderUnit("r-other", "O", ResponderState.RESERVED, LAT, LNG, "inc-2", now, now, null, null));

            service.sweepResponderPresence();

            assertThat(unit("r-closed").state()).isEqualTo(ResponderState.AVAILABLE);
            assertThat(unit("r-none").state()).isEqualTo(ResponderState.AVAILABLE);
            assertThat(withdrawals()).extracting(DispatchWithdrawnEvent::orderId).contains("ord-v1", "ord-v2").containsNull();
        }

        @Test
        void theSweepReturnsUnitsWhoseWindowPassedAndLeavesOthers() throws Exception {
            Instant now = Instant.now();
            putUnit(new ResponderUnit("r-due", "D", ResponderState.UNAVAILABLE, LAT, LNG, null, now, now, "x",
                now.minusSeconds(1)));
            putUnit(new ResponderUnit("r-wait", "W", ResponderState.UNAVAILABLE, LAT, LNG, null, now, now, "x",
                now.plusSeconds(600)));
            putUnit(new ResponderUnit("r-open", "O", ResponderState.UNAVAILABLE, LAT, LNG, null, now, now, "x", null));
            putUnit(new ResponderUnit("r-free", "F", ResponderState.AVAILABLE, LAT, LNG, null, now, now, null, null));

            service.sweepResponderPresence();

            assertThat(unit("r-due").state()).isEqualTo(ResponderState.AVAILABLE);
            assertThat(unit("r-wait").state()).isEqualTo(ResponderState.UNAVAILABLE);
            assertThat(unit("r-open").state()).isEqualTo(ResponderState.UNAVAILABLE);
            assertThat(unit("r-free").state()).isEqualTo(ResponderState.AVAILABLE);
        }
    }

    @Nested
    class InMemory extends Scenarios {
        @Override
        CommandCenterService create(DispatchEventPublisher publisher, RealtimeEventBroadcaster broadcaster) {
            return new CommandCenterService(publisher, new HaversineNearestResponderStrategy(), broadcaster);
        }

        @Test
        void unknownIncidentsAreNotFound() {
            assertThatThrownBy(() -> service.getIncidentById("nope")).isInstanceOf(NoSuchElementException.class);
        }

        @Test
        void theShortConstructorsFallBackToDefaults() {
            assertThat(new CommandCenterService(publisher).getIncidents(null, null, null)).isEmpty();
            assertThat(new CommandCenterService(publisher, new HaversineNearestResponderStrategy()).getResponders())
                .isEmpty();
            CommandCenterService noBroadcaster =
                new CommandCenterService(publisher, new HaversineNearestResponderStrategy(), null);
            assertThat(noBroadcaster.simulateIncident(null)).isNotNull();
        }
    }

    @Nested
    class Persisted extends Scenarios {

        IncidentRepository incidents;
        ResponderRepository responders;
        DispatchAssignmentRepository assignments;

        @Override
        CommandCenterService create(DispatchEventPublisher publisher, RealtimeEventBroadcaster broadcaster) {
            incidents = mock(IncidentRepository.class);
            responders = mock(ResponderRepository.class);
            assignments = mock(DispatchAssignmentRepository.class);
            when(incidents.findAll()).thenReturn(List.of());
            when(incidents.findById(any())).thenReturn(Optional.empty());
            when(responders.findAll()).thenReturn(List.of());
            when(assignments.findAll()).thenReturn(List.of());
            return new CommandCenterService(publisher, new HaversineNearestResponderStrategy(), broadcaster,
                incidents, responders, assignments);
        }

        @Test
        void everyChangeIsSaved() {
            heartbeat("r1", LAT, LNG);
            newReport("inc-1", "v1");
            status("inc-1", "r1", "ACCEPTED", null, null, null);

            verify(incidents, atLeastOnce()).save(any());
            verify(responders, atLeastOnce()).save(any());
            verify(assignments, atLeastOnce()).save(any());
        }

        @Test
        void incidentsMissingFromMemoryAreLoadedFromTheDatabase() {
            Incident stored = new Incident("inc-db", "ord", "v", null, null, null, null,
                IncidentCategory.MEDICAL_EMERGENCY, PriorityLevel.PRIORITY_2_URGENT, SuspectStatus.UNKNOWN, List.of(),
                List.of(), null, null, List.of(), IncidentStatus.NEW_REPORT, IncidentState.TRIAGED, false, null,
                Set.of(), Instant.now(), Instant.now(), null, null, null, null, null);
            when(incidents.findById("inc-db")).thenReturn(Optional.of(stored));

            assertThat(service.getIncidentById("inc-db")).isSameAs(stored);
            assertThat(service.getIncidentById("inc-db")).isSameAs(stored);
            verify(incidents, org.mockito.Mockito.times(1)).findById("inc-db");
            assertThatThrownBy(() -> service.getIncidentById("nope")).isInstanceOf(NoSuchElementException.class);
        }

        @Test
        void onStartupOnlyOffDutyUnitsAndPastAssignmentsAreRestored() {
            Instant now = Instant.now();
            when(responders.findAll()).thenReturn(List.of(
                new ResponderUnit("r-off", "O", ResponderState.OFF_DUTY, LAT, LNG, null, now),
                new ResponderUnit("r-avail", "A", ResponderState.AVAILABLE, LAT, LNG, null, now)));
            DispatchAssignment past = new DispatchAssignment("a", "inc", "ord", "r-off",
                PriorityLevel.PRIORITY_3_LOW, IncidentCategory.MEDICAL_EMERGENCY, "RESOLVED", null, null, now, now);
            when(assignments.findAll()).thenReturn(List.of(past));

            CommandCenterService restored = new CommandCenterService(publisher, new HaversineNearestResponderStrategy(),
                broadcaster, incidents, responders, assignments);

            assertThat(restored.getResponders()).extracting(ResponderUnit::responderId).containsExactly("r-off");
            assertThat(restored.getAssignments()).containsExactly(past);
        }
    }
}
