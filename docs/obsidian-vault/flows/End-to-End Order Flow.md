---
type: flow
ecosystem: "[[Pizza Ecosystem]]"
---

# End-to-End Order Flow

How one covert pizza order becomes a dispatched responder, and how progress gets back to the caller as ordinary pizza statuses. The same flow as a board: `flows/Order to Dispatch Flow.canvas`.

```mermaid
sequenceDiagram
    autonumber
    participant OA as Order App
    participant GW as API Gateway
    participant OS as Order Service
    participant AD as Adapter Service
    participant CC as Command Center Service
    participant CW as Command Center Web App
    participant RS as Responder Service
    participant RW as Responder Web App
    participant LL as Live Location Service

    OA->>GW: POST /api/v1/order (JWT)
    GW->>OS: forward + X-User-* headers
    OS->>OS: save order (order_db), idempotency key
    OS-)AD: orders.placed (key userId)
    AD->>AD: decode pizza/size/crust/add-ons, check safe PIN
    AD-)CC: incidents.decoded
    CC->>CC: create or merge incident, pick nearest AVAILABLE responder heard from in the last 90 s
    CC--)CW: Socket.IO incident:created / incident:updated
    CC-)RS: dispatches.assigned (key incidentId)
    CC-)OS: dispatches.assigned
    OS->>OS: covert status "being prepared"
    RS--)RW: Socket.IO dispatch:assigned (alarm)
    RW->>GW: POST /api/v1/responders/dispatches/{id}/accept
    GW->>RS: forward (ROLE_RESPONDER)
    RS-)CC: dispatches.status-changed ACCEPTED / EN_ROUTE / ON_SCENE / RESOLVED
    RS-)OS: dispatches.status-changed
    OS->>OS: covert status "in the oven" / "out for delivery" / "delivered"
    CC--)CW: Socket.IO dispatch:status-changed, responder:updated
    loop while the order is active
        OA->>GW: POST /api/v1/locations/ping
        GW->>LL: forward
        LL-)CC: callers.location-updated
        CC--)CW: Socket.IO incident:location-updated
    end
```

## Steps and the notes behind them

1. [[CheckoutScreen]] calls [[HttpOrderService]], which goes through [[Spring API Gateway]] to [[OrderController]].
2. [[OrderService]] saves to [[order_db]] and publishes through [[OrderKafkaProducer]] to [[topic-orders-placed]].
3. [[OrderPlacedConsumer]] hands the order to [[CovertIncidentDecoderService]] ([[Covert Code]]). [[KafkaDecodedIncidentPublisher]] publishes to [[topic-incidents-decoded]]. Orders that keep failing land on [[topic-orders-placed-dlq]].
4. [[IncidentDecodedConsumer]] passes the incident to [[CommandCenterService]], which uses [[HaversineNearestResponderStrategy]] to pick a responder and [[CommandCenterKafkaProducer]] to publish [[topic-dispatches-assigned]]. [[SocketIoRealtimeBroadcaster]] pushes [[socket-incident-created]] to [[useCommandCenterSocket]].
5. [[DispatchAssignedConsumer]] records the dispatch. [[ResponderSocketIoBroadcaster]] pushes [[socket-dispatch-assigned (Responder Service)]] through [[ResponderSocketIoController]] to [[dispatchStream]]. Later changes arrive as [[socket-dispatch-updated]] or [[socket-dispatch-revoked]].
6. [[DispatchProgressConsumer]] and [[CovertOrderTracker]] turn the same events into neutral statuses ([[CustomerOrderStatus]]).
7. The responder's actions go through [[ResponderController]] and [[ResponderDispatchService]] to [[topic-dispatches-status-changed]], which [[DispatchStatusConsumer]] applies ([[Incident Lifecycle]]).
8. In parallel, [[usePresence]] keeps [[topic-responders-presence-updated]] current with a 15 s heartbeat, and [[useLiveOrderLocation]] feeds [[topic-callers-location-updated]]. If a responder's heartbeats stop (app closed, crash, lost network), the command center takes the unit off duty after 90 s and stops matching it. See [[Incident Lifecycle]].

## Follow-up orders

A second order from the same user while an incident is open is a **situation update**: it merges into the open incident and can raise its priority. A cancel request carries a PIN. The genuine safe PIN closes the incident. A wrong PIN, no PIN, or the duress code `9999` escalates it instead. See [[Covert Code]].
