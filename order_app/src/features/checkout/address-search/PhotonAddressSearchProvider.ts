/**
 * Photon (OpenStreetMap) adapter — the only file that knows where addresses
 * come from. Free, no API key, so it is called directly. A keyed provider
 * would belong behind the API gateway instead.
 */

import type {
  AddressSearchArea,
  AddressSearchProvider,
  AddressSuggestion,
  ResolvedAddress,
} from './AddressSearchProvider';
import { toResolvedAddress, toSuggestion, type PhotonFeature } from './photonFeature';

const PHOTON_URL = 'https://photon.komoot.io/api/';
const MIN_QUERY_LENGTH = 3;
const MAX_RESULTS = 5;
/** Over-fetch so de-duplication still leaves a full list. */
const FETCH_LIMIT = 12;

function withinBounds(
  feature: PhotonFeature,
  [west, south, east, north]: AddressSearchArea['bounds']
): boolean {
  const coordinates = feature.geometry?.coordinates;
  if (!coordinates) return false;
  const [lon, lat] = coordinates;
  return lon >= west && lon <= east && lat >= south && lat <= north;
}

function buildUrl(query: string, area: AddressSearchArea): string {
  const params = new URLSearchParams({
    q: query,
    limit: String(FETCH_LIMIT),
    lang: 'en',
    lat: String(area.latitude),
    lon: String(area.longitude),
    // lat/lon only rank results; bbox is what keeps them on this continent.
    bbox: area.bounds.join(','),
  });
  return `${PHOTON_URL}?${params}`;
}

async function fetchFeatures(
  url: string,
  signal?: AbortSignal
): Promise<PhotonFeature[]> {
  const response = await fetch(url, { signal });
  if (!response.ok) return [];
  const body = (await response.json()) as { features?: PhotonFeature[] };
  return body.features ?? [];
}

export class PhotonAddressSearchProvider implements AddressSearchProvider {
  /** Coordinates arrive with the suggestions, so resolve() needs no request. */
  private resolvedById = new Map<string, ResolvedAddress>();

  async suggest(
    query: string,
    area: AddressSearchArea,
    signal?: AbortSignal
  ): Promise<readonly AddressSuggestion[]> {
    const trimmed = query.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) return [];

    let features: PhotonFeature[];
    try {
      features = await fetchFeatures(buildUrl(trimmed, area), signal);
    } catch {
      return [];
    }

    const suggestions: AddressSuggestion[] = [];
    const resolved = new Map<string, ResolvedAddress>();
    const seen = new Set<string>();

    for (const feature of features) {
      if (suggestions.length >= MAX_RESULTS) break;
      if (!withinBounds(feature, area.bounds)) continue;

      const suggestion = toSuggestion(feature);
      const address = toResolvedAddress(feature);
      if (!suggestion || !address) continue;

      // OSM holds a building, an entrance and an address node per civic
      // address, so the raw feed repeats each street address several times.
      const fingerprint = `${suggestion.title}|${suggestion.subtitle}`.toLowerCase();
      if (seen.has(fingerprint)) continue;
      seen.add(fingerprint);

      suggestions.push(suggestion);
      resolved.set(suggestion.id, address);
    }

    this.resolvedById = resolved;
    return suggestions;
  }

  async resolve(suggestion: AddressSuggestion): Promise<ResolvedAddress | null> {
    return this.resolvedById.get(suggestion.id) ?? null;
  }
}
