export type ThemeMode = 'light' | 'dark';

const THEME_KEY = 'fiado-theme';

export function readTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

export function applyTheme(mode: ThemeMode) {
  if (typeof window === 'undefined') return;
  const dark = mode === 'dark';
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function applyThemeWithTransition(
  mode: ThemeMode,
  _originEl?: HTMLElement | null,
  onSync?: () => void
) {
  if (typeof window === 'undefined') return;
  if (readTheme() === mode) {
    onSync?.();
    return;
  }

  const root = document.documentElement;
  root.classList.add('theme-switching');
  applyTheme(mode);
  onSync?.();
  // Forzar reflow sincronizado para que toda la página pinte en el mismo fotograma
  void root.offsetHeight;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      root.classList.remove('theme-switching');
    });
  });
}
