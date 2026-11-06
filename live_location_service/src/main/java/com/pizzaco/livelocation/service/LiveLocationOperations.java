package com.pizzaco.livelocation.service;

import com.pizzaco.livelocation.model.LiveLocationModels.CallerLocationUpdatedEvent;
import com.pizzaco.livelocation.model.LiveLocationModels.LocationPingAck;
import com.pizzaco.livelocation.model.LiveLocationModels.LocationPingRequest;

public interface LiveLocationOperations {

    LocationPingAck recordLocationPing(String userId, LocationPingRequest request);

    CallerLocationUpdatedEvent getLatestLocationForOrder(String userId, String orderId);
}
