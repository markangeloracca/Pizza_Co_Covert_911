---
type: flow
ecosystem: "[[Pizza Ecosystem]]"
---

# Incident Lifecycle

The three state machines that move together during a dispatch. Checked against [[CommandCenterService]], [[IncidentState]], [[ResponderState]] and [[DispatchLifecycle]].

## Incident ([[Command Center Service]])

```mermaid
stateDiagram-v2
    [*] --> TRIAGED: decoded cleanly
    [*] --> NEEDS_REVIEW: unknown combination
    TRIAGED --> DISPATCHED: nearest AVAILABLE responder reserved
    NEEDS_REVIEW --> DISPATCHED: still eligible for dispatch
    TRIAGED --> AWAITING_RESPONDER: nobody available
    AWAITING_RESPONDER --> DISPATCHED: responder comes on duty
    DISPATCHED --> ACCEPTED: responder accepts
    DISPATCHED --> TRIAGED: declined, then re-matched at once
    ACCEPTED --> TRIAGED: declined after accepting
    ACCEPTED --> EN_ROUTE
    ACCEPTED --> ON_SCENE
    EN_ROUTE --> ON_SCENE
    ON_SCENE --> RESOLVED
    EN_ROUTE --> RESOLVED
    RESOLVED --> [*]
    note right of RESOLVED
        A verified cancellation moves any open
        state straight to RESOLVED
    end note
```

- `NEW` exists in the enum but is never stored. Incidents start as `TRIAGED` or `NEEDS_REVIEW`.
- A `NEEDS_REVIEW` incident with no responder available stays `NEEDS_REVIEW` instead of moving to `AWAITING_RESPONDER`.
- A new responder presence update re-runs matching for every `AWAITING_RESPONDER`, `TRIAGED` and `NEEDS_REVIEW` incident.
- A verified cancellation ends in `RESOLVED`, recorded as `CANCELLED` in the assignment log. There is no separate `CANCELLED` state.

## Responder ([[Command Center Service]]'s view)

```mermaid
stateDiagram-v2
    [*] --> OFF_DUTY
    OFF_DUTY --> AVAILABLE: presence on duty
    AVAILABLE --> OFF_DUTY: presence off duty
    AVAILABLE --> RESERVED: offered a dispatch
    RESERVED --> BUSY: accepted
    RESERVED --> AVAILABLE: declined
    BUSY --> AVAILABLE: resolved / declined / incident cancelled
```

A presence update never downgrades a `RESERVED` or `BUSY` responder to `AVAILABLE`, so a GPS ping cannot free someone mid-dispatch.

## Dispatch ([[Responder Service]], `DispatchLifecycle.canMoveTo`)

```mermaid
stateDiagram-v2
    [*] --> DISPATCHED
    DISPATCHED --> ACCEPTED
    DISPATCHED --> DECLINED
    ACCEPTED --> DECLINED
    ACCEPTED --> EN_ROUTE
    ACCEPTED --> ON_SCENE
    ACCEPTED --> RESOLVED
    EN_ROUTE --> ON_SCENE
    EN_ROUTE --> RESOLVED
    ON_SCENE --> RESOLVED
    DISPATCHED --> REASSIGNED: incident assigned to someone else
    ACCEPTED --> REASSIGNED
    RESOLVED --> [*]
    DECLINED --> [*]
    REASSIGNED --> [*]
```

Progress only moves forward and never skips acceptance. Any other request returns HTTP 409 ([[DispatchTransitionException]]). Each change goes out on [[topic-dispatches-status-changed]] and to the responder's devices as [[sse-dispatch-updated]] or [[sse-dispatch-revoked]].
