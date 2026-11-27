package com.pizzaco.commandcenter.model;

import static org.assertj.core.api.Assertions.assertThat;

import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.KafkaEvents.Coordinates;
import com.pizzaco.commandcenter.service.HaversineNearestResponderStrategy;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

class CommandCenterModelTest {

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "nonsense"})
    void unreadableCodesFallBackToTheSafestValue(String raw) {
        assertThat(PriorityLevel.fromString(raw)).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
        assertThat(IncidentCategory.fromString(raw)).isEqualTo(IncidentCategory.UNCLASSIFIED_SILENT_ALARM);
        assertThat(SuspectStatus.fromString(raw)).isEqualTo(SuspectStatus.UNKNOWN);
        assertThat(IncidentStatus.fromString(raw)).isEqualTo(IncidentStatus.NEW_REPORT);
    }

    @Test
    void codesAreReadCaseInsensitively() {
        assertThat(PriorityLevel.fromString(" priority_3_low ")).isEqualTo(PriorityLevel.PRIORITY_3_LOW);
        assertThat(IncidentCategory.fromString("medical_emergency")).isEqualTo(IncidentCategory.MEDICAL_EMERGENCY);
        assertThat(SuspectStatus.fromString("suspect_fled_scene")).isEqualTo(SuspectStatus.SUSPECT_FLED_SCENE);
        assertThat(IncidentStatus.fromString("situation_update")).isEqualTo(IncidentStatus.SITUATION_UPDATE);
    }

    @Test
    void theHighestPriorityWinsAndMissingValuesAreHandled() {
        assertThat(PriorityLevel.highest(null, null)).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
        assertThat(PriorityLevel.highest(null, PriorityLevel.PRIORITY_3_LOW)).isEqualTo(PriorityLevel.PRIORITY_3_LOW);
        assertThat(PriorityLevel.highest(PriorityLevel.PRIORITY_2_URGENT, null)).isEqualTo(PriorityLevel.PRIORITY_2_URGENT);
        assertThat(PriorityLevel.highest(PriorityLevel.PRIORITY_3_LOW, PriorityLevel.PRIORITY_2_URGENT))
            .isEqualTo(PriorityLevel.PRIORITY_2_URGENT);
        assertThat(PriorityLevel.highest(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE, PriorityLevel.PRIORITY_3_LOW))
            .isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
    }

    private static Incident incident(Coordinates coords) {
        Instant created = Instant.parse("2026-11-01T10:00:00Z");
        return new Incident("inc", "ord", "v", null, null, null, null, IncidentCategory.MEDICAL_EMERGENCY,
            PriorityLevel.PRIORITY_2_URGENT, SuspectStatus.UNKNOWN, List.of(), List.of(), coords, null, List.of(),
            IncidentStatus.NEW_REPORT, IncidentState.TRIAGED, false, null, Set.of(), created, created, null, null,
            null, null, null);
    }

    @Test
    void anIncidentStartsItsTrailAtItsFirstLocation() {
        assertThat(incident(null).locationHistory()).isEmpty();
        assertThat(incident(new Coordinates(null, 1.0, null, null)).locationHistory()).isEmpty();
        assertThat(incident(new Coordinates(1.0, null, null, null)).locationHistory()).isEmpty();
        assertThat(incident(new Coordinates(1.0, 2.0, null, null)).locationHistory().get(0).capturedAt())
            .isEqualTo(Instant.parse("2026-11-01T10:00:00Z"));
        Instant at = Instant.parse("2026-11-01T09:59:00Z");
        assertThat(incident(new Coordinates(1.0, 2.0, 3.0, at)).locationHistory().get(0).capturedAt()).isEqualTo(at);
    }

    @Test
    void aUnitNeverHeardFromIsStale() {
        ResponderUnit unit = new ResponderUnit("r", "R", ResponderState.AVAILABLE, null, null, null, Instant.now());
        assertThat(unit.isStale(Instant.now(), java.time.Duration.ofSeconds(90))).isTrue();
    }

    @Test
    void matchingSkipsMissingCandidatesAndUnknownDistances() {
        HaversineNearestResponderStrategy strategy = new HaversineNearestResponderStrategy();
        Incident located = incident(new Coordinates(51.0, -114.0, null, null));
        ResponderUnit near = new ResponderUnit("near", "N", ResponderState.AVAILABLE, 51.0, -114.0, null, Instant.now());
        ResponderUnit nowhere = new ResponderUnit("nowhere", "X", ResponderState.AVAILABLE, null, null, null, Instant.now());
        ResponderUnit busy = new ResponderUnit("busy", "B", ResponderState.BUSY, 51.0, -114.0, null, Instant.now());

        assertThat(strategy.selectResponder(located, null)).isEmpty();
        assertThat(strategy.selectResponder(located, List.of())).isEmpty();
        assertThat(strategy.selectResponder(located, List.of(nowhere, busy, near))).contains(near);

        Incident noDeclines = new Incident("inc", "ord", "v", null, null, null, null, IncidentCategory.MEDICAL_EMERGENCY,
            PriorityLevel.PRIORITY_2_URGENT, SuspectStatus.UNKNOWN, List.of(), List.of(),
            new Coordinates(51.0, -114.0, null, null), null, List.of(), IncidentStatus.NEW_REPORT,
            IncidentState.TRIAGED, false, null, null, Instant.now(), Instant.now(), null, null, null, null, null);
        assertThat(strategy.selectResponder(noDeclines, List.of(near))).contains(near);

        assertThat(strategy.computeDistanceKm(null, near)).isNull();
        assertThat(strategy.computeDistanceKm(new Coordinates(null, 1.0, null, null), near)).isNull();
        assertThat(strategy.computeDistanceKm(new Coordinates(1.0, null, null, null), near)).isNull();
        assertThat(strategy.computeDistanceKm(located.coordinates(), null)).isNull();
        assertThat(strategy.computeDistanceKm(located.coordinates(), nowhere)).isNull();
        assertThat(strategy.computeDistanceKm(located.coordinates(),
            new ResponderUnit("half", "H", ResponderState.AVAILABLE, 51.0, null, null, Instant.now()))).isNull();
        assertThat(strategy.computeDistanceKm(located.coordinates(), near)).isZero();
    }
}
