package com.pizzaco.commandcenter.service;

import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.KafkaEvents.Coordinates;
import com.pizzaco.commandcenter.model.ResponderState;
import java.util.Collection;
import java.util.Comparator;
import java.util.Optional;
import org.springframework.stereotype.Component;

/**
 * Default {@link ResponderMatchingStrategy} that selects the nearest AVAILABLE responder
 * using Haversine great-circle distance while excluding previously declined responders.
 */
@Component
public class HaversineNearestResponderStrategy implements ResponderMatchingStrategy {

    @Override
    public Optional<ResponderUnit> selectResponder(Incident incident, Collection<ResponderUnit> candidates) {
        if (candidates == null || candidates.isEmpty()) {
            return Optional.empty();
        }
        return candidates.stream()
            .filter(r -> r.state() == ResponderState.AVAILABLE)
            .filter(r -> incident.declinedResponderIds() == null
                || !incident.declinedResponderIds().contains(r.responderId()))
            .min(Comparator.comparingDouble(r -> {
                Double dist = computeDistanceKm(incident.coordinates(), r);
                return dist != null ? dist : Double.MAX_VALUE;
            }));
    }

    @Override
    public Double computeDistanceKm(Coordinates coords, ResponderUnit responder) {
        if (coords == null || coords.lat() == null || coords.lng() == null
            || responder == null || responder.lat() == null || responder.lng() == null) {
            return null;
        }
        return haversineDistanceKm(coords.lat(), coords.lng(), responder.lat(), responder.lng());
    }

    public static double haversineDistanceKm(double lat1, double lng1, double lat2, double lng2) {
        final double earthRadiusKm = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double sinLat = Math.sin(dLat / 2);
        double sinLng = Math.sin(dLng / 2);
        double h = sinLat * sinLat
            + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * sinLng * sinLng;
        double c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0.0, 1.0 - h)));
        return earthRadiusKm * c;
    }
}
