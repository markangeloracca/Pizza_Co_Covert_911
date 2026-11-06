package com.pizzaco.livelocation.messaging;

import com.pizzaco.livelocation.model.LiveLocationModels.CallerLocationUpdatedEvent;

public interface CallerLocationEventPublisher {

    void publishCallerLocationUpdated(CallerLocationUpdatedEvent event);
}
