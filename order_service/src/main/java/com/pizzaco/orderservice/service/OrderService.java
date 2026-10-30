package com.pizzaco.orderservice.service;
import com.pizzaco.orderservice.messaging.OrderEventPublisher;
import com.pizzaco.orderservice.model.CustomerOrderStatus;
import com.pizzaco.orderservice.model.OrderDtos.AuthenticatedCustomerContext;
import com.pizzaco.orderservice.model.OrderDtos.CancelOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.CancelOrderResponse;
import com.pizzaco.orderservice.model.OrderDtos.CreateOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.LocationRequest;
import com.pizzaco.orderservice.model.OrderDtos.ModifyOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.OrderItemRequest;
import com.pizzaco.orderservice.model.OrderDtos.OrderReceiptResponse;
import com.pizzaco.orderservice.model.OrderDtos.OrderStatusResponse;
import com.pizzaco.orderservice.model.OrderDtos.StoredOrder;
import com.pizzaco.orderservice.model.OrderPlacedEvent;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Service;
import com.pizzaco.orderservice.repository.OrderRepository;
@Service
public class OrderService implements CustomerOrderOperations, CovertOrderStatusUpdater {
    private final OrderEventPublisher orderEventPublisher;
    private final OrderRepository orderRepository;
    private final Map<String, StoredOrder> ordersById = new ConcurrentHashMap<>();
    private final Map<String, IdempotencyRecord> idempotencyStore = new ConcurrentHashMap<>();
    private record IdempotencyRecord(String payloadHash, OrderReceiptResponse response) {}
    public OrderService(
    OrderEventPublisher orderEventPublisher,
    OrderRepository orderRepository
    ) {
    this.orderEventPublisher = orderEventPublisher;
    this.orderRepository = orderRepository;
    }
    @Override
    public OrderReceiptResponse placeOrder(
        AuthenticatedCustomerContext customer,
        String idempotencyKey,
        CreateOrderRequest request
    ) {
        if (request == null || request.items() == null || request.items().isEmpty()) {
            throw new IllegalArgumentException("Please select at least one pizza item to place your order.");
        }
        String scopedIdempotencyKey = null;
        String payloadHash = null;
        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            scopedIdempotencyKey = customer.userId() + ":" + idempotencyKey.trim();
            payloadHash = hashRequest(request);
            IdempotencyRecord existing = idempotencyStore.get(scopedIdempotencyKey);
            if (existing != null) {
                if (!existing.payloadHash().equals(payloadHash)) {
                    throw new IdempotencyConflictException(
                        "We couldn't process this duplicate order request because the cart items changed."
                    );
                }
                return existing.response();
            }
        }
        String orderId = UUID.randomUUID().toString();
        Instant now = Instant.now();
        String orderType = (request.orderType() != null && !request.orderType().isBlank())
            ? request.orderType().trim().toUpperCase()
            : "DELIVERY";
        StoredOrder storedOrder = new StoredOrder(
            orderId,
            customer.userId(),
            orderType,
            request.location(),
            List.copyOf(request.items()),
            request.addOns() != null ? List.copyOf(request.addOns()) : List.of(),
            request.instructions(),
            CustomerOrderStatus.ORDER_CONFIRMED,
            now,
            now
        );
        orderRepository.insert(storedOrder);
        ordersById.put(orderId, storedOrder);
        OrderPlacedEvent event = buildOrderPlacedEvent(
            "ORDER_PLACED",
            storedOrder,
            customer,
            null
        );
        orderEventPublisher.publishOrderEvent(event);
        OrderReceiptResponse receipt = new OrderReceiptResponse(
            orderId,
            CustomerOrderStatus.ORDER_CONFIRMED.name(),
            CustomerOrderStatus.ORDER_CONFIRMED.defaultEtaMinutes(),
            buildReceiptSummary(storedOrder),
            now
        );
        if (scopedIdempotencyKey != null) {
            idempotencyStore.put(scopedIdempotencyKey, new IdempotencyRecord(payloadHash, receipt));
        }
        return receipt;
    }
    @Override
    public OrderStatusResponse getOrderStatus(String userId, String orderId) {
        StoredOrder order = requireOwnedOrder(userId, orderId);
        return toStatusResponse(order);
    }
    @Override
    public List<OrderStatusResponse> getOrdersForUser(String userId) {
        return orderRepository.findByCustomerId(userId).stream()
            .map(this::toStatusResponse)
            .toList();
    }
    @Override
    public OrderStatusResponse modifyOrder(
        AuthenticatedCustomerContext customer,
        String orderId,
        ModifyOrderRequest modifyRequest
    ) {
        StoredOrder existing = requireOwnedOrder(customer.userId(), orderId);
        Set<String> mergedAddOns = new LinkedHashSet<>(existing.addOns());
        if (modifyRequest != null && modifyRequest.addOns() != null) {
            mergedAddOns.addAll(modifyRequest.addOns());
        }
        String updatedInstructions = (modifyRequest != null && modifyRequest.instructions() != null)
            ? modifyRequest.instructions()
            : existing.instructions();
        StoredOrder updated = existing.withModifiedDetails(List.copyOf(mergedAddOns), updatedInstructions);
        orderRepository.updateDetails(updated);
        ordersById.put(orderId, updated);
        OrderPlacedEvent modifiedEvent = buildOrderPlacedEvent(
            "ORDER_MODIFIED",
            updated,
            customer,
            null
        );
        orderEventPublisher.publishOrderEvent(modifiedEvent);
        return toStatusResponse(updated);
    }
    @Override
    public CancelOrderResponse cancelOrder(
        AuthenticatedCustomerContext customer,
        String orderId,
        CancelOrderRequest cancelRequest
    ) {
        StoredOrder existing = requireOwnedOrder(customer.userId(), orderId);
        String cancelCode = cancelRequest != null ? cancelRequest.promoOrLoyaltyCode() : null;
        OrderPlacedEvent cancelEvent = buildOrderPlacedEvent(
            "ORDER_CANCEL_REQUESTED",
            existing,
            customer,
            cancelCode
        );
        orderEventPublisher.publishOrderEvent(cancelEvent);
        return new CancelOrderResponse(
            orderId,
            CustomerOrderStatus.ORDER_CANCELLED.name(),
            CustomerOrderStatus.ORDER_CANCELLED.displayMessage()
        );
    }
    @Override
    public void updateCovertOrderStatus(String orderId, CustomerOrderStatus newStatus) {
        if (orderId == null || newStatus == null) {
            return;
        }
        StoredOrder existing = ordersById.get(orderId);
        if (existing == null) {
            existing = orderRepository.findById(orderId).orElse(null);
        }
        if (existing == null) {
            return;
        }
        StoredOrder updated = existing.withStatus(newStatus);
        orderRepository.updateStatus(updated);
        ordersById.put(orderId, updated);
    }
    private StoredOrder requireOwnedOrder(String userId, String orderId) {
        StoredOrder order = ordersById.get(orderId);
        if (order == null) {
            order = orderRepository.findById(orderId).orElse(null);
        }
        if (order == null || !order.userId().equals(userId)) {
            throw new NoSuchElementException(
                "We couldn't find that pizza order in your history."
            );
        }
        return order;
    }
    private OrderStatusResponse toStatusResponse(StoredOrder order) {
        return new OrderStatusResponse(
            order.orderId(),
            order.status().name(),
            order.status().displayMessage(),
            order.status().defaultEtaMinutes(),
            order.updatedAt()
        );
    }
    private OrderPlacedEvent buildOrderPlacedEvent(
        String eventType,
        StoredOrder order,
        AuthenticatedCustomerContext customer,
        String cancelCode
    ) {
        Instant now = Instant.now();
        OrderPlacedEvent.EmergencyContactPayload emergencyContact =
            (customer.altContactName() != null || customer.altContactPhone() != null)
                ? new OrderPlacedEvent.EmergencyContactPayload(
                    customer.altContactName(),
                    customer.altContactPhone(),
                    customer.altContactRelationship()
                )
                : null;
        OrderPlacedEvent.UserPayload userPayload = new OrderPlacedEvent.UserPayload(
            customer.userId(),
            customer.name(),
            customer.email(),
            customer.phone(),
            customer.homeAddress(),
            emergencyContact
        );
        LocationRequest loc = order.location();
        OrderPlacedEvent.LocationPayload locationPayload = loc != null
            ? new OrderPlacedEvent.LocationPayload(
                loc.latitude(),
                loc.longitude(),
                loc.accuracy(),
                now,
                loc.address(),
                loc.unit(),
                loc.accessCode()
            )
            : null;
        List<OrderPlacedEvent.OrderItemPayload> itemPayloads = new ArrayList<>();
        for (OrderItemRequest item : order.items()) {
            itemPayloads.add(new OrderPlacedEvent.OrderItemPayload(
                item.resolvedMenuItemId(),
                item.resolvedQuantity(),
                item.size(),
                item.crust(),
                item.addOns() != null ? List.copyOf(item.addOns()) : List.of(),
                item.extras() != null ? List.copyOf(item.extras()) : List.of()
            ));
        }
        return new OrderPlacedEvent(
            UUID.randomUUID().toString(),
            eventType,
            now,
            order.orderId(),
            order.orderType(),
            userPayload,
            locationPayload,
            itemPayloads,
            order.addOns(),
            order.instructions(),
            cancelCode
        );
    }
    private String buildReceiptSummary(StoredOrder order) {
        OrderItemRequest primary = order.items().get(0);
        String size = primary.size() != null ? primary.size() : "LARGE";
        String item = primary.resolvedMenuItemId() != null ? primary.resolvedMenuItemId() : "CUSTOM";
        return String.format("%dx %s %s (%s)", primary.resolvedQuantity(), size, item, order.orderType());
    }
    private String hashRequest(CreateOrderRequest request) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] bytes = digest.digest(request.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(bytes);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
    public static class IdempotencyConflictException extends RuntimeException {
        public IdempotencyConflictException(String message) {
            super(message);
        }
    }
}