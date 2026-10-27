package com.pizzaco.commandcenter.messaging;

import com.pizzaco.commandcenter.model.KafkaEvents.IncidentDecodedEvent;
import com.pizzaco.commandcenter.service.IncidentEventProcessor;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class IncidentDecodedConsumer {

    private static final Logger log = LoggerFactory.getLogger(IncidentDecodedConsumer.class);

    private final IncidentEventProcessor incidentEventProcessor;
    private final Set<String> processedEventIds = ConcurrentHashMap.newKeySet();

    public IncidentDecodedConsumer(IncidentEventProcessor incidentEventProcessor) {
        this.incidentEventProcessor = incidentEventProcessor;
    }

    @KafkaListener(
        topics = "${app.kafka.topics.incidents-decoded:incidents.decoded}",
        groupId = "${spring.kafka.consumer.group-id:command-center-dispatch-group}",
        containerFactory = "incidentDecodedListenerContainerFactory"
    )
    public void onIncidentDecoded(IncidentDecodedEvent event) {
        if (event == null || event.eventId() == null) {
            throw new IllegalArgumentException("Received IncidentDecodedEvent with missing eventId");
        }
        if (!processedEventIds.add(event.eventId())) {
            log.info("Skipping duplicate incidents.decoded eventId={}", event.eventId());
            return;
        }
        incidentEventProcessor.handleDecodedIncident(event);
    }

    public boolean isEventProcessed(String eventId) {
        return processedEventIds.contains(eventId);
    }
}
