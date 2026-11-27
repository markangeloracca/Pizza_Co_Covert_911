package com.pizzaco.orderservice.service;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import com.pizzaco.orderservice.model.CustomerOrderStatus;
import com.pizzaco.orderservice.model.DispatchEvents.DispatchAssignedEvent;
import com.pizzaco.orderservice.model.DispatchEvents.DispatchStatusChangedEvent;
import org.junit.jupiter.api.Test;

class CovertOrderTrackerTest {

    private final CovertOrderStatusUpdater updater = mock(CovertOrderStatusUpdater.class);
    private final CovertOrderTracker tracker = new CovertOrderTracker(updater);

    private static DispatchAssignedEvent assigned(String orderId, String responderId) {
        return new DispatchAssignedEvent("e", "inc", orderId, responderId);
    }

    private static DispatchStatusChangedEvent status(String orderId, String responderId, String status) {
        return new DispatchStatusChangedEvent("e", "inc", orderId, responderId, status);
    }

    @Test
    void incompleteEventsAreIgnored() {
        tracker.onDispatchAssigned(assigned(null, "r1"));
        tracker.onDispatchAssigned(assigned("o1", null));
        tracker.onDispatchStatusChanged(status(null, "r1", "ACCEPTED"));
        tracker.onDispatchStatusChanged(status("o1", "r1", null));

        verifyNoInteractions(updater);
    }

    @Test
    void aRepeatedAssignmentToTheSameResponderDoesNotResetTheOrder() {
        tracker.onDispatchAssigned(assigned("o1", "r1"));
        tracker.onDispatchAssigned(assigned("o1", "r1"));
        tracker.onDispatchAssigned(assigned("o1", "r2"));

        verify(updater, times(2)).updateCovertOrderStatus("o1", CustomerOrderStatus.PREPARING_IN_KITCHEN);
    }

    @Test
    void afterADeclineOrResolutionTheNextAssignmentCountsAgain() {
        tracker.onDispatchAssigned(assigned("o1", "r1"));
        tracker.onDispatchStatusChanged(status("o1", "r1", "DECLINED"));
        tracker.onDispatchAssigned(assigned("o1", "r1"));
        tracker.onDispatchStatusChanged(status("o1", "r1", "RESOLVED"));
        tracker.onDispatchAssigned(assigned("o1", "r1"));

        verify(updater, times(3)).updateCovertOrderStatus("o1", CustomerOrderStatus.PREPARING_IN_KITCHEN);
        verify(updater).updateCovertOrderStatus("o1", CustomerOrderStatus.DELIVERED);
    }

    @Test
    void progressMapsToNeutralOrderStatuses() {
        tracker.onDispatchStatusChanged(status("o1", "r1", "ACCEPTED"));
        tracker.onDispatchStatusChanged(status("o1", "r1", "EN_ROUTE"));
        tracker.onDispatchStatusChanged(status("o1", "r1", "ON_SCENE"));
        tracker.onDispatchStatusChanged(status("o1", "r1", "SOMETHING_ELSE"));

        verify(updater).updateCovertOrderStatus("o1", CustomerOrderStatus.IN_THE_OVEN);
        verify(updater, times(2)).updateCovertOrderStatus("o1", CustomerOrderStatus.OUT_FOR_DELIVERY);
        verify(updater, never()).updateCovertOrderStatus("o1", CustomerOrderStatus.DELIVERED);
    }
}
