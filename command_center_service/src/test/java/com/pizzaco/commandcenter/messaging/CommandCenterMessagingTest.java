package com.pizzaco.commandcenter.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import com.pizzaco.commandcenter.model.DomainModels.DispatchAssignment;
import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.IncidentLocationUpdatedPayload;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.KafkaEvents.CallerCoordinates;
import com.pizzaco.commandcenter.model.KafkaEvents.CallerLocationUpdatedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchAssignedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchStatusChangedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchWithdrawnEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.IncidentDecodedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.ResponderPresenceEvent;
import com.pizzaco.commandcenter.service.CallerLocationProcessor;
import com.pizzaco.commandcenter.service.DispatchStatusProcessor;
import com.pizzaco.commandcenter.service.IncidentEventProcessor;
import com.pizzaco.commandcenter.service.ResponderPresenceProcessor;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.kafka.core.KafkaTemplate;

/** The four listeners deduplicate on eventId; the producer keys every dispatch event by incident. */
class CommandCenterMessagingTest {

    @Test
    void presenceEventsAreDeduplicatedButIdlessOnesAlwaysApplied() {
        ResponderPresenceProcessor processor = mock(ResponderPresenceProcessor.class);
        ResponderPresenceConsumer consumer = new ResponderPresenceConsumer(processor);
        ResponderPresenceEvent event = new ResponderPresenceEvent("p1", "t", Instant.now(), "r1", null, "AVAILABLE",
            null, null);
        ResponderPresenceEvent noId = new ResponderPresenceEvent(null, "t", Instant.now(), "r1", null, "AVAILABLE",
            null, null);

        consumer.onResponderPresenceUpdated(null);
        consumer.onResponderPresenceUpdated(new ResponderPresenceEvent("p0", "t", null, null, null, null, null, null));
        consumer.onResponderPresenceUpdated(event);
        consumer.onResponderPresenceUpdated(event);
        consumer.onResponderPresenceUpdated(noId);
        consumer.onResponderPresenceUpdated(noId);

        verify(processor, times(1)).handleResponderPresence(event);
        verify(processor, times(2)).handleResponderPresence(noId);
    }

    @Test
    void callerPingsAreDeduplicatedButIdlessOnesAlwaysApplied() {
        CallerLocationProcessor processor = mock(CallerLocationProcessor.class);
        CallerLocationConsumer consumer = new CallerLocationConsumer(processor);
        CallerCoordinates coords = new CallerCoordinates(1.0, 2.0, null, null, null, null);
        CallerLocationUpdatedEvent event = new CallerLocationUpdatedEvent("l1", "t", null, "u", "o", coords);
        CallerLocationUpdatedEvent noId = new CallerLocationUpdatedEvent(null, "t", null, "u", "o", coords);

        consumer.onCallerLocationUpdated(null);
        consumer.onCallerLocationUpdated(new CallerLocationUpdatedEvent("l0", "t", null, "u", "o", null));
        consumer.onCallerLocationUpdated(event);
        consumer.onCallerLocationUpdated(event);
        consumer.onCallerLocationUpdated(noId);
        consumer.onCallerLocationUpdated(noId);

        verify(processor, times(1)).handleCallerLocationUpdated(event);
        verify(processor, times(2)).handleCallerLocationUpdated(noId);
    }

    @Test
    void statusEventsAreDeduplicatedButIdlessOnesAlwaysApplied() {
        DispatchStatusProcessor processor = mock(DispatchStatusProcessor.class);
        DispatchStatusConsumer consumer = new DispatchStatusConsumer(processor);
        DispatchStatusChangedEvent event = new DispatchStatusChangedEvent("s1", "t", null, "inc", "o", "r", "ACCEPTED",
            null, null, null);
        DispatchStatusChangedEvent noId = new DispatchStatusChangedEvent(null, "t", null, "inc", "o", "r", "ACCEPTED",
            null, null, null);

        consumer.onDispatchStatusChanged(null);
        consumer.onDispatchStatusChanged(new DispatchStatusChangedEvent("s0", "t", null, null, null, null, null, null,
            null, null));
        consumer.onDispatchStatusChanged(event);
        consumer.onDispatchStatusChanged(event);
        consumer.onDispatchStatusChanged(noId);
        consumer.onDispatchStatusChanged(noId);

        verify(processor, times(1)).handleDispatchStatusChanged(event);
        verify(processor, times(2)).handleDispatchStatusChanged(noId);
    }

