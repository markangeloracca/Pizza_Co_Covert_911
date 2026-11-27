package com.pizzaco.orderservice.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pizzaco.orderservice.model.CustomerOrderStatus;
import com.pizzaco.orderservice.model.OrderDtos.LocationRequest;
import com.pizzaco.orderservice.model.OrderDtos.OrderItemRequest;
import com.pizzaco.orderservice.model.OrderDtos.StoredOrder;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

/**
 * OrderRepository against a scripted JdbcTemplate: every statement it sends is recorded, and
 * reads are answered from rows the test sets up. The access-code encryption is exercised for real.
 */
class OrderRepositoryTest {

    private static final String KEY = Base64.getEncoder().encodeToString(new byte[32]);
    private static final Instant CREATED = Instant.parse("2026-11-01T10:00:00Z");
    private static final Instant UPDATED = Instant.parse("2026-11-01T10:05:00Z");
    private static final String ORDER_ID = "6f1c1d7e-5b9a-4c55-9d1e-0c7d2a3b4c5d";

    /** One statement the repository sent. */
    record Statement(String method, String sql, Object[] params) {}

    private final List<Statement> sent = new ArrayList<>();
    /** Rows returned for a query, keyed by a fragment of its SQL. */
    private final Map<String, List<ResultSet>> rows = new HashMap<>();
    /** Lists returned by queryForList, keyed by a fragment of its SQL. */
    private final Map<String, List<String>> lists = new HashMap<>();
    private Long nextItemId = 100L;
    private int updateCount = 1;

    private JdbcTemplate jdbc;
    private OrderRepository repository;

    @BeforeEach
    void setUp() {
        jdbc = mock(JdbcTemplate.class, invocation -> {
            Object[] raw = invocation.getRawArguments();
            String sql = (String) raw[0];
            Object[] params = raw[raw.length - 1] instanceof Object[] p ? p : new Object[0];
            String method = invocation.getMethod().getName();
            sent.add(new Statement(method, sql, params));
            switch (method) {
                case "update":
                    return updateCount;
                case "queryForObject":
                    return nextItemId == null ? null : nextItemId++;
                case "queryForList":
                    return lists.entrySet().stream().filter(e -> sql.contains(e.getKey()))
                        .map(Map.Entry::getValue).findFirst().orElse(List.of());
                case "query": {
                    RowMapper<?> mapper = (RowMapper<?>) raw[1];
                    List<ResultSet> source = rows.entrySet().stream().filter(e -> sql.contains(e.getKey()))
                        .map(Map.Entry::getValue).findFirst().orElse(List.of());
                    List<Object> out = new ArrayList<>();
                    for (int i = 0; i < source.size(); i++) {
                        out.add(mapper.mapRow(source.get(i), i));
                    }
                    return out;
                }
                default:
                    return null;
            }
        });
        repository = new OrderRepository(jdbc, KEY);
    }

    private static StoredOrder order(LocationRequest location, List<OrderItemRequest> items, List<String> addOns) {
        return new StoredOrder(ORDER_ID, "customer1", "DELIVERY", location, items, addOns, "Ring twice",
            CustomerOrderStatus.ORDER_CONFIRMED, CREATED, UPDATED);
    }

    private List<Statement> sentTo(String table) {
        return sent.stream().filter(s -> s.sql().contains(table)).toList();
    }

    // ------------------------------------------------------------------ constructor

