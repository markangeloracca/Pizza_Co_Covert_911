// REST API and Socket.IO clients (order_service / Keycloak IAM)
export const SOCKET_IO_PATH = '/socket.io';

export const RESPONDER_SOCKET_EVENTS = {
  DISPATCH_ASSIGNED: 'dispatch:assigned',
  DISPATCH_UPDATED: 'dispatch:updated',
  PRESENCE_UPDATE: 'responder:presence-update',
  STATUS_CHANGE: 'dispatch:status-change',
} as const;
