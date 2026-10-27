import { useCallback, useEffect, useState } from "react"

export type ThemeChoice = "light" | "dark"
const THEME_STORAGE_KEY = "pizza_co_cc_theme"

export function useThemeMode() {
  const [theme, setThemeState] = useState<ThemeChoice>(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY)
      if (stored === "light" || stored === "dark") return stored
    } catch {
      // Ignore
    }
    return "dark"
  })

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle("dark", theme === "dark")
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore
    }
  }, [theme])

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === "dark" ? "light" : "dark"))
  }, [])

  return { theme, setTheme: setThemeState, toggleTheme }
}
