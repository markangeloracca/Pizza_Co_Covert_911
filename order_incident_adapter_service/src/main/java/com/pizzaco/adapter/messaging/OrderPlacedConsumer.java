package com.pizzaco.adapter.messaging;

import com.pizzaco.adapter.model.IncidentDecodedEvent;
import com.pizzaco.adapter.model.OrderPlacedEvent;
import com.pizzaco.adapter.service.IncidentDecoder;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
public class OrderPlacedConsumer {

    private static final Logger log = LoggerFactory.getLogger(OrderPlacedConsumer.class);

    private final IncidentDecoder incidentDecoder;
    private final DecodedIncidentPublisher decodedIncidentPublisher;
    private final Set<String> processedEventIds = ConcurrentHashMap.newKeySet();

    @Autowired
    public OrderPlacedConsumer(
        IncidentDecoder incidentDecoder,
        DecodedIncidentPublisher decodedIncidentPublisher
    ) {
        this.incidentDecoder = incidentDecoder;
        this.decodedIncidentPublisher = decodedIncidentPublisher;
    }

    public OrderPlacedConsumer(
        IncidentDecoder incidentDecoder,
        KafkaTemplate<String, Object> kafkaTemplate,
        String incidentsDecodedTopic
    ) {
        this(incidentDecoder, new KafkaDecodedIncidentPublisher(kafkaTemplate, incidentsDecodedTopic));
    }

    @KafkaListener(
        topics = "${app.kafka.topics.orders-placed:orders.placed}",
        groupId = "${spring.kafka.consumer.group-id:order-incident-adapter-group}"
    )
    public void onOrderPlaced(OrderPlacedEvent event) {
        if (event == null || event.eventId() == null) {
            throw new IllegalArgumentException("Received OrderPlacedEvent with missing eventId");
        }

        // Idempotent deduplication by eventId
        if (!processedEventIds.add(event.eventId())) {
            log.info("Skipping duplicate orders.placed eventId={} orderId={}", event.eventId(), event.orderId());
            return;
        }

        IncidentDecodedEvent decoded = incidentDecoder.decode(event);
        String partitionKey = decoded.victimId() != null ? decoded.victimId() : decoded.sourceOrderId();

        // Log only IDs and decoded enums — never log personal data or cancelCode
        log.info(
            "Decoded order eventId={} orderId={} -> incidentId={} category={} priority={} status={}",
            event.eventId(),
            event.orderId(),
            decoded.incidentId(),
            decoded.incidentCategory(),
            decoded.priorityLevel(),
            decoded.incidentStatus()
        );

        decodedIncidentPublisher.publishDecodedIncident(partitionKey, decoded);
    }

    public boolean isEventProcessed(String eventId) {
        return processedEventIds.contains(eventId);
    }
}
