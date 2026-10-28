package com.pizzaco.orderservice.controller;

import java.util.List;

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

import com.pizzaco.orderservice.messaging.ResponderNotificationHub;
import com.pizzaco.orderservice.model.ResponderModels.DispatchDecisionRequest;
import com.pizzaco.orderservice.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.orderservice.model.ResponderModels.DispatchStatusUpdateRequest;
import com.pizzaco.orderservice.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.orderservice.model.ResponderModels.ResponderPresenceEvent;
import com.pizzaco.orderservice.model.ResponderModels.ResponderPresenceRequest;
import com.pizzaco.orderservice.service.ResponderDispatchOperations;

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
        description = "Publishes ACCEPTED on dispatches.status-changed and advances the customer's pizza order status to IN_THE_OVEN."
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
        description = "Status only moves forward (409 otherwise). Publishes on dispatches.status-changed and advances the covert pizza tracker status."
    )
    public DispatchStatusChangedEvent updateDispatchStatus(
        @PathVariable("dispatchId") String dispatchId,
        @RequestHeader("X-User-Id") String responderId,
        @RequestBody DispatchStatusUpdateRequest request
    ) {
        return responderDispatchOperations.updateDispatchStatus(responderId, dispatchId, request);
    }
}
