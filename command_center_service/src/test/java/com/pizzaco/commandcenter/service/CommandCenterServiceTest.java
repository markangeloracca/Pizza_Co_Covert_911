package com.pizzaco.commandcenter.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.pizzaco.commandcenter.messaging.CommandCenterKafkaProducer;
import com.pizzaco.commandcenter.messaging.RealtimeEventBroadcaster;
import com.pizzaco.commandcenter.messaging.SocketIoRealtimeBroadcaster;
import com.pizzaco.commandcenter.model.DomainModels.DispatchAssignment;
import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.IncidentLocationUpdatedPayload;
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
import com.pizzaco.commandcenter.model.KafkaEvents.EmergencyContact;
import com.pizzaco.commandcenter.model.KafkaEvents.IncidentDecodedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.ResponderPresenceEvent;
import com.pizzaco.commandcenter.model.PriorityLevel;
import com.pizzaco.commandcenter.model.ResponderState;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class CommandCenterServiceTest {

    private CommandCenterKafkaProducer kafkaProducer;
    private RealtimeEventBroadcaster realtimeBroadcaster;
    private CommandCenterService commandCenterService;

    @BeforeEach
    void setUp() {
        kafkaProducer = mock(CommandCenterKafkaProducer.class);
        realtimeBroadcaster = mock(RealtimeEventBroadcaster.class);
        commandCenterService = new CommandCenterService(
            kafkaProducer,
            new HaversineNearestResponderStrategy(),
            realtimeBroadcaster
        );
    }

    @Test
    void selectsNearestAvailableResponderUsingHaversineDistanceAndPublishesDispatch() {
        // Responder 1 is far away (~10km away)
        commandCenterService.handleResponderPresence(new ResponderPresenceEvent(
            "pres-1", "RESPONDER_PRESENCE_UPDATED", Instant.now(),
            "responder-far", "UNIT-101", "AVAILABLE", 51.1400, -114.0800
        ));
        // Responder 2 is very close (~0.3km away from incident at 51.0534, -114.0841)
        commandCenterService.handleResponderPresence(new ResponderPresenceEvent(
            "pres-2", "RESPONDER_PRESENCE_UPDATED", Instant.now(),
            "responder-near", "UNIT-102", "AVAILABLE", 51.0520, -114.0830
        ));

        Incident incident = commandCenterService.handleDecodedIncident(sampleDecodedEvent(
            "inc-100", "ord-100", "customer1",
            "VIOLENT_ASSAULT", "PRIORITY_1_CRITICAL_IMMEDIATE", "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
            List.of("SILENT_APPROACH_NO_SIRENS"), List.of(), "NEW_REPORT"
        ));

        assertThat(incident.state()).isEqualTo(IncidentState.DISPATCHED);
        assertThat(incident.assignedResponderId()).isEqualTo("responder-near");

        ResponderUnit nearUnit = commandCenterService.getResponders().stream()
            .filter(r -> r.responderId().equals("responder-near"))
            .findFirst().orElseThrow();
        assertThat(nearUnit.state()).isEqualTo(ResponderState.RESERVED);
        assertThat(nearUnit.assignedIncidentId()).isEqualTo("inc-100");

        ArgumentCaptor<DispatchAssignedEvent> captor = ArgumentCaptor.forClass(DispatchAssignedEvent.class);
        verify(kafkaProducer, times(1)).publishDispatchAssigned(captor.capture());
        assertThat(captor.getValue().responderId()).isEqualTo("responder-near");

        verify(realtimeBroadcaster, times(1)).broadcastIncidentCreated(incident);
        verify(realtimeBroadcaster, times(1)).broadcastDispatchAssigned(org.mockito.ArgumentMatchers.any(DispatchAssignment.class));
        verify(realtimeBroadcaster, atLeastOnce()).broadcastResponderUpdated(org.mockito.ArgumentMatchers.any(ResponderUnit.class));
    }

    @Test
    void queuesIncidentInAwaitingResponderAndAutoDispatchesWhenResponderComesOnDuty() {
        Incident waiting = commandCenterService.handleDecodedIncident(sampleDecodedEvent(
            "inc-200", "ord-200", "customer2",
            "DOMESTIC_DISTURBANCE", "PRIORITY_2_URGENT", "SUSPECT_ON_SCENE_UNARMED",
            List.of("CHILDREN_PRESENT_IN_RESIDENCE"), List.of(), "NEW_REPORT"
        ));

        assertThat(waiting.state()).isEqualTo(IncidentState.AWAITING_RESPONDER);
        assertThat(waiting.assignedResponderId()).isNull();

        // Responder comes on duty -> waiting incident is automatically matched and dispatched
        commandCenterService.handleResponderPresence(new ResponderPresenceEvent(
            "pres-3", "RESPONDER_PRESENCE_UPDATED", Instant.now(),
            "responder1", "UNIT-101", "AVAILABLE", 51.0500, -114.0800
        ));

        Incident updated = commandCenterService.getIncidentById("inc-200");
        assertThat(updated.state()).isEqualTo(IncidentState.DISPATCHED);
        assertThat(updated.assignedResponderId()).isEqualTo("responder1");
        verify(kafkaProducer, times(1)).publishDispatchAssigned(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void mergesFollowUpOrderAndEscalatesCoercedDuressCancellationForSameVictim() {
        commandCenterService.handleResponderPresence(new ResponderPresenceEvent(
            "pres-1", "RESPONDER_PRESENCE_UPDATED", Instant.now(),
            "responder1", "UNIT-101", "AVAILABLE", 51.0510, -114.0810
        ));

        // Initial report: PRIORITY_3_LOW
        Incident initial = commandCenterService.handleDecodedIncident(sampleDecodedEvent(
            "inc-300", "ord-300", "customer3",
            "MEDICAL_EMERGENCY", "PRIORITY_3_LOW", "SUSPECT_FLED_SCENE",
            List.of("STAGE_EMS_NEARBY"), List.of(), "NEW_REPORT"
        ));
        assertThat(initial.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_3_LOW);

        // Coerced cancellation (duress code 9999) for the same victimId
        Incident escalated = commandCenterService.handleDecodedIncident(sampleDecodedEvent(
            "inc-301", "ord-300", "customer3",
            "MEDICAL_EMERGENCY", "PRIORITY_1_CRITICAL_IMMEDIATE", "SUSPECT_FLED_SCENE",
            List.of("SILENT_APPROACH_NO_SIRENS"), List.of(), "COERCION_DURESS_ESCALATION"
        ));

        // Same incident ID is kept open, escalated to PRIORITY_1_CRITICAL_IMMEDIATE, and flags merged
        assertThat(escalated.incidentId()).isEqualTo("inc-300");
        assertThat(escalated.state()).isEqualTo(IncidentState.DISPATCHED);
        assertThat(escalated.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
        assertThat(escalated.tacticalFlags()).contains(
            "STAGE_EMS_NEARBY", "SILENT_APPROACH_NO_SIRENS", "COERCION_DURESS_ALERT"
        );
        assertThat(commandCenterService.getIncidents(null, null, null)).hasSize(1);
        // dispatches.assigned republished to update the assigned responder
        verify(kafkaProducer, times(2)).publishDispatchAssigned(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void reassignsNextNearestResponderOnDeclineAndCompletesLifecycleToResolved() {
        commandCenterService.handleResponderPresence(new ResponderPresenceEvent(
            "p1", "RESPONDER_PRESENCE_UPDATED", Instant.now(),
            "responder1", "UNIT-101", "AVAILABLE", 51.0530, -114.0840
        ));
        commandCenterService.handleResponderPresence(new ResponderPresenceEvent(
            "p2", "RESPONDER_PRESENCE_UPDATED", Instant.now(),
            "responder2", "EMS-202", "AVAILABLE", 51.0600, -114.0900
        ));

        Incident dispatched = commandCenterService.handleDecodedIncident(sampleDecodedEvent(
            "inc-400", "ord-400", "customer4",
            "UNLAWFUL_CONFINEMENT_OR_STALKING", "PRIORITY_1_CRITICAL_IMMEDIATE", "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
            List.of("SILENT_APPROACH_NO_SIRENS"), List.of("UNKNOWN_DIP"), "NEW_REPORT"
        ));
        assertThat(dispatched.needsOperatorReview()).isTrue();
        assertThat(dispatched.assignedResponderId()).isEqualTo("responder1");

        // Responder 1 declines -> automatically reassigned to responder2
        Incident reassigned = commandCenterService.handleDispatchStatusChanged(new DispatchStatusChangedEvent(
            "st-1", "DISPATCH_STATUS_CHANGED", Instant.now(),
            "inc-400", "ord-400", "responder1", "DECLINED", "BUSY", 51.0530, -114.0840
        ));
        assertThat(reassigned.assignedResponderId()).isEqualTo("responder2");
        assertThat(reassigned.declinedResponderIds()).contains("responder1");

        // Responder 2 accepts -> EN_ROUTE -> ON_SCENE -> RESOLVED
        Incident accepted = commandCenterService.handleDispatchStatusChanged(new DispatchStatusChangedEvent(
            "st-2", "DISPATCH_STATUS_CHANGED", Instant.now(),
            "inc-400", "ord-400", "responder2", "ACCEPTED", null, 51.0600, -114.0900
        ));
        assertThat(accepted.state()).isEqualTo(IncidentState.ACCEPTED);

        Incident enRoute = commandCenterService.handleDispatchStatusChanged(new DispatchStatusChangedEvent(
            "st-3", "DISPATCH_STATUS_CHANGED", Instant.now(),
            "inc-400", "ord-400", "responder2", "EN_ROUTE", null, 51.0580, -114.0880
        ));
        assertThat(enRoute.state()).isEqualTo(IncidentState.EN_ROUTE);

        Incident onScene = commandCenterService.handleDispatchStatusChanged(new DispatchStatusChangedEvent(
            "st-4", "DISPATCH_STATUS_CHANGED", Instant.now(),
            "inc-400", "ord-400", "responder2", "ON_SCENE", null, 51.0534, -114.0841
        ));
        assertThat(onScene.state()).isEqualTo(IncidentState.ON_SCENE);

        Incident resolved = commandCenterService.handleDispatchStatusChanged(new DispatchStatusChangedEvent(
            "st-5", "DISPATCH_STATUS_CHANGED", Instant.now(),
            "inc-400", "ord-400", "responder2", "RESOLVED", null, 51.0534, -114.0841
        ));
        assertThat(resolved.state()).isEqualTo(IncidentState.RESOLVED);

        ResponderUnit responder2 = commandCenterService.getResponders().stream()
            .filter(r -> r.responderId().equals("responder2"))
            .findFirst().orElseThrow();
        assertThat(responder2.state()).isEqualTo(ResponderState.AVAILABLE);

        // Verify Socket.IO real-time updates were emitted for each responder status transition
        verify(realtimeBroadcaster, times(1)).broadcastIncidentCreated(dispatched);
        verify(realtimeBroadcaster, times(1)).broadcastIncidentUpdated(reassigned);
        verify(realtimeBroadcaster, times(1)).broadcastIncidentUpdated(accepted);
        verify(realtimeBroadcaster, times(1)).broadcastIncidentUpdated(enRoute);
        verify(realtimeBroadcaster, times(1)).broadcastIncidentUpdated(onScene);
        verify(realtimeBroadcaster, times(1)).broadcastIncidentUpdated(resolved);
    }

    @Test
    void socketIoBroadcasterHandshakeAndRealtimeEventDeliveryWorksEndToEnd() {
        ObjectMapper mapper = new ObjectMapper().registerModule(new JavaTimeModule());
        SocketIoRealtimeBroadcaster broadcaster = new SocketIoRealtimeBroadcaster(mapper);

        // 1. Engine.IO Open Handshake (GET /socket.io/?EIO=4&transport=polling)
        var openResult = broadcaster.handlePollingGet(null);
        @SuppressWarnings("unchecked")
        var openResponse = (org.springframework.http.ResponseEntity<String>) openResult.getResult();
        assertThat(openResponse).isNotNull();
        assertThat(openResponse.getBody()).startsWith("0{\"sid\":\"");

        String body = openResponse.getBody();
        String sid = body.substring(body.indexOf("\"sid\":\"") + 7, body.indexOf("\",\"upgrades\""));

        // 2. Socket.IO Namespace Connect (POST /socket.io/?EIO=4&transport=polling&sid=...)
        var postResp = broadcaster.handlePollingPost(sid, "40{\"token\":\"demo\"}");
        assertThat(postResp.getBody()).isEqualTo("ok");

        // 3. Poll receives 40{"sid":"..."} connect acknowledgment
        var connectAckResult = broadcaster.handlePollingGet(sid);
        @SuppressWarnings("unchecked")
        var connectAckResp = (org.springframework.http.ResponseEntity<String>) connectAckResult.getResult();
        assertThat(connectAckResp.getBody()).startsWith("40{\"sid\":\"" + sid + "\"}");

        // 4. Open a waiting long-poll and broadcast a decoded incident in real time
        var waitingPoll = broadcaster.handlePollingGet(sid);
        assertThat(waitingPoll.hasResult()).isFalse();

        Incident sampleIncident = commandCenterService.handleDecodedIncident(sampleDecodedEvent(
            "inc-500", "ord-500", "customer5",
            "MEDICAL_EMERGENCY", "PRIORITY_1_CRITICAL_IMMEDIATE", "SUSPECT_FLED_SCENE",
            List.of("PARAMEDIC_CODE_BLUE"), List.of(), "NEW_REPORT"
        ));
        broadcaster.broadcastIncidentCreated(sampleIncident);

        assertThat(waitingPoll.hasResult()).isTrue();
        @SuppressWarnings("unchecked")
        var eventResp = (org.springframework.http.ResponseEntity<String>) waitingPoll.getResult();
        assertThat(eventResp.getBody()).startsWith("42[\"incident:created\",");
        assertThat(eventResp.getBody()).contains("\"incidentId\":\"inc-500\"");
    }

    @Test
    void updatesOpenIncidentLocationAndBreadcrumbHistoryWhileActiveAndIgnoresWhenResolved() {
        commandCenterService.handleResponderPresence(new ResponderPresenceEvent(
            "p-loc-1", "RESPONDER_PRESENCE_UPDATED", Instant.now(),
            "responder-loc", "UNIT-301", "AVAILABLE", 51.0500, -114.0800
        ));

        Incident created = commandCenterService.handleDecodedIncident(sampleDecodedEvent(
            "inc-600", "ord-600", "customer1",
            "UNLAWFUL_CONFINEMENT_OR_STALKING", "PRIORITY_1_CRITICAL_IMMEDIATE",
            "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
            List.of("SILENT_APPROACH_NO_SIRENS"), List.of(), "NEW_REPORT"
        ));
        assertThat(created.locationHistory()).hasSize(1);
        assertThat(created.state()).isEqualTo(IncidentState.DISPATCHED);

        // Caller moves ~250 meters north-east while incident is active
        Instant fixTime = Instant.now();
        var updatedOpt = commandCenterService.handleCallerLocationUpdated(new CallerLocationUpdatedEvent(
            "loc-evt-1",
            "callers.location-updated",
            fixTime,
            "customer1",
            "ord-600",
            new CallerCoordinates(51.0556, -114.0815, 4.2, 45.0, 1.5, fixTime)
        ));

        assertThat(updatedOpt).isPresent();
        Incident updated = updatedOpt.get();
        assertThat(updated.coordinates().lat()).isEqualTo(51.0556);
        assertThat(updated.coordinates().lng()).isEqualTo(-114.0815);
        assertThat(updated.locationHistory()).hasSize(2);

        // Because movement >= 50m and a responder is assigned, dispatches.assigned is republished
        verify(kafkaProducer, times(2)).publishDispatchAssigned(org.mockito.ArgumentMatchers.any());
        verify(realtimeBroadcaster, times(1)).broadcastIncidentLocationUpdated(
            org.mockito.ArgumentMatchers.any(IncidentLocationUpdatedPayload.class)
        );

        // Resolve the incident
        commandCenterService.handleDispatchStatusChanged(new DispatchStatusChangedEvent(
            "st-resolve-600", "DISPATCH_STATUS_CHANGED", Instant.now(),
            "inc-600", "ord-600", "responder-loc", "RESOLVED", null, 51.0556, -114.0815
        ));

        // Any subsequent location update for the resolved incident is ignored
        var afterResolvedOpt = commandCenterService.handleCallerLocationUpdated(new CallerLocationUpdatedEvent(
            "loc-evt-2",
            "callers.location-updated",
            Instant.now(),
            "customer1",
            "ord-600",
            new CallerCoordinates(51.0600, -114.0700, 5.0, null, null, Instant.now())
        ));
        assertThat(afterResolvedOpt).isEmpty();
        assertThat(commandCenterService.getIncidentById("inc-600").coordinates().lat()).isEqualTo(51.0556);
    }

    @Test
    void recordsCancellationAuditTrailAndSupportsAfterActionNotesOnResolvedIncidents() {
        commandCenterService.handleResponderPresence(new ResponderPresenceEvent(
            "p-arch-1", "RESPONDER_PRESENCE_UPDATED", Instant.now(),
            "responder-arch", "UNIT-401", "AVAILABLE", 51.0510, -114.0820
        ));

        Incident created = commandCenterService.handleDecodedIncident(sampleDecodedEvent(
            "inc-700", "ord-700", "customer7",
            "DOMESTIC_DISTURBANCE", "PRIORITY_2_URGENT", "SUSPECT_ON_SCENE_UNARMED",
            List.of("CHILDREN_PRESENT_IN_RESIDENCE"), List.of(), "NEW_REPORT"
        ));
        assertThat(created.state()).isEqualTo(IncidentState.DISPATCHED);

        // Verified caller cancellation (safe PIN) closes incident to RESOLVED and logs CANCELLED assignment
        Incident cancelled = commandCenterService.handleDecodedIncident(sampleDecodedEvent(
            "inc-701", "ord-700", "customer7",
            "DOMESTIC_DISTURBANCE", "PRIORITY_2_URGENT", "SUSPECT_ON_SCENE_UNARMED",
            List.of(), List.of(), "CANCELLATION_REQUESTED"
        ));

        assertThat(cancelled.incidentId()).isEqualTo("inc-700");
        assertThat(cancelled.state()).isEqualTo(IncidentState.RESOLVED);
        assertThat(cancelled.latestReportStatus()).isEqualTo(IncidentStatus.CANCELLATION_REQUESTED);
        assertThat(cancelled.resolvedAt()).isNotNull();
        assertThat(cancelled.covertNotesHistory())
            .anyMatch(note -> note.contains("cancelled by caller with verified safe PIN"));
        assertThat(commandCenterService.getAssignments())
            .anyMatch(a -> "inc-700".equals(a.incidentId()) && "CANCELLED".equals(a.status()));

        // Appending a post-incident after-action operator note preserves RESOLVED state
        Incident afterNote = commandCenterService.triageOverride(
            "inc-700",
            new TriageOverrideRequest(null, null, null, true, "After-action review completed by supervisor")
        );
        assertThat(afterNote.state()).isEqualTo(IncidentState.RESOLVED);
        assertThat(afterNote.covertNotesHistory())
            .contains("[OPERATOR] After-action review completed by supervisor");
    }

    @Test
    void simulatesCovertDistressOrderDispatchesToResponderAndResolvesNeedsReviewStuckStates() {
        // 1. Register an AVAILABLE responder
        commandCenterService.registerResponderPresence(new ResponderPresenceEvent(
            "p-sim-1", "RESPONDER_PRESENCE_UPDATED", Instant.now(),
            "responder-sim", "CPS-105", "AVAILABLE", 51.0400, -114.0810
        ));

        // 2. Simulate an incoming covert distress order with an unrecognized menu item (flags NEEDS_REVIEW)
        Incident simulated = commandCenterService.simulateIncident(new SimulateIncidentRequest(
            "inc-sim-800",
            "ord-sim-800",
            "sim-caller-800",
            "Jordan Vance",
            "+14035550177",
            "820 17 Ave SW, Calgary, AB",
            new EmergencyContact("Sam Vance", "+14035550188", "Partner"),
            "UNCLASSIFIED_SILENT_ALARM",
            "PRIORITY_1_CRITICAL_IMMEDIATE",
            "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
            List.of("SILENT_APPROACH_NO_SIRENS"),
            List.of("SPECIAL_GARLIC_KNOTS"),
            new Coordinates(51.0379, -114.0805, 5.2, Instant.now()),
            "820 17 Ave SW, Suite 202, Calgary, AB",
            "Covert order decoded: LARGE UNKNOWN_ITEM + SPECIAL_GARLIC_KNOTS.",
            "NEW_REPORT"
        ));

        assertThat(simulated.incidentId()).isEqualTo("inc-sim-800");
        assertThat(simulated.assignedResponderId()).isEqualTo("responder-sim");
        assertThat(simulated.state()).isEqualTo(IncidentState.DISPATCHED);
        assertThat(simulated.needsOperatorReview()).isTrue();

        // Responder declines -> incident becomes unassigned & responder-sim is in declinedResponderIds
        Incident declined = commandCenterService.handleDispatchStatusChanged(new DispatchStatusChangedEvent(
            "st-sim-dec", "DISPATCH_STATUS_CHANGED", Instant.now(),
            "inc-sim-800", "ord-sim-800", "responder-sim", "DECLINED", "TEMPORARY_HOLD", 51.0400, -114.0810
        ));
        assertThat(declined.state()).isEqualTo(IncidentState.NEEDS_REVIEW);
        assertThat(declined.assignedResponderId()).isNull();
        assertThat(declined.declinedResponderIds()).contains("responder-sim");

        // Operator applies smart fix: reclassifies category, clears NEEDS_REVIEW, and resets declined responders
        Incident fixed = commandCenterService.triageOverride(
            "inc-sim-800",
            new TriageOverrideRequest(
                "UNLAWFUL_CONFINEMENT_OR_STALKING",
                "PRIORITY_1_CRITICAL_IMMEDIATE",
                "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
                true,
                "Reclassified silent alarm and reset declined units",
                true
            )
        );
        assertThat(fixed.needsOperatorReview()).isFalse();
        assertThat(fixed.unrecognized()).isEmpty();
        assertThat(fixed.declinedResponderIds()).isEmpty();
        assertThat(fixed.assignedResponderId()).isEqualTo("responder-sim");
        assertThat(fixed.state()).isEqualTo(IncidentState.DISPATCHED);

        // Responder accepts and resolves the simulated incident
        Incident accepted = commandCenterService.handleDispatchStatusChanged(new DispatchStatusChangedEvent(
            "st-sim-acc", "DISPATCH_STATUS_CHANGED", Instant.now(),
            "inc-sim-800", "ord-sim-800", "responder-sim", "ACCEPTED", null, 51.0400, -114.0810
        ));
        assertThat(accepted.state()).isEqualTo(IncidentState.ACCEPTED);

        Incident resolved = commandCenterService.handleDispatchStatusChanged(new DispatchStatusChangedEvent(
            "st-sim-res", "DISPATCH_STATUS_CHANGED", Instant.now(),
            "inc-sim-800", "ord-sim-800", "responder-sim", "RESOLVED", null, 51.0379, -114.0805
        ));
        assertThat(resolved.state()).isEqualTo(IncidentState.RESOLVED);
    }

    private IncidentDecodedEvent sampleDecodedEvent(
        String incidentId,
        String orderId,
        String victimId,
        String category,
        String priority,
        String suspectStatus,
        List<String> tacticalFlags,
        List<String> unrecognized,
        String incidentStatus
    ) {
        return new IncidentDecodedEvent(
            "evt-" + incidentId,
            "INCIDENT_DECODED",
            Instant.now(),
            incidentId,
            "src-" + incidentId,
            "ORDER_PLACED",
            orderId,
            victimId,
            "+14035550101",
            "Alice Mercer",
            "101 Maple Ave NW, Calgary, AB",
            new EmergencyContact("Evelyn Mercer", "+14035550191", "Sister"),
            category,
            priority,
            suspectStatus,
            tacticalFlags,
            unrecognized,
            new Coordinates(51.05342, -114.08419, 4.5, Instant.now()),
            "101 Maple Ave NW, Apt 304 (Buzz 304)",
            "Leave at door, please do not knock loudly.",
            incidentStatus,
            Instant.now()
        );
    }
}
