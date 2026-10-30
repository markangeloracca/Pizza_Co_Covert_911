package com.pizzaco.orderservice.repository;
import com.pizzaco.orderservice.model.CustomerOrderStatus;
import com.pizzaco.orderservice.model.OrderDtos.LocationRequest;
import com.pizzaco.orderservice.model.OrderDtos.OrderItemRequest;
import com.pizzaco.orderservice.model.OrderDtos.StoredOrder;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
@Repository
public class OrderRepository {
    private static final int GCM_IV_BYTES = 12;
    private static final int GCM_TAG_BITS = 128;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private final JdbcTemplate jdbc;
    private final byte[] accessCodeKey;
    public OrderRepository(JdbcTemplate jdbc, @Value("${ORDER_ACCESS_CODE_KEY:}") String keyBase64) {
        this.jdbc = jdbc;
        if (keyBase64 == null || keyBase64.isBlank()) {
            this.accessCodeKey = null;
        } else {
            byte[] decoded = Base64.getDecoder().decode(keyBase64);
            if (decoded.length != 32) {
                throw new IllegalArgumentException("ORDER_ACCESS_CODE_KEY must be a base64-encoded 32-byte AES key");
            }
            this.accessCodeKey = decoded.clone();
        }
    }
    @Transactional
    public void insert(StoredOrder order) {
        UUID orderId = UUID.fromString(order.orderId());
        jdbc.update("""
            INSERT INTO orders (order_id, customer_id, order_type, instructions, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """, orderId, order.userId(), order.orderType(), order.instructions(),
            order.status().name(), Timestamp.from(order.createdAt()), Timestamp.from(order.updatedAt()));
        if (order.location() != null) {
            LocationRequest location = order.location();
            jdbc.update("""
                INSERT INTO order_locations
                (order_id, latitude, longitude, accuracy_meters, address, unit,
                 access_code_ciphertext, captured_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """, orderId, location.latitude(), location.longitude(), location.accuracy(),
                location.address(), location.unit(), encryptCode(location.accessCode()),
                Timestamp.from(order.createdAt()));
        }
        for (int position = 0; position < order.items().size(); position++) {
            OrderItemRequest item = order.items().get(position);
            Long itemId = jdbc.queryForObject("""
                INSERT INTO order_items
                (order_id, item_position, menu_item_id, size_code, crust_code, quantity)
                VALUES (?, ?, ?, ?, ?, ?) RETURNING item_id
                """, Long.class, orderId, position, item.resolvedMenuItemId(), item.size(),
                item.crust(), item.resolvedQuantity());
            if (itemId == null) {
                throw new IllegalStateException("PostgreSQL did not return a generated item_id");
            }
            insertItemOptions(itemId, "ADD_ON", item.addOns());
            insertItemOptions(itemId, "EXTRA", item.extras());
        }
        insertOrderAddons(orderId, order.addOns());
    }
    private void insertItemOptions(long itemId, String type, List<String> values) {
        if (values == null) return;
        for (int position = 0; position < values.size(); position++) {
            jdbc.update("""
                INSERT INTO order_item_options (item_id, option_type, option_position, option_code)
                VALUES (?, ?, ?, ?)
                """, itemId, type, position, values.get(position));
        }
    }
    private void insertOrderAddons(UUID orderId, List<String> addOns) {
        if (addOns == null) return;
        for (int position = 0; position < addOns.size(); position++) {
            jdbc.update("""
                INSERT INTO order_addons (order_id, addon_position, addon_code)
                VALUES (?, ?, ?)
                """, orderId, position, addOns.get(position));
        }
    }
    @Transactional(readOnly = true)
    public Optional<StoredOrder> findById(String id) {
        UUID uuid = UUID.fromString(id);
        List<OrderHeader> headers = jdbc.query("""
            SELECT order_id, customer_id, order_type, instructions, status, created_at, updated_at
              FROM orders WHERE order_id = ?
            """, (rs, row) -> new OrderHeader(
                rs.getString("order_id"), rs.getString("customer_id"),
                rs.getString("order_type"), rs.getString("instructions"),
                CustomerOrderStatus.valueOf(rs.getString("status")),
                rs.getTimestamp("created_at").toInstant(),
                rs.getTimestamp("updated_at").toInstant()), uuid);
        if (headers.isEmpty()) return Optional.empty();
        OrderHeader h = headers.get(0);
        List<LocationRequest> locations = jdbc.query("""
            SELECT latitude, longitude, accuracy_meters, address, unit, access_code_ciphertext
              FROM order_locations WHERE order_id = ?
            """, (rs, row) -> new LocationRequest(
                nullableDouble(rs, "latitude"), nullableDouble(rs, "longitude"),
                nullableDouble(rs, "accuracy_meters"), rs.getString("address"),
                rs.getString("unit"), decryptCode(rs.getBytes("access_code_ciphertext"))), uuid);
        LocationRequest location = locations.isEmpty() ? null : locations.get(0);
        List<OrderItemRequest> items = new ArrayList<>();
        List<ItemRow> itemRows = jdbc.query("""
            SELECT item_id, menu_item_id, size_code, crust_code, quantity
              FROM order_items WHERE order_id = ? ORDER BY item_position
            """, (rs, row) -> new ItemRow(
                rs.getLong("item_id"), rs.getString("menu_item_id"),
                rs.getString("size_code"), rs.getString("crust_code"),
                rs.getInt("quantity")), uuid);
        for (ItemRow row : itemRows) {
            List<String> addOns = optionCodes(row.id(), "ADD_ON");
            List<String> extras = optionCodes(row.id(), "EXTRA");
            items.add(new OrderItemRequest(null, row.menuItemId(), row.size(), row.crust(),
                row.quantity(), addOns, extras));
        }
        List<String> orderAddons = jdbc.queryForList("""
            SELECT addon_code FROM order_addons WHERE order_id = ? ORDER BY addon_position
            """, String.class, uuid);
        return Optional.of(new StoredOrder(h.id(), h.customerId(), h.orderType(), location,
            List.copyOf(items), List.copyOf(orderAddons), h.instructions(), h.status(),
            h.createdAt(), h.updatedAt()));
    }
    private static Double nullableDouble(ResultSet rs, String name) throws SQLException {
        return (Double) rs.getObject(name);
    }
    private List<String> optionCodes(long itemId, String type) {
        return jdbc.queryForList("""
            SELECT option_code FROM order_item_options
             WHERE item_id = ? AND option_type = ? ORDER BY option_position
            """, String.class, itemId, type);
    }
    @Transactional(readOnly = true)
    public List<StoredOrder> findByCustomerId(String customerId) {
        List<String> ids = jdbc.query("""
            SELECT order_id FROM orders WHERE customer_id = ? ORDER BY created_at DESC
            """, (rs, row) -> rs.getString("order_id"), customerId);
        List<StoredOrder> orders = new ArrayList<>();
        for (String id : ids) {
            findById(id).ifPresent(orders::add);
        }
        return orders;
    }
    @Transactional
    public void updateDetails(StoredOrder updated) {
        UUID uuid = UUID.fromString(updated.orderId());
        int rows = jdbc.update("""
            UPDATE orders SET instructions = ?, updated_at = ? WHERE order_id = ?
            """, updated.instructions(), Timestamp.from(updated.updatedAt()), uuid);
        if (rows != 1) throw new IllegalStateException("Cannot update missing order " + updated.orderId());
        jdbc.update("DELETE FROM order_addons WHERE order_id = ?", uuid);
        insertOrderAddons(uuid, updated.addOns());
    }
    @Transactional
    public boolean updateStatus(StoredOrder updated) {
        return jdbc.update("""
            UPDATE orders SET status = ?, updated_at = ? WHERE order_id = ?
            """, updated.status().name(), Timestamp.from(updated.updatedAt()),
            UUID.fromString(updated.orderId())) == 1;
    }
    private byte[] encryptCode(String code) {
        if (code == null) return null;
        SecretKeySpec key = requiredKey();
        byte[] iv = new byte[GCM_IV_BYTES];
        SECURE_RANDOM.nextBytes(iv);
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
            byte[] ciphertext = cipher.doFinal(code.getBytes(StandardCharsets.UTF_8));
            return ByteBuffer.allocate(iv.length + ciphertext.length)
                .put(iv).put(ciphertext).array();
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Failed to encrypt order location access code", ex);
        }
    }
    private String decryptCode(byte[] data) {
        if (data == null) return null;
        if (data.length <= GCM_IV_BYTES) throw new IllegalStateException("Invalid encrypted access code");
        SecretKeySpec key = requiredKey();
        byte[] iv = new byte[GCM_IV_BYTES];
        byte[] ciphertext = new byte[data.length - GCM_IV_BYTES];
        System.arraycopy(data, 0, iv, 0, iv.length);
        System.arraycopy(data, iv.length, ciphertext, 0, ciphertext.length);
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(GCM_TAG_BITS, iv));
            return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Failed to decrypt order location access code", ex);
        }
    }
    private SecretKeySpec requiredKey() {
        if (accessCodeKey == null) {
            throw new IllegalStateException("ORDER_ACCESS_CODE_KEY is required for orders with location access codes");
        }
        return new SecretKeySpec(accessCodeKey, "AES");
    }
    private record OrderHeader(String id, String customerId, String orderType, String instructions,
        CustomerOrderStatus status, java.time.Instant createdAt, java.time.Instant updatedAt) {}
    private record ItemRow(long id, String menuItemId, String size, String crust, int quantity) {}
}