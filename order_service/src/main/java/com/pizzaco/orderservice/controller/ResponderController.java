package com.pizzaco.orderservice.controller;

import com.pizzaco.orderservice.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.orderservice.model.ResponderModels.DispatchDecisionRequest;
import com.pizzaco.orderservice.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.orderservice.model.ResponderModels.DispatchStatusUpdateRequest;
import com.pizzaco.orderservice.model.ResponderModels.ResponderPresenceEvent;
import com.pizzaco.orderservice.model.ResponderModels.ResponderPresenceRequest;
import com.pizzaco.orderservice.service.ResponderDispatchOperations;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/responders")
@Tag(name = "3. Field Responders", description = "Responder duty presence, assigned dispatches, accept/decline, and scene status updates")
public class ResponderController {

    private final ResponderDispatchOperations responderDispatchOperations;

    public ResponderController(ResponderDispatchOperations responderDispatchOperations) {
        this.responderDispatchOperations = responderDispatchOperations;
    }

    @PostMapping("/presence")
    @Operation(
        summary = "Update responder duty status and live GPS location",
        description = "Publishes a log-compacted ResponderPresenceEvent to responders.presence-updated."
    )
    public ResponderPresenceEvent updatePresence(
        @RequestHeader(value = "X-User-Id", defaultValue = "responder1") String responderId,
        @RequestHeader(value = "X-Responder-Callsign", defaultValue = "UNIT-101") String callsign,
        @RequestBody ResponderPresenceRequest request
    ) {
        return responderDispatchOperations.updatePresence(responderId, callsign, request);
    }

    @GetMapping("/dispatches")
    @Operation(
        summary = "List active dispatches assigned to the responder",
        description = "Returns dispatches received from dispatches.assigned for the responder."
    )
    public List<DispatchAssignedEvent> getAssignedDispatches(
        @RequestHeader(value = "X-User-Id", defaultValue = "responder1") String responderId
    ) {
        return responderDispatchOperations.getDispatchesForResponder(responderId);
    }

    @PostMapping("/dispatches/{dispatchId}/accept")
    @Operation(
        summary = "Accept a dispatch assignment",
        description = "Publishes ACCEPTED on dispatches.status-changed and advances the customer's pizza order status to IN_THE_OVEN."
    )
    public DispatchStatusChangedEvent acceptDispatch(
        @PathVariable("dispatchId") String dispatchId,
        @RequestHeader(value = "X-User-Id", defaultValue = "responder1") String responderId,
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
        @RequestHeader(value = "X-User-Id", defaultValue = "responder1") String responderId,
        @RequestBody(required = false) DispatchDecisionRequest request
    ) {
        return responderDispatchOperations.declineDispatch(responderId, dispatchId, request);
    }

    @PatchMapping("/dispatches/{dispatchId}/status")
    @Operation(
        summary = "Update responder dispatch status (EN_ROUTE, ON_SCENE, RESOLVED)",
        description = "Publishes status updates on dispatches.status-changed and advances the covert pizza tracker status."
    )
    public DispatchStatusChangedEvent updateDispatchStatus(
        @PathVariable("dispatchId") String dispatchId,
        @RequestHeader(value = "X-User-Id", defaultValue = "responder1") String responderId,
        @RequestBody DispatchStatusUpdateRequest request
    ) {
        return responderDispatchOperations.updateDispatchStatus(responderId, dispatchId, request);
    }
}
