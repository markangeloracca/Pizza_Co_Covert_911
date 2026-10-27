package com.pizzaco.orderservice.messaging;

import com.pizzaco.orderservice.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.orderservice.service.ResponderDispatchOperations;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class DispatchAssignedConsumer {

    private static final Logger log = LoggerFactory.getLogger(DispatchAssignedConsumer.class);

    private final ResponderDispatchOperations responderDispatchOperations;
    private final Set<String> processedEventIds = ConcurrentHashMap.newKeySet();

    public DispatchAssignedConsumer(ResponderDispatchOperations responderDispatchOperations) {
        this.responderDispatchOperations = responderDispatchOperations;
    }

    @KafkaListener(
        topics = "${app.kafka.topics.dispatches-assigned:dispatches.assigned}",
        groupId = "${spring.kafka.consumer.group-id:order-service-dispatch-group}"
    )
    public void onDispatchAssigned(DispatchAssignedEvent event) {
        if (event == null || event.eventId() == null) {
            return;
        }
        if (!processedEventIds.add(event.eventId())) {
            log.info("Skipping duplicate dispatches.assigned eventId={}", event.eventId());
            return;
        }
        log.info("Received dispatch assignment eventId={} incidentId={} responderId={}",
            event.eventId(), event.incidentId(), event.responderId());
        responderDispatchOperations.recordAssignedDispatch(event);
    }
}
