package com.pizzaco.commandcenter.service;

import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.KafkaEvents.Coordinates;
import java.util.Collection;
import java.util.Optional;

/**
 * Strategy abstraction for matching an open emergency incident to an available responder unit (OCP / LSP / DIP).
 */
public interface ResponderMatchingStrategy {

    Optional<ResponderUnit> selectResponder(Incident incident, Collection<ResponderUnit> candidates);

    Double computeDistanceKm(Coordinates coords, ResponderUnit responder);
}
