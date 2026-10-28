package com.pizzaco.orderservice.service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.pizzaco.orderservice.messaging.DispatchStatusEventPublisher;
import com.pizzaco.orderservice.messaging.ResponderPresenceEventPublisher;
import com.pizzaco.orderservice.model.CustomerOrderStatus;
import com.pizzaco.orderservice.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.orderservice.model.ResponderModels.DispatchDecisionRequest;
import com.pizzaco.orderservice.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.orderservice.model.ResponderModels.DispatchStatusUpdateRequest;
import com.pizzaco.orderservice.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.orderservice.model.ResponderModels.ResponderPresenceEvent;
import com.pizzaco.orderservice.model.ResponderModels.ResponderPresenceRequest;
import com.pizzaco.orderservice.model.ResponderModels.StatusChange;

/**
 * Responder edge: keeps each responder's dispatch inbox (fed by dispatches.assigned), pushes changes to their
 * devices in real time, and relays their decisions and progress to the command center via
 * dispatches.status-changed. A responder can only act on their own dispatches, and only move them forward.
 * In-memory for now.
 */
@Service
public class ResponderDispatchService implements ResponderDispatchOperations {

    private static final Logger log = LoggerFactory.getLogger(ResponderDispatchService.class);

    /** How each step shows up on the caller's pizza tracker. */
    private static final Map<DispatchLifecycle, CustomerOrderStatus> COVERT_ORDER_STATUS = Map.of(
        DispatchLifecycle.DISPATCHED, CustomerOrderStatus.PREPARING_IN_KITCHEN,
        DispatchLifecycle.ACCEPTED, CustomerOrderStatus.IN_THE_OVEN,
        DispatchLifecycle.EN_ROUTE, CustomerOrderStatus.OUT_FOR_DELIVERY,
        DispatchLifecycle.ON_SCENE, CustomerOrderStatus.OUT_FOR_DELIVERY,
        DispatchLifecycle.RESOLVED, CustomerOrderStatus.DELIVERED
    );

    private final ResponderPresenceEventPublisher presencePublisher;
    private final DispatchStatusEventPublisher dispatchStatusPublisher;
    private final CovertOrderStatusUpdater covertOrderStatusUpdater;
    private final ResponderDispatchNotifier notifier;

    /** Keyed by responderId + incidentId: a reassigned incident is a separate dispatch for each responder. */
    private final Map<String, ResponderDispatch> dispatches = new ConcurrentHashMap<>();

    private static final class ResponderDispatch {
        DispatchAssignedEvent assignment;
        DispatchLifecycle status;
        final List<StatusChange> history = new ArrayList<>();
        Instant receivedAt;
        Instant updatedAt;

        ResponderDispatchView view() {
            DispatchAssignedEvent a = assignment;
            return new ResponderDispatchView(a.eventId(), a.eventType(), a.occurredAt(), a.incidentId(), a.orderId(),
                a.responderId(), a.priorityLevel(), a.incidentCategory(), a.suspectStatus(),
                a.tacticalFlags() != null ? List.copyOf(a.tacticalFlags()) : List.of(), a.location(), a.subject(),
                status.name(), List.copyOf(history), receivedAt, updatedAt);
        }
    }

    @Autowired
    public ResponderDispatchService(
        ResponderPresenceEventPublisher presencePublisher,
        DispatchStatusEventPublisher dispatchStatusPublisher,
        CovertOrderStatusUpdater covertOrderStatusUpdater,
        ResponderDispatchNotifier notifier
    ) {
        this.presencePublisher = presencePublisher;
        this.dispatchStatusPublisher = dispatchStatusPublisher;
        this.covertOrderStatusUpdater = covertOrderStatusUpdater;
        this.notifier = notifier;
    }

    /**
     * Convenience constructor when a unified publisher implements both segregated publisher interfaces.
     */
    public <P extends ResponderPresenceEventPublisher & DispatchStatusEventPublisher> ResponderDispatchService(
        P unifiedPublisher,
        CovertOrderStatusUpdater covertOrderStatusUpdater
    ) {
        this(unifiedPublisher, unifiedPublisher, covertOrderStatusUpdater, ResponderDispatchNotifier.NONE);
    }

    @Override
    public ResponderPresenceEvent updatePresence(
        String responderId,
        String callsign,
        ResponderPresenceRequest request
    ) {
        String normalizedStatus = (request != null && request.status() != null && !request.status().isBlank())
            ? request.status().trim().toUpperCase(Locale.ROOT)
            : "AVAILABLE";
        if (!normalizedStatus.equals("AVAILABLE") && !normalizedStatus.equals("OFF_DUTY")) {
            throw new IllegalArgumentException("Duty status must be AVAILABLE or OFF_DUTY");
        }
        ResponderPresenceEvent event = new ResponderPresenceEvent(
            UUID.randomUUID().toString(),
            "RESPONDER_PRESENCE_UPDATED",
            Instant.now(),
            responderId,
            callsign,
            normalizedStatus,
            request != null ? request.lat() : null,
            request != null ? request.lng() : null
        );
        presencePublisher.publishResponderPresence(event);
        return event;
    }

