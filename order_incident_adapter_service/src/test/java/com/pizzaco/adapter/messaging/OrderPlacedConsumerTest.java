package com.pizzaco.adapter.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.pizzaco.adapter.model.IncidentCategory;
import com.pizzaco.adapter.model.IncidentDecodedEvent;
import com.pizzaco.adapter.model.OrderPlacedEvent;
import com.pizzaco.adapter.service.CovertIncidentDecoderService;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.kafka.core.KafkaTemplate;

class OrderPlacedConsumerTest {

    @Test
    @SuppressWarnings("unchecked")
    void publishesDecodedIncidentAndDeduplicatesByEventId() {
        KafkaTemplate<String, Object> kafkaTemplate = mock(KafkaTemplate.class);
        CovertIncidentDecoderService decoderService = new CovertIncidentDecoderService();
        OrderPlacedConsumer consumer = new OrderPlacedConsumer(
            decoderService,
            kafkaTemplate,
            "incidents.decoded"
        );

        OrderPlacedEvent event = new OrderPlacedEvent(
            "evt-001",
            "ORDER_PLACED",
            Instant.now(),
            "ord-001",
            "DELIVERY",
            new OrderPlacedEvent.UserPayload("user-123", "Test User", "test@example.com", "+15550100", "101 Main St", null),
            null,
            List.of(new OrderPlacedEvent.OrderItemPayload("PEPPERONI_FEAST", 1, "LARGE", "STUFFED", List.of(), List.of())),
            List.of("DIP_CREAMY_GARLIC"),
            "Test notes",
            null
        );

        // First delivery processes and publishes
        consumer.onOrderPlaced(event);
        // Duplicate delivery with same eventId is skipped
        consumer.onOrderPlaced(event);

        ArgumentCaptor<IncidentDecodedEvent> captor = ArgumentCaptor.forClass(IncidentDecodedEvent.class);
        verify(kafkaTemplate, times(1)).send(eq("incidents.decoded"), eq("user-123"), captor.capture());

        IncidentDecodedEvent published = captor.getValue();
        assertThat(published.incidentCategory()).isEqualTo(IncidentCategory.DOMESTIC_DISTURBANCE);
        assertThat(published.tacticalFlags()).containsExactly("SILENT_APPROACH_NO_SIRENS");
        assertThat(consumer.isEventProcessed("evt-001")).isTrue();
    }
}
