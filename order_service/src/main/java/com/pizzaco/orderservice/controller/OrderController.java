package com.pizzaco.orderservice.controller;

import com.pizzaco.orderservice.model.OrderDtos.AuthenticatedCustomerContext;
import com.pizzaco.orderservice.model.OrderDtos.CancelOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.CancelOrderResponse;
import com.pizzaco.orderservice.model.OrderDtos.CreateOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.ModifyOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.OrderReceiptResponse;
import com.pizzaco.orderservice.model.OrderDtos.OrderStatusResponse;
import com.pizzaco.orderservice.service.CustomerOrderOperations;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "2. Customer Orders", description = "Place, track, modify, and cancel Pizza Co. customer orders")
public class OrderController {

    private final CustomerOrderOperations customerOrderOperations;

    public OrderController(CustomerOrderOperations customerOrderOperations) {
        this.customerOrderOperations = customerOrderOperations;
    }

    @PostMapping("/order")
    @Operation(
        summary = "Place a new pizza order",
        description = "Validates and persists the customer's pizza order, enforces idempotency via Idempotency-Key, and publishes ORDER_PLACED to orders.placed."
    )
    public ResponseEntity<OrderReceiptResponse> placeOrder(
        @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
        @RequestHeader(value = "X-User-Id", defaultValue = "customer1") String userId,
        @RequestHeader(value = "X-User-Name", defaultValue = "Alice Mercer") String userName,
        @RequestHeader(value = "X-User-Email", defaultValue = "alice.mercer@example.com") String userEmail,
        @RequestHeader(value = "X-User-Phone", defaultValue = "+14035550101") String userPhone,
        @RequestHeader(value = "X-User-Address", defaultValue = "101 Maple Ave NW, Calgary, AB") String userAddress,
        @RequestHeader(value = "X-Alt-Contact-Name", required = false) String altContactName,
        @RequestHeader(value = "X-Alt-Contact-Phone", required = false) String altContactPhone,
        @RequestHeader(value = "X-Alt-Contact-Relationship", required = false) String altContactRelationship,
        @RequestBody CreateOrderRequest request
    ) {
        AuthenticatedCustomerContext customer = new AuthenticatedCustomerContext(
            userId, userName, userEmail, userPhone, userAddress,
            altContactName, altContactPhone, altContactRelationship
        );
        OrderReceiptResponse response = customerOrderOperations.placeOrder(customer, idempotencyKey, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/order-status")
    @Operation(
        summary = "Get status of a specific pizza order",
        description = "Returns the current pizza preparation/delivery status for an order owned by the signed-in customer."
    )
    public OrderStatusResponse getOrderStatus(
        @RequestHeader(value = "X-User-Id", defaultValue = "customer1") String userId,
        @RequestParam("orderId") String orderId
    ) {
        return customerOrderOperations.getOrderStatus(userId, orderId);
    }

    @GetMapping("/orders")
    @Operation(
        summary = "List order history for the signed-in customer",
        description = "Returns all orders belonging to the authenticated customer sorted newest first."
    )
    public List<OrderStatusResponse> getOrders(
        @RequestHeader(value = "X-User-Id", defaultValue = "customer1") String userId
    ) {
        return customerOrderOperations.getOrdersForUser(userId);
    }

    @PostMapping("/order/{orderId}/modify")
    @Operation(
        summary = "Modify an active order",
        description = "Appends add-ons or updates delivery instructions on an active order and publishes ORDER_MODIFIED."
    )
    public OrderStatusResponse modifyOrder(
        @PathVariable("orderId") String orderId,
        @RequestHeader(value = "X-User-Id", defaultValue = "customer1") String userId,
        @RequestHeader(value = "X-User-Name", defaultValue = "Alice Mercer") String userName,
        @RequestHeader(value = "X-User-Email", defaultValue = "alice.mercer@example.com") String userEmail,
        @RequestHeader(value = "X-User-Phone", defaultValue = "+14035550101") String userPhone,
        @RequestHeader(value = "X-User-Address", defaultValue = "101 Maple Ave NW, Calgary, AB") String userAddress,
        @RequestHeader(value = "X-Alt-Contact-Name", required = false) String altContactName,
        @RequestHeader(value = "X-Alt-Contact-Phone", required = false) String altContactPhone,
        @RequestHeader(value = "X-Alt-Contact-Relationship", required = false) String altContactRelationship,
        @RequestBody ModifyOrderRequest request
    ) {
        AuthenticatedCustomerContext customer = new AuthenticatedCustomerContext(
            userId, userName, userEmail, userPhone, userAddress,
            altContactName, altContactPhone, altContactRelationship
        );
        return customerOrderOperations.modifyOrder(customer, orderId, request);
    }

    @PostMapping("/order/{orderId}/cancel")
    @Operation(
        summary = "Cancel an active order",
        description = "Accepts a promo/loyalty code, returns 200 Order Cancelled Successfully, and publishes ORDER_CANCEL_REQUESTED."
    )
    public CancelOrderResponse cancelOrder(
        @PathVariable("orderId") String orderId,
        @RequestHeader(value = "X-User-Id", defaultValue = "customer1") String userId,
        @RequestHeader(value = "X-User-Name", defaultValue = "Alice Mercer") String userName,
        @RequestHeader(value = "X-User-Email", defaultValue = "alice.mercer@example.com") String userEmail,
        @RequestHeader(value = "X-User-Phone", defaultValue = "+14035550101") String userPhone,
        @RequestHeader(value = "X-User-Address", defaultValue = "101 Maple Ave NW, Calgary, AB") String userAddress,
        @RequestHeader(value = "X-Alt-Contact-Name", required = false) String altContactName,
        @RequestHeader(value = "X-Alt-Contact-Phone", required = false) String altContactPhone,
        @RequestHeader(value = "X-Alt-Contact-Relationship", required = false) String altContactRelationship,
        @RequestBody(required = false) CancelOrderRequest request
    ) {
        AuthenticatedCustomerContext customer = new AuthenticatedCustomerContext(
            userId, userName, userEmail, userPhone, userAddress,
            altContactName, altContactPhone, altContactRelationship
        );
        return customerOrderOperations.cancelOrder(customer, orderId, request);
    }
}