    /**
     * A new dispatch from the command center, or new information (flags, priority, location) on one the
     * responder already has. If the incident moved to another responder, the previous one is told.
     */
    @Override
    public synchronized void recordAssignedDispatch(DispatchAssignedEvent assignedEvent) {
        if (assignedEvent == null || assignedEvent.incidentId() == null || assignedEvent.responderId() == null) {
            return;
        }
        Instant now = Instant.now();

        for (ResponderDispatch other : dispatches.values()) {
            if (other.assignment.incidentId().equals(assignedEvent.incidentId())
                && !other.assignment.responderId().equals(assignedEvent.responderId())
                && !other.status.isFinished()) {
                moveTo(other, DispatchLifecycle.REASSIGNED, now);
                notifier.dispatchRevoked(other.view());
                log.info("Incident {} reassigned away from responder {}", assignedEvent.incidentId(),
                    other.assignment.responderId());
            }
        }

        String key = key(assignedEvent.responderId(), assignedEvent.incidentId());
        ResponderDispatch existing = dispatches.get(key);
        if (existing != null && !existing.status.isFinished()) {
            // Command center republished with updated details (e.g. the caller sent a follow-up order)
            existing.assignment = assignedEvent;
            existing.updatedAt = now;
            notifier.dispatchUpdated(existing.view());
            return;
        }

        ResponderDispatch dispatch = new ResponderDispatch();
        dispatch.assignment = assignedEvent;
        dispatch.receivedAt = now;
        moveTo(dispatch, DispatchLifecycle.DISPATCHED,
            assignedEvent.occurredAt() != null ? assignedEvent.occurredAt() : now);
        dispatch.updatedAt = now;
        dispatches.put(key, dispatch);
        updateCovertOrder(dispatch, DispatchLifecycle.DISPATCHED);
        notifier.dispatchAssigned(dispatch.view());
    }

    @Override
    public List<ResponderDispatchView> getDispatchesForResponder(String responderId) {
        return dispatches.values().stream()
            .filter(d -> d.assignment.responderId().equals(responderId))
            .sorted(Comparator.comparing((ResponderDispatch d) -> d.status.isFinished())
                .thenComparing(d -> d.receivedAt, Comparator.reverseOrder()))
            .map(ResponderDispatch::view)
            .toList();
    }

    @Override
    public DispatchStatusChangedEvent acceptDispatch(
        String responderId,
        String dispatchId,
        DispatchDecisionRequest request
    ) {
        return transition(responderId, dispatchId, DispatchLifecycle.ACCEPTED, null,
            request != null ? request.lat() : null, request != null ? request.lng() : null);
    }

    @Override
    public DispatchStatusChangedEvent declineDispatch(
        String responderId,
        String dispatchId,
        DispatchDecisionRequest request
    ) {
        String reason = request != null && request.reason() != null && !request.reason().isBlank()
            ? request.reason().trim()
            : "DECLINED_BY_RESPONDER";
        return transition(responderId, dispatchId, DispatchLifecycle.DECLINED, reason,
            request != null ? request.lat() : null, request != null ? request.lng() : null);
    }

    @Override
    public DispatchStatusChangedEvent updateDispatchStatus(
        String responderId,
        String dispatchId,
        DispatchStatusUpdateRequest request
    ) {
        if (request == null) {
            throw new IllegalArgumentException("Dispatch status is required");
        }
        DispatchLifecycle next = DispatchLifecycle.fromResponderStatus(request.status());
        return transition(responderId, dispatchId, next, null, request.lat(), request.lng());
    }

    /**
     * Validates, relays to the command center, and only then records the new status, so the responder never
     * sees a step as done that the command center didn't receive.
     */
    private synchronized DispatchStatusChangedEvent transition(
        String responderId,
        String dispatchId,
        DispatchLifecycle next,
        String reason,
        Double lat,
        Double lng
    ) {
        ResponderDispatch dispatch = dispatchId == null ? null : dispatches.get(key(responderId, dispatchId));
        if (dispatch == null) {
            throw new NoSuchElementException("Dispatch not found");
        }
        if (!dispatch.status.canMoveTo(next)) {
            throw new DispatchTransitionException(
                "This dispatch is " + dispatch.status + " and can't be marked " + next + ".");
        }

        DispatchAssignedEvent assigned = dispatch.assignment;
        DispatchStatusChangedEvent event = new DispatchStatusChangedEvent(
            UUID.randomUUID().toString(),
            "DISPATCH_STATUS_CHANGED",
            Instant.now(),
            assigned.incidentId(),
            assigned.orderId(),
            responderId,
            next.name(),
            reason,
            lat,
            lng
        );
        dispatchStatusPublisher.publishDispatchStatusChanged(event);

        moveTo(dispatch, next, event.occurredAt());
        dispatch.updatedAt = event.occurredAt();
        updateCovertOrder(dispatch, next);
        notifier.dispatchUpdated(dispatch.view());
        return event;
    }

    private void moveTo(ResponderDispatch dispatch, DispatchLifecycle status, Instant at) {
        dispatch.status = status;
        dispatch.history.add(new StatusChange(status.name(), at));
    }

    private void updateCovertOrder(ResponderDispatch dispatch, DispatchLifecycle status) {
        CustomerOrderStatus orderStatus = COVERT_ORDER_STATUS.get(status);
        if (orderStatus != null && dispatch.assignment.orderId() != null) {
            covertOrderStatusUpdater.updateCovertOrderStatus(dispatch.assignment.orderId(), orderStatus);
        }
    }

    private static String key(String responderId, String incidentId) {
        return Objects.requireNonNull(responderId) + "|" + incidentId;
    }
}
