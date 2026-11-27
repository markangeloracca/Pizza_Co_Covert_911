package com.pizzaco.commandcenter.service;
import com.pizzaco.commandcenter.messaging.DispatchEventPublisher;
import com.pizzaco.commandcenter.messaging.RealtimeEventBroadcaster;
import com.pizzaco.commandcenter.model.DomainModels.DispatchAssignment;
import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.IncidentLocationUpdatedPayload;
import com.pizzaco.commandcenter.model.DomainModels.LocationBreadcrumb;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.DomainModels.SimulateIncidentRequest;
import com.pizzaco.commandcenter.model.DomainModels.TriageOverrideRequest;
import com.pizzaco.commandcenter.model.IncidentCategory;
import com.pizzaco.commandcenter.model.IncidentState;
import com.pizzaco.commandcenter.model.IncidentStatus;
import com.pizzaco.commandcenter.model.KafkaEvents.CallerCoordinates;
import com.pizzaco.commandcenter.model.KafkaEvents.CallerLocationUpdatedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.Coordinates;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchAssignedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchWithdrawnEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchStatusChangedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.EmergencyContact;
import com.pizzaco.commandcenter.model.KafkaEvents.IncidentDecodedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.LocationPoint;
import com.pizzaco.commandcenter.model.KafkaEvents.ResponderPresenceEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.SubjectInfo;
import com.pizzaco.commandcenter.model.PriorityLevel;
import com.pizzaco.commandcenter.model.ResponderState;
import com.pizzaco.commandcenter.model.SuspectStatus;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import com.pizzaco.commandcenter.repository.IncidentRepository;
import com.pizzaco.commandcenter.repository.ResponderRepository;
import com.pizzaco.commandcenter.repository.DispatchAssignmentRepository;
@Service
public class CommandCenterService implements
    IncidentEventProcessor,
    ResponderPresenceProcessor,
    DispatchStatusProcessor,
    CallerLocationProcessor,
    DispatchOperations {
    private static final Logger log = LoggerFactory.getLogger(CommandCenterService.class);
    public static final String FLAG_COERCION_DURESS_ALERT = "COERCION_DURESS_ALERT";
    private static final int MAX_LOCATION_HISTORY_POINTS = 50;
    private static final double MIN_BREADCRUMB_DISTANCE_KM = 0.005; // 5 meters
    private static final double SIGNIFICANT_REDISPATCH_MOVEMENT_KM = 0.05; // 50 meters
    /** eventType of the OFF_DUTY this service raises itself for a unit that went silent. */
    private static final String PRESENCE_TIMED_OUT = "RESPONDER_PRESENCE_TIMED_OUT";
    private static final String DEFAULT_TRANSFER_REASON = "Mid-call transfer requested";
    /**
     * A unit whose device has not been heard from for this long is no longer trusted to be on
     * duty (GitHub #42). responder_web_app heartbeats every 15 s, but browsers throttle timers in
     * tabs hidden for a while to about once a minute, and such a tab still receives dispatches.
     * The default leaves room for that so a backgrounded responder is not dropped.
     */
    private Duration presenceTimeout = Duration.ofSeconds(90);
    /** {@code dispatches.withdrawn} reasons. */
    static final String WITHDRAWN_CALLER_CANCELLED = "CALLER_CANCELLED";
    static final String WITHDRAWN_OFF_DUTY = "RESPONDER_OFF_DUTY";
    static final String WITHDRAWN_RELEASED = "RELEASED";
    /**
     * How long a mid-call transfer keeps a unit UNAVAILABLE if the responder never says they are
     * ready (GitHub #46). Matches responder_web_app's own 30-minute mid-call issue window.
     */
    private Duration unavailableWindow = Duration.ofMinutes(30);
    private final DispatchEventPublisher dispatchEventPublisher;
    private final ResponderMatchingStrategy responderMatchingStrategy;
    private final RealtimeEventBroadcaster realtimeBroadcaster;
    private final IncidentRepository incidentRepository;
    private final ResponderRepository responderRepository;
    private final DispatchAssignmentRepository dispatchAssignmentRepository;
    private final Map<String, Incident> incidentsById =
        new ConcurrentHashMap<>();
    private final Map<String, ResponderUnit> respondersById =
        new ConcurrentHashMap<>();
    private final List<DispatchAssignment> assignmentHistory =
        new CopyOnWriteArrayList<>();
    public CommandCenterService(
        DispatchEventPublisher dispatchEventPublisher
    ) {
        this(
            dispatchEventPublisher,
            new HaversineNearestResponderStrategy(),
            RealtimeEventBroadcaster.NO_OP,
            null
        );
    }
    public CommandCenterService(
        DispatchEventPublisher dispatchEventPublisher,
        ResponderMatchingStrategy responderMatchingStrategy
    ) {
        this(
            dispatchEventPublisher,
            responderMatchingStrategy,
            RealtimeEventBroadcaster.NO_OP,
            null
        );
    }
    public CommandCenterService(
        DispatchEventPublisher dispatchEventPublisher,
        ResponderMatchingStrategy responderMatchingStrategy,
        RealtimeEventBroadcaster realtimeBroadcaster
    ) {
        this(
            dispatchEventPublisher,
            responderMatchingStrategy,
            realtimeBroadcaster,
            null
        );
    }
    public CommandCenterService(
        DispatchEventPublisher dispatchEventPublisher,
        ResponderMatchingStrategy responderMatchingStrategy,
        RealtimeEventBroadcaster realtimeBroadcaster,
        IncidentRepository incidentRepository
    ) {
        this(
            dispatchEventPublisher,
            responderMatchingStrategy,
            realtimeBroadcaster,
            incidentRepository,
            null
        );
    }





    public CommandCenterService(
        DispatchEventPublisher dispatchEventPublisher,
        ResponderMatchingStrategy responderMatchingStrategy,
        RealtimeEventBroadcaster realtimeBroadcaster,
        IncidentRepository incidentRepository,
        ResponderRepository responderRepository
    ) {
        this(
            dispatchEventPublisher,
            responderMatchingStrategy,
            realtimeBroadcaster,
            incidentRepository,
            responderRepository,
            null
        );
    }
    @Autowired
    public CommandCenterService(
        DispatchEventPublisher dispatchEventPublisher,
        ResponderMatchingStrategy responderMatchingStrategy,
        RealtimeEventBroadcaster realtimeBroadcaster,
        IncidentRepository incidentRepository,
        ResponderRepository responderRepository,
        DispatchAssignmentRepository dispatchAssignmentRepository
    ) {
        this.dispatchEventPublisher = dispatchEventPublisher;
        this.responderMatchingStrategy = responderMatchingStrategy;
        this.realtimeBroadcaster =
            realtimeBroadcaster != null
                ? realtimeBroadcaster
                : RealtimeEventBroadcaster.NO_OP;
        this.incidentRepository = incidentRepository;
        this.responderRepository = responderRepository;
        this.dispatchAssignmentRepository = dispatchAssignmentRepository;
        if (incidentRepository != null) {
            for (Incident savedIncident : incidentRepository.findAll()) {
                incidentsById.put(
                    savedIncident.incidentId(),
                    savedIncident
                );
            }
        }
        if (responderRepository != null) {
            for (ResponderUnit savedResponder : responderRepository.findAll()) {
                if (savedResponder.state() == ResponderState.OFF_DUTY) {
                    respondersById.put(
                        savedResponder.responderId(),
                        savedResponder
                    );
                }
            }
        }
        if (dispatchAssignmentRepository != null) {
            assignmentHistory.addAll(
                dispatchAssignmentRepository.findAll()
            );
        }
    }
    @Autowired(required = false)
    void configureResponderPresence(
        @Value("${command-center.responders.presence-timeout:90s}") Duration presenceTimeout,
        @Value("${command-center.responders.unavailable-window:30m}") Duration unavailableWindow
    ) {
        this.presenceTimeout = presenceTimeout;
        this.unavailableWindow = unavailableWindow;
    }

    @Override
    public synchronized Incident handleDecodedIncident(IncidentDecodedEvent decoded) {
        if (decoded == null) {
            throw new IllegalArgumentException("IncidentDecodedEvent must not be null");
        }
        IncidentCategory category = IncidentCategory.fromString(decoded.incidentCategory());
        PriorityLevel priority = PriorityLevel.fromString(decoded.priorityLevel());
        SuspectStatus suspectStatus = SuspectStatus.fromString(decoded.suspectStatus());
        IncidentStatus reportStatus = IncidentStatus.fromString(decoded.incidentStatus());
        Optional<Incident> existingOpenOpt = findOpenIncidentForVictim(decoded.victimId());
        if (reportStatus == IncidentStatus.CANCELLATION_REQUESTED && existingOpenOpt.isPresent()) {
            return handleVerifiedCancellation(existingOpenOpt.get());
        }
        if (existingOpenOpt.isPresent()) {
            return mergeSituationUpdate(existingOpenOpt.get(), decoded, category, priority, suspectStatus, reportStatus);
        }
        boolean hasUnrecognized = decoded.unrecognized() != null && !decoded.unrecognized().isEmpty();
        boolean needsReview = (category == IncidentCategory.UNCLASSIFIED_SILENT_ALARM)
            || hasUnrecognized
            || (reportStatus == IncidentStatus.COERCION_DURESS_ESCALATION);
        Set<String> flags = new LinkedHashSet<>();
        if (decoded.tacticalFlags() != null) {
            flags.addAll(decoded.tacticalFlags());
        }
        if (reportStatus == IncidentStatus.COERCION_DURESS_ESCALATION) {
            priority = PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE;
            flags.add(FLAG_COERCION_DURESS_ALERT);
        }
        List<String> notesHistory = new ArrayList<>();
        if (decoded.rawCovertNotes() != null && !decoded.rawCovertNotes().isBlank()) {
            notesHistory.add(decoded.rawCovertNotes().trim());
        }
        String incidentId = (decoded.incidentId() != null && !decoded.incidentId().isBlank())
            ? decoded.incidentId()
            : UUID.randomUUID().toString();
        Instant now = Instant.now();
        Incident initialIncident = new Incident(
            incidentId,
            decoded.sourceOrderId(),
            decoded.victimId(),
            decoded.victimName(),
            decoded.victimPhone(),
            decoded.homeAddress(),
            decoded.emergencyContact(),
            category,
            priority,
            suspectStatus,
            List.copyOf(flags),
            decoded.unrecognized() != null ? List.copyOf(decoded.unrecognized()) : List.of(),
            decoded.coordinates(),
            decoded.fullAddress(),
            List.copyOf(notesHistory),
            reportStatus,
            needsReview ? IncidentState.NEEDS_REVIEW : IncidentState.TRIAGED,
            needsReview,
            null,
            Set.of(),
            now,
            now,
            null,
            null,
            null,
            null,
            null
        );
        incidentsById.put(incidentId, initialIncident);
        logStructuredAlert(initialIncident);
        Incident finalIncident = matchAndDispatch(initialIncident);
        if (incidentRepository != null) {
            incidentRepository.save(finalIncident);
        }
        realtimeBroadcaster.broadcastIncidentCreated(finalIncident);
        return finalIncident;
    }
    @Override
    public synchronized ResponderUnit handleResponderPresence(ResponderPresenceEvent event) {
        if (event == null || event.responderId() == null || event.responderId().isBlank()) {
            throw new IllegalArgumentException("ResponderPresenceEvent must contain responderId");
        }
        String responderId = event.responderId().trim();
        ResponderUnit existing = respondersById.get(responderId);
        String rawStatus = event.status() != null ? event.status().trim().toUpperCase(Locale.ROOT) : "AVAILABLE";
        Instant now = Instant.now();
        if ("OFF_DUTY".equals(rawStatus)) {
            // A timeout is raised by this service, not by the device, so it is not a sighting.
            boolean timedOut = PRESENCE_TIMED_OUT.equals(event.eventType());
            ResponderUnit offDutyUnit = new ResponderUnit(
                responderId,
                event.callsign() != null ? event.callsign() : (existing != null ? existing.callsign() : responderId),
                ResponderState.OFF_DUTY,
                event.lat() != null ? event.lat() : (existing != null ? existing.lat() : null),
                event.lng() != null ? event.lng() : (existing != null ? existing.lng() : null),
                null,
                now,
                timedOut ? (existing != null ? existing.lastSeenAt() : null) : now,
                null,
                null
            );
            if (responderRepository != null) {
                responderRepository.save(offDutyUnit);
            }
            respondersById.put(responderId, offDutyUnit);
            realtimeBroadcaster.broadcastResponderUpdated(offDutyUnit);
            if (existing != null && existing.assignedIncidentId() != null) {
                Incident heldIncident = incidentsById.get(existing.assignedIncidentId());
                // Only an incident this unit still holds; one reassigned to another unit is left alone.
                if (heldIncident != null && heldIncident.state().isOpen()
                    && responderId.equals(heldIncident.assignedResponderId())) {
                    publishDispatchWithdrawn(heldIncident.incidentId(), heldIncident.sourceOrderId(),
                        responderId, WITHDRAWN_OFF_DUTY);
                    Set<String> updatedDeclined = new LinkedHashSet<>(heldIncident.declinedResponderIds());
                    updatedDeclined.add(responderId);
                    Incident flagged = copyIncidentWithState(
                        heldIncident,
                        IncidentState.NEEDS_REVIEW,
                        true,
                        null,
                        Set.copyOf(updatedDeclined)
                    );
                    incidentsById.put(flagged.incidentId(), flagged);
                    Incident reDispatched = matchAndDispatch(flagged);
                    if (incidentRepository != null) {
                        incidentRepository.save(reDispatched);
                    }
                    realtimeBroadcaster.broadcastIncidentUpdated(reDispatched);
                }
            }
            return offDutyUnit;
        }
        ResponderState nextState = ResponderState.AVAILABLE;
        String activeIncidentId = null;
        String unavailableReason = null;
        Instant unavailableUntil = null;
        if (existing != null && (existing.state() == ResponderState.RESERVED || existing.state() == ResponderState.BUSY)) {
            nextState = existing.state();
            activeIncidentId = existing.assignedIncidentId();
        } else if (existing != null
            && existing.state() == ResponderState.UNAVAILABLE
            && !Boolean.TRUE.equals(event.ready())
            && existing.unavailableUntil() != null
            && now.isBefore(existing.unavailableUntil())) {
            // A routine heartbeat is not the responder saying the problem is over (#46).
            nextState = ResponderState.UNAVAILABLE;
            unavailableReason = existing.unavailableReason();
            unavailableUntil = existing.unavailableUntil();
        } else if (existing != null && existing.state() == ResponderState.UNAVAILABLE) {
            log.info("Responder {} is available again after a mid-call issue ({})",
                responderId, Boolean.TRUE.equals(event.ready()) ? "responder ready" : "window elapsed");
        }
        ResponderUnit updatedUnit = new ResponderUnit(
            responderId,
            event.callsign() != null ? event.callsign() : (existing != null ? existing.callsign() : responderId),
            nextState,
            event.lat() != null ? event.lat() : (existing != null ? existing.lat() : null),
            event.lng() != null ? event.lng() : (existing != null ? existing.lng() : null),
            activeIncidentId,
            now,
            now,
            unavailableReason,
            unavailableUntil
        );
        if (responderRepository != null) {
            responderRepository.save(updatedUnit);
        }
        respondersById.put(responderId, updatedUnit);
        realtimeBroadcaster.broadcastResponderUpdated(updatedUnit);
        if (nextState == ResponderState.AVAILABLE) {
            dispatchWaitingIncidents();
        }
        return updatedUnit;
    }
    @Override
    public synchronized Incident handleDispatchStatusChanged(DispatchStatusChangedEvent event) {
        if (event == null || event.incidentId() == null) {
            throw new IllegalArgumentException("DispatchStatusChangedEvent must include incidentId");
        }

        Incident incident = incidentsById.get(event.incidentId());
        if (incident == null) {
            log.warn("Received dispatch status update for unknown incidentId={}", event.incidentId());
            return null;
        }

        String status = event.status() != null ? event.status().trim().toUpperCase(Locale.ROOT) : "";
        String responderId = event.responderId() != null ? event.responderId() : incident.assignedResponderId();
        Instant now = Instant.now();
        if (event.responderId() != null) {
            // A status update comes from the responder's device, so it proves the device is alive.
            markSeen(event.responderId(), now);
        }
        if (event.responderId() != null
            && incident.assignedResponderId() != null
            && !event.responderId().equals(incident.assignedResponderId())) {
            // A late update from a unit the incident was taken away from (a dispatcher reassigned
            // it, or it was re-matched). Applying it would hand the incident back to that unit and
            // mark it BUSY on a call its device already shows as reassigned.
            log.info("Ignoring stale dispatch status incidentId={} status={} from responderId={}; assigned to {}",
                incident.incidentId(), status, event.responderId(), incident.assignedResponderId());
            return incident;
        }
        Incident result = switch (status) {
            case "ACCEPTED" -> {
                if (responderId != null) {
                    updateResponderState(responderId, ResponderState.BUSY, incident.incidentId(), event.lat(), event.lng());
                }
                Incident accepted = new Incident(
                    incident.incidentId(), incident.sourceOrderId(), incident.victimId(),
                    incident.victimName(), incident.victimPhone(), incident.homeAddress(),
                    incident.emergencyContact(), incident.incidentCategory(), incident.priorityLevel(),
                    incident.suspectStatus(), incident.tacticalFlags(), incident.unrecognized(),
                    incident.coordinates(), incident.fullAddress(), incident.covertNotesHistory(),
                    incident.latestReportStatus(), IncidentState.ACCEPTED, incident.needsOperatorReview(),
                    responderId, incident.declinedResponderIds(), incident.createdAt(), now,
                    incident.dispatchedAt(), now, incident.enRouteAt(), incident.onSceneAt(),
                    incident.resolvedAt(), incident.locationHistory()
                );
                incidentsById.put(accepted.incidentId(), accepted);
                log.info("Incident status updated incidentId={} responderId={} status=ACCEPTED -> state={}",
                    accepted.incidentId(), responderId, accepted.state());
                recordAssignmentEvent(accepted, responderId, "ACCEPTED", null, null);
                realtimeBroadcaster.broadcastIncidentUpdated(accepted);
                yield accepted;
            }
            case "DECLINED" -> {
                // Declining an offer just returns the unit to the pool. Declining a call the
                // responder had already set out on is a transfer request: something on their side
                // (vehicle, medical, safety) stops them, so they cannot take other work either (#46).
                boolean transferRequest = responderId != null
                    && responderId.equals(incident.assignedResponderId())
                    && (incident.state() == IncidentState.EN_ROUTE || incident.state() == IncidentState.ON_SCENE);
                if (transferRequest) {
                    String reason = event.reason() != null && !event.reason().isBlank()
                        ? event.reason().trim()
                        : DEFAULT_TRANSFER_REASON;
                    markUnavailable(responderId, reason, now.plus(unavailableWindow), event.lat(), event.lng());
                } else if (responderId != null) {
                    updateResponderState(responderId, ResponderState.AVAILABLE, null, event.lat(), event.lng());
                }
                Set<String> updatedDeclined = new LinkedHashSet<>(incident.declinedResponderIds());
                if (responderId != null) {
                    updatedDeclined.add(responderId);
                }
                Incident released = copyIncidentWithState(
                    incident,
                    IncidentState.TRIAGED,
                    incident.needsOperatorReview(),
                    null,
                    Set.copyOf(updatedDeclined)
                );
                incidentsById.put(released.incidentId(), released);
                recordAssignmentEvent(released, responderId, "DECLINED", event.reason(), null);
                Incident reassignedOrWaiting = matchAndDispatch(released);
                log.info("Incident status updated incidentId={} declinedBy={} -> state={} assignedTo={}",
                    reassignedOrWaiting.incidentId(), responderId, reassignedOrWaiting.state(),
                    reassignedOrWaiting.assignedResponderId());
                realtimeBroadcaster.broadcastIncidentUpdated(reassignedOrWaiting);
                yield reassignedOrWaiting;
            }
            case "EN_ROUTE" -> {
                if (responderId != null && (event.lat() != null || event.lng() != null)) {
                    updateResponderState(responderId, ResponderState.BUSY, incident.incidentId(), event.lat(), event.lng());
                }
                Incident enRoute = new Incident(
                    incident.incidentId(), incident.sourceOrderId(), incident.victimId(),
                    incident.victimName(), incident.victimPhone(), incident.homeAddress(),
                    incident.emergencyContact(), incident.incidentCategory(), incident.priorityLevel(),
                    incident.suspectStatus(), incident.tacticalFlags(), incident.unrecognized(),
                    incident.coordinates(), incident.fullAddress(), incident.covertNotesHistory(),
                    incident.latestReportStatus(), IncidentState.EN_ROUTE, incident.needsOperatorReview(),
                    responderId, incident.declinedResponderIds(), incident.createdAt(), now,
                    incident.dispatchedAt(), incident.acceptedAt(), now, incident.onSceneAt(),
                    incident.resolvedAt(), incident.locationHistory()
                );
                incidentsById.put(enRoute.incidentId(), enRoute);
                log.info("Incident status updated incidentId={} responderId={} status=EN_ROUTE -> state={}",
                    enRoute.incidentId(), responderId, enRoute.state());
                recordAssignmentEvent(enRoute, responderId, "EN_ROUTE", null, null);
                realtimeBroadcaster.broadcastIncidentUpdated(enRoute);
                yield enRoute;
            }
            case "ON_SCENE" -> {
                if (responderId != null && (event.lat() != null || event.lng() != null)) {
                    updateResponderState(responderId, ResponderState.BUSY, incident.incidentId(), event.lat(), event.lng());
                }
                Incident onScene = new Incident(
                    incident.incidentId(), incident.sourceOrderId(), incident.victimId(),
                    incident.victimName(), incident.victimPhone(), incident.homeAddress(),
                    incident.emergencyContact(), incident.incidentCategory(), incident.priorityLevel(),
                    incident.suspectStatus(), incident.tacticalFlags(), incident.unrecognized(),
                    incident.coordinates(), incident.fullAddress(), incident.covertNotesHistory(),
                    incident.latestReportStatus(), IncidentState.ON_SCENE, incident.needsOperatorReview(),
                    responderId, incident.declinedResponderIds(), incident.createdAt(), now,
                    incident.dispatchedAt(), incident.acceptedAt(), incident.enRouteAt(), now,
                    incident.resolvedAt(), incident.locationHistory()
                );
                incidentsById.put(onScene.incidentId(), onScene);
                log.info("Incident status updated incidentId={} responderId={} status=ON_SCENE -> state={}",
                    onScene.incidentId(), responderId, onScene.state());
                recordAssignmentEvent(onScene, responderId, "ON_SCENE", null, null);
                realtimeBroadcaster.broadcastIncidentUpdated(onScene);
                yield onScene;
            }
            case "RESOLVED" -> {
                if (responderId != null) {
                    updateResponderState(responderId, ResponderState.AVAILABLE, null, event.lat(), event.lng());
                }
                Incident resolved = new Incident(
                    incident.incidentId(), incident.sourceOrderId(), incident.victimId(),
                    incident.victimName(), incident.victimPhone(), incident.homeAddress(),
                    incident.emergencyContact(), incident.incidentCategory(), incident.priorityLevel(),
                    incident.suspectStatus(), incident.tacticalFlags(), incident.unrecognized(),
                    incident.coordinates(), incident.fullAddress(), incident.covertNotesHistory(),
                    incident.latestReportStatus(), IncidentState.RESOLVED, false,
                    responderId, incident.declinedResponderIds(), incident.createdAt(), now,
                    incident.dispatchedAt(), incident.acceptedAt(), incident.enRouteAt(), incident.onSceneAt(),
                    now, incident.locationHistory()
                );
                incidentsById.put(resolved.incidentId(), resolved);
                log.info("Incident status updated incidentId={} responderId={} status=RESOLVED -> state={}",
                    resolved.incidentId(), responderId, resolved.state());
                recordAssignmentEvent(resolved, responderId, "RESOLVED", null, null);
                realtimeBroadcaster.broadcastIncidentUpdated(resolved);
                dispatchWaitingIncidents();
                yield resolved;
            }
            default -> incident;
        };
        if (incidentRepository != null && result != null) {
            incidentRepository.save(result);
        }
        return result;
    }
    @Override
    public List<Incident> getIncidents(String stateFilter, String priorityFilter, Boolean needsReviewFilter) {
        return incidentsById.values().stream()
            .filter(inc -> stateFilter == null || stateFilter.isBlank()
                || inc.state().name().equalsIgnoreCase(stateFilter.trim()))
            .filter(inc -> priorityFilter == null || priorityFilter.isBlank()
                || inc.priorityLevel().name().equalsIgnoreCase(priorityFilter.trim()))
            .filter(inc -> needsReviewFilter == null || inc.needsOperatorReview() == needsReviewFilter)
            .sorted(Comparator
                .comparing((Incident inc) -> inc.priorityLevel().severityRank())
                .thenComparing(Incident::createdAt, Comparator.reverseOrder()))
            .toList();
    }
    @Override
    public Incident getIncidentById(String incidentId) {
        Incident incident = incidentsById.get(incidentId);
        if (incident == null && incidentRepository != null) {
            incident = incidentRepository.findById(incidentId).orElse(null);
            if (incident != null) {
                incidentsById.put(incidentId, incident);
            }
        }
        if (incident == null) {
            throw new NoSuchElementException(
                "Incident not found: " + incidentId
            );
        }
        return incident;
    }
    @Override
    public List<ResponderUnit> getResponders() {
        return respondersById.values().stream()
            .sorted(Comparator.comparing(ResponderUnit::responderId))
            .toList();
    }
    @Override
    public List<DispatchAssignment> getAssignments() {
        return List.copyOf(assignmentHistory);
    }
    @Override
    public synchronized Incident manualAssignResponder(String incidentId, String responderId) {
        Incident incident = getIncidentById(incidentId);
        ResponderUnit responder = respondersById.get(responderId);
        if (responder == null) {
            throw new NoSuchElementException("Responder not found: " + responderId);
        }
        if (responder.state() == ResponderState.OFF_DUTY) {
            throw new IllegalStateException("Responder " + responderId + " is off duty and cannot be assigned");
        }
        if (responder.state() == ResponderState.UNAVAILABLE) {
            throw new IllegalStateException("Responder " + responderId + " is unavailable ("
                + responder.unavailableReason() + ") and cannot be assigned");
        }
        if (responder.isStale(Instant.now(), presenceTimeout)) {
            throw new IllegalStateException("Responder " + responderId + " has not been heard from recently and cannot be assigned");
        }
        if ((responder.state() == ResponderState.RESERVED || responder.state() == ResponderState.BUSY)
            && responder.assignedIncidentId() != null
            && !responder.assignedIncidentId().equals(incidentId)) {
            throw new IllegalStateException("Responder " + responderId + " is already on incident "
                + responder.assignedIncidentId() + " and cannot be assigned");
        }
        String previousResponderId = incident.assignedResponderId();
        Set<String> cleanedDeclined = new LinkedHashSet<>(incident.declinedResponderIds());
        cleanedDeclined.remove(responderId);
        Incident operatorReviewed = copyIncidentWithState(
            incident,
            incident.state(),
            false,
            incident.assignedResponderId(),
            Set.copyOf(cleanedDeclined)
        );
        Incident dispatched = assignResponderToIncident(operatorReviewed, responder);
        if (previousResponderId != null && !previousResponderId.equals(responderId)) {
            // responder_service marks the old holder's dispatch REASSIGNED when it sees the new
            // assignment, so the old unit is free on its device. Free it here too, or the
            // dashboard keeps showing it RESERVED or BUSY on a call it no longer has.
            releaseFromIncident(previousResponderId, incidentId);
            recordAssignmentEvent(dispatched, previousResponderId, "REASSIGNED",
                "Reassigned by dispatcher to " + responderId, null);
        }
        if (incidentRepository != null) {
            incidentRepository.save(dispatched);
        }
        realtimeBroadcaster.broadcastIncidentUpdated(dispatched);
        return dispatched;
    }

    /** Returns a unit to AVAILABLE if it is still holding {@code incidentId}; any other state is left alone. */
    private void releaseFromIncident(String responderId, String incidentId) {
        ResponderUnit unit = respondersById.get(responderId);
        if (unit == null || !incidentId.equals(unit.assignedIncidentId())) {
            return;
        }
        if (unit.state() == ResponderState.RESERVED || unit.state() == ResponderState.BUSY) {
            updateResponderState(responderId, ResponderState.AVAILABLE, null, null, null);
        }
    }
    @Override
    public synchronized Incident triageOverride(String incidentId, TriageOverrideRequest request) {
        Incident existing = getIncidentById(incidentId);
        IncidentCategory updatedCategory = (request != null && request.incidentCategory() != null)
            ? IncidentCategory.fromString(request.incidentCategory())
            : existing.incidentCategory();
        PriorityLevel updatedPriority = (request != null && request.priorityLevel() != null)
            ? PriorityLevel.fromString(request.priorityLevel())
            : existing.priorityLevel();
        SuspectStatus updatedSuspect = (request != null && request.suspectStatus() != null)
            ? SuspectStatus.fromString(request.suspectStatus())
            : existing.suspectStatus();
        boolean clearRequested = request != null && Boolean.TRUE.equals(request.clearOperatorReview());
        boolean updatedNeedsReview = clearRequested ? false : existing.needsOperatorReview();

        Set<String> updatedDeclined = (request != null && Boolean.TRUE.equals(request.resetDeclinedResponders()))
            ? Set.of()
            : existing.declinedResponderIds();

        List<String> notes = new ArrayList<>(existing.covertNotesHistory());
        if (clearRequested && !existing.unrecognized().isEmpty()) {
            notes.add("[OPERATOR] Acknowledged unrecognized menu items: " + String.join(", ", existing.unrecognized()));
        }
        if (request != null && request.operatorNotes() != null && !request.operatorNotes().isBlank()) {
            notes.add("[OPERATOR] " + request.operatorNotes().trim());
        }

        List<String> updatedUnrecognized = clearRequested ? List.of() : existing.unrecognized();

        IncidentState updatedState = existing.state();
        if (updatedState == IncidentState.NEEDS_REVIEW && !updatedNeedsReview) {
            updatedState = IncidentState.TRIAGED;
        }
        Incident updated = new Incident(
            existing.incidentId(), existing.sourceOrderId(), existing.victimId(),
            existing.victimName(), existing.victimPhone(), existing.homeAddress(),
            existing.emergencyContact(), updatedCategory, updatedPriority, updatedSuspect,
            existing.tacticalFlags(), updatedUnrecognized, existing.coordinates(),
            existing.fullAddress(), List.copyOf(notes), existing.latestReportStatus(),
            updatedState, updatedNeedsReview, existing.assignedResponderId(),
            updatedDeclined, existing.createdAt(), Instant.now(),
            existing.dispatchedAt(), existing.acceptedAt(), existing.enRouteAt(),
            existing.onSceneAt(), existing.resolvedAt(), existing.locationHistory()
        );
        incidentsById.put(updated.incidentId(), updated);
        Incident finalIncident =
            (updated.assignedResponderId() == null && updated.state().isOpen())
                ? matchAndDispatch(updated)
                : updated;
        if (incidentRepository != null) {
            incidentRepository.save(finalIncident);
        }
        realtimeBroadcaster.broadcastIncidentUpdated(finalIncident);
        return finalIncident;
    }

    @Override
    public synchronized Incident simulateIncident(SimulateIncidentRequest request) {
        Instant now = Instant.now();
        int suffix = (int) (100 + (Math.abs(UUID.randomUUID().getLeastSignificantBits()) % 900));
        String incidentId = (request != null && request.incidentId() != null && !request.incidentId().isBlank())
            ? request.incidentId().trim()
            : "inc-calgary-" + suffix;
        String sourceOrderId = (request != null && request.sourceOrderId() != null && !request.sourceOrderId().isBlank())
            ? request.sourceOrderId().trim()
            : "ord-sim-" + suffix;
        String victimId = (request != null && request.victimId() != null && !request.victimId().isBlank())
            ? request.victimId().trim()
            : "sim-caller-" + suffix;
        String victimName = (request != null && request.victimName() != null && !request.victimName().isBlank())
            ? request.victimName().trim()
            : "Jordan Vance";
        String victimPhone = (request != null && request.victimPhone() != null && !request.victimPhone().isBlank())
            ? request.victimPhone().trim()
            : "+14035550177";
        String homeAddress = (request != null && request.homeAddress() != null && !request.homeAddress().isBlank())
            ? request.homeAddress().trim()
            : "820 17 Ave SW, Calgary, AB";
        EmergencyContact emergencyContact = (request != null && request.emergencyContact() != null)
            ? request.emergencyContact()
            : new EmergencyContact("Sam Vance", "+14035550188", "Partner");
        String category = (request != null && request.incidentCategory() != null && !request.incidentCategory().isBlank())
            ? request.incidentCategory().trim()
            : IncidentCategory.UNLAWFUL_CONFINEMENT_OR_STALKING.name();
        String priority = (request != null && request.priorityLevel() != null && !request.priorityLevel().isBlank())
            ? request.priorityLevel().trim()
            : PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE.name();
        String suspectStatus = (request != null && request.suspectStatus() != null && !request.suspectStatus().isBlank())
            ? request.suspectStatus().trim()
            : SuspectStatus.SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER.name();
        List<String> tacticalFlags = (request != null && request.tacticalFlags() != null)
            ? request.tacticalFlags()
            : List.of("SILENT_APPROACH_NO_SIRENS", "MULTIPLE_VICTIMS", "STAGE_EMS_NEARBY");
        List<String> unrecognized = (request != null && request.unrecognized() != null)
            ? request.unrecognized()
            : List.of();
        Coordinates coords = (request != null && request.coordinates() != null
            && request.coordinates().lat() != null && request.coordinates().lng() != null)
            ? request.coordinates()
            : new Coordinates(51.0379, -114.0805, 5.2, now);
        String fullAddress = (request != null && request.fullAddress() != null && !request.fullAddress().isBlank())
            ? request.fullAddress().trim()
            : "820 17 Ave SW, Calgary, AB, Suite 202 (Side stairwell entrance)";
        String rawNotes = (request != null && request.rawCovertNotes() != null && !request.rawCovertNotes().isBlank())
            ? request.rawCovertNotes().trim()
            : "Covert order decoded: LARGE VEGGIE_DELIGHT + STUFFED crust + Creamy Garlic Dip. Please do not ring buzzer — dog barks.";
        String reportStatus = (request != null && request.incidentStatus() != null && !request.incidentStatus().isBlank())
            ? request.incidentStatus().trim()
            : IncidentStatus.NEW_REPORT.name();

        IncidentDecodedEvent decodedEvent = new IncidentDecodedEvent(
            UUID.randomUUID().toString(),
            "incidents.decoded",
            now,
            incidentId,
            UUID.randomUUID().toString(),
            "orders.placed",
            sourceOrderId,
            victimId,
            victimPhone,
            victimName,
            homeAddress,
            emergencyContact,
            category,
            priority,
            suspectStatus,
            tacticalFlags,
            unrecognized,
            coords,
            fullAddress,
            rawNotes,
            reportStatus,
            now
        );

        return handleDecodedIncident(decodedEvent);
    }

    @Override
    public synchronized ResponderUnit registerResponderPresence(ResponderPresenceEvent event) {
        return handleResponderPresence(event);
    }

    @Override
    public synchronized Optional<Incident> handleCallerLocationUpdated(CallerLocationUpdatedEvent event) {
        if (event == null || event.coordinates() == null) {
            return Optional.empty();
        }
        CallerCoordinates callerCoords = event.coordinates();
        if (callerCoords.lat() == null || callerCoords.lng() == null) {
            return Optional.empty();
        }

        Optional<Incident> openOpt = findOpenIncidentForVictim(event.userId());
        if (openOpt.isEmpty() && event.orderId() != null && !event.orderId().isBlank()) {
            openOpt = incidentsById.values().stream()
                .filter(inc -> inc.state().isOpen() && event.orderId().equals(inc.sourceOrderId()))
                .findFirst();
        }
        if (openOpt.isEmpty()) {
            return Optional.empty();
        }

        Incident existing = openOpt.get();
        Instant now = Instant.now();
        Instant capturedAt = callerCoords.capturedAt() != null ? callerCoords.capturedAt() : now;
        Coordinates newCoordinates = new Coordinates(
            callerCoords.lat(),
            callerCoords.lng(),
            callerCoords.accuracyMeters(),
            capturedAt
        );

        List<LocationBreadcrumb> updatedHistory = appendBreadcrumbIfMoved(
            existing.locationHistory(),
            new LocationBreadcrumb(
                callerCoords.lat(),
                callerCoords.lng(),
                callerCoords.accuracyMeters(),
                capturedAt
            )
        );

        double movedKm = (existing.coordinates() != null
            && existing.coordinates().lat() != null
            && existing.coordinates().lng() != null)
            ? haversineDistanceKm(
                existing.coordinates().lat(),
                existing.coordinates().lng(),
                callerCoords.lat(),
                callerCoords.lng()
            )
            : Double.MAX_VALUE;

        Incident updated = new Incident(
            existing.incidentId(),
            existing.sourceOrderId(),
            existing.victimId(),
            existing.victimName(),
            existing.victimPhone(),
            existing.homeAddress(),
            existing.emergencyContact(),
            existing.incidentCategory(),
            existing.priorityLevel(),
            existing.suspectStatus(),
            existing.tacticalFlags(),
            existing.unrecognized(),
            newCoordinates,
            existing.fullAddress(),
            existing.covertNotesHistory(),
            existing.latestReportStatus(),
            existing.state(),
            existing.needsOperatorReview(),
            existing.assignedResponderId(),
            existing.declinedResponderIds(),
            existing.createdAt(),
            now,
            existing.dispatchedAt(),
            existing.acceptedAt(),
            existing.enRouteAt(),
            existing.onSceneAt(),
            existing.resolvedAt(),
            updatedHistory
        );

        incidentsById.put(updated.incidentId(), updated);
        if (incidentRepository != null) {
            incidentRepository.save(updated);
        }

        if (updated.assignedResponderId() != null && movedKm >= SIGNIFICANT_REDISPATCH_MOVEMENT_KM) {
            ResponderUnit assignedUnit = respondersById.get(updated.assignedResponderId());
            Double distanceKm = assignedUnit != null
                ? responderMatchingStrategy.computeDistanceKm(updated.coordinates(), assignedUnit)
                : null;
            publishDispatchAssignment(updated, updated.assignedResponderId(), distanceKm);
        }

        IncidentLocationUpdatedPayload locationPayload = new IncidentLocationUpdatedPayload(
            updated.incidentId(),
            updated.victimId(),
            updated.sourceOrderId(),
            updated.coordinates(),
            updated.locationHistory(),
            now
        );
        realtimeBroadcaster.broadcastIncidentLocationUpdated(locationPayload);
        realtimeBroadcaster.broadcastIncidentUpdated(updated);
        return Optional.of(updated);
    }

    private List<LocationBreadcrumb> appendBreadcrumbIfMoved(
        List<LocationBreadcrumb> current,
        LocationBreadcrumb candidate
    ) {
        List<LocationBreadcrumb> list = new ArrayList<>(current != null ? current : List.of());
        if (!list.isEmpty()) {
            LocationBreadcrumb last = list.get(list.size() - 1);
            if (last.lat() != null && last.lng() != null && candidate.lat() != null && candidate.lng() != null) {
                double distKm = haversineDistanceKm(last.lat(), last.lng(), candidate.lat(), candidate.lng());
                if (distKm < MIN_BREADCRUMB_DISTANCE_KM) {
                    list.set(list.size() - 1, candidate);
                    return List.copyOf(list);
                }
            }
        }
        list.add(candidate);
        if (list.size() > MAX_LOCATION_HISTORY_POINTS) {
            list = new ArrayList<>(list.subList(list.size() - MAX_LOCATION_HISTORY_POINTS, list.size()));
        }
        return List.copyOf(list);
    }
    private Incident mergeSituationUpdate(
        Incident existing,
        IncidentDecodedEvent update,
        IncidentCategory newCategory,
        PriorityLevel newPriority,
        SuspectStatus newSuspectStatus,
        IncidentStatus reportStatus
    ) {
        Set<String> mergedFlags = new LinkedHashSet<>(existing.tacticalFlags());
        if (update.tacticalFlags() != null) {
            mergedFlags.addAll(update.tacticalFlags());
        }

        PriorityLevel effectivePriority = PriorityLevel.highest(existing.priorityLevel(), newPriority);
        boolean needsReview = existing.needsOperatorReview();

        if (reportStatus == IncidentStatus.COERCION_DURESS_ESCALATION) {
            effectivePriority = PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE;
            mergedFlags.add(FLAG_COERCION_DURESS_ALERT);
            needsReview = true;
        }

        Set<String> mergedUnrecognized = new LinkedHashSet<>(existing.unrecognized());
        if (update.unrecognized() != null && !update.unrecognized().isEmpty()) {
            mergedUnrecognized.addAll(update.unrecognized());
            needsReview = true;
        }

        List<String> mergedNotes = new ArrayList<>(existing.covertNotesHistory());
        if (update.rawCovertNotes() != null && !update.rawCovertNotes().isBlank()) {
            mergedNotes.add(update.rawCovertNotes().trim());
        }

        IncidentCategory effectiveCategory =
            (existing.incidentCategory() == IncidentCategory.UNCLASSIFIED_SILENT_ALARM
                && newCategory != IncidentCategory.UNCLASSIFIED_SILENT_ALARM)
                ? newCategory
                : existing.incidentCategory();

        SuspectStatus effectiveSuspect = (newSuspectStatus != SuspectStatus.UNKNOWN)
            ? newSuspectStatus
            : existing.suspectStatus();

        Coordinates effectiveCoords = update.coordinates() != null ? update.coordinates() : existing.coordinates();
        List<LocationBreadcrumb> mergedHistory = existing.locationHistory();
        if (update.coordinates() != null && update.coordinates().lat() != null && update.coordinates().lng() != null) {
            mergedHistory = appendBreadcrumbIfMoved(
                existing.locationHistory(),
                new LocationBreadcrumb(
                    update.coordinates().lat(),
                    update.coordinates().lng(),
                    update.coordinates().accuracyMeters(),
                    update.coordinates().capturedAt() != null ? update.coordinates().capturedAt() : Instant.now()
                )
            );
        }
        String effectiveAddress = (update.fullAddress() != null && !update.fullAddress().isBlank())
            ? update.fullAddress()
            : existing.fullAddress();

        Incident merged = new Incident(
            existing.incidentId(),
            update.sourceOrderId() != null ? update.sourceOrderId() : existing.sourceOrderId(),
            existing.victimId(),
            existing.victimName(),
            existing.victimPhone(),
            existing.homeAddress(),
            existing.emergencyContact(),
            effectiveCategory,
            effectivePriority,
            effectiveSuspect,
            List.copyOf(mergedFlags),
            List.copyOf(mergedUnrecognized),
            effectiveCoords,
            effectiveAddress,
            List.copyOf(mergedNotes),
            reportStatus,
            existing.state(),
            needsReview,
            existing.assignedResponderId(),
            existing.declinedResponderIds(),
            existing.createdAt(),
            Instant.now(),
            existing.dispatchedAt(),
            existing.acceptedAt(),
            existing.enRouteAt(),
            existing.onSceneAt(),
            existing.resolvedAt(),
            mergedHistory
        );
        incidentsById.put(merged.incidentId(), merged);
        logStructuredAlert(merged);
        if (merged.assignedResponderId() != null) {
            if (incidentRepository != null) {
                incidentRepository.save(merged);
            }
            publishDispatchAssignment(
                merged,
                merged.assignedResponderId(),
                null
            );
            realtimeBroadcaster.broadcastIncidentUpdated(merged);
            return merged;
        }
        Incident finalMerged = matchAndDispatch(merged);
        if (incidentRepository != null) {
            incidentRepository.save(finalMerged);
        }
        realtimeBroadcaster.broadcastIncidentUpdated(finalMerged);
        return finalMerged;
    }
    private Incident handleVerifiedCancellation(Incident existing) {
        if (existing.assignedResponderId() != null) {
            updateResponderState(existing.assignedResponderId(), ResponderState.AVAILABLE, null, null, null);
            // Stand the unit down on its own device too, or it keeps working a cancelled call.
            publishDispatchWithdrawn(existing.incidentId(), existing.sourceOrderId(),
                existing.assignedResponderId(), WITHDRAWN_CALLER_CANCELLED);
        }
        Instant now = Instant.now();
        List<String> notes = new ArrayList<>(existing.covertNotesHistory());
        notes.add("[SYSTEM] Order cancelled by caller with verified safe PIN; incident closed.");
        Incident cancelled = new Incident(
            existing.incidentId(), existing.sourceOrderId(), existing.victimId(),
            existing.victimName(), existing.victimPhone(), existing.homeAddress(),
            existing.emergencyContact(), existing.incidentCategory(), existing.priorityLevel(),
            existing.suspectStatus(), existing.tacticalFlags(), existing.unrecognized(),
            existing.coordinates(), existing.fullAddress(), List.copyOf(notes),
            IncidentStatus.CANCELLATION_REQUESTED, IncidentState.RESOLVED, false,
            existing.assignedResponderId(), existing.declinedResponderIds(),
            existing.createdAt(), now, existing.dispatchedAt(), existing.acceptedAt(),
            existing.enRouteAt(), existing.onSceneAt(), now, existing.locationHistory()
        );
        incidentsById.put(cancelled.incidentId(), cancelled);
        if (incidentRepository != null) {
            incidentRepository.save(cancelled);
        }
        recordAssignmentEvent(
            cancelled,
            existing.assignedResponderId() != null ? existing.assignedResponderId() : "UNASSIGNED",
            "CANCELLED",
            "Verified caller PIN cancellation — unit stood down",
            null
        );
        realtimeBroadcaster.broadcastIncidentUpdated(cancelled);
        dispatchWaitingIncidents();
        return cancelled;
    }
    private Incident matchAndDispatch(Incident incident) {
        Optional<ResponderUnit> matchedOpt = responderMatchingStrategy.selectResponder(incident, reachableResponders());
        if (matchedOpt.isEmpty()) {
            IncidentState waitingState = incident.needsOperatorReview()
                ? IncidentState.NEEDS_REVIEW
                : IncidentState.AWAITING_RESPONDER;
            Incident waiting = copyIncidentWithState(
                incident,
                waitingState,
                incident.needsOperatorReview(),
                null,
                incident.declinedResponderIds()
            );
            incidentsById.put(waiting.incidentId(), waiting);
            log.info("No AVAILABLE responder for incidentId={} -> state={}", waiting.incidentId(), waiting.state());
            return waiting;
        }
        return assignResponderToIncident(incident, matchedOpt.get());
    }

    private Incident assignResponderToIncident(Incident incident, ResponderUnit responder) {
        Instant now = Instant.now();
        Double distanceKm = responderMatchingStrategy.computeDistanceKm(incident.coordinates(), responder);

        // Reserve responder
        updateResponderState(
            responder.responderId(),
            ResponderState.RESERVED,
            incident.incidentId(),
            responder.lat(),
            responder.lng()
        );

        Incident dispatched = new Incident(
            incident.incidentId(), incident.sourceOrderId(), incident.victimId(),
            incident.victimName(), incident.victimPhone(), incident.homeAddress(),
            incident.emergencyContact(), incident.incidentCategory(), incident.priorityLevel(),
            incident.suspectStatus(), incident.tacticalFlags(), incident.unrecognized(),
            incident.coordinates(), incident.fullAddress(), incident.covertNotesHistory(),
            incident.latestReportStatus(), IncidentState.DISPATCHED, incident.needsOperatorReview(),
            responder.responderId(), incident.declinedResponderIds(),
            incident.createdAt(), now, now, incident.acceptedAt(),
            incident.enRouteAt(), incident.onSceneAt(), incident.resolvedAt(), incident.locationHistory()
        );
        incidentsById.put(dispatched.incidentId(), dispatched);

        publishDispatchAssignment(dispatched, responder.responderId(), distanceKm);
        return dispatched;
    }

    private void publishDispatchWithdrawn(String incidentId, String orderId, String responderId, String reason) {
        dispatchEventPublisher.publishDispatchWithdrawn(new DispatchWithdrawnEvent(
            UUID.randomUUID().toString(),
            "dispatches.withdrawn",
            Instant.now(),
            incidentId,
            orderId,
            responderId,
            reason
        ));
    }

    private void publishDispatchAssignment(Incident incident, String responderId, Double distanceKm) {
        LocationPoint locationPoint = incident.coordinates() != null
            ? new LocationPoint(incident.coordinates().lat(), incident.coordinates().lng(), incident.fullAddress())
            : new LocationPoint(null, null, incident.fullAddress());

        SubjectInfo subject = new SubjectInfo(
            incident.victimId(),
            incident.victimName(),
            incident.victimPhone(),
            incident.homeAddress(),
            incident.emergencyContact()
        );

        DispatchAssignedEvent assignedEvent = new DispatchAssignedEvent(
            UUID.randomUUID().toString(),
            "dispatches.assigned",
            Instant.now(),
            incident.incidentId(),
            incident.sourceOrderId(),
            responderId,
            incident.priorityLevel().name(),
            incident.incidentCategory().name(),
            incident.suspectStatus().name(),
            incident.tacticalFlags(),
            locationPoint,
            subject
        );

        recordAssignmentEvent(incident, responderId, "DISPATCHED", null, distanceKm);
        dispatchEventPublisher.publishDispatchAssigned(assignedEvent);
    }

    private void recordAssignmentEvent(
        Incident incident,
        String responderId,
        String status,
        String reason,
        Double distanceKm
    ) {
        Instant now = Instant.now();
        DispatchAssignment assignment = new DispatchAssignment(
            UUID.randomUUID().toString(),
            incident.incidentId(),
            incident.sourceOrderId(),
            responderId,
            incident.priorityLevel(),
            incident.incidentCategory(),
            status,
            reason,
            distanceKm,
            incident.dispatchedAt() != null ? incident.dispatchedAt() : now,
            now
        );
        if (dispatchAssignmentRepository != null) {
            dispatchAssignmentRepository.save(assignment);
        }
        assignmentHistory.add(assignment);
        realtimeBroadcaster.broadcastDispatchAssigned(assignment);
    }
    private void dispatchWaitingIncidents() {
        List<Incident> waitingList = incidentsById.values().stream()
            .filter(inc -> inc.assignedResponderId() == null
                && (inc.state() == IncidentState.AWAITING_RESPONDER
                    || inc.state() == IncidentState.TRIAGED
                    || inc.state() == IncidentState.NEEDS_REVIEW))
            .sorted(Comparator
                .comparing((Incident inc) -> inc.priorityLevel().severityRank())
                .thenComparing(Incident::createdAt))
            .toList();
        for (Incident waiting : waitingList) {
            if (responderMatchingStrategy.selectResponder(
                    waiting,
                    respondersById.values()
                ).isPresent()) {
                Incident dispatched = matchAndDispatch(waiting);
                if (incidentRepository != null) {
                    incidentRepository.save(dispatched);
                }
                realtimeBroadcaster.broadcastIncidentUpdated(dispatched);
            }
        }
    }
    private Optional<Incident> findOpenIncidentForVictim(String victimId) {
        if (victimId == null || victimId.isBlank()) {
            return Optional.empty();
        }
        return incidentsById.values().stream()
            .filter(inc -> victimId.equals(inc.victimId()) && inc.state().isOpen())
            .findFirst();
    }
    private void updateResponderState(
        String responderId,
        ResponderState newState,
        String assignedIncidentId,
        Double lat,
        Double lng
    ) {
        ResponderUnit updated = respondersById.compute(responderId, (id, existing) -> new ResponderUnit(
            id,
            existing != null ? existing.callsign() : id,
            newState,
            lat != null ? lat : (existing != null ? existing.lat() : null),
            lng != null ? lng : (existing != null ? existing.lng() : null),
            assignedIncidentId,
            Instant.now(),
            existing != null ? existing.lastSeenAt() : null,
            null,
            null
        ));
        if (responderRepository != null) {
            responderRepository.save(updated);
        }
        realtimeBroadcaster.broadcastResponderUpdated(updated);
    }

    /** On duty but unable to take work until {@code until} or until the responder is ready (#46). */
    private void markUnavailable(String responderId, String reason, Instant until, Double lat, Double lng) {
        Instant now = Instant.now();
        ResponderUnit updated = respondersById.compute(responderId, (id, existing) -> new ResponderUnit(
            id,
            existing != null ? existing.callsign() : id,
            ResponderState.UNAVAILABLE,
            lat != null ? lat : (existing != null ? existing.lat() : null),
            lng != null ? lng : (existing != null ? existing.lng() : null),
            null,
            now,
            now,
            reason,
            until
        ));
        if (responderRepository != null) {
            responderRepository.save(updated);
        }
        log.info("Responder {} unavailable until {}: {}", responderId, until, reason);
        realtimeBroadcaster.broadcastResponderUpdated(updated);
    }

    /** Record that the responder's device was just heard from, without changing its state. */
    private void markSeen(String responderId, Instant now) {
        ResponderUnit existing = respondersById.get(responderId);
        if (existing == null) {
            return;
        }
        ResponderUnit seen = new ResponderUnit(
            existing.responderId(), existing.callsign(), existing.state(), existing.lat(), existing.lng(),
            existing.assignedIncidentId(), existing.updatedAt(), now,
            existing.unavailableReason(), existing.unavailableUntil()
        );
        respondersById.put(responderId, seen);
        if (responderRepository != null) {
            responderRepository.save(seen);
        }
    }

    /** Units whose device has reported within the presence timeout; the only ones worth matching. */
    private List<ResponderUnit> reachableResponders() {
        Instant now = Instant.now();
        return respondersById.values().stream()
            .filter(unit -> !unit.isStale(now, presenceTimeout))
            .toList();
    }

    /**
     * Stop trusting units that went silent, and release units whose mid-call issue window has
     * passed (GitHub #42, #46).
     *
     * <p>A silent AVAILABLE, RESERVED or UNAVAILABLE unit is taken off duty exactly as if it had
     * signed off, so an incident it was being offered is re-matched. A silent BUSY unit is left
     * alone: it has accepted a call and may simply be driving through poor coverage, and pulling
     * the call from it would do more harm than good; its own status updates still arrive when
     * coverage returns.
     */
    @Scheduled(
        initialDelayString = "${command-center.responders.sweep-interval-ms:5000}",
        fixedDelayString = "${command-center.responders.sweep-interval-ms:5000}"
    )
    public synchronized void sweepResponderPresence() {
        Instant now = Instant.now();
        for (ResponderUnit unit : List.copyOf(respondersById.values())) {
            ResponderState state = unit.state();
            if (holdsNoIncident(unit)) {
                // Safety net: a unit must never look committed to a call it no longer has.
                log.warn("Responder {} was {} on incident {} it no longer holds; releasing it",
                    unit.responderId(), state, unit.assignedIncidentId());
                if (unit.assignedIncidentId() != null) {
                    Incident held = incidentsById.get(unit.assignedIncidentId());
                    publishDispatchWithdrawn(unit.assignedIncidentId(),
                        held != null ? held.sourceOrderId() : null, unit.responderId(), WITHDRAWN_RELEASED);
                }
                updateResponderState(unit.responderId(), ResponderState.AVAILABLE, null, null, null);
                dispatchWaitingIncidents();
                continue;
            }
            if (state == ResponderState.OFF_DUTY || state == ResponderState.BUSY) {
                continue;
            }
            if (unit.isStale(now, presenceTimeout)) {
                log.warn("Responder {} not heard from since {} (timeout {}); taking it off duty",
                    unit.responderId(), unit.lastSeenAt(), presenceTimeout);
                handleResponderPresence(new ResponderPresenceEvent(
                    UUID.randomUUID().toString(), PRESENCE_TIMED_OUT, now,
                    unit.responderId(), unit.callsign(), "OFF_DUTY", null, null
                ));
            } else if (state == ResponderState.UNAVAILABLE
                && unit.unavailableUntil() != null
                && !now.isBefore(unit.unavailableUntil())) {
                log.info("Responder {} mid-call issue window elapsed; available again", unit.responderId());
                updateResponderState(unit.responderId(), ResponderState.AVAILABLE, null, null, null);
                dispatchWaitingIncidents();
            }
        }
    }
    /** RESERVED or BUSY on an incident that is closed, gone, or now assigned to another unit. */
    private boolean holdsNoIncident(ResponderUnit unit) {
        if (unit.state() != ResponderState.RESERVED && unit.state() != ResponderState.BUSY) {
            return false;
        }
        if (unit.assignedIncidentId() == null) {
            return true;
        }
        Incident held = incidentsById.get(unit.assignedIncidentId());
        return held == null
            || !held.state().isOpen()
            || !unit.responderId().equals(held.assignedResponderId());
    }
    private Incident copyIncidentWithState(
        Incident incident,
        IncidentState newState,
        boolean needsReview,
        String assignedResponderId,
        Set<String> declinedResponderIds
    ) {
        return new Incident(
            incident.incidentId(), incident.sourceOrderId(), incident.victimId(),
            incident.victimName(), incident.victimPhone(), incident.homeAddress(),
            incident.emergencyContact(), incident.incidentCategory(), incident.priorityLevel(),
            incident.suspectStatus(), incident.tacticalFlags(), incident.unrecognized(),
            incident.coordinates(), incident.fullAddress(), incident.covertNotesHistory(),
            incident.latestReportStatus(), newState, needsReview, assignedResponderId,
            declinedResponderIds, incident.createdAt(), Instant.now(),
            incident.dispatchedAt(), incident.acceptedAt(), incident.enRouteAt(),
            incident.onSceneAt(), incident.resolvedAt(), incident.locationHistory()
        );
    }

    private void logStructuredAlert(Incident incident) {
        if (incident.priorityLevel() == PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE) {
            log.warn(
                "CRITICAL INCIDENT ALERT incidentId={} orderId={} victimId={} category={} priority={} suspect={} flags={} state={}",
                incident.incidentId(),
                incident.sourceOrderId(),
                incident.victimId(),
                incident.incidentCategory(),
                incident.priorityLevel(),
                incident.suspectStatus(),
                incident.tacticalFlags(),
                incident.state()
            );
        } else {
            log.info(
                "INCIDENT TRIAGED incidentId={} orderId={} victimId={} category={} priority={} suspect={} flags={} state={}",
                incident.incidentId(),
                incident.sourceOrderId(),
                incident.victimId(),
                incident.incidentCategory(),
                incident.priorityLevel(),
                incident.suspectStatus(),
                incident.tacticalFlags(),
                incident.state()
            );
        }
    }

    public static double haversineDistanceKm(double lat1, double lng1, double lat2, double lng2) {
        return HaversineNearestResponderStrategy.haversineDistanceKm(lat1, lng1, lat2, lng2);
    }
}