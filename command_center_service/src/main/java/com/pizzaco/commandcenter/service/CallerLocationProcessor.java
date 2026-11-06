package com.pizzaco.commandcenter.service;

import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.KafkaEvents.CallerLocationUpdatedEvent;
import java.util.Optional;

/**
 * Segregated inbound processor interface for caller live GPS location updates (ISP / DIP).
 */
public interface CallerLocationProcessor {

    Optional<Incident> handleCallerLocationUpdated(CallerLocationUpdatedEvent event);
}
