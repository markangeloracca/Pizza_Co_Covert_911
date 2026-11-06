package com.pizzaco.commandcenter.controller;
import com.pizzaco.commandcenter.model.DomainModels.DispatchAssignment;
import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.ManualAssignRequest;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.DomainModels.SimulateIncidentRequest;
import com.pizzaco.commandcenter.model.DomainModels.TriageOverrideRequest;
import com.pizzaco.commandcenter.model.KafkaEvents.ResponderPresenceEvent;
import com.pizzaco.commandcenter.service.DispatchOperations;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
@RestController
@RequestMapping("/api/v1/dispatch")
@CrossOrigin(origins = "*")
@Tag(name = "Command Center Dispatch API", description = "Incident monitoring, triage overrides, responder status, and dispatch assignments")
public class DispatchController {
    private final DispatchOperations dispatchOperations;
    public DispatchController(DispatchOperations dispatchOperations) {
        this.dispatchOperations = dispatchOperations;
    }
    @GetMapping("/incidents")
    @Operation(
        summary = "List decoded incidents",
        description = "Returns all incidents sorted by priority (PRIORITY_1_CRITICAL_IMMEDIATE first) and creation time."
    )
    @ApiResponse(responseCode = "200", description = "Successfully retrieved incidents list")
    public List<Incident> getIncidents(
        @Parameter(description = "Optional filter by IncidentState (e.g., TRIAGED, NEEDS_REVIEW, AWAITING_RESPONDER, DISPATCHED, ACCEPTED, EN_ROUTE, ON_SCENE, RESOLVED)")
        @RequestParam(value = "state", required = false) String state,
        @Parameter(description = "Optional filter by PriorityLevel (PRIORITY_1_CRITICAL_IMMEDIATE, PRIORITY_2_URGENT, PRIORITY_3_LOW)")
        @RequestParam(value = "priority", required = false) String priority,
        @Parameter(description = "Optional filter for incidents requiring operator review (true/false)")
        @RequestParam(value = "needsReview", required = false) Boolean needsReview
    ) {
        return dispatchOperations.getIncidents(state, priority, needsReview);
    }
    @GetMapping("/incidents/{incidentId}")
    @Operation(
        summary = "Get details of a single incident",
        description = "Returns full incident details, victim coordinates, tactical flags, unrecognized items, and timeline."
    )
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Incident found"),
        @ApiResponse(responseCode = "404", description = "Incident not found")
    })
    public Incident getIncident(
        @Parameter(description = "Unique incident ID") @PathVariable("incidentId") String incidentId
    ) {
        return dispatchOperations.getIncidentById(incidentId);
    }
    @PostMapping("/incidents/{incidentId}/assign")
    @Operation(
        summary = "Manually assign a responder to an incident",
        description = "Dispatcher override to assign a specific responderId to an incident and publish dispatches.assigned."
    )
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Responder assigned and dispatches.assigned published"),
        @ApiResponse(responseCode = "404", description = "Incident or responder not found")
    })
    public Incident manualAssign(
        @Parameter(description = "Unique incident ID") @PathVariable("incidentId") String incidentId,
        @RequestBody ManualAssignRequest request
    ) {
        return dispatchOperations.manualAssignResponder(incidentId, request.responderId());
    }
    @PatchMapping("/incidents/{incidentId}/triage")
    @Operation(
        summary = "Review or override triage classification on an incident",
        description = "Allows an operator to update category, priority, suspect status, or clear NEEDS_REVIEW flag."
    )
    @ApiResponses({
        @ApiResponse(responseCode = "200", description = "Triage classification updated"),
        @ApiResponse(responseCode = "404", description = "Incident not found")
    })
    public Incident triageOverride(
        @Parameter(description = "Unique incident ID") @PathVariable("incidentId") String incidentId,
        @RequestBody TriageOverrideRequest request
    ) {
        return dispatchOperations.triageOverride(incidentId, request);
    }

    @PostMapping("/incidents/simulate")
    @Operation(
        summary = "Simulate an incoming decoded covert distress incident",
        description = "Creates a real incident in command_center_service, runs Haversine responder matching, publishes dispatches.assigned to Kafka so responders can act on it, and broadcasts over Socket.IO."
    )
    @ApiResponse(responseCode = "200", description = "Simulated incident triaged and dispatched")
    public Incident simulateIncident(
        @RequestBody(required = false) SimulateIncidentRequest request
    ) {
        return dispatchOperations.simulateIncident(request);
    }

    @PostMapping("/responders/presence")
    @Operation(
        summary = "Register or update field responder presence directly from Command Center",
        description = "Brings a responder unit AVAILABLE or updates its coordinates and triggers waiting incident dispatch."
    )
    @ApiResponse(responseCode = "200", description = "Responder unit updated")
    public ResponderUnit registerResponderPresence(
        @RequestBody ResponderPresenceEvent event
    ) {
        return dispatchOperations.registerResponderPresence(event);
    }

    @GetMapping("/responders")
    @Operation(
        summary = "List all field responders and their live status",
        description = "Returns responder units with their current state (AVAILABLE, RESERVED, BUSY, OFF_DUTY), GPS location, and active incidentId."
    )
    @ApiResponse(responseCode = "200", description = "Successfully retrieved responders list")
    public List<ResponderUnit> getResponders() {
        return dispatchOperations.getResponders();
    }
    @GetMapping("/assignments")
    @Operation(
        summary = "List dispatch assignments and status history",
        description = "Returns the history of responder assignments, distances, and status transitions."
    )
    @ApiResponse(responseCode = "200", description = "Successfully retrieved dispatch assignments history")
    public List<DispatchAssignment> getAssignments() {
        return dispatchOperations.getAssignments();
    }
}