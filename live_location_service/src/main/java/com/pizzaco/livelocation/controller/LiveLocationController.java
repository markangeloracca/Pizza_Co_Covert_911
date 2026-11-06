package com.pizzaco.livelocation.controller;

import com.pizzaco.livelocation.model.LiveLocationModels.CallerLocationUpdatedEvent;
import com.pizzaco.livelocation.model.LiveLocationModels.LocationPingAck;
import com.pizzaco.livelocation.model.LiveLocationModels.LocationPingRequest;
import com.pizzaco.livelocation.service.LiveLocationOperations;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Covert customer delivery coordinate endpoints.
 *
 * <p>{@code X-User-Id} is injected by {@code api-gateway} from the verified Keycloak JWT.
 */
@RestController
@RequestMapping("/api/v1/locations")
@Tag(name = "1. Delivery Pin Updates", description = "Live customer delivery coordinate updates relayed to Kafka")
public class LiveLocationController {

    private final LiveLocationOperations liveLocationOperations;

    public LiveLocationController(LiveLocationOperations liveLocationOperations) {
        this.liveLocationOperations = liveLocationOperations;
    }

    @PostMapping("/ping")
    @Operation(
        summary = "Record a live delivery pin coordinate update",
        description = "Validates, persists, and publishes a log-compacted CallerLocationUpdatedEvent to callers.location-updated."
    )
    public ResponseEntity<LocationPingAck> recordLocationPing(
        @RequestHeader(value = "X-User-Id", defaultValue = "customer1") String userId,
        @RequestBody LocationPingRequest request
    ) {
        LocationPingAck ack = liveLocationOperations.recordLocationPing(userId, request);
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(ack);
    }

    @GetMapping("/orders/{orderId}/latest")
    @Operation(
        summary = "Get the latest recorded delivery pin for an order",
        description = "Returns the most recent delivery coordinate recorded for the signed-in customer."
    )
    public CallerLocationUpdatedEvent getLatestLocationForOrder(
        @RequestHeader(value = "X-User-Id", defaultValue = "customer1") String userId,
        @PathVariable("orderId") String orderId
    ) {
        return liveLocationOperations.getLatestLocationForOrder(userId, orderId);
    }
}
