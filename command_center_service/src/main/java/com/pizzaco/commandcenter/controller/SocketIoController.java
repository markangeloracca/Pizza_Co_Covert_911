package com.pizzaco.commandcenter.controller;

import com.pizzaco.commandcenter.messaging.SocketIoRealtimeBroadcaster;
import io.swagger.v3.oas.annotations.Hidden;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.async.DeferredResult;

/**
 * Engine.IO v4 / Socket.IO v4 transport endpoint ({@code /socket.io}) serving
 * real-time incident, responder, and dispatch updates to {@code command_center_web_app}.
 */
@Hidden
@RestController
@RequestMapping({"/socket.io", "/socket.io/"})
@CrossOrigin(
    origins = "*",
    allowedHeaders = "*",
    methods = {RequestMethod.GET, RequestMethod.POST, RequestMethod.OPTIONS}
)
public class SocketIoController {

    private final SocketIoRealtimeBroadcaster socketIoBroadcaster;

    public SocketIoController(SocketIoRealtimeBroadcaster socketIoBroadcaster) {
        this.socketIoBroadcaster = socketIoBroadcaster;
    }

    @GetMapping
    public DeferredResult<ResponseEntity<String>> onPollingGet(
        @RequestParam(value = "sid", required = false) String sid
    ) {
        return socketIoBroadcaster.handlePollingGet(sid);
    }

    @PostMapping
    public ResponseEntity<String> onPollingPost(
        @RequestParam(value = "sid", required = false) String sid,
        @RequestBody(required = false) String body
    ) {
        return socketIoBroadcaster.handlePollingPost(sid, body);
    }
}
