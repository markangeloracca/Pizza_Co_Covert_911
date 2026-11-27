package com.pizzaco.livelocation.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pizzaco.livelocation.model.LiveLocationModels.CallerLocationUpdatedEvent;
import com.pizzaco.livelocation.model.LiveLocationModels.CoordinatesPayload;
import java.sql.ResultSet;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

class CallerLocationRepositoryTest {

    private static final Instant OCCURRED = Instant.parse("2026-11-05T22:40:15Z");
    private static final Instant CAPTURED = Instant.parse("2026-11-05T22:40:12Z");

    private NamedParameterJdbcTemplate jdbc;
    private CallerLocationRepository repository;

    @BeforeEach
    void setUp() {
        jdbc = mock(NamedParameterJdbcTemplate.class);
        repository = new CallerLocationRepository(jdbc);
    }

    private static CallerLocationUpdatedEvent event(Instant capturedAt) {
        return new CallerLocationUpdatedEvent("evt-1", "callers.location-updated", OCCURRED, "user-1", "ord-1",
            new CoordinatesPayload(51.0, -114.0, 5.0, 90.0, 1.5, capturedAt));
    }

    @Test
    void savesTheLatestPinAndAHistoryRowWithTheSameParameters() {
        repository.saveLocationUpdate(event(CAPTURED));

        ArgumentCaptor<String> sql = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<MapSqlParameterSource> params = ArgumentCaptor.forClass(MapSqlParameterSource.class);
        verify(jdbc, times(2)).update(sql.capture(), params.capture());

        assertThat(sql.getAllValues().get(0)).contains("caller_latest_locations").contains("ON CONFLICT (user_id)");
        assertThat(sql.getAllValues().get(1)).contains("caller_location_history").contains("ON CONFLICT (event_id) DO NOTHING");
        MapSqlParameterSource p = params.getValue();
        assertThat(p.getValue("eventId")).isEqualTo("evt-1");
        assertThat(p.getValue("userId")).isEqualTo("user-1");
        assertThat(p.getValue("lat")).isEqualTo(51.0);
        assertThat(p.getValue("speedMps")).isEqualTo(1.5);
        assertThat(p.getValue("capturedAt")).isEqualTo(Timestamp.from(CAPTURED));
        assertThat(p.getValue("updatedAt")).isEqualTo(Timestamp.from(OCCURRED));
    }

    @Test
    void fallsBackToTheEventTimeWhenTheDeviceSentNoCaptureTime() {
        repository.saveLocationUpdate(event(null));

        ArgumentCaptor<MapSqlParameterSource> params = ArgumentCaptor.forClass(MapSqlParameterSource.class);
        verify(jdbc, times(2)).update(anyString(), params.capture());
        assertThat(params.getValue().getValue("capturedAt")).isEqualTo(Timestamp.from(OCCURRED));
    }

    @Test
    @SuppressWarnings("unchecked")
    void findsTheLatestPinAndMapsEveryColumn() throws Exception {
        ResultSet rs = mock(ResultSet.class);
        when(rs.getTimestamp("captured_at")).thenReturn(Timestamp.from(CAPTURED));
        when(rs.getTimestamp("updated_at")).thenReturn(Timestamp.from(OCCURRED));
        when(rs.getObject("accuracy_meters", Double.class)).thenReturn(4.0);
        when(rs.getObject("heading_degrees", Double.class)).thenReturn(180.0);
        when(rs.getObject("speed_mps", Double.class)).thenReturn(null);
        when(rs.getString("user_id")).thenReturn("user-1");
        when(rs.getString("order_id")).thenReturn("ord-1");
        when(rs.getDouble("lat")).thenReturn(51.0);
        when(rs.getDouble("lng")).thenReturn(-114.0);

        ArgumentCaptor<RowMapper<CallerLocationUpdatedEvent>> mapper = ArgumentCaptor.forClass(RowMapper.class);
        when(jdbc.query(anyString(), any(MapSqlParameterSource.class), mapper.capture()))
            .thenAnswer(inv -> List.of(mapper.getValue().mapRow(rs, 0)));

        Optional<CallerLocationUpdatedEvent> found = repository.findLatestByOrderId("user-1", "ord-1");

        assertThat(found).isPresent();
        CallerLocationUpdatedEvent e = found.get();
        assertThat(e.eventId()).isEqualTo("latest-user-1");
        assertThat(e.eventType()).isEqualTo("callers.location-updated");
        assertThat(e.occurredAt()).isEqualTo(OCCURRED);
        assertThat(e.orderId()).isEqualTo("ord-1");
        assertThat(e.coordinates().lat()).isEqualTo(51.0);
        assertThat(e.coordinates().accuracyMeters()).isEqualTo(4.0);
        assertThat(e.coordinates().headingDegrees()).isEqualTo(180.0);
        assertThat(e.coordinates().speedMetersPerSecond()).isNull();
        assertThat(e.coordinates().capturedAt()).isEqualTo(CAPTURED);
    }

    @Test
    @SuppressWarnings("unchecked")
    void missingTimestampsMapToNull() throws Exception {
        ResultSet rs = mock(ResultSet.class);
        when(rs.getString("user_id")).thenReturn("user-1");
        ArgumentCaptor<RowMapper<CallerLocationUpdatedEvent>> mapper = ArgumentCaptor.forClass(RowMapper.class);
        when(jdbc.query(anyString(), any(MapSqlParameterSource.class), mapper.capture()))
            .thenAnswer(inv -> List.of(mapper.getValue().mapRow(rs, 0)));

        CallerLocationUpdatedEvent e = repository.findLatestByOrderId("user-1", null).orElseThrow();

        assertThat(e.occurredAt()).isNull();
        assertThat(e.coordinates().capturedAt()).isNull();
    }

    @Test
    @SuppressWarnings("unchecked")
    void returnsEmptyWhenNoPinIsStored() {
        when(jdbc.query(anyString(), any(MapSqlParameterSource.class), any(RowMapper.class))).thenReturn(List.of());

        assertThat(repository.findLatestByOrderId("user-1", "ord-1")).isEmpty();

        ArgumentCaptor<MapSqlParameterSource> params = ArgumentCaptor.forClass(MapSqlParameterSource.class);
        verify(jdbc).query(anyString(), params.capture(), any(RowMapper.class));
        assertThat(params.getValue().getValue("orderId")).isEqualTo("ord-1");
    }
}