    @Test
    void anEmptyKeyIsAllowedUntilAnAccessCodeNeedsIt() {
        OrderRepository noKey = new OrderRepository(jdbc, " ");
        OrderRepository nullKey = new OrderRepository(jdbc, null);
        LocationRequest withCode = new LocationRequest(51.0, -114.0, 5.0, "1 Main", "2", "1234");
        List<OrderItemRequest> items = List.of(new OrderItemRequest(null, "CHEESE_CLASSIC", "LARGE", "THIN", 1, null, null));

        assertThatThrownBy(() -> noKey.insert(order(withCode, items, null)))
            .isInstanceOf(IllegalStateException.class).hasMessageContaining("ORDER_ACCESS_CODE_KEY is required");
        assertThatThrownBy(() -> nullKey.insert(order(withCode, items, null)))
            .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void aKeyOfTheWrongLengthIsRefused() {
        String shortKey = Base64.getEncoder().encodeToString(new byte[16]);
        assertThatThrownBy(() -> new OrderRepository(jdbc, shortKey))
            .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("32-byte");
    }

    // ------------------------------------------------------------------ insert

    @Test
    void insertsTheOrderItsLocationItemsOptionsAndAddOns() {
        LocationRequest location = new LocationRequest(51.0, -114.0, 5.0, "1 Main St", "4B", "1234");
        List<OrderItemRequest> items = List.of(
            new OrderItemRequest(null, "CHEESE_CLASSIC", "LARGE", "THIN", 2, List.of("VEGGIES"), List.of("KETCHUP", "EXTRA_CHEESE")),
            new OrderItemRequest("PEPPERONI_FEAST", null, "MEDIUM", "REGULAR", null, null, null));

        repository.insert(order(location, items, List.of("DIP_RANCH", "BEV_COKE_2L")));

        Object[] header = sentTo("INSERT INTO orders").get(0).params();
        assertThat(header[0]).isEqualTo(UUID.fromString(ORDER_ID));
        assertThat(header[4]).isEqualTo("ORDER_CONFIRMED");
        assertThat(header[5]).isEqualTo(Timestamp.from(CREATED));

        Object[] loc = sentTo("INSERT INTO order_locations").get(0).params();
        assertThat(loc[4]).isEqualTo("1 Main St");
        assertThat((byte[]) loc[6]).hasSizeGreaterThan(12).isNotEqualTo("1234".getBytes());

        List<Statement> itemInserts = sentTo("INSERT INTO order_items");
        assertThat(itemInserts).hasSize(2);
        assertThat(itemInserts.get(0).params()).containsExactly(UUID.fromString(ORDER_ID), 0, "CHEESE_CLASSIC", "LARGE", "THIN", 2);
        assertThat(itemInserts.get(1).params()).containsExactly(UUID.fromString(ORDER_ID), 1, "PEPPERONI_FEAST", "MEDIUM", "REGULAR", 1);

        List<Statement> options = sentTo("INSERT INTO order_item_options");
        assertThat(options).extracting(s -> Arrays.asList(s.params()))
            .containsExactly(List.of(100L, "ADD_ON", 0, "VEGGIES"), List.of(100L, "EXTRA", 0, "KETCHUP"),
                List.of(100L, "EXTRA", 1, "EXTRA_CHEESE"));
        assertThat(sentTo("INSERT INTO order_addons")).extracting(s -> s.params()[2])
            .containsExactly("DIP_RANCH", "BEV_COKE_2L");
    }

    @Test
    void anOrderWithoutLocationOrAddOnsWritesOnlyTheOrderAndItems() {
        repository.insert(order(null, List.of(new OrderItemRequest(null, "X", null, null, 1, null, null)), null));

        assertThat(sentTo("order_locations")).isEmpty();
        assertThat(sentTo("order_addons")).isEmpty();
        assertThat(sentTo("order_item_options")).isEmpty();
        assertThat(sentTo("INSERT INTO order_items")).hasSize(1);
    }

    @Test
    void aLocationWithoutAnAccessCodeStoresNoCiphertext() {
        repository.insert(order(new LocationRequest(1.0, 2.0, null, null, null, null),
            List.of(new OrderItemRequest(null, "X", null, null, 1, null, null)), List.of()));

        assertThat(sentTo("INSERT INTO order_locations").get(0).params()[6]).isNull();
    }

    @Test
    void aMissingGeneratedItemIdFailsTheInsert() {
        nextItemId = null;
        assertThatThrownBy(() -> repository.insert(order(null,
            List.of(new OrderItemRequest(null, "X", null, null, 1, null, null)), null)))
            .isInstanceOf(IllegalStateException.class).hasMessageContaining("item_id");
    }

    // ------------------------------------------------------------------ reads

    private ResultSet headerRow(String id) throws SQLException {
        ResultSet rs = mock(ResultSet.class);
        when(rs.getString("order_id")).thenReturn(id);
        when(rs.getString("customer_id")).thenReturn("customer1");
        when(rs.getString("order_type")).thenReturn("DELIVERY");
        when(rs.getString("instructions")).thenReturn("Ring twice");
        when(rs.getString("status")).thenReturn("IN_THE_OVEN");
        when(rs.getTimestamp("created_at")).thenReturn(Timestamp.from(CREATED));
        when(rs.getTimestamp("updated_at")).thenReturn(Timestamp.from(UPDATED));
        return rs;
    }

    private ResultSet locationRow(byte[] ciphertext) throws SQLException {
        ResultSet rs = mock(ResultSet.class);
        when(rs.getObject("latitude")).thenReturn(51.0);
        when(rs.getObject("longitude")).thenReturn(-114.0);
        when(rs.getObject("accuracy_meters")).thenReturn(null);
        when(rs.getString("address")).thenReturn("1 Main St");
        when(rs.getString("unit")).thenReturn("4B");
        when(rs.getBytes("access_code_ciphertext")).thenReturn(ciphertext);
        return rs;
    }

    private ResultSet itemRow(long id, String menu) throws SQLException {
        ResultSet rs = mock(ResultSet.class);
        when(rs.getLong("item_id")).thenReturn(id);
        when(rs.getString("menu_item_id")).thenReturn(menu);
        when(rs.getString("size_code")).thenReturn("LARGE");
        when(rs.getString("crust_code")).thenReturn("THIN");
        when(rs.getInt("quantity")).thenReturn(1);
        return rs;
    }

    private byte[] encryptedViaInsert(String code) {
        repository.insert(order(new LocationRequest(1.0, 2.0, null, "a", null, code),
            List.of(new OrderItemRequest(null, "X", null, null, 1, null, null)), null));
        byte[] ciphertext = (byte[]) sentTo("INSERT INTO order_locations").get(0).params()[6];
        sent.clear();
        return ciphertext;
    }

    @Test
    void findsAFullOrderAndDecryptsTheAccessCode() throws SQLException {
        byte[] ciphertext = encryptedViaInsert("7788");
        rows.put("FROM orders WHERE order_id", List.of(headerRow(ORDER_ID)));
        rows.put("FROM order_locations", List.of(locationRow(ciphertext)));
        rows.put("FROM order_items", List.of(itemRow(7, "CHEESE_CLASSIC")));
        lists.put("FROM order_addons", List.of("DIP_RANCH"));
        lists.put("FROM order_item_options", List.of("VEGGIES"));

        StoredOrder found = repository.findById(ORDER_ID).orElseThrow();

        assertThat(found.orderId()).isEqualTo(ORDER_ID);
        assertThat(found.status()).isEqualTo(CustomerOrderStatus.IN_THE_OVEN);
        assertThat(found.createdAt()).isEqualTo(CREATED);
        assertThat(found.updatedAt()).isEqualTo(UPDATED);
        assertThat(found.instructions()).isEqualTo("Ring twice");
        assertThat(found.location().accessCode()).isEqualTo("7788");
        assertThat(found.location().latitude()).isEqualTo(51.0);
        assertThat(found.location().accuracy()).isNull();
        assertThat(found.items()).hasSize(1);
        assertThat(found.items().get(0).menuItemId()).isEqualTo("CHEESE_CLASSIC");
        assertThat(found.items().get(0).addOns()).containsExactly("VEGGIES");
        assertThat(found.addOns()).containsExactly("DIP_RANCH");
    }

    @Test
    void anOrderWithoutALocationOrAccessCodeReadsBackWithNulls() throws SQLException {
        rows.put("FROM orders WHERE order_id", List.of(headerRow(ORDER_ID)));
        StoredOrder bare = repository.findById(ORDER_ID).orElseThrow();
        assertThat(bare.location()).isNull();
        assertThat(bare.items()).isEmpty();

        rows.put("FROM order_locations", List.of(locationRow(null)));
        assertThat(repository.findById(ORDER_ID).orElseThrow().location().accessCode()).isNull();
    }

    @Test
    void anUnknownOrderIsEmpty() {
        assertThat(repository.findById(ORDER_ID)).isEmpty();
    }

    @Test
    void aTruncatedOrTamperedAccessCodeIsRejected() throws SQLException {
        rows.put("FROM orders WHERE order_id", List.of(headerRow(ORDER_ID)));
        rows.put("FROM order_locations", List.of(locationRow(new byte[12])));
        assertThatThrownBy(() -> repository.findById(ORDER_ID))
            .isInstanceOf(IllegalStateException.class).hasMessage("Invalid encrypted access code");

        byte[] tampered = encryptedViaInsert("7788");
        tampered[tampered.length - 1] ^= 1;
        rows.put("FROM order_locations", List.of(locationRow(tampered)));
        assertThatThrownBy(() -> repository.findById(ORDER_ID))
            .isInstanceOf(IllegalStateException.class).hasMessageContaining("Failed to decrypt");
    }

    @Test
    void listsACustomersOrdersNewestFirst() throws SQLException {
        ResultSet idRow = mock(ResultSet.class);
        when(idRow.getString("order_id")).thenReturn(ORDER_ID);
        rows.put("WHERE customer_id", List.of(idRow));
        rows.put("FROM orders WHERE order_id", List.of(headerRow(ORDER_ID)));

        List<StoredOrder> orders = repository.findByCustomerId("customer1");

        assertThat(orders).extracting(StoredOrder::orderId).containsExactly(ORDER_ID);
        assertThat(sentTo("WHERE customer_id").get(0).params()).containsExactly("customer1");
    }

    // ------------------------------------------------------------------ updates

    @Test
    void updatingDetailsReplacesTheAddOns() {
        repository.updateDetails(order(null, List.of(), List.of("EXTRA_NAPKINS")));

        assertThat(sentTo("UPDATE orders SET instructions").get(0).params()[0]).isEqualTo("Ring twice");
        assertThat(sentTo("DELETE FROM order_addons")).hasSize(1);
        assertThat(sentTo("INSERT INTO order_addons").get(0).params()[2]).isEqualTo("EXTRA_NAPKINS");
    }

    @Test
    void updatingAMissingOrderFails() {
        updateCount = 0;
        assertThatThrownBy(() -> repository.updateDetails(order(null, List.of(), List.of())))
            .isInstanceOf(IllegalStateException.class).hasMessageContaining(ORDER_ID);
    }

    @Test
    void updatingTheStatusReportsWhetherARowChanged() {
        StoredOrder delivered = order(null, List.of(), List.of()).withStatus(CustomerOrderStatus.DELIVERED);
        assertThat(repository.updateStatus(delivered)).isTrue();
        assertThat(sentTo("UPDATE orders SET status").get(0).params()[0]).isEqualTo("DELIVERED");

        updateCount = 0;
        assertThat(repository.updateStatus(delivered)).isFalse();
    }
}
