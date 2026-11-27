package com.pizzaco.commandcenter.model;
import java.time.Instant;
import java.util.List;
public final class KafkaEvents {
    private KafkaEvents() {}
    public record IncidentDecodedEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String incidentId,
        String sourceEventId,
        String sourceEventType,
        String sourceOrderId,
        String victimId,
        String victimPhone,
        String victimName,
        String homeAddress,
        EmergencyContact emergencyContact,
        String incidentCategory,
        String priorityLevel,
        String suspectStatus,
        List<String> tacticalFlags,
        List<String> unrecognized,
        Coordinates coordinates,
        String fullAddress,
        String rawCovertNotes,
        String incidentStatus,
        Instant decodedAt
    ) {}
    public record EmergencyContact(
        String name,
        String phone,
        String relationship
    ) {}
    public record Coordinates(
        Double lat,
        Double lng,
        Double accuracyMeters,
        Instant capturedAt
    ) {}
    public record CallerCoordinates(
        Double lat,
        Double lng,
        Double accuracyMeters,
        Double headingDegrees,
        Double speedMetersPerSecond,
        Instant capturedAt
    ) {}
    public record CallerLocationUpdatedEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String userId,
        String orderId,
        CallerCoordinates coordinates
    ) {}
    /**
     * @param ready optional, added later (backward compatible): true when the responder has just
     *              told their app they are ready again after a mid-call issue. A plain heartbeat
     *              leaves it null, so it never clears an UNAVAILABLE unit by accident.
     */
    public record ResponderPresenceEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String responderId,
        String callsign,
        String status,
        Double lat,
        Double lng,
        Boolean ready
    ) {
        public ResponderPresenceEvent(
            String eventId,
            String eventType,
            Instant occurredAt,
            String responderId,
            String callsign,
            String status,
            Double lat,
            Double lng
        ) {
            this(eventId, eventType, occurredAt, responderId, callsign, status, lat, lng, null);
        }
    }
    public record DispatchStatusChangedEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String incidentId,
        String orderId,
        String responderId,
        String status,
        String reason,
        Double lat,
        Double lng
    ) {}
    public record DispatchAssignedEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String incidentId,
        String orderId,
        String responderId,
        String priorityLevel,
        String incidentCategory,
        String suspectStatus,
        List<String> tacticalFlags,
        LocationPoint location,
        SubjectInfo subject
    ) {}
    /**
     * The command center took an incident away from a unit without handing it to another unit in
     * the same step: the caller cancelled with the safe PIN, or the unit went off duty or silent.
     * A reassignment needs no withdrawal: responder_service sees the new dispatches.assigned.
     * {@code reason} is CALLER_CANCELLED, RESPONDER_OFF_DUTY or RELEASED.
     */
    public record DispatchWithdrawnEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String incidentId,
        String orderId,
        String responderId,
        String reason
    ) {}
    public record LocationPoint(
        Double lat,
        Double lng,
        String fullAddress
    ) {}
    public record SubjectInfo(
        String victimId,
        String name,
        String phone,
        String homeAddress,
        EmergencyContact emergencyContact
    ) {}
}
