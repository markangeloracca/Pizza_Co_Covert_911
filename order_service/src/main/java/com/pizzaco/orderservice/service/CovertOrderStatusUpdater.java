package com.pizzaco.orderservice.service;

import com.pizzaco.orderservice.model.CustomerOrderStatus;

/**
 * Segregated interface (ISP) allowing dispatch handlers to advance the covert pizza tracker status
 * without coupling to customer order creation/modification methods.
 */
public interface CovertOrderStatusUpdater {
    void updateCovertOrderStatus(String orderId, CustomerOrderStatus newStatus);
}
