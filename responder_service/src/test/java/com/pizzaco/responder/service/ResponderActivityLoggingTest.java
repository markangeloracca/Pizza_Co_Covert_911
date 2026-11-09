package com.pizzaco.responder.service;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pizzaco.responder.messaging.ResponderKafkaProducer;
import com.pizzaco.responder.model.ArchiveModels.ActivityLogEntry;
import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentSummary;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftSummary;
import com.pizzaco.responder.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusUpdateRequest;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceRequest;
import com.pizzaco.responder.repository.ResponderActivityLogRepository;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Verifies that responder activity is written to the log, and the archive on RESOLVED, at the right points. */
class ResponderActivityLoggingTest {

    private ResponderKafkaProducer publisher;
    private ResponderActivityLogRepository activityLogRepository;
    private ResponderDispatchService service;

    @BeforeEach
    void setUp() {
        publisher = mock(ResponderKafkaProducer.class);
        activityLogRepository = mock(ResponderActivityLogRepository.class);
        ResponderActivityLogger activityLogger = new ResponderActivityLogger(activityLogRepository);
        service = new ResponderDispatchService(publisher, publisher, ResponderDispatchNotifier.NONE, null, activityLogger);
    }

    @Test
    void presenceUpdatesAreLogged() {
        service.updatePresence("responder1", "UNIT-101", new ResponderPresenceRequest("AVAILABLE", 51.0, -114.0));

        verify(activityLogRepository).insert(argThat((ActivityLogEntry e) ->
            "PRESENCE_UPDATE".equals(e.eventType()) && "AVAILABLE".equals(e.status()) && "responder1".equals(e.responderId())
        ));
    }

    @Test
    void theFullLifecycleIsLoggedAndTheIncidentIsArchivedOnlyWhenResolved() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1"));
        service.acceptDispatch("responder1", "inc-1", null);
        service.updateDispatchStatus("responder1", "inc-1", new DispatchStatusUpdateRequest("EN_ROUTE", null, null));
        service.updateDispatchStatus("responder1", "inc-1", new DispatchStatusUpdateRequest("ON_SCENE", null, null));

        verify(activityLogRepository, never()).archiveIncident(any());

        service.updateDispatchStatus("responder1", "inc-1", new DispatchStatusUpdateRequest("RESOLVED", null, null));

        verify(activityLogRepository, times(5)).insert(any()); // DISPATCHED, ACCEPTED, EN_ROUTE, ON_SCENE, RESOLVED
        verify(activityLogRepository).archiveIncident(argThat((ArchivedIncidentSummary s) ->
            "inc-1".equals(s.incidentId()) && "responder1".equals(s.responderId())
        ));
    }

    @Test
    void decliningDoesNotArchiveTheIncident() {
        service.recordAssignedDispatch(assignment("inc-1", "responder1"));
        service.declineDispatch("responder1", "inc-1", null);

        verify(activityLogRepository, never()).archiveIncident(any());
    }

    @Test
    void loginAndLogoutAreLoggedAndLogoutArchivesTheShift() {
        when(activityLogRepository.findOpenShiftLoginAt("responder1")).thenReturn(Optional.empty());
        when(activityLogRepository.findLogEntriesBetween(eq("responder1"), any(), any())).thenReturn(List.of());

        service.recordLogin("responder1");
        verify(activityLogRepository).insert(argThat((ActivityLogEntry e) ->
            "LOGIN".equals(e.eventType()) && "responder1".equals(e.responderId()) && e.incidentId() == null
        ));

        service.recordLogout("responder1", "Alex Chen", "UNIT-101");

        verify(activityLogRepository).insert(argThat((ActivityLogEntry e) -> "LOGOUT".equals(e.eventType())));
        verify(activityLogRepository, never()).archiveIncident(any()); // no incident touched this shift
        verify(activityLogRepository).insertShiftArchive(argThat((ArchivedShiftSummary s) ->
            "responder1".equals(s.responderId())
                && "Alex Chen".equals(s.responderName())
                && "UNIT-101".equals(s.responderCallsign())
        ));
    }

    private static DispatchAssignedEvent assignment(String incidentId, String responderId) {
        return new DispatchAssignedEvent(
            "evt-" + incidentId, "dispatches.assigned", Instant.now(), incidentId, "order-1", responderId,
            "PRIORITY_1_CRITICAL_IMMEDIATE", "VIOLENT_ASSAULT", "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
            List.of(), Map.of("lat", 51.0, "lng", -114.0), Map.of("name", "Jane Doe")
        );
    }
}
