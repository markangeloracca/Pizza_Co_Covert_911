/**
 * Replaces the item with the same key, or adds it when it is new.
 * `position` says where a new item goes: the front (newest first) or the back.
 */
export function upsertBy<T>(
  items: T[],
  incoming: T,
  key: (item: T) => string,
  position: "start" | "end"
): T[] {
  const id = key(incoming)
  if (!items.some((item) => key(item) === id)) {
    return position === "start" ? [incoming, ...items] : [...items, incoming]
  }
  return items.map((item) => (key(item) === id ? incoming : item))
}

/** Adds the items whose key is not already present to the front, keeping existing ones untouched. */
export function prependMissing<T>(
  items: T[],
  additions: T[],
  key: (item: T) => string
): T[] {
  const existing = new Set(items.map(key))
  return [...additions.filter((item) => !existing.has(key(item))), ...items]
}
