package com.pizzaco.adapter.messaging;

import com.pizzaco.adapter.model.IncidentDecodedEvent;

/**
 * Outbound messaging abstraction for publishing decoded emergency incidents (DIP / ISP).
 */
public interface DecodedIncidentPublisher {

    void publishDecodedIncident(String partitionKey, IncidentDecodedEvent event);
}
