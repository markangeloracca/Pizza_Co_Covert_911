package com.pizzaco.responder.messaging;

import java.util.concurrent.TimeUnit;

import com.pizzaco.responder.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
public class ResponderKafkaProducer implements
    ResponderPresenceEventPublisher,
    DispatchStatusEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(ResponderKafkaProducer.class);

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final String respondersPresenceTopic;
    private final String dispatchesStatusChangedTopic;

    public ResponderKafkaProducer(
        KafkaTemplate<String, Object> kafkaTemplate,
        @Value("${app.kafka.topics.responders-presence-updated:responders.presence-updated}") String respondersPresenceTopic,
        @Value("${app.kafka.topics.dispatches-status-changed:dispatches.status-changed}") String dispatchesStatusChangedTopic
    ) {
        this.kafkaTemplate = kafkaTemplate;
        this.respondersPresenceTopic = respondersPresenceTopic;
        this.dispatchesStatusChangedTopic = dispatchesStatusChangedTopic;
    }

    @Override
    public void publishResponderPresence(ResponderPresenceEvent event) {
        log.info("Publishing responder presence eventId={} responderId={} status={}",
            event.eventId(), event.responderId(), event.status());
        sendAndConfirm(respondersPresenceTopic, event.responderId(), event);
    }

    @Override
    public void publishDispatchStatusChanged(DispatchStatusChangedEvent event) {
        log.info("Publishing dispatch status change eventId={} incidentId={} status={}",
            event.eventId(), event.incidentId(), event.status());
        sendAndConfirm(dispatchesStatusChangedTopic, event.incidentId(), event);
    }

    /**
     * Waits for the broker's acknowledgement so the responder app only shows a step as done once the
     * command center can actually receive it.
     */
    private void sendAndConfirm(String topic, String key, Object event) {
        try {
            kafkaTemplate.send(topic, key, event).get(10, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new EventRelayException("Interrupted while publishing to " + topic, e);
        } catch (Exception e) {
            throw new EventRelayException("Failed to publish to " + topic, e);
        }
    }
}
