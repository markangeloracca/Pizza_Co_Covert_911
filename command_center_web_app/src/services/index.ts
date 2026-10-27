// REST API and Socket.IO clients (command_center_service / Keycloak IAM)
export const SOCKET_IO_PATH = '/socket.io';

export const COMMAND_CENTER_SOCKET_EVENTS = {
  INCIDENT_CREATED: 'incident:created',
  INCIDENT_UPDATED: 'incident:updated',
  RESPONDER_PRESENCE_UPDATED: 'responder:presence-updated',
  DISPATCH_ASSIGNED: 'dispatch:assigned',
  DISPATCH_STATUS_CHANGED: 'dispatch:status-changed',
} as const;
