package com.pizzaco.orderservice.service;

import com.pizzaco.orderservice.messaging.DispatchStatusEventPublisher;
import com.pizzaco.orderservice.messaging.ResponderPresenceEventPublisher;
import com.pizzaco.orderservice.model.CustomerOrderStatus;
import com.pizzaco.orderservice.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.orderservice.model.ResponderModels.DispatchDecisionRequest;
import com.pizzaco.orderservice.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.orderservice.model.ResponderModels.DispatchStatusUpdateRequest;
import com.pizzaco.orderservice.model.ResponderModels.ResponderPresenceEvent;
import com.pizzaco.orderservice.model.ResponderModels.ResponderPresenceRequest;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class ResponderDispatchService implements ResponderDispatchOperations {

    private final ResponderPresenceEventPublisher presencePublisher;
    private final DispatchStatusEventPublisher dispatchStatusPublisher;
    private final CovertOrderStatusUpdater covertOrderStatusUpdater;
    private final Map<String, DispatchAssignedEvent> dispatchesById = new ConcurrentHashMap<>();

    @Autowired
    public ResponderDispatchService(
        ResponderPresenceEventPublisher presencePublisher,
        DispatchStatusEventPublisher dispatchStatusPublisher,
        CovertOrderStatusUpdater covertOrderStatusUpdater
    ) {
        this.presencePublisher = presencePublisher;
        this.dispatchStatusPublisher = dispatchStatusPublisher;
        this.covertOrderStatusUpdater = covertOrderStatusUpdater;
    }

    /**
     * Convenience constructor when a unified publisher implements both segregated publisher interfaces.
     */
    public <P extends ResponderPresenceEventPublisher & DispatchStatusEventPublisher> ResponderDispatchService(
        P unifiedPublisher,
        CovertOrderStatusUpdater covertOrderStatusUpdater
    ) {
        this(unifiedPublisher, unifiedPublisher, covertOrderStatusUpdater);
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

    @Override
    public void recordAssignedDispatch(DispatchAssignedEvent assignedEvent) {
        if (assignedEvent == null || assignedEvent.incidentId() == null) {
            return;
        }
        dispatchesById.put(assignedEvent.incidentId(), assignedEvent);
        if (assignedEvent.orderId() != null) {
            covertOrderStatusUpdater.updateCovertOrderStatus(
                assignedEvent.orderId(),
                CustomerOrderStatus.PREPARING_IN_KITCHEN
            );
        }
    }

    @Override
    public List<DispatchAssignedEvent> getDispatchesForResponder(String responderId) {
        return dispatchesById.values().stream()
            .filter(d -> d.responderId() == null || d.responderId().equals(responderId))
            .toList();
    }

    @Override
    public DispatchStatusChangedEvent acceptDispatch(
        String responderId,
        String dispatchId,
        DispatchDecisionRequest request
    ) {
        DispatchAssignedEvent assigned = getOrCreateDispatchRef(dispatchId, responderId);
        DispatchStatusChangedEvent event = new DispatchStatusChangedEvent(
            UUID.randomUUID().toString(),
            "DISPATCH_STATUS_CHANGED",
            Instant.now(),
            assigned.incidentId(),
            assigned.orderId(),
            responderId,
            "ACCEPTED",
            null,
            request != null ? request.lat() : null,
            request != null ? request.lng() : null
        );
        dispatchStatusPublisher.publishDispatchStatusChanged(event);
        if (assigned.orderId() != null) {
            covertOrderStatusUpdater.updateCovertOrderStatus(assigned.orderId(), CustomerOrderStatus.IN_THE_OVEN);
        }
        return event;
    }

    @Override
    public DispatchStatusChangedEvent declineDispatch(
        String responderId,
        String dispatchId,
        DispatchDecisionRequest request
    ) {
        DispatchAssignedEvent assigned = getOrCreateDispatchRef(dispatchId, responderId);
        DispatchStatusChangedEvent event = new DispatchStatusChangedEvent(
            UUID.randomUUID().toString(),
            "DISPATCH_STATUS_CHANGED",
            Instant.now(),
            assigned.incidentId(),
            assigned.orderId(),
            responderId,
            "DECLINED",
            request != null ? request.reason() : "DECLINED_BY_RESPONDER",
            request != null ? request.lat() : null,
            request != null ? request.lng() : null
        );
        dispatchStatusPublisher.publishDispatchStatusChanged(event);
        dispatchesById.remove(dispatchId);
        return event;
    }

    @Override
    public DispatchStatusChangedEvent updateDispatchStatus(
        String responderId,
        String dispatchId,
        DispatchStatusUpdateRequest request
    ) {
        if (request == null || request.status() == null || request.status().isBlank()) {
            throw new IllegalArgumentException("Dispatch status is required");
        }
        String normalizedStatus = request.status().trim().toUpperCase(Locale.ROOT);
        DispatchAssignedEvent assigned = getOrCreateDispatchRef(dispatchId, responderId);

        DispatchStatusChangedEvent event = new DispatchStatusChangedEvent(
            UUID.randomUUID().toString(),
            "DISPATCH_STATUS_CHANGED",
            Instant.now(),
            assigned.incidentId(),
            assigned.orderId(),
            responderId,
            normalizedStatus,
            null,
            request.lat(),
            request.lng()
        );
        dispatchStatusPublisher.publishDispatchStatusChanged(event);

        if (assigned.orderId() != null) {
            switch (normalizedStatus) {
                case "EN_ROUTE", "ON_SCENE" ->
                    covertOrderStatusUpdater.updateCovertOrderStatus(
                        assigned.orderId(),
                        CustomerOrderStatus.OUT_FOR_DELIVERY
                    );
                case "RESOLVED" ->
                    covertOrderStatusUpdater.updateCovertOrderStatus(
                        assigned.orderId(),
                        CustomerOrderStatus.DELIVERED
                    );
                default -> {}
            }
        }
        return event;
    }

    private DispatchAssignedEvent getOrCreateDispatchRef(String dispatchId, String responderId) {
        if (dispatchId == null || dispatchId.isBlank()) {
            throw new NoSuchElementException("Dispatch not found");
        }
        return dispatchesById.computeIfAbsent(dispatchId, id -> new DispatchAssignedEvent(
            UUID.randomUUID().toString(),
            "dispatches.assigned",
            Instant.now(),
            id,
            null,
            responderId,
            null,
            null,
            null,
            List.of(),
            Map.of(),
            Map.of()
        ));
    }
}
