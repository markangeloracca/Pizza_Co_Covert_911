/**
 * Live delivery coordinate sender (`POST /locations/ping` via api-gateway to live_location_service).
 *
 * Covertness & reliability (CLAUDE.md):
 *  • Uses ordinary delivery-pin path and fields.
 *  • Swallows network or timeout errors silently so background location updates
 *    never surface an error banner or interrupt the customer UI.
 */

import { http } from '@/api/http/httpClient';
import type { LiveLocationPing, LiveLocationService } from '@/api/types';

export class HttpLiveLocationService implements LiveLocationService {
  async sendLocationPing(
    ping: LiveLocationPing,
    signal?: AbortSignal
  ): Promise<void> {
    try {
      await http.post(
        '/locations/ping',
        {
          orderId: ping.orderId,
          latitude: ping.latitude,
          longitude: ping.longitude,
          accuracy: ping.accuracy,
          heading: ping.heading ?? null,
          speed: ping.speed ?? null,
          capturedAt: ping.capturedAt,
        },
        { signal }
      );
    } catch {
      // Silent retry on next GPS tick; never expose background ping failures.
    }
  }
}
