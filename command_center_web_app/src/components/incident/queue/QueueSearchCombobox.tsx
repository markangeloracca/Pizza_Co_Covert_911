import { Search, X } from "lucide-react"
import type { KeyboardEvent, RefObject } from "react"

interface QueueSearchComboboxProps {
  inputRef: RefObject<HTMLInputElement | null>
  query: string
  onQueryChange: (q: string) => void
  onInputKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void
  hasIncidents: boolean
  listId: string
  statusId: string
  activeDescendant?: string
}

export function QueueSearchCombobox({
  inputRef,
  query,
  onQueryChange,
  onInputKeyDown,
  hasIncidents,
  listId,
  statusId,
  activeDescendant,
}: QueueSearchComboboxProps) {
  return (
    <div className="px-4">
      <div className="group relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-foreground"
          aria-hidden
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={hasIncidents}
          aria-controls={listId}
          aria-activedescendant={activeDescendant}
          aria-autocomplete="list"
          aria-describedby={statusId}
          placeholder="Search victim, address, flag, callsign…"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={onInputKeyDown}
          maxLength={100}
          autoComplete="off"
          spellCheck={false}
          className="h-11 w-full rounded-xl border border-input bg-muted/60 pr-16 pl-10 text-sm text-foreground transition-[border-color,box-shadow,background-color] duration-150 outline-none placeholder:text-muted-foreground hover:border-foreground/30 focus-visible:border-ring focus-visible:bg-background focus-visible:ring-4 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:hidden"
        />
        <div className="absolute top-1/2 right-2.5 flex -translate-y-1/2 items-center gap-1">
          {query ? (
            <button
              type="button"
              onClick={() => {
                onQueryChange("")
                inputRef.current?.focus()
              }}
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              aria-label="Clear search"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : (
            <kbd className="hidden rounded-md border border-border bg-card px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:block">
              /
            </kbd>
          )}
        </div>
      </div>
    </div>
  )
}
