package com.pizzaco.orderservice.model;

/**
 * The parts of the command center's and responder_service's dispatch events that the pizza tracker needs.
 * Other fields on the wire are ignored.
 */
public final class DispatchEvents {

    private DispatchEvents() {}

    /** From {@code dispatches.assigned}: the command center gave the incident behind an order to a responder. */
    public record DispatchAssignedEvent(
        String eventId,
        String incidentId,
        String orderId,
        String responderId
    ) {}

    /** From {@code dispatches.status-changed}: a responder accepted, declined, or progressed a dispatch. */
    public record DispatchStatusChangedEvent(
        String eventId,
        String incidentId,
        String orderId,
        String responderId,
        String status
    ) {}
}
