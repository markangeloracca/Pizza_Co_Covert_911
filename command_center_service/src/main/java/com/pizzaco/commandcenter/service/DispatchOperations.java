package com.pizzaco.commandcenter.service;

import com.pizzaco.commandcenter.model.DomainModels.DispatchAssignment;
import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.DomainModels.SimulateIncidentRequest;
import com.pizzaco.commandcenter.model.DomainModels.TriageOverrideRequest;
import com.pizzaco.commandcenter.model.KafkaEvents.ResponderPresenceEvent;
import java.util.List;

/**
 * Segregated service interface for Command Center dashboard queries and operator actions (ISP / DIP).
 */
public interface DispatchOperations {

    List<Incident> getIncidents(String stateFilter, String priorityFilter, Boolean needsReviewFilter);

    Incident getIncidentById(String incidentId);

    List<ResponderUnit> getResponders();

    List<DispatchAssignment> getAssignments();

    Incident manualAssignResponder(String incidentId, String responderId);

    Incident triageOverride(String incidentId, TriageOverrideRequest request);

    Incident simulateIncident(SimulateIncidentRequest request);

    ResponderUnit registerResponderPresence(ResponderPresenceEvent event);
}
