package com.pizzaco.responder.service;

import com.pizzaco.responder.model.ArchiveModels.ActivityLogEntry;
import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentSummary;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftSummary;
import com.pizzaco.responder.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.responder.repository.ResponderActivityLogRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Records every responder action (duty changes, dispatch lifecycle events) to responder_activity_log,
 * and compiles the full trail into responder_incident_archive the moment a dispatch reaches RESOLVED.
 * The repository may be absent (plain construction in tests); every method is then a no-op, matching
 * how {@link ResponderDispatchService} treats its own optional repository.
 */
@Component
public class ResponderActivityLogger {

    public static final String EVENT_PRESENCE_UPDATE = "PRESENCE_UPDATE";
    public static final String EVENT_LOGIN = "LOGIN";
    public static final String EVENT_LOGOUT = "LOGOUT";

    private final ResponderActivityLogRepository repository;

    public ResponderActivityLogger() {
        this(null);
    }

    @Autowired
    public ResponderActivityLogger(ResponderActivityLogRepository repository) {
        this.repository = repository;
    }

    public void logPresenceUpdate(String responderId, String dutyStatus, Double lat, Double lng, Instant occurredAt) {
        record(responderId, null, EVENT_PRESENCE_UPDATE, dutyStatus, null, lat, lng, occurredAt);
    }

    public void logLogin(String responderId, Instant occurredAt) {
        record(responderId, null, EVENT_LOGIN, null, null, null, null, occurredAt);
    }

    public void logLogout(String responderId, Instant occurredAt) {
        record(responderId, null, EVENT_LOGOUT, null, null, null, null, occurredAt);
    }

    /**
     * Compiles this responder's current shift (their last LOGIN not yet followed by an archived
     * shift, through this logout) into one action report in responder_shift_archive.
     */
    public void archiveShift(String responderId, String responderName, String responderCallsign, Instant logoutAt) {
        if (repository == null) {
            return;
        }
        Instant loginAt = repository.findOpenShiftLoginAt(responderId).orElse(logoutAt);
        List<ActivityLogEntry> entries = repository.findLogEntriesBetween(responderId, loginAt, logoutAt);
        ArchivedShiftSummary summary = new ArchivedShiftSummary(
            UUID.randomUUID().toString(),
            responderId,
            responderName,
            responderCallsign,
            loginAt,
            logoutAt,
            Instant.now(),
            entries.size()
        );
        repository.insertShiftArchive(summary);
    }

    /** eventType is one of DispatchLifecycle's names (DISPATCHED, ACCEPTED, ...), or DISPATCH_UPDATED. */
    public void logDispatchEvent(
        String responderId,
        String incidentId,
        String eventType,
        String reason,
        Double lat,
        Double lng,
        Instant occurredAt
    ) {
        record(responderId, incidentId, eventType, null, reason, lat, lng, occurredAt);
    }

    /** Marks every log entry for this incident as archived and writes its investigation summary row. */
    public void archiveResolvedIncident(ResponderDispatchView dispatch) {
        if (repository == null) {
            return;
        }
        int entryCount = repository.countEntriesForIncident(dispatch.incidentId());
        ArchivedIncidentSummary summary = new ArchivedIncidentSummary(
            dispatch.incidentId(),
            dispatch.responderId(),
            dispatch.orderId(),
            dispatch.priorityLevel(),
            dispatch.incidentCategory(),
            dispatch.suspectStatus(),
            dispatch.subject(),
            dispatch.receivedAt(),
            dispatch.updatedAt(),
            Instant.now(),
            entryCount
        );
        repository.archiveIncident(summary);
    }

    private void record(
        String responderId,
        String incidentId,
        String eventType,
        String status,
        String reason,
        Double lat,
        Double lng,
        Instant occurredAt
    ) {
        if (repository == null) {
            return;
        }
        repository.insert(new ActivityLogEntry(
            UUID.randomUUID().toString(),
            responderId,
            incidentId,
            eventType,
            status,
            reason,
            lat,
            lng,
            occurredAt != null ? occurredAt : Instant.now()
        ));
    }
}
