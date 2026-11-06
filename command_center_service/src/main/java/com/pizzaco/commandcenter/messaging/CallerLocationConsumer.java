package com.pizzaco.commandcenter.messaging;

import com.pizzaco.commandcenter.model.KafkaEvents.CallerLocationUpdatedEvent;
import com.pizzaco.commandcenter.service.CallerLocationProcessor;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class CallerLocationConsumer {

    private static final Logger log = LoggerFactory.getLogger(CallerLocationConsumer.class);

    private final CallerLocationProcessor callerLocationProcessor;
    private final Set<String> processedEventIds = ConcurrentHashMap.newKeySet();

    public CallerLocationConsumer(CallerLocationProcessor callerLocationProcessor) {
        this.callerLocationProcessor = callerLocationProcessor;
    }

    @KafkaListener(
        topics = "${app.kafka.topics.callers-location-updated:callers.location-updated}",
        groupId = "${spring.kafka.consumer.group-id:command-center-dispatch-group}",
        containerFactory = "callerLocationListenerContainerFactory"
    )
    public void onCallerLocationUpdated(CallerLocationUpdatedEvent event) {
        if (event == null || event.coordinates() == null) {
            return;
        }
        if (event.eventId() != null && processedEventIds.contains(event.eventId())) {
            log.debug("Skipping duplicate callers.location-updated eventId={}", event.eventId());
            return;
        }
        callerLocationProcessor.handleCallerLocationUpdated(event);
        if (event.eventId() != null) {
            processedEventIds.add(event.eventId());
        }
    }
}
