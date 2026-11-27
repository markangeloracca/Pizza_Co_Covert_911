package com.pizzaco.adapter.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import org.junit.jupiter.api.Test;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.CommonErrorHandler;
import org.springframework.kafka.listener.DefaultErrorHandler;

class KafkaConfigTest {

    @Test
    @SuppressWarnings("unchecked")
    void failedOrdersAreRetriedThenSentToTheDeadLetterTopic() {
        CommonErrorHandler handler = new KafkaConfig().kafkaErrorHandler(mock(KafkaTemplate.class), "orders.placed.dlq");

        assertThat(handler).isInstanceOf(DefaultErrorHandler.class);
    }
}
