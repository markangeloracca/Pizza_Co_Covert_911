package com.pizzaco.orderservice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.pizzaco.orderservice.messaging.OrderKafkaProducer;
import com.pizzaco.orderservice.model.MenuCatalogResponse;
import com.pizzaco.orderservice.model.OrderDtos.AuthenticatedCustomerContext;
import com.pizzaco.orderservice.model.OrderDtos.CancelOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.CancelOrderResponse;
import com.pizzaco.orderservice.model.OrderDtos.CreateOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.LocationRequest;
import com.pizzaco.orderservice.model.OrderDtos.ModifyOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.OrderItemRequest;
import com.pizzaco.orderservice.model.OrderDtos.OrderReceiptResponse;
import com.pizzaco.orderservice.model.OrderDtos.OrderStatusResponse;
import com.pizzaco.orderservice.model.OrderPlacedEvent;
import com.pizzaco.orderservice.model.DispatchEvents.DispatchAssignedEvent;
import com.pizzaco.orderservice.model.DispatchEvents.DispatchStatusChangedEvent;
import com.pizzaco.orderservice.service.OrderService.IdempotencyConflictException;
import java.util.List;
import java.util.NoSuchElementException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class OrderServiceTest {

    private OrderKafkaProducer kafkaProducer;
    private OrderService orderService;
    private CovertOrderTracker covertOrderTracker;
    private MenuService menuService;

    @BeforeEach
    void setUp() {
        kafkaProducer = mock(OrderKafkaProducer.class);
        orderService = new OrderService(kafkaProducer);
        covertOrderTracker = new CovertOrderTracker(orderService);
        menuService = new MenuService();
    }

    @Test
    void menuCatalogContainsAllCodesDefinedInPizzaCoMenuMd() {
        MenuCatalogResponse catalog = menuService.getMenuCatalog();

        assertThat(catalog.pizzas()).extracting(MenuCatalogResponse.PizzaMenuItem::productId)
            .containsExactly("CHEESE_CLASSIC", "PEPPERONI_FEAST", "SUPREME_SPECIAL", "VEGGIE_DELIGHT");
        assertThat(catalog.sizes()).extracting(MenuCatalogResponse.MenuOption::code)
            .containsExactly("PERSONAL", "MEDIUM", "LARGE");
        assertThat(catalog.crusts()).extracting(MenuCatalogResponse.MenuOption::code)
            .containsExactly("THIN", "REGULAR", "STUFFED");
        assertThat(catalog.addOns()).extracting(MenuCatalogResponse.MenuOption::code)
            .containsExactly("DIP_CREAMY_GARLIC", "DIP_RANCH", "BEV_SPRITE_2L", "BEV_COKE_2L", "EXTRA_NAPKINS");
        assertThat(catalog.itemAddOns()).extracting(MenuCatalogResponse.MenuOption::code)
            .containsExactly("VEGGIES");
        assertThat(catalog.itemExtras()).extracting(MenuCatalogResponse.MenuOption::code)
            .containsExactly("KETCHUP");
    }

    @Test
    void placesOrderWithIdempotencyAndPublishesOrderPlacedEvent() {
        AuthenticatedCustomerContext customer = sampleCustomer("customer1");
        CreateOrderRequest request = sampleOrderRequest("SUPREME_SPECIAL", "LARGE", "STUFFED");

        OrderReceiptResponse receipt1 = orderService.placeOrder(customer, "idem-key-1", request);
        OrderReceiptResponse receipt2 = orderService.placeOrder(customer, "idem-key-1", request);

        assertThat(receipt1.orderId()).isEqualTo(receipt2.orderId());
        assertThat(receipt1.status()).isEqualTo("ORDER_CONFIRMED");

        // Published only once due to idempotency replay
        ArgumentCaptor<OrderPlacedEvent> captor = ArgumentCaptor.forClass(OrderPlacedEvent.class);
        verify(kafkaProducer, times(1)).publishOrderEvent(captor.capture());
        assertThat(captor.getValue().eventType()).isEqualTo("ORDER_PLACED");
        assertThat(captor.getValue().items().get(0).menuItemId()).isEqualTo("SUPREME_SPECIAL");

        // Reusing same idempotency key with different cart throws IdempotencyConflictException (422)
        CreateOrderRequest differentRequest = sampleOrderRequest("CHEESE_CLASSIC", "PERSONAL", "THIN");
        assertThatThrownBy(() -> orderService.placeOrder(customer, "idem-key-1", differentRequest))
            .isInstanceOf(IdempotencyConflictException.class);
    }

    @Test
    void enforcesOwnershipAndSupportsOrderModificationAndCovertCancellation() {
        AuthenticatedCustomerContext customer1 = sampleCustomer("customer1");
        OrderReceiptResponse receipt = orderService.placeOrder(
            customer1, null, sampleOrderRequest("PEPPERONI_FEAST", "MEDIUM", "REGULAR")
        );

        // Another user querying customer1's orderId gets NoSuchElementException (404)
        assertThatThrownBy(() -> orderService.getOrderStatus("customer2", receipt.orderId()))
            .isInstanceOf(NoSuchElementException.class);

        // Modify order adds new addOns and publishes ORDER_MODIFIED
        orderService.modifyOrder(
            customer1,
            receipt.orderId(),
            new ModifyOrderRequest(List.of("EXTRA_NAPKINS"), "Back door unlocked")
        );

        // Cancel order with duress PIN 9999 returns neutral success response and publishes ORDER_CANCEL_REQUESTED
        CancelOrderResponse cancelResponse = orderService.cancelOrder(
            customer1,
            receipt.orderId(),
            new CancelOrderRequest("9999")
        );
        assertThat(cancelResponse.message()).isEqualTo("Order Cancelled Successfully");

        ArgumentCaptor<OrderPlacedEvent> captor = ArgumentCaptor.forClass(OrderPlacedEvent.class);
        verify(kafkaProducer, times(3)).publishOrderEvent(captor.capture());
        List<OrderPlacedEvent> events = captor.getAllValues();
        assertThat(events.get(1).eventType()).isEqualTo("ORDER_MODIFIED");
        assertThat(events.get(1).addOns()).contains("DIP_CREAMY_GARLIC", "EXTRA_NAPKINS");
        assertThat(events.get(2).eventType()).isEqualTo("ORDER_CANCEL_REQUESTED");
        assertThat(events.get(2).cancelCode()).isEqualTo("9999");
    }

    @Test
    void advancesCustomerCovertPizzaStatusAsResponderProgressesThroughDispatch() {
        AuthenticatedCustomerContext customer = sampleCustomer("customer1");
        OrderReceiptResponse receipt = orderService.placeOrder(
            customer, null, sampleOrderRequest("VEGGIE_DELIGHT", "LARGE", "STUFFED")
        );

        String orderId = receipt.orderId();

        // 1. Command center assigns responder -> customer sees PREPARING_IN_KITCHEN
        covertOrderTracker.onDispatchAssigned(new DispatchAssignedEvent("evt-assign-1", "inc-001", orderId, "responder1"));
        OrderStatusResponse afterAssign = orderService.getOrderStatus("customer1", orderId);
        assertThat(afterAssign.status()).isEqualTo("PREPARING_IN_KITCHEN");

        // 2. Responder accepts -> customer sees IN_THE_OVEN
        covertOrderTracker.onDispatchStatusChanged(statusChanged("evt-2", orderId, "responder1", "ACCEPTED"));
        assertThat(orderService.getOrderStatus("customer1", orderId).status()).isEqualTo("IN_THE_OVEN");

        // 3. Responder en route -> customer sees OUT_FOR_DELIVERY
        covertOrderTracker.onDispatchStatusChanged(statusChanged("evt-3", orderId, "responder1", "EN_ROUTE"));
        assertThat(orderService.getOrderStatus("customer1", orderId).status()).isEqualTo("OUT_FOR_DELIVERY");

        // 4. Responder resolves -> customer sees DELIVERED
        covertOrderTracker.onDispatchStatusChanged(statusChanged("evt-4", orderId, "responder1", "RESOLVED"));
        assertThat(orderService.getOrderStatus("customer1", orderId).status()).isEqualTo("DELIVERED");
    }

    @Test
    void covertPizzaStatusOnlyGoesBackToTheKitchenWhenANewResponderTakesTheOrder() {
        AuthenticatedCustomerContext customer = sampleCustomer("customer1");
        String orderId = orderService.placeOrder(
            customer, null, sampleOrderRequest("CHEESE_CLASSIC", "MEDIUM", "THIN")
        ).orderId();

        covertOrderTracker.onDispatchAssigned(new DispatchAssignedEvent("evt-1", "inc-002", orderId, "responder1"));
        covertOrderTracker.onDispatchStatusChanged(statusChanged("evt-2", orderId, "responder1", "ACCEPTED"));

        // Command center republishes the assignment with new details (caller's follow-up order): no change
        covertOrderTracker.onDispatchAssigned(new DispatchAssignedEvent("evt-3", "inc-002", orderId, "responder1"));
        assertThat(orderService.getOrderStatus("customer1", orderId).status()).isEqualTo("IN_THE_OVEN");

        // Responder declines (no tracker change), then the next responder is dispatched -> back in the kitchen
        covertOrderTracker.onDispatchStatusChanged(statusChanged("evt-4", orderId, "responder1", "DECLINED"));
        assertThat(orderService.getOrderStatus("customer1", orderId).status()).isEqualTo("IN_THE_OVEN");
        covertOrderTracker.onDispatchAssigned(new DispatchAssignedEvent("evt-5", "inc-002", orderId, "responder2"));
        assertThat(orderService.getOrderStatus("customer1", orderId).status()).isEqualTo("PREPARING_IN_KITCHEN");

        // Even the same responder taking it again after declining counts as a new dispatch
        covertOrderTracker.onDispatchStatusChanged(statusChanged("evt-6", orderId, "responder2", "ACCEPTED"));
        covertOrderTracker.onDispatchStatusChanged(statusChanged("evt-7", orderId, "responder2", "DECLINED"));
        covertOrderTracker.onDispatchAssigned(new DispatchAssignedEvent("evt-8", "inc-002", orderId, "responder2"));
        assertThat(orderService.getOrderStatus("customer1", orderId).status()).isEqualTo("PREPARING_IN_KITCHEN");
    }

    private DispatchStatusChangedEvent statusChanged(String eventId, String orderId, String responderId, String status) {
        return new DispatchStatusChangedEvent(eventId, "inc-001", orderId, responderId, status);
    }

    private AuthenticatedCustomerContext sampleCustomer(String userId) {
        return new AuthenticatedCustomerContext(
            userId,
            "Alice Mercer",
            "alice.mercer@example.com",
            "+14035550101",
            "101 Maple Ave NW, Calgary, AB",
            "Evelyn Mercer",
            "+14035550191",
            "Sister"
        );
    }

    private CreateOrderRequest sampleOrderRequest(String productId, String size, String crust) {
        return new CreateOrderRequest(
            "DELIVERY",
            new LocationRequest(51.05342, -114.08419, 4.5, "101 Maple Ave NW", "Apt 304", "Buzz 304"),
            List.of(new OrderItemRequest(productId, null, size, crust, 1, List.of("VEGGIES"), List.of("KETCHUP"))),
            List.of("DIP_CREAMY_GARLIC"),
            "Leave at door, please do not knock loudly."
        );
    }
}
