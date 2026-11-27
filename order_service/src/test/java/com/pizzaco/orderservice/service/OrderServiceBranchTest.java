package com.pizzaco.orderservice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pizzaco.orderservice.messaging.OrderEventPublisher;
import com.pizzaco.orderservice.model.CustomerOrderStatus;
import com.pizzaco.orderservice.model.OrderDtos.AuthenticatedCustomerContext;
import com.pizzaco.orderservice.model.OrderDtos.CancelOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.CreateOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.LocationRequest;
import com.pizzaco.orderservice.model.OrderDtos.ModifyOrderRequest;
import com.pizzaco.orderservice.model.OrderDtos.OrderItemRequest;
import com.pizzaco.orderservice.model.OrderDtos.OrderReceiptResponse;
import com.pizzaco.orderservice.model.OrderDtos.StoredOrder;
import com.pizzaco.orderservice.model.OrderPlacedEvent;
import com.pizzaco.orderservice.repository.OrderRepository;
import com.pizzaco.orderservice.service.OrderService.IdempotencyConflictException;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;

/** Validation, idempotency, database fallbacks and event building in {@link OrderService}. */
class OrderServiceBranchTest {

    private static final AuthenticatedCustomerContext PLAIN =
        new AuthenticatedCustomerContext("customer1", "Test", "t@example.test", "555", "1 Home", null, null, null);
    private static final AuthenticatedCustomerContext WITH_PHONE_CONTACT =
        new AuthenticatedCustomerContext("customer1", "Test", "t@example.test", "555", "1 Home", null, "555-0199", "Friend");

    private OrderEventPublisher publisher;
    private OrderRepository repository;
    private OrderService service;

    @BeforeEach
    void setUp() {
        publisher = mock(OrderEventPublisher.class);
        repository = mock(OrderRepository.class);
        service = new OrderService(publisher, repository);
    }

    private static OrderItemRequest pizza() {
        return new OrderItemRequest(null, "CHEESE_CLASSIC", "LARGE", "THIN", 1, null, null);
    }

    private static CreateOrderRequest request(String orderType, List<String> addOns) {
        return new CreateOrderRequest(orderType, null, List.of(pizza()), addOns, null);
    }

    private OrderPlacedEvent lastEvent() {
        ArgumentCaptor<OrderPlacedEvent> captor = ArgumentCaptor.forClass(OrderPlacedEvent.class);
        verify(publisher, org.mockito.Mockito.atLeastOnce()).publishOrderEvent(captor.capture());
        return captor.getValue();
    }

    private static StoredOrder stored(String userId) {
        return new StoredOrder("ord-db", userId, "DELIVERY", null, List.of(pizza()), List.of("DIP_RANCH"), "old",
            CustomerOrderStatus.PREPARING_IN_KITCHEN, Instant.now(), Instant.now());
    }

    @Test
    void anOrderWithoutItemsIsRefused() {
        for (CreateOrderRequest bad : Arrays.asList(null,
            new CreateOrderRequest(null, null, null, null, null),
            new CreateOrderRequest(null, null, List.of(), null, null))) {
            assertThatThrownBy(() -> service.placeOrder(PLAIN, null, bad))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("at least one pizza");
        }
        verify(publisher, never()).publishOrderEvent(any());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = " ")
    void theOrderTypeDefaultsToDelivery(String orderType) {
        OrderReceiptResponse receipt = service.placeOrder(PLAIN, null, request(orderType, null));

        assertThat(receipt.receiptSummary()).isEqualTo("1x LARGE CHEESE_CLASSIC (DELIVERY)");
        assertThat(lastEvent().orderType()).isEqualTo("DELIVERY");
        assertThat(lastEvent().addOns()).isEmpty();
    }

    @Test
    void theOrderTypeIsNormalised() {
        service.placeOrder(PLAIN, null, request(" pickup ", List.of("DIP_RANCH")));

        assertThat(lastEvent().orderType()).isEqualTo("PICKUP");
        assertThat(lastEvent().addOns()).containsExactly("DIP_RANCH");
    }

