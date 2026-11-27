package com.pizzaco.responder.service;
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
import com.pizzaco.responder.messaging.DispatchStatusEventPublisher;
import com.pizzaco.responder.messaging.ResponderPresenceEventPublisher;
import com.pizzaco.responder.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchWithdrawnEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchDecisionRequest;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusUpdateRequest;
import com.pizzaco.responder.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceEvent;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceRequest;
import com.pizzaco.responder.model.ResponderModels.StatusChange;
import com.pizzaco.responder.repository.ResponderDispatchRepository;
@Service
public class ResponderDispatchService implements ResponderDispatchOperations {
    private static final Logger log =
        LoggerFactory.getLogger(ResponderDispatchService.class);
    private final ResponderPresenceEventPublisher presencePublisher;
    private final DispatchStatusEventPublisher dispatchStatusPublisher;
    private final ResponderDispatchNotifier notifier;
    private final ResponderDispatchRepository dispatchRepository;
    private final ResponderActivityLogger activityLogger;
    private final Map<String, ResponderDispatch> dispatches =
        new ConcurrentHashMap<>();
    private static final class ResponderDispatch {
        DispatchAssignedEvent assignment;
        DispatchLifecycle status;
        final List<StatusChange> history = new ArrayList<>();
        Instant receivedAt;
        Instant updatedAt;
        ResponderDispatchView view() {
            DispatchAssignedEvent a = assignment;
            return new ResponderDispatchView(
                a.eventId(),
                a.eventType(),
                a.occurredAt(),
                a.incidentId(),
                a.orderId(),
                a.responderId(),
                a.priorityLevel(),
                a.incidentCategory(),
                a.suspectStatus(),
                a.tacticalFlags() != null
                    ? List.copyOf(a.tacticalFlags())
                    : List.of(),
                a.location(),
                a.subject(),
                status.name(),
                List.copyOf(history),
                receivedAt,
                updatedAt
            );
        }
    }
    public ResponderDispatchService(
        ResponderPresenceEventPublisher presencePublisher,
        DispatchStatusEventPublisher dispatchStatusPublisher,
        ResponderDispatchNotifier notifier
    ) {
        this(
            presencePublisher,
            dispatchStatusPublisher,
            notifier,
            null,
            new ResponderActivityLogger()
        );
    }
    @Autowired
    public ResponderDispatchService(
        ResponderPresenceEventPublisher presencePublisher,
        DispatchStatusEventPublisher dispatchStatusPublisher,
        ResponderDispatchNotifier notifier,
        ResponderDispatchRepository dispatchRepository,
        ResponderActivityLogger activityLogger
    ) {
        this.presencePublisher = presencePublisher;
        this.dispatchStatusPublisher = dispatchStatusPublisher;
        this.notifier = notifier;
        this.dispatchRepository = dispatchRepository;
        this.activityLogger = activityLogger != null ? activityLogger : new ResponderActivityLogger();
        restoreDispatches();
    }
    public <P extends ResponderPresenceEventPublisher
        & DispatchStatusEventPublisher>
    ResponderDispatchService(P unifiedPublisher) {
        this(
            unifiedPublisher,
            unifiedPublisher,
            ResponderDispatchNotifier.NONE
        );
    }
    @Override
    public ResponderPresenceEvent updatePresence(
        String responderId,
        String callsign,
        ResponderPresenceRequest request
    ) {
        String normalizedStatus =
            (request != null
                && request.status() != null
                && !request.status().isBlank())
                ? request.status().trim().toUpperCase(Locale.ROOT)
                : "AVAILABLE";
        if (!normalizedStatus.equals("AVAILABLE")
            && !normalizedStatus.equals("OFF_DUTY")) {
            throw new IllegalArgumentException(
                "Duty status must be AVAILABLE or OFF_DUTY"
            );
        }
        ResponderPresenceEvent event = new ResponderPresenceEvent(
            UUID.randomUUID().toString(),
            "RESPONDER_PRESENCE_UPDATED",
            Instant.now(),
            responderId,
            callsign,
            normalizedStatus,
            request != null ? request.lat() : null,
            request != null ? request.lng() : null,
            request != null && Boolean.TRUE.equals(request.ready()) ? Boolean.TRUE : null
        );
        presencePublisher.publishResponderPresence(event);
        activityLogger.logPresenceUpdate(responderId, normalizedStatus, event.lat(), event.lng(), event.occurredAt());
        return event;
    }
    @Override
    public void recordLogin(String responderId) {
        activityLogger.logLogin(responderId, Instant.now());
    }
    @Override
    public void recordLogout(String responderId, String responderName, String responderCallsign) {
        Instant now = Instant.now();
        activityLogger.logLogout(responderId, now);
        activityLogger.archiveShift(responderId, responderName, responderCallsign, now);
    }
    @Override
    public synchronized void recordAssignedDispatch(
        DispatchAssignedEvent assignedEvent
    ) {
        if (assignedEvent == null
            || assignedEvent.incidentId() == null
            || assignedEvent.responderId() == null) {
            return;
        }
        Instant now = Instant.now();
        for (ResponderDispatch other : dispatches.values()) {

            if (other.assignment.incidentId()
                    .equals(assignedEvent.incidentId())
                && !other.assignment.responderId()
                    .equals(assignedEvent.responderId())
                && !other.status.isFinished()) {
                moveTo(
                    other,
                    DispatchLifecycle.REASSIGNED,
                    now
                );
                other.updatedAt = now;
                saveDispatch(other);
                notifier.dispatchRevoked(other.view());
                activityLogger.logDispatchEvent(
                    other.assignment.responderId(),
                    other.assignment.incidentId(),
                    DispatchLifecycle.REASSIGNED.name(),
                    "Reassigned to another responder",
                    null,
                    null,
                    now
                );
                log.info(
                    "Incident {} reassigned away from responder {}",
                    assignedEvent.incidentId(),
                    other.assignment.responderId()
                );
            }
        }
        String key = key(
            assignedEvent.responderId(),
            assignedEvent.incidentId()
        );
        ResponderDispatch existing = dispatches.get(key);
        if (existing != null && !existing.status.isFinished()) {
            existing.assignment = assignedEvent;
            existing.updatedAt = now;
            saveDispatch(existing);
            notifier.dispatchUpdated(existing.view());
            activityLogger.logDispatchEvent(
                assignedEvent.responderId(), assignedEvent.incidentId(), "DISPATCH_UPDATED", null, null, null, now
            );
            return;
        }
        ResponderDispatch dispatch = new ResponderDispatch();
        dispatch.assignment = assignedEvent;
        dispatch.receivedAt = now;
        moveTo(
            dispatch,
            DispatchLifecycle.DISPATCHED,
            assignedEvent.occurredAt() != null
                ? assignedEvent.occurredAt()
                : now
        );
        dispatch.updatedAt = now;
        saveDispatch(dispatch);
        dispatches.put(key, dispatch);
        notifier.dispatchAssigned(dispatch.view());
        activityLogger.logDispatchEvent(
            assignedEvent.responderId(),
            assignedEvent.incidentId(),
            DispatchLifecycle.DISPATCHED.name(),
            null,
            null,
            null,
            dispatch.receivedAt
        );
    }
    @Override
    public synchronized void recordWithdrawnDispatch(DispatchWithdrawnEvent withdrawnEvent) {
        if (withdrawnEvent == null
            || withdrawnEvent.incidentId() == null
            || withdrawnEvent.responderId() == null) {
            return;
        }
        ResponderDispatch dispatch = dispatches.get(
            key(withdrawnEvent.responderId(), withdrawnEvent.incidentId())
        );
        if (dispatch == null || dispatch.status.isFinished()) {
            // Already closed (resolved, declined, or reassigned first), so there is nothing to undo.
            return;
        }
        Instant now = Instant.now();
        moveTo(dispatch, DispatchLifecycle.WITHDRAWN, now);
        dispatch.updatedAt = now;
        saveDispatch(dispatch);
        notifier.dispatchRevoked(dispatch.view());
        activityLogger.logDispatchEvent(
            withdrawnEvent.responderId(),
            withdrawnEvent.incidentId(),
            DispatchLifecycle.WITHDRAWN.name(),
            withdrawalReason(withdrawnEvent.reason()),
            null,
            null,
            now
        );
        log.info("Incident {} withdrawn from responder {} ({})",
            withdrawnEvent.incidentId(), withdrawnEvent.responderId(), withdrawnEvent.reason());
    }
    private static String withdrawalReason(String reason) {
        if ("CALLER_CANCELLED".equals(reason)) {
            return "Stood down: caller cancelled with the safe PIN";
        }
        if ("RESPONDER_OFF_DUTY".equals(reason)) {
            return "Withdrawn: unit went off duty or stopped responding";
        }
        return "Withdrawn by command center";
    }
    @Override
    public List<ResponderDispatchView> getDispatchesForResponder(
        String responderId
    ) {
        return dispatches.values().stream()
            .filter(
                d -> d.assignment.responderId().equals(responderId)
            )
            .sorted(
                Comparator
                    .comparing(
                        (ResponderDispatch d) ->
                            d.status.isFinished()
                    )
                    .thenComparing(
                        d -> d.receivedAt,
                        Comparator.reverseOrder()
                    )
            )
            .map(ResponderDispatch::view)
            .toList();
    }
    @Override
    public DispatchStatusChangedEvent acceptDispatch(
        String responderId,
        String dispatchId,
        DispatchDecisionRequest request
    ) {
        return transition(
            responderId,
            dispatchId,
            DispatchLifecycle.ACCEPTED,
            null,
            request != null ? request.lat() : null,
            request != null ? request.lng() : null
        );
    }
    @Override
    public DispatchStatusChangedEvent declineDispatch(
        String responderId,
        String dispatchId,
        DispatchDecisionRequest request
    ) {
        String reason =
            request != null
                && request.reason() != null
                && !request.reason().isBlank()
                ? request.reason().trim()
                : "DECLINED_BY_RESPONDER";
        return transition(
            responderId,
            dispatchId,
            DispatchLifecycle.DECLINED,
            reason,
            request != null ? request.lat() : null,
            request != null ? request.lng() : null
        );
    }
    @Override
    public DispatchStatusChangedEvent updateDispatchStatus(
        String responderId,
        String dispatchId,
        DispatchStatusUpdateRequest request
    ) {
        if (request == null) {
            throw new IllegalArgumentException(
                "Dispatch status is required"
            );
        }
        DispatchLifecycle next =
            DispatchLifecycle.fromResponderStatus(
                request.status()
            );
        return transition(
            responderId,
            dispatchId,
            next,
            null,
            request.lat(),
            request.lng()
        );
    }
    private synchronized DispatchStatusChangedEvent transition(
        String responderId,
        String dispatchId,
        DispatchLifecycle next,
        String reason,
        Double lat,
        Double lng
    ) {
        ResponderDispatch dispatch =
            dispatchId == null
                ? null
                : dispatches.get(
                    key(responderId, dispatchId)
                );

        if (dispatch == null) {
            throw new NoSuchElementException(
                "Dispatch not found"
            );
        }
        if (!dispatch.status.canMoveTo(next)) {
            throw new DispatchTransitionException(
                "This dispatch is "
                    + dispatch.status
                    + " and can't be marked "
                    + next
                    + "."
            );
        }
        DispatchAssignedEvent assigned = dispatch.assignment;
        DispatchStatusChangedEvent event =
            new DispatchStatusChangedEvent(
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
        dispatchStatusPublisher.publishDispatchStatusChanged(
            event
        );
        moveTo(
            dispatch,
            next,
            event.occurredAt()
        );
        dispatch.updatedAt = event.occurredAt();
        saveDispatch(dispatch);
        notifier.dispatchUpdated(dispatch.view());
        activityLogger.logDispatchEvent(
            responderId, assigned.incidentId(), next.name(), reason, lat, lng, event.occurredAt()
        );
        if (next == DispatchLifecycle.RESOLVED) {
            activityLogger.archiveResolvedIncident(dispatch.view());
        }
        return event;
    }
    private void moveTo(
        ResponderDispatch dispatch,
        DispatchLifecycle status,
        Instant at
    ) {
        dispatch.status = status;
        dispatch.history.add(
            new StatusChange(
                status.name(),
                at
            )
        );
    }
    private void saveDispatch(ResponderDispatch dispatch) {
        if (dispatchRepository != null) {
            dispatchRepository.save(
                dispatch.view()
            );
        }
    }
    private void restoreDispatches() {
        if (dispatchRepository == null) {
            return;
        }
        List<ResponderDispatchView> savedDispatches =
            dispatchRepository.findAll();
        for (ResponderDispatchView saved : savedDispatches) {
            ResponderDispatch restored =
                new ResponderDispatch();
            restored.assignment = new DispatchAssignedEvent(
                saved.eventId(),
                saved.eventType(),
                saved.occurredAt(),
                saved.incidentId(),
                saved.orderId(),
                saved.responderId(),
                saved.priorityLevel(),
                saved.incidentCategory(),
                saved.suspectStatus(),
                saved.tacticalFlags(),
                saved.location(),
                saved.subject()
            );
            restored.status =
                DispatchLifecycle.valueOf(
                    saved.status()
                );
            if (saved.statusHistory() != null) {
                restored.history.addAll(
                    saved.statusHistory()
                );
            }
            restored.receivedAt = saved.receivedAt();
            restored.updatedAt = saved.updatedAt();
            dispatches.put(
                key(
                    saved.responderId(),
                    saved.incidentId()
                ),
                restored
            );
        }
        log.info(
            "Restored {} responder dispatches from PostgreSQL",
            savedDispatches.size()
        );
    }
    private static String key(
        String responderId,
        String incidentId
    ) {
        return Objects.requireNonNull(responderId)
            + "|"
            + incidentId;
    }
}