package com.pizzaco.livelocation.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.pizzaco.livelocation.messaging.CallerLocationEventPublisher;
import com.pizzaco.livelocation.model.LiveLocationModels.CallerLocationUpdatedEvent;
import com.pizzaco.livelocation.model.LiveLocationModels.LocationPingAck;
import com.pizzaco.livelocation.model.LiveLocationModels.LocationPingRequest;
import com.pizzaco.livelocation.repository.CallerLocationRepository;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class LiveLocationServiceTest {

    private CallerLocationEventPublisher eventPublisher;
    private CallerLocationRepository locationRepository;
    private LiveLocationService liveLocationService;

    @BeforeEach
    void setUp() {
        eventPublisher = mock(CallerLocationEventPublisher.class);
        locationRepository = mock(CallerLocationRepository.class);
        liveLocationService = new LiveLocationService(eventPublisher, locationRepository);
    }

    @Test
    void recordsAndPublishesCallerLocationUpdateKeyedByUserId() {
        Instant captured = Instant.parse("2026-11-05T22:40:12Z");
        LocationPingRequest req = new LocationPingRequest(
            "ord-101",
            51.04532,
            -114.06301,
            5.8,
            90.0,
            1.2,
            captured
        );

        LocationPingAck ack = liveLocationService.recordLocationPing("customer1", req);
        assertThat(ack.status()).isEqualTo("RECORDED");
        assertThat(ack.updatedAt()).isNotNull();

        ArgumentCaptor<CallerLocationUpdatedEvent> captor =
            ArgumentCaptor.forClass(CallerLocationUpdatedEvent.class);
        verify(locationRepository, times(1)).saveLocationUpdate(captor.capture());
        verify(eventPublisher, times(1)).publishCallerLocationUpdated(captor.getValue());

        CallerLocationUpdatedEvent event = captor.getValue();
        assertThat(event.eventType()).isEqualTo("callers.location-updated");
        assertThat(event.userId()).isEqualTo("customer1");
        assertThat(event.orderId()).isEqualTo("ord-101");
        assertThat(event.coordinates().lat()).isEqualTo(51.04532);
        assertThat(event.coordinates().lng()).isEqualTo(-114.06301);
        assertThat(event.coordinates().accuracyMeters()).isEqualTo(5.8);
        assertThat(event.coordinates().capturedAt()).isEqualTo(captured);

        CallerLocationUpdatedEvent latest =
            liveLocationService.getLatestLocationForOrder("customer1", "ord-101");
        assertThat(latest.coordinates().lat()).isEqualTo(51.04532);
    }

    @Test
    void rejectsOutOfBoundsCoordinatesWithNeutralPizzaDeliveryError() {
        LocationPingRequest invalidLat = new LocationPingRequest(
            "ord-101", 95.0, -114.06301, 5.0, null, null, Instant.now()
        );
        assertThatThrownBy(() -> liveLocationService.recordLocationPing("customer1", invalidLat))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("Unable to update delivery pin coordinates");

        LocationPingRequest invalidLng = new LocationPingRequest(
            "ord-101", 51.04532, -195.0, 5.0, null, null, Instant.now()
        );
        assertThatThrownBy(() -> liveLocationService.recordLocationPing("customer1", invalidLng))
            .isInstanceOf(IllegalArgumentException.class)
            .hasMessageContaining("Unable to update delivery pin coordinates");
    }
}
