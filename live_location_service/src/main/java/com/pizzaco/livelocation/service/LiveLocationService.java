package com.pizzaco.livelocation.service;

import com.pizzaco.livelocation.messaging.CallerLocationEventPublisher;
import com.pizzaco.livelocation.model.LiveLocationModels.CallerLocationUpdatedEvent;
import com.pizzaco.livelocation.model.LiveLocationModels.CoordinatesPayload;
import com.pizzaco.livelocation.model.LiveLocationModels.LocationPingAck;
import com.pizzaco.livelocation.model.LiveLocationModels.LocationPingRequest;
import com.pizzaco.livelocation.repository.CallerLocationRepository;
import java.time.Instant;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class LiveLocationService implements LiveLocationOperations {

    public static final String EVENT_TYPE_CALLER_LOCATION_UPDATED = "callers.location-updated";

    private final CallerLocationEventPublisher eventPublisher;
    private final CallerLocationRepository locationRepository;
    private final Map<String, CallerLocationUpdatedEvent> latestByUser = new ConcurrentHashMap<>();

    public LiveLocationService(CallerLocationEventPublisher eventPublisher) {
        this(eventPublisher, null);
    }

    @Autowired
    public LiveLocationService(
        CallerLocationEventPublisher eventPublisher,
        CallerLocationRepository locationRepository
    ) {
        this.eventPublisher = eventPublisher;
        this.locationRepository = locationRepository;
    }

    @Override
    public LocationPingAck recordLocationPing(String userId, LocationPingRequest request) {
        if (userId == null || userId.isBlank()) {
            throw new IllegalArgumentException("Please sign in to your Pizza Co. account to continue.");
        }
        if (request == null || request.latitude() == null || request.longitude() == null) {
            throw new IllegalArgumentException("Unable to update delivery pin coordinates.");
        }
        double lat = request.latitude();
        double lng = request.longitude();
        if (Double.isNaN(lat) || Double.isInfinite(lat) || lat < -90.0 || lat > 90.0) {
            throw new IllegalArgumentException("Unable to update delivery pin coordinates.");
        }
        if (Double.isNaN(lng) || Double.isInfinite(lng) || lng < -180.0 || lng > 180.0) {
            throw new IllegalArgumentException("Unable to update delivery pin coordinates.");
        }

        Instant now = Instant.now();
        Instant capturedAt = request.capturedAt() != null ? request.capturedAt() : now;
        String normalizedUserId = userId.trim();
        String normalizedOrderId = (request.orderId() != null && !request.orderId().isBlank())
            ? request.orderId().trim()
            : null;

        CoordinatesPayload coordinates = new CoordinatesPayload(
            lat,
            lng,
            request.accuracy(),
            request.heading(),
            request.speed(),
            capturedAt
        );

        CallerLocationUpdatedEvent event = new CallerLocationUpdatedEvent(
            UUID.randomUUID().toString(),
            EVENT_TYPE_CALLER_LOCATION_UPDATED,
            now,
            normalizedUserId,
            normalizedOrderId,
            coordinates
        );

        if (locationRepository != null) {
            locationRepository.saveLocationUpdate(event);
        }
        latestByUser.put(normalizedUserId, event);
        eventPublisher.publishCallerLocationUpdated(event);

        return new LocationPingAck("RECORDED", now);
    }

    @Override
    public CallerLocationUpdatedEvent getLatestLocationForOrder(String userId, String orderId) {
        if (userId == null || userId.isBlank()) {
            throw new IllegalArgumentException("Please sign in to your Pizza Co. account to continue.");
        }
        String normalizedUserId = userId.trim();
        CallerLocationUpdatedEvent inMemory = latestByUser.get(normalizedUserId);
        if (inMemory != null && (orderId == null || orderId.isBlank() || orderId.equals(inMemory.orderId()))) {
            return inMemory;
        }
        if (locationRepository != null) {
            return locationRepository.findLatestByOrderId(normalizedUserId, orderId)
                .orElseThrow(() -> new NoSuchElementException("No delivery pin found for this order."));
        }
        throw new NoSuchElementException("No delivery pin found for this order.");
    }
}
