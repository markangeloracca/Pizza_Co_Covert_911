package com.pizzaco.responder.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.pizzaco.responder.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchWithdrawnEvent;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceEvent;
import com.pizzaco.responder.service.ResponderDispatchOperations;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;

class ResponderMessagingTest {

    private final ResponderDispatchOperations operations = mock(ResponderDispatchOperations.class);

    @SuppressWarnings("unchecked")
    private final KafkaTemplate<String, Object> template = mock(KafkaTemplate.class);
    private final ResponderKafkaProducer producer =
        new ResponderKafkaProducer(template, "responders.presence-updated", "dispatches.status-changed");

    private final ResponderPresenceEvent presence = new ResponderPresenceEvent("e1", "responders.presence-updated",
        Instant.now(), "r1", "CS-1", "AVAILABLE", 51.0, -114.0, null);
    private final DispatchStatusChangedEvent status = new DispatchStatusChangedEvent("e2", "dispatches.status-changed",
        Instant.now(), "inc-1", "ord-1", "r1", "ACCEPTED", null, null, null);

    @AfterEach
    void clearInterrupt() {
        Thread.interrupted();
    }

    @Test
    void assignmentsWithoutAnIdAreIgnoredAndDuplicatesSkipped() {
        DispatchAssignedConsumer consumer = new DispatchAssignedConsumer(operations);
        DispatchAssignedEvent event = new DispatchAssignedEvent("e1", "dispatches.assigned", Instant.now(), "inc-1",
            "ord-1", "r1", "P1", "MEDICAL", "UNKNOWN", List.of(), Map.of(), Map.of());
        DispatchAssignedEvent noId = new DispatchAssignedEvent(null, null, null, null, null, null, null, null, null,
            null, null, null);

        consumer.onDispatchAssigned(null);
        consumer.onDispatchAssigned(noId);
        consumer.onDispatchAssigned(event);
        consumer.onDispatchAssigned(event);

        verify(operations, times(1)).recordAssignedDispatch(any());
    }

    @Test
    void withdrawalsWithoutAnIdAreIgnoredAndDuplicatesSkipped() {
        DispatchWithdrawnConsumer consumer = new DispatchWithdrawnConsumer(operations);
        DispatchWithdrawnEvent event = new DispatchWithdrawnEvent("w1", "dispatches.withdrawn", Instant.now(), "inc-1",
            "ord-1", "r1", "CALLER_CANCELLED");

        consumer.onDispatchWithdrawn(null);
        consumer.onDispatchWithdrawn(new DispatchWithdrawnEvent(null, null, null, null, null, null, null));
        consumer.onDispatchWithdrawn(event);
        consumer.onDispatchWithdrawn(event);

        verify(operations, times(1)).recordWithdrawnDispatch(event);
    }

    @Test
    void presenceIsKeyedByResponderAndStatusByIncident() {
        when(template.send(any(), any(), any())).thenReturn(CompletableFuture.completedFuture(mock(SendResult.class)));

        producer.publishResponderPresence(presence);
        producer.publishDispatchStatusChanged(status);

        verify(template).send("responders.presence-updated", "r1", presence);
        verify(template).send("dispatches.status-changed", "inc-1", status);
    }

    @Test
    void aBrokerFailureIsReported() {
        when(template.send(any(), any(), any())).thenReturn(CompletableFuture.failedFuture(new RuntimeException("down")));

        assertThatThrownBy(() -> producer.publishDispatchStatusChanged(status))
            .isInstanceOf(EventRelayException.class).hasMessageContaining("Failed to publish to dispatches.status-changed");
    }

    @Test
    @SuppressWarnings("unchecked")
    void anInterruptedWaitKeepsTheInterruptFlag() throws Exception {
        CompletableFuture<SendResult<String, Object>> future = mock(CompletableFuture.class);
        when(future.get(anyLong(), any(TimeUnit.class))).thenThrow(new InterruptedException());
        when(template.send(any(), any(), any())).thenReturn(future);

        assertThatThrownBy(() -> producer.publishResponderPresence(presence))
            .isInstanceOf(EventRelayException.class).hasMessageContaining("Interrupted");
        assertThat(Thread.currentThread().isInterrupted()).isTrue();
    }

    @Test
    void nothingIsForwardedForEmptyEvents() {
        new DispatchAssignedConsumer(operations).onDispatchAssigned(null);
        verifyNoInteractions(operations);
    }
}
