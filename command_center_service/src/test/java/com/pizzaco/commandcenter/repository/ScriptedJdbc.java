package com.pizzaco.commandcenter.repository;

import static org.mockito.Mockito.mock;

import java.sql.ResultSet;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.mockito.invocation.InvocationOnMock;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

/**
 * A stand-in for the database in repository unit tests. Records every statement a repository
 * sends, and answers reads from rows the test registers against a fragment of the SQL. Row
 * mappers run for real against {@link #row} result sets, so the column mapping is exercised.
 */
final class ScriptedJdbc {

    record Call(String method, String sql, Map<String, Object> params) {}

    final List<Call> calls = new ArrayList<>();
    private final Map<String, List<Map<String, Object>>> rows = new LinkedHashMap<>();
    private final Map<String, Object> scalars = new LinkedHashMap<>();
    int updateCount = 1;

    final JdbcTemplate plain = mock(JdbcTemplate.class, this::answer);
    final NamedParameterJdbcTemplate named = mock(NamedParameterJdbcTemplate.class, this::answer);

    /** Rows returned by any query whose SQL contains {@code sqlFragment}. */
    ScriptedJdbc rows(String sqlFragment, List<Map<String, Object>> result) {
        rows.put(sqlFragment, result);
        return this;
    }

    /** The value returned by queryForObject for SQL containing {@code sqlFragment}. */
    ScriptedJdbc scalar(String sqlFragment, Object value) {
        scalars.put(sqlFragment, value);
        return this;
    }

    List<Call> callsTo(String sqlFragment) {
        return calls.stream().filter(c -> c.sql().contains(sqlFragment)).toList();
    }

    private Object answer(InvocationOnMock inv) throws Throwable {
        String method = inv.getMethod().getName();
        if (method.equals("getJdbcTemplate")) {
            return plain;
        }
        Object[] args = inv.getRawArguments();
        String sql = null;
        RowMapper<?> mapper = null;
        Map<String, Object> params = new HashMap<>();
        for (Object arg : args) {
            if (sql == null && arg instanceof String s) {
                sql = s;
            } else if (arg instanceof RowMapper<?> m) {
                mapper = m;
            } else if (arg instanceof MapSqlParameterSource p) {
                params.putAll(p.getValues());
            }
        }
        if (sql == null) {
            return null;
        }
        calls.add(new Call(method, sql, params));
        final String statement = sql;
        switch (method) {
            case "update":
                return updateCount;
            case "queryForObject":
                return scalars.entrySet().stream().filter(e -> statement.contains(e.getKey()))
                    .map(Map.Entry::getValue).findFirst().orElse(null);
            case "query": {
                List<Map<String, Object>> source = rows.entrySet().stream().filter(e -> statement.contains(e.getKey()))
                    .map(Map.Entry::getValue).findFirst().orElse(List.of());
                List<Object> out = new ArrayList<>();
                for (int i = 0; i < source.size(); i++) {
                    out.add(mapper.mapRow(row(source.get(i)), i));
                }
                return out;
            }
            default:
                return null;
        }
    }

    /** A ResultSet over one row given as column -> value. Instants are returned as Timestamps. */
    static ResultSet row(Map<String, Object> columns) {
        Object[] lastRead = {null};
        return mock(ResultSet.class, inv -> {
            if (inv.getMethod().getName().equals("wasNull")) {
                return lastRead[0] == null;
            }
            if (inv.getArguments().length == 0 || !(inv.getArgument(0) instanceof String column)) {
                return org.mockito.Mockito.RETURNS_DEFAULTS.answer(inv);
            }
            Object value = columns.get(column);
            lastRead[0] = value;
            return switch (inv.getMethod().getName()) {
                case "getString" -> value == null ? null : value.toString();
                case "getTimestamp" -> value instanceof Instant i ? Timestamp.from(i) : (Timestamp) value;
                case "getInt" -> value == null ? 0 : ((Number) value).intValue();
                case "getLong" -> value == null ? 0L : ((Number) value).longValue();
                case "getDouble" -> value == null ? 0.0 : ((Number) value).doubleValue();
                case "getBoolean" -> value != null && (Boolean) value;
                case "getObject" -> inv.getArguments().length == 2 && value instanceof Instant i ? Timestamp.from(i) : value;
                default -> value;
            };
        });
    }

    /** Builds a row map; keys and values alternate, nulls allowed. */
    static Map<String, Object> cols(Object... keyValues) {
        Map<String, Object> map = new HashMap<>();
        for (int i = 0; i < keyValues.length; i += 2) {
            map.put((String) keyValues[i], keyValues[i + 1]);
        }
        return map;
    }
}
