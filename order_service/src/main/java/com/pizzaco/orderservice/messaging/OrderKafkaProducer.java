package com.pizzaco.orderservice.messaging;

import com.pizzaco.orderservice.model.OrderPlacedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

@Component
public class OrderKafkaProducer implements OrderEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(OrderKafkaProducer.class);

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final String ordersPlacedTopic;

    public OrderKafkaProducer(
        KafkaTemplate<String, Object> kafkaTemplate,
        @Value("${app.kafka.topics.orders-placed:orders.placed}") String ordersPlacedTopic
    ) {
        this.kafkaTemplate = kafkaTemplate;
        this.ordersPlacedTopic = ordersPlacedTopic;
    }

    @Override
    public void publishOrderEvent(OrderPlacedEvent event) {
        String key = (event.user() != null && event.user().userId() != null)
            ? event.user().userId()
            : event.orderId();
        log.info("Publishing {} eventId={} orderId={}", event.eventType(), event.eventId(), event.orderId());
        kafkaTemplate.send(ordersPlacedTopic, key, event);
    }
}
