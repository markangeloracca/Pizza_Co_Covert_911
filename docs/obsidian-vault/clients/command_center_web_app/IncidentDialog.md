---
tags: [client]
type: component
ecosystem: "[[Command Center Web App]]"
service: "[[Command Center Web App]]"
source: "command_center_web_app/src/components/incident/IncidentDialog.tsx"
injects:
  - "[[CommandCenterApiClient]]"
generated: true
---

**Responsibility:**
Incident detail view with decoded indicators, NEEDS_REVIEW diagnostics, manual assign (disabled for off-duty and unavailable units) and triage override.

**Network & Events:**
- **Routes:** None
- **Security:** None
- **Kafka Pub/Sub:**
  - Produces: None
  - Consumes: None
- **Websockets:** None

**Data & Dependencies:**
- Uses: None
- Injects: [[CommandCenterApiClient]]
- Source: `command_center_web_app/src/components/incident/IncidentDialog.tsx`
