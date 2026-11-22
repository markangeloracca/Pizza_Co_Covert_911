/** Address autocomplete port. Screens depend on this, never on a provider. */

export interface AddressSearchArea {
  readonly latitude: number;
  readonly longitude: number;
  /** [west, south, east, north] */
  readonly bounds: readonly [number, number, number, number];
}

export interface AddressSuggestion {
  /** Opaque provider handle, passed back to resolve(). */
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
}

export interface ResolvedAddress {
  readonly formattedAddress: string;
  readonly latitude: number;
  readonly longitude: number;
  /** Metres. */
  readonly accuracy: number;
  readonly city?: string;
  readonly region?: string;
  readonly postalCode?: string;
}

export interface AddressSearchProvider {
  /** Empty when unavailable or the query is too short — never throws. */
  suggest(
    query: string,
    area: AddressSearchArea,
    signal?: AbortSignal
  ): Promise<readonly AddressSuggestion[]>;

  /** Null when the suggestion can no longer be resolved. */
  resolve(
    suggestion: AddressSuggestion,
    signal?: AbortSignal
  ): Promise<ResolvedAddress | null>;
}
