package com.pizzaco.responder.controller;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.pizzaco.responder.messaging.ResponderNotificationHub;
import com.pizzaco.responder.model.ResponderModels.DispatchDecisionRequest;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusUpdateRequest;
import com.pizzaco.responder.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceEvent;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceRequest;
import com.pizzaco.responder.service.ResponderDispatchOperations;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * Responder APIs. {@code X-User-Id} / {@code X-Responder-Callsign} are set by api-gateway from the
 * responder's verified Keycloak token (ROLE_RESPONDER); a dispatch id is the incident id.
 */
@RestController
@RequestMapping("/api/v1/responders")
@Tag(name = "3. Field Responders", description = "Responder duty presence, live dispatch alerts, accept/decline, and scene status updates")
public class ResponderController {

    private final ResponderDispatchOperations responderDispatchOperations;
    private final ResponderNotificationHub notificationHub;

    public ResponderController(
        ResponderDispatchOperations responderDispatchOperations,
        ResponderNotificationHub notificationHub
    ) {
        this.responderDispatchOperations = responderDispatchOperations;
        this.notificationHub = notificationHub;
    }

    @PostMapping("/session/login")
    @Operation(
        summary = "Log the start of a responder's shift",
        description = "Called right after sign-in. Marks the start of the shift that /session/logout will later archive."
    )
    public Map<String, Object> logSessionLogin(@RequestHeader("X-User-Id") String responderId) {
        responderDispatchOperations.recordLogin(responderId);
        return Map.of("status", "logged", "eventType", "LOGIN", "responderId", responderId, "occurredAt", Instant.now().toString());
    }

    @PostMapping("/session/logout")
    @Operation(
        summary = "Log the end of a responder's shift and archive the full action report",
        description = "Called right before sign-out, while the token is still valid. Archives everything logged "
            + "since the matching /session/login into responder_shift_archive."
    )
    public Map<String, Object> logSessionLogout(
        @RequestHeader("X-User-Id") String responderId,
        @RequestHeader(value = "X-User-Name", required = false) String responderName,
        @RequestHeader(value = "X-Responder-Callsign", required = false) String callsign
    ) {
        responderDispatchOperations.recordLogout(responderId, responderName, callsign);
        return Map.of("status", "logged", "eventType", "LOGOUT", "responderId", responderId, "occurredAt", Instant.now().toString());
    }

    @PostMapping("/presence")
    @Operation(
        summary = "Update responder duty status and live GPS location",
        description = "Publishes a log-compacted ResponderPresenceEvent to responders.presence-updated. status is AVAILABLE or OFF_DUTY."
    )
    public ResponderPresenceEvent updatePresence(
        @RequestHeader("X-User-Id") String responderId,
        @RequestHeader(value = "X-Responder-Callsign", required = false) String callsign,
        @RequestBody ResponderPresenceRequest request
    ) {
        return responderDispatchOperations.updatePresence(responderId, callsign, request);
    }

    @GetMapping(path = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(
        summary = "Live dispatch alerts (Server-Sent Events)",
        description = "Streams `snapshot` on connect, then `dispatch:assigned`, `dispatch:updated` and `dispatch:revoked` as they happen."
    )
    public SseEmitter streamDispatches(@RequestHeader("X-User-Id") String responderId) {
        return notificationHub.connect(responderId, responderDispatchOperations.getDispatchesForResponder(responderId));
    }

    @GetMapping("/dispatches")
    @Operation(
        summary = "List the responder's dispatches",
        description = "Dispatches received from dispatches.assigned with their current status and history; active ones first."
    )
    public List<ResponderDispatchView> getAssignedDispatches(@RequestHeader("X-User-Id") String responderId) {
        return responderDispatchOperations.getDispatchesForResponder(responderId);
    }

    @PostMapping("/dispatches/{dispatchId}/accept")
    @Operation(
        summary = "Accept a dispatch assignment",
        description = "Publishes ACCEPTED on dispatches.status-changed; order_service moves the caller's pizza tracker to IN_THE_OVEN."
    )
    public DispatchStatusChangedEvent acceptDispatch(
        @PathVariable("dispatchId") String dispatchId,
        @RequestHeader("X-User-Id") String responderId,
        @RequestBody(required = false) DispatchDecisionRequest request
    ) {
        return responderDispatchOperations.acceptDispatch(responderId, dispatchId, request);
    }

    @PostMapping("/dispatches/{dispatchId}/decline")
    @Operation(
        summary = "Decline / reject a dispatch assignment",
        description = "Publishes DECLINED on dispatches.status-changed so the Command Center reassigns the nearest available responder."
    )
    public DispatchStatusChangedEvent declineDispatch(
        @PathVariable("dispatchId") String dispatchId,
        @RequestHeader("X-User-Id") String responderId,
        @RequestBody(required = false) DispatchDecisionRequest request
    ) {
        return responderDispatchOperations.declineDispatch(responderId, dispatchId, request);
    }

    @PatchMapping("/dispatches/{dispatchId}/status")
    @Operation(
        summary = "Update responder dispatch status (ACCEPTED, EN_ROUTE, ON_SCENE, RESOLVED, DECLINED)",
        description = "Status only moves forward (409 otherwise). Publishes on dispatches.status-changed, which the command center and the pizza tracker follow."
    )
    public DispatchStatusChangedEvent updateDispatchStatus(
        @PathVariable("dispatchId") String dispatchId,
        @RequestHeader("X-User-Id") String responderId,
        @RequestBody DispatchStatusUpdateRequest request
    ) {
        return responderDispatchOperations.updateDispatchStatus(responderId, dispatchId, request);
    }
}
