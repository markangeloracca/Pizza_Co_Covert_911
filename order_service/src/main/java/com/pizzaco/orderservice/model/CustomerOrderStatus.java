package com.pizzaco.orderservice.model;

public enum CustomerOrderStatus {
    ORDER_CONFIRMED("Your order has been confirmed and sent to the kitchen.", 35),
    PREPARING_IN_KITCHEN("Your order is being prepared in our kitchen.", 25),
    IN_THE_OVEN("Your pizza is in the oven and baking to perfection.", 18),
    OUT_FOR_DELIVERY("Your order is out for delivery and on its way!", 8),
    DELIVERED("Your order has been delivered. Enjoy your meal!", 0),
    ORDER_CANCELLED("Order Cancelled Successfully", 0);

    private final String displayMessage;
    private final int defaultEtaMinutes;

    CustomerOrderStatus(String displayMessage, int defaultEtaMinutes) {
        this.displayMessage = displayMessage;
        this.defaultEtaMinutes = defaultEtaMinutes;
    }

    public String displayMessage() {
        return displayMessage;
    }

    public int defaultEtaMinutes() {
        return defaultEtaMinutes;
    }
}
