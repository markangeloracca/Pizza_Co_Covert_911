package com.pizzaco.livelocation.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pizzaco.livelocation.model.LiveLocationModels.CallerLocationUpdatedEvent;
import com.pizzaco.livelocation.model.LiveLocationModels.CoordinatesPayload;
import java.time.Instant;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;

class LiveLocationKafkaProducerTest {

    private static final String TOPIC = "callers.location-updated";

    private KafkaTemplate<String, Object> kafkaTemplate;
    private LiveLocationKafkaProducer producer;
    private final CallerLocationUpdatedEvent event = new CallerLocationUpdatedEvent(
        "evt-1", TOPIC, Instant.now(), "user-1", "ord-1",
        new CoordinatesPayload(51.0, -114.0, null, null, null, Instant.now()));

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        kafkaTemplate = mock(KafkaTemplate.class);
        producer = new LiveLocationKafkaProducer(kafkaTemplate, TOPIC);
    }

    @AfterEach
    void clearInterrupt() {
        Thread.interrupted();
    }

    @Test
    void publishesKeyedByUserIdAndWaitsForTheBroker() {
        when(kafkaTemplate.send(TOPIC, "user-1", event))
            .thenReturn(CompletableFuture.completedFuture(mock(SendResult.class)));

        producer.publishCallerLocationUpdated(event);

        verify(kafkaTemplate).send(TOPIC, "user-1", event);
    }

    @Test
    void aBrokerFailureBecomesAnEventRelayException() {
        when(kafkaTemplate.send(TOPIC, "user-1", event))
            .thenReturn(CompletableFuture.failedFuture(new IllegalStateException("broker down")));

        assertThatThrownBy(() -> producer.publishCallerLocationUpdated(event))
            .isInstanceOf(EventRelayException.class)
            .hasMessageContaining("Failed to publish to " + TOPIC);
    }

    @Test
    @SuppressWarnings("unchecked")
    void anInterruptedWaitKeepsTheInterruptFlag() throws Exception {
        CompletableFuture<SendResult<String, Object>> future = mock(CompletableFuture.class);
        when(future.get(anyLong(), any(TimeUnit.class))).thenThrow(new InterruptedException("stop"));
        when(kafkaTemplate.send(TOPIC, "user-1", event)).thenReturn(future);

        assertThatThrownBy(() -> producer.publishCallerLocationUpdated(event))
            .isInstanceOf(EventRelayException.class)
            .hasMessageContaining("Interrupted");
        assertThat(Thread.currentThread().isInterrupted()).isTrue();
    }
}
