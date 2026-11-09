package com.pizzaco.identity.messaging;

import com.pizzaco.identity.model.IdentityModels.IdentityVerificationCompletedEvent;
import java.util.concurrent.TimeUnit;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

/**
 * The single Kafka adapter for this service, implementing the one outbound publisher interface —
 * the same arrangement as {@code OrderKafkaProducer} and {@code ResponderKafkaProducer}.
 *
 * <p>Keyed by customer id so every event about one customer lands on the same partition and is
 * therefore read in order.
 */
@Component
public class IdentityKafkaProducer implements IdentityEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(IdentityKafkaProducer.class);

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final String verificationCompletedTopic;

    public IdentityKafkaProducer(
        KafkaTemplate<String, Object> kafkaTemplate,
        @Value("${app.kafka.topics.identity-verification-completed:identity.verification-completed}")
        String verificationCompletedTopic
    ) {
        this.kafkaTemplate = kafkaTemplate;
        this.verificationCompletedTopic = verificationCompletedTopic;
    }

    @Override
    public void publishVerificationCompleted(IdentityVerificationCompletedEvent event) {
        log.info("Publishing verification outcome eventId={} status={}", event.eventId(), event.status());
        sendAndConfirm(verificationCompletedTopic, event.customerId(), event);
    }

    /** Waits for the broker's acknowledgement so a published outcome is really published. */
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
