package com.pizzaco.commandcenter.config;

import com.pizzaco.commandcenter.model.KafkaEvents.CallerLocationUpdatedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchStatusChangedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.IncidentDecodedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.ResponderPresenceEvent;
import java.util.HashMap;
import java.util.Map;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.ConcurrentKafkaListenerContainerFactory;
import org.springframework.kafka.core.ConsumerFactory;
import org.springframework.kafka.core.DefaultKafkaConsumerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.CommonErrorHandler;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.kafka.support.serializer.ErrorHandlingDeserializer;
import org.springframework.kafka.support.serializer.JsonDeserializer;
import org.springframework.util.backoff.FixedBackOff;

@Configuration
public class KafkaConfig {

    @Value("${spring.kafka.bootstrap-servers:localhost:9092}")
    private String bootstrapServers;

    @Value("${spring.kafka.consumer.group-id:command-center-dispatch-group}")
    private String groupId;

    @Bean
    public CommonErrorHandler kafkaErrorHandler(
        KafkaTemplate<Object, Object> kafkaTemplate,
        @Value("${app.kafka.topics.incidents-decoded-dlq:incidents.decoded.dlq}") String dlqTopic
    ) {
        DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(
            kafkaTemplate,
            (record, ex) -> new TopicPartition(dlqTopic, record.partition())
        );
        return new DefaultErrorHandler(recoverer, new FixedBackOff(1000L, 3L));
    }

    @Bean
    public ConcurrentKafkaListenerContainerFactory<String, IncidentDecodedEvent> incidentDecodedListenerContainerFactory(
        CommonErrorHandler kafkaErrorHandler
    ) {
        return buildFactory(IncidentDecodedEvent.class, kafkaErrorHandler);
    }

    @Bean
    public ConcurrentKafkaListenerContainerFactory<String, ResponderPresenceEvent> responderPresenceListenerContainerFactory(
        CommonErrorHandler kafkaErrorHandler
    ) {
        return buildFactory(ResponderPresenceEvent.class, kafkaErrorHandler);
    }

    @Bean
    public ConcurrentKafkaListenerContainerFactory<String, DispatchStatusChangedEvent> dispatchStatusListenerContainerFactory(
        CommonErrorHandler kafkaErrorHandler
    ) {
        return buildFactory(DispatchStatusChangedEvent.class, kafkaErrorHandler);
    }

    @Bean
    public ConcurrentKafkaListenerContainerFactory<String, CallerLocationUpdatedEvent> callerLocationListenerContainerFactory(
        CommonErrorHandler kafkaErrorHandler
    ) {
        return buildFactory(CallerLocationUpdatedEvent.class, kafkaErrorHandler);
    }

    private <T> ConcurrentKafkaListenerContainerFactory<String, T> buildFactory(
        Class<T> targetType,
        CommonErrorHandler errorHandler
    ) {
        Map<String, Object> props = new HashMap<>();
        props.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrapServers);
        props.put(ConsumerConfig.GROUP_ID_CONFIG, groupId);
        props.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
        props.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);

        JsonDeserializer<T> jsonDeserializer = new JsonDeserializer<>(targetType, false);
        jsonDeserializer.addTrustedPackages("com.pizzaco.commandcenter.*");

        ConsumerFactory<String, T> consumerFactory = new DefaultKafkaConsumerFactory<>(
            props,
            new StringDeserializer(),
            new ErrorHandlingDeserializer<>(jsonDeserializer)
        );

        ConcurrentKafkaListenerContainerFactory<String, T> factory =
            new ConcurrentKafkaListenerContainerFactory<>();
        factory.setConsumerFactory(consumerFactory);
        factory.setCommonErrorHandler(errorHandler);
        return factory;
    }
}
