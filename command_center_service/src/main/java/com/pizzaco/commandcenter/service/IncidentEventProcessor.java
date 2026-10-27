package com.pizzaco.commandcenter.service;

import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.KafkaEvents.IncidentDecodedEvent;

/**
 * Segregated inbound processor interface for decoded emergency incidents (ISP / DIP).
 */
public interface IncidentEventProcessor {

    Incident handleDecodedIncident(IncidentDecodedEvent decoded);
}
