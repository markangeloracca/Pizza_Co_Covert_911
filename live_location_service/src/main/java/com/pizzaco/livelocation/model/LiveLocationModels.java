package com.pizzaco.livelocation.model;

import java.time.Instant;

public final class LiveLocationModels {

    private LiveLocationModels() {}

    /**
     * Request body sent by order_app to POST /api/v1/locations/ping.
     */
    public record LocationPingRequest(
        String orderId,
        Double latitude,
        Double longitude,
        Double accuracy,
        Double heading,
        Double speed,
        Instant capturedAt
    ) {}

    /**
     * Neutral acknowledgement returned to order_app.
     */
    public record LocationPingAck(
        String status,
        Instant updatedAt
    ) {}

    /**
     * Coordinate payload embedded inside CallerLocationUpdatedEvent.
     */
    public record CoordinatesPayload(
        Double lat,
        Double lng,
        Double accuracyMeters,
        Double headingDegrees,
        Double speedMetersPerSecond,
        Instant capturedAt
    ) {}

    /**
     * Kafka event published to callers.location-updated (keyed by userId / victimId).
     */
    public record CallerLocationUpdatedEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String userId,
        String orderId,
        CoordinatesPayload coordinates
    ) {}
}
