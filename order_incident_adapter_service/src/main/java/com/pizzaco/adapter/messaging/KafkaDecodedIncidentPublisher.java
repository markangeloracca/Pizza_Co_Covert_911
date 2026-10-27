package com.pizzaco.adapter.messaging;

import com.pizzaco.adapter.model.IncidentDecodedEvent;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

/**
 * Kafka implementation of {@link DecodedIncidentPublisher} publishing to incidents.decoded.
 */
@Component
public class KafkaDecodedIncidentPublisher implements DecodedIncidentPublisher {

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final String incidentsDecodedTopic;

    public KafkaDecodedIncidentPublisher(
        KafkaTemplate<String, Object> kafkaTemplate,
        @Value("${app.kafka.topics.incidents-decoded:incidents.decoded}") String incidentsDecodedTopic
    ) {
        this.kafkaTemplate = kafkaTemplate;
        this.incidentsDecodedTopic = incidentsDecodedTopic;
    }

    @Override
    public void publishDecodedIncident(String partitionKey, IncidentDecodedEvent event) {
        kafkaTemplate.send(incidentsDecodedTopic, partitionKey, event);
    }
}
