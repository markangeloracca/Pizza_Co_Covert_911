/** Debounces typing, cancels superseded requests, drops stale replies. */

import { useEffect, useRef, useState } from 'react';

import type {
  AddressSearchArea,
  AddressSearchProvider,
  AddressSuggestion,
} from './AddressSearchProvider';

const DEBOUNCE_MS = 300;

export interface AddressSuggestionsState {
  readonly suggestions: readonly AddressSuggestion[];
  readonly searching: boolean;
}

/** Results stay tagged with the query they answer, so a stale set is visible. */
interface Results {
  readonly query: string;
  readonly suggestions: readonly AddressSuggestion[];
}

const NOTHING: Results = { query: '', suggestions: [] };

export function useAddressSuggestions(
  query: string,
  enabled: boolean,
  provider: AddressSearchProvider,
  area: AddressSearchArea
): AddressSuggestionsState {
  const [results, setResults] = useState<Results>(NOTHING);
  const latestRequest = useRef(0);

  const trimmed = query.trim();
  const active = enabled && trimmed.length > 0;

  useEffect(() => {
    if (!active) return;

    const requestId = ++latestRequest.current;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      const suggestions = await provider.suggest(trimmed, area, controller.signal);
      // A newer keystroke has already taken over; its answer is the right one.
      if (requestId !== latestRequest.current) return;
      setResults({ query: trimmed, suggestions });
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, active, provider, area]);

  const settled = active && results.query === trimmed;
  return {
    suggestions: settled ? results.suggestions : [],
    searching: active && !settled,
  };
}
