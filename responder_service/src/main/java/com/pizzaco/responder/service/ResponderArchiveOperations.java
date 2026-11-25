package com.pizzaco.responder.service;

import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentDetail;
import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentSummary;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftDetail;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftSummary;
import java.util.List;

public interface ResponderArchiveOperations {

    /** @throws ArchiveAccessDeniedException if the supplied password is missing or wrong. */
    void verifyInvestigationPassword(String suppliedPassword);

    /** Archived (RESOLVED) incidents across all responders, newest first. */
    List<ArchivedIncidentSummary> getArchiveSummaries();

    /** @throws java.util.NoSuchElementException if no archived incident has this id. */
    ArchivedIncidentDetail getArchiveDetail(String incidentId);

    /** Archived shift action reports (login to logout) across all responders, newest first. */
    List<ArchivedShiftSummary> getShiftSummaries();

    /** @throws java.util.NoSuchElementException if no archived shift has this id. */
    ArchivedShiftDetail getShiftDetail(String shiftId);
}
