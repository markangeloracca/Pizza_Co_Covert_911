package com.pizzaco.orderservice.service;

import com.pizzaco.orderservice.model.OrderDtos.AuthenticatedCustomerContext;
import com.pizzaco.orderservice.model.OrderDtos.CancelOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.CancelOrderResponse;
import com.pizzaco.orderservice.model.OrderDtos.CreateOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.ModifyOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.OrderReceiptResponse;
import com.pizzaco.orderservice.model.OrderDtos.OrderStatusResponse;
import java.util.List;

public interface CustomerOrderOperations {

    OrderReceiptResponse placeOrder(
        AuthenticatedCustomerContext customer,
        String idempotencyKey,
        CreateOrderRequest request
    );

    OrderStatusResponse getOrderStatus(String userId, String orderId);

    List<OrderStatusResponse> getOrdersForUser(String userId);

    OrderStatusResponse modifyOrder(
        AuthenticatedCustomerContext customer,
        String orderId,
        ModifyOrderRequest modifyRequest
    );

    CancelOrderResponse cancelOrder(
        AuthenticatedCustomerContext customer,
        String orderId,
        CancelOrderRequest cancelRequest
    );
}