    @Test
    void theReceiptFallsBackWhenSizeAndItemAreMissing() {
        CreateOrderRequest custom = new CreateOrderRequest("DELIVERY", null,
            List.of(new OrderItemRequest(null, null, null, null, 0, null, null)), null, null);

        assertThat(service.placeOrder(PLAIN, null, custom).receiptSummary()).isEqualTo("1x LARGE CUSTOM (DELIVERY)");
    }

    @Test
    void aRepeatedIdempotencyKeyReturnsTheFirstReceiptWithoutASecondOrder() {
        OrderReceiptResponse first = service.placeOrder(PLAIN, " key-1 ", request("DELIVERY", null));
        OrderReceiptResponse again = service.placeOrder(PLAIN, "key-1", request("DELIVERY", null));

        assertThat(again).isSameAs(first);
        verify(repository, times(1)).insert(any());
        verify(publisher, times(1)).publishOrderEvent(any());
    }

    @Test
    void reusingAnIdempotencyKeyWithADifferentCartIsAConflict() {
        service.placeOrder(PLAIN, "key-1", request("DELIVERY", null));

        assertThatThrownBy(() -> service.placeOrder(PLAIN, "key-1", request("PICKUP", null)))
            .isInstanceOf(IdempotencyConflictException.class);
    }

    @Test
    void theSameKeyFromAnotherCustomerIsANewOrder() {
        AuthenticatedCustomerContext other =
            new AuthenticatedCustomerContext("customer2", null, null, null, null, null, null, null);
        OrderReceiptResponse a = service.placeOrder(PLAIN, "key-1", request("DELIVERY", null));
        OrderReceiptResponse b = service.placeOrder(other, "key-1", request("DELIVERY", null));

        assertThat(a.orderId()).isNotEqualTo(b.orderId());
    }

    @Test
    void theEventCarriesTheEmergencyContactLocationAndItemOptions() {
        CreateOrderRequest full = new CreateOrderRequest("DELIVERY",
            new LocationRequest(51.0, -114.0, 5.0, "1 Main", "4B", "1234"),
            List.of(new OrderItemRequest(null, "CHEESE_CLASSIC", "LARGE", "THIN", 1, List.of("VEGGIES"), List.of("KETCHUP"))),
            List.of(), "notes");

        service.placeOrder(WITH_PHONE_CONTACT, "", full);

        OrderPlacedEvent e = lastEvent();
        assertThat(e.user().emergencyContact().phone()).isEqualTo("555-0199");
        assertThat(e.user().emergencyContact().name()).isNull();
        assertThat(e.location().accessCode()).isEqualTo("1234");
        assertThat(e.items().get(0).addOns()).containsExactly("VEGGIES");
        assertThat(e.items().get(0).extras()).containsExactly("KETCHUP");
    }

    @Test
    void withoutAnEmergencyContactTheEventHasNone() {
        service.placeOrder(PLAIN, null, request("DELIVERY", null));

        assertThat(lastEvent().user().emergencyContact()).isNull();
        assertThat(lastEvent().location()).isNull();
    }

    @Test
    void ordersNotInMemoryAreLoadedFromTheDatabase() {
        when(repository.findById("ord-db")).thenReturn(Optional.of(stored("customer1")));

        assertThat(service.getOrderStatus("customer1", "ord-db").status()).isEqualTo("PREPARING_IN_KITCHEN");
    }

    @Test
    void someoneElsesOrderOrAMissingOneIsNotFound() {
        when(repository.findById("ord-db")).thenReturn(Optional.of(stored("customer2")));
        when(repository.findById("nope")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getOrderStatus("customer1", "ord-db")).isInstanceOf(NoSuchElementException.class);
        assertThatThrownBy(() -> service.getOrderStatus("customer1", "nope")).isInstanceOf(NoSuchElementException.class);
    }

