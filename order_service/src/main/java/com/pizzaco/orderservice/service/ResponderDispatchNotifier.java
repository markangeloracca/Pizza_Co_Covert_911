package com.pizzaco.orderservice.service;

import com.pizzaco.orderservice.model.ResponderModels.ResponderDispatchView;

/** Pushes dispatch changes to a responder's connected devices as they happen. */
public interface ResponderDispatchNotifier {

    /** A new distress-alert dispatch for this responder. */
    void dispatchAssigned(ResponderDispatchView dispatch);

    /** New information on, or a status change of, a dispatch the responder already has. */
    void dispatchUpdated(ResponderDispatchView dispatch);

    /** The command center gave this responder's dispatch to someone else. */
    void dispatchRevoked(ResponderDispatchView dispatch);

    ResponderDispatchNotifier NONE = new ResponderDispatchNotifier() {
        @Override
        public void dispatchAssigned(ResponderDispatchView dispatch) {
        }

        @Override
        public void dispatchUpdated(ResponderDispatchView dispatch) {
        }

        @Override
        public void dispatchRevoked(ResponderDispatchView dispatch) {
        }
    };
}
