package com.pizzaco.orderservice.messaging;

import java.util.concurrent.TimeUnit;


import com.pizzaco.orderservice.model.OrderPlacedEvent;
import com.pizzaco.orderservice.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.orderservice.model.ResponderModels.ResponderPresenceEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
public class OrderKafkaProducer implements
    OrderEventPublisher,
    ResponderPresenceEventPublisher,
    DispatchStatusEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(OrderKafkaProducer.class);

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final String ordersPlacedTopic;
    private final String respondersPresenceTopic;
    private final String dispatchesStatusChangedTopic;

    public OrderKafkaProducer(
        KafkaTemplate<String, Object> kafkaTemplate,
        @Value("${app.kafka.topics.orders-placed:orders.placed}") String ordersPlacedTopic,
        @Value("${app.kafka.topics.responders-presence-updated:responders.presence-updated}") String respondersPresenceTopic,
        @Value("${app.kafka.topics.dispatches-status-changed:dispatches.status-changed}") String dispatchesStatusChangedTopic
    ) {
        this.kafkaTemplate = kafkaTemplate;
        this.ordersPlacedTopic = ordersPlacedTopic;
        this.respondersPresenceTopic = respondersPresenceTopic;
        this.dispatchesStatusChangedTopic = dispatchesStatusChangedTopic;
    }

    @Override
    public void publishOrderEvent(OrderPlacedEvent event) {
        String key = (event.user() != null && event.user().userId() != null)
            ? event.user().userId()
            : event.orderId();
        log.info("Publishing {} eventId={} orderId={}", event.eventType(), event.eventId(), event.orderId());
        kafkaTemplate.send(ordersPlacedTopic, key, event);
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
