import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeModeContext, type ThemeMode, type ThemeModeCtxValue } from './theme-context';
import { useLanguage } from './i18n/language-context';
import { makeTheme, themeTokens } from './themeStyles';
import { readSaved, SAVED_KEYS, writeSaved } from './state/savedStorage';

function applyCssVars(mode: ThemeMode): void {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(themeTokens[mode])) root.style.setProperty(`--${k}`, v);
  root.style.colorScheme = mode;
  // Keep the status bar in the app's theme rather than the OS theme.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeTokens[mode].bg);
}

const STORAGE_KEY = SAVED_KEYS.theme;

function initialMode(): ThemeMode {
  try {
    const saved = readSaved(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* ignore */ }
  return 'dark';
}

export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(initialMode);
  const { rtl } = useLanguage();
  useEffect(() => {
    applyCssVars(mode);
    try { writeSaved(STORAGE_KEY, mode); } catch { /* ignore */ }
  }, [mode]);
  const theme = useMemo(() => makeTheme(mode, rtl ? 'rtl' : 'ltr'), [mode, rtl]);
  const value = useMemo<ThemeModeCtxValue>(() => ({ mode, toggle: () => setMode((m) => (m === 'dark' ? 'light' : 'dark')) }), [mode]);
  return (
    <ThemeModeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ThemeModeContext.Provider>
  );
}
