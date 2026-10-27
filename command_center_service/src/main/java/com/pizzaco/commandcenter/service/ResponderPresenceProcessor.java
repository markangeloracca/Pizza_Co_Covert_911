package com.pizzaco.commandcenter.service;

import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.KafkaEvents.ResponderPresenceEvent;

/**
 * Segregated inbound processor interface for responder presence and GPS updates (ISP / DIP).
 */
public interface ResponderPresenceProcessor {

    ResponderUnit handleResponderPresence(ResponderPresenceEvent event);
}
