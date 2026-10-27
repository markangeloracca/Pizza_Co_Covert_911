package com.pizzaco.commandcenter.messaging;

import com.pizzaco.commandcenter.model.KafkaEvents.DispatchAssignedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
public class CommandCenterKafkaProducer implements DispatchEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(CommandCenterKafkaProducer.class);

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final String dispatchesAssignedTopic;

    public CommandCenterKafkaProducer(
        KafkaTemplate<String, Object> kafkaTemplate,
        @Value("${app.kafka.topics.dispatches-assigned:dispatches.assigned}") String dispatchesAssignedTopic
    ) {
        this.kafkaTemplate = kafkaTemplate;
        this.dispatchesAssignedTopic = dispatchesAssignedTopic;
    }

    @Override
    public void publishDispatchAssigned(DispatchAssignedEvent event) {
        log.info(
            "Publishing dispatches.assigned eventId={} incidentId={} orderId={} responderId={} priority={}",
            event.eventId(),
            event.incidentId(),
            event.orderId(),
            event.responderId(),
            event.priorityLevel()
        );
        kafkaTemplate.send(dispatchesAssignedTopic, event.incidentId(), event);
    }
}
