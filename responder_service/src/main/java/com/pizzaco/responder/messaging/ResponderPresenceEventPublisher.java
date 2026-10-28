package com.pizzaco.responder.messaging;

import com.pizzaco.responder.model.ResponderModels.ResponderPresenceEvent;

/**
 * Segregated publisher interface (ISP/DIP) for responder duty status and GPS presence updates.
 */
public interface ResponderPresenceEventPublisher {
    void publishResponderPresence(ResponderPresenceEvent event);
}
