package com.pizzaco.livelocation.messaging;

import com.pizzaco.livelocation.model.LiveLocationModels.CallerLocationUpdatedEvent;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

/**
 * Publishes CallerLocationUpdatedEvent to callers.location-updated, keyed by userId.
 *
 * <p>Privacy rule (CLAUDE.md): never log coordinates or personal data; log IDs only.
 */
@Component
public class LiveLocationKafkaProducer implements CallerLocationEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(LiveLocationKafkaProducer.class);

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final String callersLocationTopic;

    public LiveLocationKafkaProducer(
        KafkaTemplate<String, Object> kafkaTemplate,
        @Value("${app.kafka.topics.callers-location-updated:callers.location-updated}") String callersLocationTopic
    ) {
        this.kafkaTemplate = kafkaTemplate;
        this.callersLocationTopic = callersLocationTopic;
    }

    @Override
    public void publishCallerLocationUpdated(CallerLocationUpdatedEvent event) {
        log.debug(
            "Publishing caller location update eventId={} userId={} orderId={}",
            event.eventId(),
            event.userId(),
            event.orderId()
        );
        try {
            kafkaTemplate.send(callersLocationTopic, event.userId(), event).get(10, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new EventRelayException("Interrupted while publishing to " + callersLocationTopic, e);
        } catch (Exception e) {
            throw new EventRelayException("Failed to publish to " + callersLocationTopic, e);
        }
    }
}