    @Test
    void historyComesFromTheDatabase() {
        when(repository.findByCustomerId("customer1")).thenReturn(List.of(stored("customer1")));

        assertThat(service.getOrdersForUser("customer1")).extracting(r -> r.orderId()).containsExactly("ord-db");
    }

    @Test
    void modifyingWithoutABodyKeepsTheOrderAsIs() {
        when(repository.findById("ord-db")).thenReturn(Optional.of(stored("customer1")));

        service.modifyOrder(PLAIN, "ord-db", null);

        OrderPlacedEvent e = lastEvent();
        assertThat(e.eventType()).isEqualTo("ORDER_MODIFIED");
        assertThat(e.addOns()).containsExactly("DIP_RANCH");
        assertThat(e.notes()).isEqualTo("old");
    }

    @Test
    void modifyingWithOnlyAddOnsKeepsTheInstructions() {
        when(repository.findById("ord-db")).thenReturn(Optional.of(stored("customer1")));

        service.modifyOrder(PLAIN, "ord-db", new ModifyOrderRequest(List.of("DIP_RANCH", "EXTRA_NAPKINS"), null));

        assertThat(lastEvent().addOns()).containsExactly("DIP_RANCH", "EXTRA_NAPKINS");
        assertThat(lastEvent().notes()).isEqualTo("old");

        service.modifyOrder(PLAIN, "ord-db", new ModifyOrderRequest(null, "new"));
        assertThat(lastEvent().notes()).isEqualTo("new");
    }

    @Test
    void cancellingWithoutABodySendsNoCode() {
        when(repository.findById("ord-db")).thenReturn(Optional.of(stored("customer1")));

        assertThat(service.cancelOrder(PLAIN, "ord-db", null).status()).isEqualTo("ORDER_CANCELLED");
        assertThat(lastEvent().cancelCode()).isNull();

        service.cancelOrder(PLAIN, "ord-db", new CancelOrderRequest("2486"));
        assertThat(lastEvent().cancelCode()).isEqualTo("2486");
    }

    @Test
    void statusUpdatesIgnoreIncompleteOrUnknownOrders() {
        service.updateCovertOrderStatus(null, CustomerOrderStatus.DELIVERED);
        service.updateCovertOrderStatus("ord-db", null);
        when(repository.findById("nope")).thenReturn(Optional.empty());
        service.updateCovertOrderStatus("nope", CustomerOrderStatus.DELIVERED);

        verify(repository, never()).updateStatus(any());
    }

    @Test
    void statusUpdatesForAnOrderOnlyInTheDatabaseAreSaved() {
        when(repository.findById("ord-db")).thenReturn(Optional.of(stored("customer1")));

        service.updateCovertOrderStatus("ord-db", CustomerOrderStatus.DELIVERED);

        ArgumentCaptor<StoredOrder> captor = ArgumentCaptor.forClass(StoredOrder.class);
        verify(repository).updateStatus(captor.capture());
        assertThat(captor.getValue().status()).isEqualTo(CustomerOrderStatus.DELIVERED);
        assertThat(service.getOrderStatus("customer1", "ord-db").status()).isEqualTo("DELIVERED");
    }

    @Test
    void itemRequestsPreferTheProductIdAndDefaultTheQuantity() {
        assertThat(new OrderItemRequest(" P ", "M", null, null, null, null, null).resolvedMenuItemId()).isEqualTo("P");
        assertThat(new OrderItemRequest(" ", " M ", null, null, -1, null, null).resolvedMenuItemId()).isEqualTo("M");
        assertThat(new OrderItemRequest(null, null, null, null, null, null, null).resolvedMenuItemId()).isNull();
        assertThat(new OrderItemRequest(null, null, null, null, null, null, null).resolvedQuantity()).isEqualTo(1);
        assertThat(new OrderItemRequest(null, null, null, null, -1, null, null).resolvedQuantity()).isEqualTo(1);
        assertThat(new OrderItemRequest(null, null, null, null, 3, null, null).resolvedQuantity()).isEqualTo(3);
    }
}
