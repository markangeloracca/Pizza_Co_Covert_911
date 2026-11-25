package com.pizzaco.responder.controller;

import com.pizzaco.responder.messaging.ResponderSocketIoBroadcaster;
import com.pizzaco.responder.service.ResponderDispatchOperations;
import io.swagger.v3.oas.annotations.Hidden;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.async.DeferredResult;

/**
 * Engine.IO v4 / Socket.IO v4 transport endpoint ({@code /api/v1/responders/socket.io}) serving
 * live dispatch alerts to {@code responder_web_app}, mounted under the existing
 * {@code /api/v1/responders/**} gateway route so every request already requires a verified
 * Keycloak token with ROLE_RESPONDER (see api-gateway's SecurityConfig) — unlike
 * command_center_service's equivalent endpoint, which the gateway leaves open.
 */
@Hidden
@RestController
@RequestMapping({"/api/v1/responders/socket.io", "/api/v1/responders/socket.io/"})
@CrossOrigin(
    origins = "*",
    allowedHeaders = "*",
    methods = {RequestMethod.GET, RequestMethod.POST, RequestMethod.OPTIONS}
)
public class ResponderSocketIoController {

    private final ResponderSocketIoBroadcaster broadcaster;
    private final ResponderDispatchOperations responderDispatchOperations;

    public ResponderSocketIoController(
        ResponderSocketIoBroadcaster broadcaster,
        ResponderDispatchOperations responderDispatchOperations
    ) {
        this.broadcaster = broadcaster;
        this.responderDispatchOperations = responderDispatchOperations;
    }

    @GetMapping
    public DeferredResult<ResponseEntity<String>> onPollingGet(
        @RequestHeader("X-User-Id") String responderId,
        @RequestParam(value = "sid", required = false) String sid
    ) {
        return broadcaster.handlePollingGet(responderId, sid);
    }

    @PostMapping
    public ResponseEntity<String> onPollingPost(
        @RequestHeader("X-User-Id") String responderId,
        @RequestParam(value = "sid", required = false) String sid,
        @RequestBody(required = false) String body
    ) {
        return broadcaster.handlePollingPost(
            responderId,
            sid,
            body,
            () -> responderDispatchOperations.getDispatchesForResponder(responderId)
        );
    }
}
