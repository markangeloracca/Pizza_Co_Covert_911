package com.pizzaco.orderservice.service;
import com.pizzaco.orderservice.model.CustomerOrderStatus;
import com.pizzaco.orderservice.model.DispatchEvents.DispatchAssignedEvent;
import com.pizzaco.orderservice.model.DispatchEvents.DispatchStatusChangedEvent;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Service;
@Service
public class CovertOrderTracker {
    private static final Map<String, CustomerOrderStatus> COVERT_ORDER_STATUS = Map.of(
        "ACCEPTED", CustomerOrderStatus.IN_THE_OVEN,
        "EN_ROUTE", CustomerOrderStatus.OUT_FOR_DELIVERY,
        "ON_SCENE", CustomerOrderStatus.OUT_FOR_DELIVERY,
        "RESOLVED", CustomerOrderStatus.DELIVERED
    );
    private final CovertOrderStatusUpdater covertOrderStatusUpdater;
    private final Map<String, String> activeResponderByOrder = new ConcurrentHashMap<>();

    public CovertOrderTracker(CovertOrderStatusUpdater covertOrderStatusUpdater) {
        this.covertOrderStatusUpdater = covertOrderStatusUpdater;
    }
    public void onDispatchAssigned(DispatchAssignedEvent event) {
        if (event.orderId() == null || event.responderId() == null) {
            return;
        }
        String previous = activeResponderByOrder.put(event.orderId(), event.responderId());
        if (!event.responderId().equals(previous)) {
            covertOrderStatusUpdater.updateCovertOrderStatus(event.orderId(), CustomerOrderStatus.PREPARING_IN_KITCHEN);
        }
    }
    public void onDispatchStatusChanged(DispatchStatusChangedEvent event) {
        if (event.orderId() == null || event.status() == null) {
            return;
        }
        if ("DECLINED".equals(event.status()) || "RESOLVED".equals(event.status())) {
            // The next assignment for this order, if any, is a new dispatch
            activeResponderByOrder.remove(event.orderId(), event.responderId());
        }
        CustomerOrderStatus orderStatus = COVERT_ORDER_STATUS.get(event.status());
        if (orderStatus != null) {
            covertOrderStatusUpdater.updateCovertOrderStatus(event.orderId(), orderStatus);
        }
    }
}