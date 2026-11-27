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
    EN_ROUTE --> TRIAGED: transfer requested (mid-call issue)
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
- Matching only considers units heard from within the presence timeout (90 s), so a unit whose app stopped reporting is never picked, even before the sweep below takes it off duty.
- A verified cancellation ends in `RESOLVED`, recorded as `CANCELLED` in the assignment log. There is no separate `CANCELLED` state.

## Responder ([[Command Center Service]]'s view)

```mermaid
stateDiagram-v2
    [*] --> OFF_DUTY
    OFF_DUTY --> AVAILABLE: presence on duty
    AVAILABLE --> OFF_DUTY: presence off duty / silent for 90 s
    AVAILABLE --> RESERVED: offered a dispatch
    RESERVED --> BUSY: accepted
    RESERVED --> AVAILABLE: declined
    RESERVED --> OFF_DUTY: silent for 90 s (incident re-matched)
    BUSY --> AVAILABLE: resolved / declined before setting out / incident cancelled
    BUSY --> UNAVAILABLE: transfer requested while en route or on scene
    UNAVAILABLE --> AVAILABLE: responder reports ready / 30 min window ends
    UNAVAILABLE --> OFF_DUTY: presence off duty / silent for 90 s
```

- A presence update never downgrades a `RESERVED` or `BUSY` responder to `AVAILABLE`, so a GPS ping cannot free someone mid-dispatch.
- **`UNAVAILABLE`** (GitHub #46) is a responder who is on duty but stopped by a problem of their own: a "Request Transfer" from the responder app, which is a decline sent while `EN_ROUTE`. The unit keeps the reason they chose (`unavailableReason`) and an expiry (`unavailableUntil`, 30 minutes, `command-center.responders.unavailable-window`). It is never matched, manual assignment is refused with HTTP 409, and the dashboard shows it in the fleet drawer. Routine 15 s heartbeats do not clear it. It clears when the responder taps "Issue resolved — I'm ready" (a presence update with `ready: true`), or when the window ends.
- **Reassignment.** When a dispatcher reassigns an incident by hand, the unit that held it goes back to `AVAILABLE` at once (logged `REASSIGNED`), just as [[Responder Service]] marks its dispatch `REASSIGNED` and the portal drops the card. A unit already holding a different incident cannot be assigned (HTTP 409; the dialog shows "On Call"). Later status updates from the replaced unit are ignored, and the 5 s presence sweep frees any `RESERVED` or `BUSY` unit whose incident is closed or held by someone else, so the dashboard never shows a unit committed to a call its own app no longer has.
- **Silent units** (GitHub #42): every presence heartbeat and dispatch status update sets `lastSeenAt`. A sweep every 5 s takes any `AVAILABLE`, `RESERVED` or `UNAVAILABLE` unit not heard from within 90 s (`command-center.responders.presence-timeout`) off duty, exactly as if it had signed off, so a dispatch it was being offered goes to someone else. A silent `BUSY` unit is left alone: it has accepted a call and may just be out of coverage. A unit that comes back is `AVAILABLE` again on its next heartbeat.

## Dispatch ([[Responder Service]], `DispatchLifecycle.canMoveTo`)

```mermaid
stateDiagram-v2
    [*] --> DISPATCHED
    DISPATCHED --> ACCEPTED
    DISPATCHED --> DECLINED
    ACCEPTED --> DECLINED
    EN_ROUTE --> DECLINED: transfer requested
    ACCEPTED --> EN_ROUTE
    ACCEPTED --> ON_SCENE
    ACCEPTED --> RESOLVED
    EN_ROUTE --> ON_SCENE
    EN_ROUTE --> RESOLVED
    ON_SCENE --> RESOLVED
    DISPATCHED --> REASSIGNED: incident assigned to someone else
    ACCEPTED --> REASSIGNED
    DISPATCHED --> WITHDRAWN: command center took the call away
    ACCEPTED --> WITHDRAWN
    EN_ROUTE --> WITHDRAWN
    ON_SCENE --> WITHDRAWN
    RESOLVED --> [*]
    DECLINED --> [*]
    REASSIGNED --> [*]
    WITHDRAWN --> [*]
```

Progress only moves forward and never skips acceptance. Any other request returns HTTP 409 ([[DispatchTransitionException]]). Each change goes out on [[topic-dispatches-status-changed]] and to the responder's devices as [[socket-dispatch-updated]] or [[socket-dispatch-revoked]].

`WITHDRAWN` comes from [[topic-dispatches-withdrawn]]: the command center took the call away without assigning another unit in the same step. It is sent on a safe-PIN cancel (`CALLER_CANCELLED`), when the holder goes off duty or silent (`RESPONDER_OFF_DUTY`), and when the presence sweep frees a unit still marked as holding a call it no longer has (`RELEASED`). A reassignment needs no withdrawal, because the new [[topic-dispatches-assigned]] already makes the old dispatch `REASSIGNED`. Either way the dashboard and the unit's own app agree.

`EN_ROUTE --> DECLINED` is the responder app's "Request Transfer". On the command center side it puts the responder in `UNAVAILABLE` (see above) rather than back in the pool.
