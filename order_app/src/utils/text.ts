/** Small, meaning-free string helpers. */

/**
 * `SCREAMING_SNAKE_CASE` → `Sentence case`.
 *
 * Purely mechanical: underscores become spaces, everything lowercases, the
 * first letter is capitalised. It knows nothing about any particular value —
 * which is the point, since the values it formats come from the server.
 */
export function sentenceCase(value: string): string {
  const words = value.trim().replace(/_+/g, ' ').replace(/\s+/g, ' ').toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '';
}
