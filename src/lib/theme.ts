export type Theme = 'classic' | 'white' | 'black' | 'neon' | 'green'

export const THEMES: { id: Theme; label: string; swatch: [string, string, string] }[] = [
  { id: 'classic', label: '흑백', swatch: ['#ffffff', '#141414', '#8c8c8c'] },
  { id: 'white', label: '백', swatch: ['#ffffff', '#1f2328', '#c2560c'] },
  { id: 'black', label: '흑', swatch: ['#0f0f10', '#ededed', '#e39a5c'] },
  { id: 'neon', label: '네온', swatch: ['#0b0716', '#2ef2c0', '#ff4fd8'] },
  { id: 'green', label: '초록', swatch: ['#f4f1ea', '#4a6a56', '#a65a24'] },
]

const KEY = 'theme'

export function loadTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY)
    if (THEMES.some((t) => t.id === v)) return v as Theme
  } catch {
    /* ignore */
  }
  return 'classic'
}

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t
  try {
    localStorage.setItem(KEY, t)
  } catch {
    /* ignore */
  }
}
