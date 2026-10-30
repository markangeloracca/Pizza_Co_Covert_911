package com.pizzaco.orderservice.model;
public final class DispatchEvents {
    private DispatchEvents() {}
    public record DispatchAssignedEvent(
        String eventId,
        String incidentId,
        String orderId,
        String responderId
    ) {}
    public record DispatchStatusChangedEvent(
        String eventId,
        String incidentId,
        String orderId,
        String responderId,
        String status
    ) {}
}