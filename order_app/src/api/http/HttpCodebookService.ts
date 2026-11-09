/**
 * Live CodebookService — GET /adapter/codebook through the gateway.
 *
 * The server returns its mappings grouped (pizzas, sizes, crusts,
 * addOnsAndExtras). We flatten them into a single code → meaning lookup,
 * because catalog codes are unique across groups and every caller asks the
 * same question: "what does this one code mean?".
 *
 * Two things in the response are deliberately dropped:
 *   - the `*` wildcard entries, which are the server's fallback for codes it
 *     does not recognise — not a catalog item, and meaningless to a customer
 *   - `duressCode`, which the app must never surface, store, or reason about
 *     (the cancel PIN rides through untouched and uninterpreted)
 *
 * Anything else the server adds later flows through untouched: this adapter
 * transports wording, it does not author it.
 */

import { http } from '@/api/http/httpClient';
import type { Codebook, CodebookService } from '@/api/types';

/** The server's fallback key for an unrecognised code — not a catalog entry. */
const WILDCARD = '*';

/** Response groups we read. `duressCode` is intentionally not among them. */
const GROUPS = ['pizzas', 'sizes', 'crusts', 'addOnsAndExtras'] as const;

/** Raw server shape (intentionally loose; narrowed below). */
type RawCodebook = Partial<Record<(typeof GROUPS)[number], Record<string, unknown>>>;

export class HttpCodebookService implements CodebookService {
  async getCodebook(signal?: AbortSignal): Promise<Codebook> {
    const raw = await http.get<RawCodebook>('/adapter/codebook', { signal });

    const meanings: Record<string, string> = {};
    for (const group of GROUPS) {
      const entries = raw[group];
      if (!entries) continue;
      for (const [code, meaning] of Object.entries(entries)) {
        if (code === WILDCARD) continue;
        if (typeof meaning !== 'string' || !meaning.trim()) continue;
        meanings[code] = meaning.trim();
      }
    }

    return { meanings };
  }
}
