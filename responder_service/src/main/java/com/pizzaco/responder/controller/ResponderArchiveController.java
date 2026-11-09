package com.pizzaco.responder.controller;

import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentDetail;
import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentSummary;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftDetail;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftSummary;
import com.pizzaco.responder.service.ResponderArchiveOperations;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Investigation archive: the full responder activity log for every dispatch that reached RESOLVED.
 * Gated behind a shared investigation password ({@code X-Archive-Password}), on top of the
 * {@code ROLE_RESPONDER} check api-gateway already enforces for all of {@code /api/v1/responders/**}.
 */
@RestController
@RequestMapping("/api/v1/responders/archive")
@Tag(name = "4. Investigation Archive", description = "Password-gated read access to resolved incidents' full responder activity log")
public class ResponderArchiveController {

    private final ResponderArchiveOperations archiveOperations;

    public ResponderArchiveController(ResponderArchiveOperations archiveOperations) {
        this.archiveOperations = archiveOperations;
    }

    @GetMapping
    @Operation(
        summary = "List archived (RESOLVED) incidents",
        description = "Requires the X-Archive-Password header. Returns one summary per resolved incident, newest first."
    )
    public List<ArchivedIncidentSummary> listArchive(
        @Parameter(description = "Shared investigation password")
        @RequestHeader(value = "X-Archive-Password", required = false) String archivePassword
    ) {
        archiveOperations.verifyInvestigationPassword(archivePassword);
        return archiveOperations.getArchiveSummaries();
    }

    @GetMapping("/{incidentId}")
    @Operation(
        summary = "Get the full activity log for one archived incident",
        description = "Requires the X-Archive-Password header. Returns the incident summary plus every logged "
            + "responder action, in order."
    )
    public ArchivedIncidentDetail getArchiveDetail(
        @PathVariable("incidentId") String incidentId,
        @Parameter(description = "Shared investigation password")
        @RequestHeader(value = "X-Archive-Password", required = false) String archivePassword
    ) {
        archiveOperations.verifyInvestigationPassword(archivePassword);
        return archiveOperations.getArchiveDetail(incidentId);
    }

    @GetMapping("/shifts")
    @Operation(
        summary = "List archived shift action reports",
        description = "Requires the X-Archive-Password header. One report per responder shift (login to logout), newest first."
    )
    public List<ArchivedShiftSummary> listShifts(
        @Parameter(description = "Shared investigation password")
        @RequestHeader(value = "X-Archive-Password", required = false) String archivePassword
    ) {
        archiveOperations.verifyInvestigationPassword(archivePassword);
        return archiveOperations.getShiftSummaries();
    }

    @GetMapping("/shifts/{shiftId}")
    @Operation(
        summary = "Get the full action report for one archived shift",
        description = "Requires the X-Archive-Password header. Returns the shift summary (responder identity, "
            + "login/logout times) plus every logged action in between, in order."
    )
    public ArchivedShiftDetail getShiftDetail(
        @PathVariable("shiftId") String shiftId,
        @Parameter(description = "Shared investigation password")
        @RequestHeader(value = "X-Archive-Password", required = false) String archivePassword
    ) {
        archiveOperations.verifyInvestigationPassword(archivePassword);
        return archiveOperations.getShiftDetail(shiftId);
    }
}
