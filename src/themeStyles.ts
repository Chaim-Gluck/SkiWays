import { createTheme } from '@mui/material/styles';
import type { ThemeMode } from './theme-context';

export const optionBPanelPalette = {
  dark: { action: '#1765b9', actionHover: '#13569e', tint: '#233f60', accent: '#a8d3ff', soft: '#1b2e43', neutralBadge: '#384b61' },
  light: { action: '#095ab9', actionHover: '#084b9a', tint: '#e3efff', accent: '#095ab9', soft: '#f1f5fa', neutralBadge: '#dbe3ec' },
} as const;

export const optionBTypography = {
  popoverTitle: { fontSize: '0.875rem', fontWeight: 700, lineHeight: 1.2, letterSpacing: '-.025em' },
  rowLabel: { fontSize: '0.8125rem', fontWeight: 710, lineHeight: 1.45, letterSpacing: 'normal' },
  rowSecondary: { fontSize: '0.6875rem', fontWeight: 400, lineHeight: 1.45, letterSpacing: 'normal', color: 'text.secondary' },
} as const;

export const operatorStatusColor = { open: 'success', closed: 'error', partial: 'warning', unknown: 'default' } as const;
export const operatorStatusTones = {
  dark: { open: ['#173b2c', '#b4efd2'], closed: ['#512a31', '#ffc0bf'], partial: ['#402f19', '#ffdf99'] },
  light: { open: ['#e1f5e8', '#165337'], closed: ['#ffebea', '#9f2429'], partial: ['#fff3da', '#69450d'] },
} as const;

/** Also mirrored to CSS custom properties for map overlays. */
export const themeTokens = {
  dark: {
    bg: '#0c1421',
    panel: '#152334',
    panel2: optionBPanelPalette.dark.soft,
    text: '#e8f1fc',
    muted: '#b0c0d2',
    line: '#34475e',
    accent: '#ff9800',
    primary: '#4aa8ff',
    glass: 'rgba(21,35,52,0.92)',
  },
  light: {
    bg: '#eef3f8',
    panel: '#ffffff',
    panel2: optionBPanelPalette.light.soft,
    text: '#162940',
    muted: '#52647b',
    line: '#dae4ee',
    accent: '#f57c00',
    primary: optionBPanelPalette.light.action,
    glass: 'rgba(255,255,255,0.9)',
  },
} as const;

const LATIN_FONTS = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
// Arial keeps Hebrew from inheriting the heavier system-ui Hebrew glyphs on Windows.
const HEBREW_FONTS = "Arial, 'Segoe UI', system-ui, sans-serif";

export function makeTheme(mode: ThemeMode, direction: 'ltr' | 'rtl') {
  const t = themeTokens[mode];
  const panelPalette = optionBPanelPalette[mode];
  return createTheme({
    direction,
    palette: {
      mode,
      primary: { main: t.primary },
      background: { default: t.bg, paper: t.panel },
      text: { primary: t.text, secondary: t.muted },
      divider: t.line,
    },
    shape: { borderRadius: 10 },
    typography: { fontFamily: direction === 'rtl' ? HEBREW_FONTS : LATIN_FONTS },
    components: {
      MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { backgroundImage: 'none' } } },
      MuiAlert: {
        defaultProps: { variant: 'outlined' },
        styleOverrides: {
          outlined: { backgroundColor: t.panel, color: t.text, borderColor: t.line },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            textTransform: 'none', fontWeight: 600,
            variants: [{
              props: { variant: 'contained', color: 'primary' },
              style: {
                // Keep the lighter primary blue for text and outlined controls in dark mode.
                // A busy button counts as disabled, which would leave its spinner almost invisible.
                '&.MuiButton-loading': { backgroundColor: panelPalette.action, color: '#fff' },
                '& .MuiButton-loadingIndicator': { color: '#fff' },
                '&:not(.Mui-disabled)': {
                  backgroundColor: panelPalette.action,
                  color: '#fff',
                  '@media (hover: hover)': { '&:hover': { backgroundColor: panelPalette.actionHover } },
                },
              },
            }],
          },
        },
      },
      MuiBottomNavigationAction: {
        styleOverrides: {
          root: { '&.Mui-selected': { backgroundColor: panelPalette.tint, color: panelPalette.accent } },
        },
      },
      MuiDialog: {
        styleOverrides: { paper: { border: `1px solid ${t.line}`, borderRadius: 18 } },
      },
      MuiDialogTitle: {
        styleOverrides: { root: { fontWeight: 750, letterSpacing: '-0.015em' } },
      },
      MuiMenu: {
        styleOverrides: { paper: { border: `1px solid ${t.line}`, borderRadius: 12 } },
      },
      MuiAccordion: { defaultProps: { disableGutters: true, elevation: 0 } },
    },
  });
}
