package com.pizzaco.orderservice.model;

import java.time.Instant;
import java.util.List;

public record OrderPlacedEvent(
    String eventId,
    String eventType,
    Instant occurredAt,
    String orderId,
    String orderType,
    UserPayload user,
    LocationPayload location,
    List<OrderItemPayload> items,
    List<String> addOns,
    String notes,
    String cancelCode
) {
    public record UserPayload(
        String userId,
        String name,
        String email,
        String phone,
        String homeAddress,
        EmergencyContactPayload emergencyContact
    ) {}

    public record EmergencyContactPayload(
        String name,
        String phone,
        String relationship
    ) {}

    public record LocationPayload(
        Double lat,
        Double lng,
        Double accuracyMeters,
        Instant capturedAt,
        String address,
        String unit,
        String accessCode
    ) {}

    public record OrderItemPayload(
        String menuItemId,
        int quantity,
        String size,
        String crust,
        List<String> addOns,
        List<String> extras
    ) {}
}
