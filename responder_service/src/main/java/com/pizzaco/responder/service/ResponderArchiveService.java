package com.pizzaco.responder.service;

import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentDetail;
import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentSummary;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftDetail;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftSummary;
import com.pizzaco.responder.repository.ResponderActivityLogRepository;
import java.util.List;
import java.util.NoSuchElementException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Read access to the investigation archive, gated by a shared investigation password
 * (independent of the responder's own Keycloak login) per
 * documentation/implementation_plans/responder_service_implementation_plan.md.
 */
@Service
public class ResponderArchiveService implements ResponderArchiveOperations {

    private final ResponderActivityLogRepository repository;
    private final String investigationPassword;

    public ResponderArchiveService(
        ResponderActivityLogRepository repository,
        @Value("${app.archive.investigation-password}") String investigationPassword
    ) {
        this.repository = repository;
        this.investigationPassword = investigationPassword;
    }

    @Override
    public void verifyInvestigationPassword(String suppliedPassword) {
        if (suppliedPassword == null
            || suppliedPassword.isBlank()
            || !investigationPassword.equals(suppliedPassword.trim())) {
            throw new ArchiveAccessDeniedException(
                "Invalid or missing investigation password. Provide it in the X-Archive-Password header."
            );
        }
    }

    @Override
    public List<ArchivedIncidentSummary> getArchiveSummaries() {
        return repository.findArchiveSummaries();
    }

    @Override
    public ArchivedIncidentDetail getArchiveDetail(String incidentId) {
        ArchivedIncidentSummary summary = repository.findArchiveSummaryById(incidentId)
            .orElseThrow(() -> new NoSuchElementException("No archived incident found: " + incidentId));
        return new ArchivedIncidentDetail(summary, repository.findLogEntriesForIncident(incidentId));
    }

    @Override
    public List<ArchivedShiftSummary> getShiftSummaries() {
        return repository.findShiftSummaries();
    }

    @Override
    public ArchivedShiftDetail getShiftDetail(String shiftId) {
        ArchivedShiftSummary summary = repository.findShiftSummaryById(shiftId)
            .orElseThrow(() -> new NoSuchElementException("No archived shift found: " + shiftId));
        return new ArchivedShiftDetail(
            summary,
            repository.findLogEntriesBetween(summary.responderId(), summary.loginAt(), summary.logoutAt())
        );
    }
}
