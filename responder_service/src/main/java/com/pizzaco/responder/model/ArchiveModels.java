package com.pizzaco.responder.model;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * The responder activity log (every duty change and dispatch lifecycle event) and the read-only
 * investigation archive compiled from it the moment a dispatch reaches RESOLVED.
 */
public final class ArchiveModels {

    private ArchiveModels() {}

    public record ActivityLogEntry(
        String logId,
        String responderId,
        String incidentId,
        String eventType,
        String status,
        String reason,
        Double lat,
        Double lng,
        Instant occurredAt
    ) {}

    public record ArchivedIncidentSummary(
        String incidentId,
        String responderId,
        String orderId,
        String priorityLevel,
        String incidentCategory,
        String suspectStatus,
        Map<String, Object> subject,
        Instant dispatchedAt,
        Instant resolvedAt,
        Instant archivedAt,
        int logEntryCount
    ) {}

    public record ArchivedIncidentDetail(
        ArchivedIncidentSummary summary,
        List<ActivityLogEntry> entries
    ) {}

    /** One responder shift: login to logout, with everything they did in between. */
    public record ArchivedShiftSummary(
        String shiftId,
        String responderId,
        String responderName,
        String responderCallsign,
        Instant loginAt,
        Instant logoutAt,
        Instant archivedAt,
        int logEntryCount
    ) {}

    public record ArchivedShiftDetail(
        ArchivedShiftSummary summary,
        List<ActivityLogEntry> entries
    ) {}
}
