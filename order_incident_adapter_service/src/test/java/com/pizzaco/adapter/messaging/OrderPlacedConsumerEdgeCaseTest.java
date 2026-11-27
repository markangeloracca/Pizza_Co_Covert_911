package com.pizzaco.adapter.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.pizzaco.adapter.model.IncidentDecodedEvent;
import com.pizzaco.adapter.model.OrderPlacedEvent;
import com.pizzaco.adapter.service.IncidentDecoder;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;

class OrderPlacedConsumerEdgeCaseTest {

    private final IncidentDecoder decoder = mock(IncidentDecoder.class);
    private final DecodedIncidentPublisher publisher = mock(DecodedIncidentPublisher.class);
    private final OrderPlacedConsumer consumer = new OrderPlacedConsumer(decoder, publisher);

    private static OrderPlacedEvent event(String eventId) {
        return new OrderPlacedEvent(eventId, "ORDER_PLACED", Instant.now(), "ord-1", "DELIVERY", null, null,
            List.of(), List.of(), null, null);
    }

    private static IncidentDecodedEvent decoded(String victimId) {
        return new IncidentDecodedEvent("e", "INCIDENT_DECODED", Instant.now(), "inc-1", "evt", "ORDER_PLACED", "ord-1",
            victimId, null, null, null, null, null, null, null, List.of(), List.of(), null, null, null, null, Instant.now());
    }

    @Test
    void anEventWithoutAnIdIsRejectedSoItGoesToTheDeadLetterTopic() {
        assertThatThrownBy(() -> consumer.onOrderPlaced(null)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> consumer.onOrderPlaced(event(null))).isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(decoder, publisher);
    }

    @Test
    void withoutAKnownCallerTheIncidentIsKeyedByOrder() {
        when(decoder.decode(any())).thenReturn(decoded(null));

        consumer.onOrderPlaced(event("evt-9"));

        verify(publisher).publishDecodedIncident(eq("ord-1"), any(IncidentDecodedEvent.class));
        assertThat(consumer.isEventProcessed("evt-9")).isTrue();
        assertThat(consumer.isEventProcessed("other")).isFalse();
    }
}
