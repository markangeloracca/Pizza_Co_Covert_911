package com.pizzaco.orderservice.model;

import java.time.Instant;
import java.util.List;

public final class OrderDtos {

    private OrderDtos() {}

    public record CreateOrderRequest(
        String orderType,
        LocationRequest location,
        List<OrderItemRequest> items,
        List<String> addOns,
        String instructions
    ) {}

    public record LocationRequest(
        Double latitude,
        Double longitude,
        Double accuracy,
        String address,
        String unit,
        String accessCode
    ) {}

    public record OrderItemRequest(
        String productId,
        String menuItemId,
        String size,
        String crust,
        Integer quantity,
        List<String> addOns,
        List<String> extras
    ) {
        public String resolvedMenuItemId() {
            if (productId != null && !productId.isBlank()) {
                return productId.trim();
            }
            return menuItemId != null ? menuItemId.trim() : null;
        }

        public int resolvedQuantity() {
            return (quantity != null && quantity > 0) ? quantity : 1;
        }
    }

    public record ModifyOrderRequest(
        List<String> addOns,
        String instructions
    ) {}

    public record CancelOrderRequest(
        String promoOrLoyaltyCode
    ) {}

    public record OrderReceiptResponse(
        String orderId,
        String status,
        int estimatedDeliveryMinutes,
        String receiptSummary,
        Instant createdAt
    ) {}

    public record OrderStatusResponse(
        String orderId,
        String status,
        String displayMessage,
        int driverEtaMinutes,
        Instant updatedAt
    ) {}

    public record CancelOrderResponse(
        String orderId,
        String status,
        String message
    ) {}

    public record AuthenticatedCustomerContext(
        String userId,
        String name,
        String email,
        String phone,
        String homeAddress,
        String altContactName,
        String altContactPhone,
        String altContactRelationship
    ) {}

    public record StoredOrder(
        String orderId,
        String userId,
        String orderType,
        LocationRequest location,
        List<OrderItemRequest> items,
        List<String> addOns,
        String instructions,
        CustomerOrderStatus status,
        Instant createdAt,
        Instant updatedAt
    ) {
        public StoredOrder withStatus(CustomerOrderStatus newStatus) {
            return new StoredOrder(
                orderId, userId, orderType, location, items, addOns, instructions,
                newStatus, createdAt, Instant.now()
            );
        }

        public StoredOrder withModifiedDetails(List<String> mergedAddOns, String newInstructions) {
            return new StoredOrder(
                orderId, userId, orderType, location, items, mergedAddOns, newInstructions,
                status, createdAt, Instant.now()
            );
        }
    }
}
