package com.pizzaco.commandcenter.messaging;

import com.pizzaco.commandcenter.model.KafkaEvents.DispatchStatusChangedEvent;
import com.pizzaco.commandcenter.service.DispatchStatusProcessor;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class DispatchStatusConsumer {

    private static final Logger log = LoggerFactory.getLogger(DispatchStatusConsumer.class);

    private final DispatchStatusProcessor dispatchStatusProcessor;
    private final Set<String> processedEventIds = ConcurrentHashMap.newKeySet();

    public DispatchStatusConsumer(DispatchStatusProcessor dispatchStatusProcessor) {
        this.dispatchStatusProcessor = dispatchStatusProcessor;
    }

    @KafkaListener(
        topics = "${app.kafka.topics.dispatches-status-changed:dispatches.status-changed}",
        groupId = "${spring.kafka.consumer.group-id:command-center-dispatch-group}",
        containerFactory = "dispatchStatusListenerContainerFactory"
    )
    public void onDispatchStatusChanged(DispatchStatusChangedEvent event) {
        if (event == null || event.incidentId() == null) {
            return;
        }
        if (event.eventId() != null && !processedEventIds.add(event.eventId())) {
            log.info("Skipping duplicate dispatches.status-changed eventId={}", event.eventId());
            return;
        }
        dispatchStatusProcessor.handleDispatchStatusChanged(event);
    }
}