    @Test
    void decodedIncidentsNeedAnIdAndAreProcessedOnce() {
        IncidentEventProcessor processor = mock(IncidentEventProcessor.class);
        IncidentDecodedConsumer consumer = new IncidentDecodedConsumer(processor);
        IncidentDecodedEvent event = mock(IncidentDecodedEvent.class);
        org.mockito.Mockito.when(event.eventId()).thenReturn("d1");
        IncidentDecodedEvent noId = mock(IncidentDecodedEvent.class);

        assertThatThrownBy(() -> consumer.onIncidentDecoded(null)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> consumer.onIncidentDecoded(noId)).isInstanceOf(IllegalArgumentException.class);
        consumer.onIncidentDecoded(event);
        consumer.onIncidentDecoded(event);

        verify(processor, times(1)).handleDecodedIncident(event);
        assertThat(consumer.isEventProcessed("d1")).isTrue();
        assertThat(consumer.isEventProcessed("d2")).isFalse();
    }

    @Test
    @SuppressWarnings("unchecked")
    void dispatchEventsAreKeyedByIncident() {
        KafkaTemplate<String, Object> template = mock(KafkaTemplate.class);
        CommandCenterKafkaProducer producer =
            new CommandCenterKafkaProducer(template, "dispatches.assigned", "dispatches.withdrawn");
        DispatchAssignedEvent assigned = new DispatchAssignedEvent("a", "dispatches.assigned", Instant.now(), "inc-1",
            "ord", "r1", "P1", "MEDICAL", "UNKNOWN", List.of(), null, null);
        DispatchWithdrawnEvent withdrawn = new DispatchWithdrawnEvent("w", "dispatches.withdrawn", Instant.now(),
            "inc-1", "ord", "r1", "RELEASED");

        producer.publishDispatchAssigned(assigned);
        producer.publishDispatchWithdrawn(withdrawn);

        verify(template).send("dispatches.assigned", "inc-1", assigned);
        verify(template).send("dispatches.withdrawn", "inc-1", withdrawn);
    }

    @Test
    void theNoOpBroadcasterAcceptsEverything() {
        RealtimeEventBroadcaster.NO_OP.broadcastIncidentCreated(mock(Incident.class));
        RealtimeEventBroadcaster.NO_OP.broadcastIncidentUpdated(mock(Incident.class));
        RealtimeEventBroadcaster.NO_OP.broadcastIncidentLocationUpdated(mock(IncidentLocationUpdatedPayload.class));
        RealtimeEventBroadcaster.NO_OP.broadcastResponderUpdated(mock(ResponderUnit.class));
        RealtimeEventBroadcaster.NO_OP.broadcastDispatchAssigned(mock(DispatchAssignment.class));

        RealtimeEventBroadcaster partial = new RealtimeEventBroadcaster() {
            @Override public void broadcastIncidentCreated(Incident incident) {}
            @Override public void broadcastIncidentUpdated(Incident incident) {}
            @Override public void broadcastResponderUpdated(ResponderUnit responder) {}
            @Override public void broadcastDispatchAssigned(DispatchAssignment assignment) {}
        };
        partial.broadcastIncidentLocationUpdated(mock(IncidentLocationUpdatedPayload.class));
    }

    @Test
    void nothingIsProcessedForEmptyEvents() {
        DispatchStatusProcessor processor = mock(DispatchStatusProcessor.class);
        new DispatchStatusConsumer(processor).onDispatchStatusChanged(null);
        verifyNoInteractions(processor);
    }
}
