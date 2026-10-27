package com.pizzaco.commandcenter.service;

import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchStatusChangedEvent;

/**
 * Segregated inbound processor interface for responder dispatch status changes (ISP / DIP).
 */
public interface DispatchStatusProcessor {

    Incident handleDispatchStatusChanged(DispatchStatusChangedEvent event);
}
