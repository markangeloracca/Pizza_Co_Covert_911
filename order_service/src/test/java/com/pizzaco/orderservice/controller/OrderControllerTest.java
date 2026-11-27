package com.pizzaco.orderservice.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pizzaco.orderservice.model.MenuCatalogResponse;
import com.pizzaco.orderservice.model.OrderDtos.AuthenticatedCustomerContext;
import com.pizzaco.orderservice.model.OrderDtos.CancelOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.CancelOrderResponse;
import com.pizzaco.orderservice.model.OrderDtos.CreateOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.ModifyOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.OrderReceiptResponse;
import com.pizzaco.orderservice.model.OrderDtos.OrderStatusResponse;
import com.pizzaco.orderservice.service.CustomerOrderOperations;
import com.pizzaco.orderservice.service.MenuCatalogOperations;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

class OrderControllerTest {

    private final CustomerOrderOperations orders = mock(CustomerOrderOperations.class);
    private final OrderController controller = new OrderController(orders);
    private final AuthenticatedCustomerContext customer = new AuthenticatedCustomerContext(
        "customer1", "Test", "t@example.test", "555", "1 Home", "Alt", "556", "Friend");
    private final OrderStatusResponse status = new OrderStatusResponse("o1", "IN_THE_OVEN", "msg", 18, Instant.now());

    @Test
    void placingAnOrderReturns201WithTheReceiptAndPassesTheCustomerHeaders() {
        CreateOrderRequest request = new CreateOrderRequest("DELIVERY", null, List.of(), null, null);
        OrderReceiptResponse receipt = new OrderReceiptResponse("o1", "ORDER_CONFIRMED", 35, "1x", Instant.now());
        when(orders.placeOrder(customer, "key", request)).thenReturn(receipt);

        ResponseEntity<OrderReceiptResponse> response = controller.placeOrder("key", "customer1", "Test",
            "t@example.test", "555", "1 Home", "Alt", "556", "Friend", request);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(response.getBody()).isSameAs(receipt);
    }

    @Test
    void statusAndHistoryAreForTheSignedInCustomer() {
        when(orders.getOrderStatus("customer1", "o1")).thenReturn(status);
        when(orders.getOrdersForUser("customer1")).thenReturn(List.of(status));

        assertThat(controller.getOrderStatus("customer1", "o1")).isSameAs(status);
        assertThat(controller.getOrders("customer1")).containsExactly(status);
    }

    @Test
    void modifyAndCancelPassTheCustomerAndOrder() {
        ModifyOrderRequest modify = new ModifyOrderRequest(List.of("DIP_RANCH"), "note");
        CancelOrderRequest cancel = new CancelOrderRequest("2486");
        CancelOrderResponse cancelled = new CancelOrderResponse("o1", "ORDER_CANCELLED", "Order Cancelled Successfully");
        when(orders.modifyOrder(customer, "o1", modify)).thenReturn(status);
        when(orders.cancelOrder(customer, "o1", cancel)).thenReturn(cancelled);

        assertThat(controller.modifyOrder("o1", "customer1", "Test", "t@example.test", "555", "1 Home", "Alt", "556",
            "Friend", modify)).isSameAs(status);
        assertThat(controller.cancelOrder("o1", "customer1", "Test", "t@example.test", "555", "1 Home", "Alt", "556",
            "Friend", cancel)).isSameAs(cancelled);
        verify(orders).cancelOrder(eq(customer), eq("o1"), eq(cancel));
    }

    @Test
    void theMenuComesFromTheCatalog() {
        MenuCatalogOperations catalog = mock(MenuCatalogOperations.class);
        MenuCatalogResponse menu = mock(MenuCatalogResponse.class);
        when(catalog.getMenuCatalog()).thenReturn(menu);

        assertThat(new MenuController(catalog).getMenu()).isSameAs(menu);
    }
}
