/**
 * Codebook state — the guide lines shown by swipe-to-peek.
 *
 * Fetched once per session from the backend (GET /adapter/codebook via the
 * gateway) and cached. The app authors none of this text: it stores what the
 * server returned and formats it for display, so the only place a code is
 * associated with a meaning remains the backend.
 *
 * Failure is silent by design. If the fetch fails there are simply no guide
 * lines, every row renders exactly as it did before, and the storefront looks
 * untouched — no error copy, no retry prompt, nothing to notice.
 */

import { useEffect } from 'react';
import { create } from 'zustand';

import { codebookService } from '@/api';
import { sentenceCase } from '@/utils/text';

type CodebookStatus = 'idle' | 'loading' | 'ready' | 'error';

interface CodebookState {
  meanings: Readonly<Record<string, string>>;
  status: CodebookStatus;
  /** Fetch once; repeat calls while loading or ready are no-ops. */
  load: (signal?: AbortSignal) => Promise<void>;
}

export const useCodebookStore = create<CodebookState>((set, get) => ({
  meanings: {},
  status: 'idle',
  load: async (signal) => {
    const { status } = get();
    if (status === 'loading' || status === 'ready') return;
    set({ status: 'loading' });
    try {
      const { meanings } = await codebookService.getCodebook(signal);
      set({ meanings, status: 'ready' });
    } catch {
      // Silent: no guide lines, no visible change. (See file header.)
      set({ status: 'error' });
    }
  },
}));

/** Load the codebook once, from any screen that shows guide lines. */
export function useEnsureCodebook(): void {
  const load = useCodebookStore((s) => s.load);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);
}

/**
 * The display line for a catalog code, or `undefined` when there is none —
 * callers then render no peek affordance at all.
 *
 * `sentenceCase` is pure formatting (underscores to spaces, sentence case); it
 * carries no knowledge of what any particular code means.
 */
export function useGuide(code: string | undefined): string | undefined {
  const raw = useCodebookStore((s) => (code ? s.meanings[code] : undefined));
  return raw ? sentenceCase(raw) : undefined;
}
