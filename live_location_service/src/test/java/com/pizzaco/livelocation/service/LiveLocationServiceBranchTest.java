package com.pizzaco.livelocation.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pizzaco.livelocation.messaging.CallerLocationEventPublisher;
import com.pizzaco.livelocation.model.LiveLocationModels.CallerLocationUpdatedEvent;
import com.pizzaco.livelocation.model.LiveLocationModels.CoordinatesPayload;
import com.pizzaco.livelocation.model.LiveLocationModels.LocationPingRequest;
import com.pizzaco.livelocation.repository.CallerLocationRepository;
import java.time.Instant;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;

/** Input validation and lookup fallbacks of {@link LiveLocationService}. */
class LiveLocationServiceBranchTest {

    private static final String SIGN_IN = "Please sign in to your Pizza Co. account to continue.";
    private static final String BAD_PIN = "Unable to update delivery pin coordinates.";

    private CallerLocationEventPublisher publisher;
    private CallerLocationRepository repository;
    private LiveLocationService service;

    @BeforeEach
    void setUp() {
        publisher = mock(CallerLocationEventPublisher.class);
        repository = mock(CallerLocationRepository.class);
        service = new LiveLocationService(publisher, repository);
    }

    private static LocationPingRequest ping(String orderId, Double lat, Double lng) {
        return new LocationPingRequest(orderId, lat, lng, null, null, null, null);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = "   ")
    void aPingWithoutASignedInCustomerIsRejected(String userId) {
        assertThatThrownBy(() -> service.recordLocationPing(userId, ping("o", 1.0, 1.0)))
            .isInstanceOf(IllegalArgumentException.class).hasMessage(SIGN_IN);
        verify(publisher, never()).publishCallerLocationUpdated(any());
    }

    static Stream<Arguments> badCoordinates() {
        return Stream.of(
            Arguments.of(null, 1.0),
            Arguments.of(1.0, null),
            Arguments.of(Double.NaN, 1.0),
            Arguments.of(Double.POSITIVE_INFINITY, 1.0),
            Arguments.of(-90.5, 1.0),
            Arguments.of(90.5, 1.0),
            Arguments.of(1.0, Double.NaN),
            Arguments.of(1.0, Double.NEGATIVE_INFINITY),
            Arguments.of(1.0, -180.5),
            Arguments.of(1.0, 180.5));
    }

    @ParameterizedTest
    @MethodSource("badCoordinates")
    void impossibleCoordinatesAreRejected(Double lat, Double lng) {
        assertThatThrownBy(() -> service.recordLocationPing("user-1", ping("o", lat, lng)))
            .isInstanceOf(IllegalArgumentException.class).hasMessage(BAD_PIN);
    }

    @Test
    void aMissingRequestBodyIsRejected() {
        assertThatThrownBy(() -> service.recordLocationPing("user-1", null))
            .isInstanceOf(IllegalArgumentException.class).hasMessage(BAD_PIN);
    }

    @Test
    void theBoundaryCoordinatesAreAccepted() {
        assertThat(service.recordLocationPing("user-1", ping("o", -90.0, 180.0)).status()).isEqualTo("RECORDED");
        assertThat(service.recordLocationPing("user-1", ping("o", 90.0, -180.0)).status()).isEqualTo("RECORDED");
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = "  ")
    void aPingWithoutAnOrderIsStoredWithoutOneAndStampedNow(String orderId) {
        service.recordLocationPing("  user-1  ", ping(orderId, 51.0, -114.0));

        ArgumentCaptor<CallerLocationUpdatedEvent> captor = ArgumentCaptor.forClass(CallerLocationUpdatedEvent.class);
        verify(publisher).publishCallerLocationUpdated(captor.capture());
        assertThat(captor.getValue().userId()).isEqualTo("user-1");
        assertThat(captor.getValue().orderId()).isNull();
        assertThat(captor.getValue().coordinates().capturedAt()).isNotNull();
    }

    @Test
    void withoutARepositoryThePingIsStillPublishedAndServedFromMemory() {
        LiveLocationService memoryOnly = new LiveLocationService(publisher);
        memoryOnly.recordLocationPing("user-1", ping(" ord-1 ", 51.0, -114.0));

        assertThat(memoryOnly.getLatestLocationForOrder("user-1", "ord-1").orderId()).isEqualTo("ord-1");
        assertThatThrownBy(() -> memoryOnly.getLatestLocationForOrder("user-1", "other"))
            .isInstanceOf(NoSuchElementException.class);
        assertThatThrownBy(() -> memoryOnly.getLatestLocationForOrder("nobody", null))
            .isInstanceOf(NoSuchElementException.class);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = " ")
    void lookingUpWithoutASignedInCustomerIsRejected(String userId) {
        assertThatThrownBy(() -> service.getLatestLocationForOrder(userId, "o"))
            .isInstanceOf(IllegalArgumentException.class).hasMessage(SIGN_IN);
    }

    @ParameterizedTest
    @NullAndEmptySource
    void withoutAnOrderIdTheLatestPinInMemoryIsReturned(String orderId) {
        service.recordLocationPing("user-1", ping("ord-1", 51.0, -114.0));

        assertThat(service.getLatestLocationForOrder("user-1", orderId).orderId()).isEqualTo("ord-1");
        verify(repository, never()).findLatestByOrderId(any(), any());
    }

    @Test
    void aPinForAnotherOrderFallsBackToTheDatabase() {
        service.recordLocationPing("user-1", ping("ord-1", 51.0, -114.0));
        CallerLocationUpdatedEvent stored = new CallerLocationUpdatedEvent("e", "t", Instant.now(), "user-1", "ord-2",
            new CoordinatesPayload(1.0, 2.0, null, null, null, null));
        when(repository.findLatestByOrderId("user-1", "ord-2")).thenReturn(Optional.of(stored));

        assertThat(service.getLatestLocationForOrder("user-1", "ord-2")).isSameAs(stored);
    }

    @Test
    void nothingInMemoryOrTheDatabaseIsNotFound() {
        when(repository.findLatestByOrderId("user-1", "ord-9")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getLatestLocationForOrder("user-1", "ord-9"))
            .isInstanceOf(NoSuchElementException.class).hasMessage("No delivery pin found for this order.");
    }
}
