package com.pizzaco.adapter.config;

import org.apache.kafka.common.TopicPartition;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.CommonErrorHandler;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;

@Configuration
public class KafkaConfig {

    @Bean
    public CommonErrorHandler kafkaErrorHandler(
        KafkaTemplate<Object, Object> kafkaTemplate,
        @Value("${app.kafka.topics.orders-placed-dlq:orders.placed.dlq}") String dlqTopic
    ) {
        DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(
            kafkaTemplate,
            (record, ex) -> new TopicPartition(dlqTopic, record.partition())
        );
        // Retry 3 times with 1s backoff before routing to orders.placed.dlq
        return new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 3L));
    }
}
