export type Theme = 'classic' | 'white' | 'black' | 'neon' | 'green'

export const THEMES: { id: Theme; label: string; swatch: [string, string, string] }[] = [
  { id: 'classic', label: '기본', swatch: ['#ffffff', '#2563eb', '#1061ab'] },
  { id: 'white', label: '흑백', swatch: ['#ffffff', '#141414', '#8c8c8c'] },
  { id: 'black', label: '흑', swatch: ['#0f0f10', '#ededed', '#e5a066'] },
  { id: 'neon', label: '네온', swatch: ['#0b0716', '#2ef2c0', '#ff58da'] },
  { id: 'green', label: '초록', swatch: ['#f4f1ea', '#4a6a56', '#8f4d1f'] },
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
