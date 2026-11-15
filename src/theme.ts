/**
 * Material-3-inspiriertes Theme (Farbrollen aus einem grünen „Rasen“-Seed),
 * mit hellem und dunklem Farbschema über CSS-Variablen.
 */
import { createTheme } from '@mui/material/styles';

declare module '@mui/material/styles' {
  interface Palette {
    surfaceContainer: string;
    surfaceContainerHigh: string;
    outlineVariant: string;
  }
  interface PaletteOptions {
    surfaceContainer?: string;
    surfaceContainerHigh?: string;
    outlineVariant?: string;
  }
}

export const THEME_COLOR = '#1B6D2F';

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'class' },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: '#1B6D2F', contrastText: '#FFFFFF' },
        secondary: { main: '#4F6350', contrastText: '#FFFFFF' },
        error: { main: '#BA1A1A' },
        warning: { main: '#8A5000', contrastText: '#FFFFFF' },
        info: { main: '#00639A' },
        success: { main: '#1B6D2F' },
        background: { default: '#F6FBF3', paper: '#FFFFFF' },
        text: { primary: '#181D18', secondary: '#414941' },
        divider: '#C1C9BF',
        surfaceContainer: '#EBEFE7',
        surfaceContainerHigh: '#E5EAE1',
        outlineVariant: '#C1C9BF',
      },
    },
    dark: {
      palette: {
        primary: { main: '#8AD893', contrastText: '#00390F' },
        secondary: { main: '#B6CCB5', contrastText: '#223524' },
        error: { main: '#FFB4AB' },
        warning: { main: '#FFB86E', contrastText: '#4A2800' },
        info: { main: '#93CCFF' },
        success: { main: '#8AD893' },
        background: { default: '#0F150F', paper: '#171D17' },
        text: { primary: '#DFE4DC', secondary: '#C1C9BF' },
        divider: '#414941',
        surfaceContainer: '#1C211B',
        surfaceContainerHigh: '#262B25',
        outlineVariant: '#414941',
      },
    },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: 'Roboto, "Helvetica Neue", Arial, sans-serif',
    button: { textTransform: 'none', fontWeight: 500, letterSpacing: 0.1 },
    h1: { fontSize: '1.375rem', fontWeight: 500 },
    h2: { fontSize: '1.25rem', fontWeight: 500 },
    h3: { fontSize: '1.0625rem', fontWeight: 500 },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 24, minHeight: 48, paddingInline: 20 } },
    },
    MuiIconButton: { styleOverrides: { root: { minWidth: 48, minHeight: 48 } } },
    MuiFab: { styleOverrides: { root: { borderRadius: 16, minHeight: 56 } } },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: { root: { borderRadius: 16 } },
    },
    MuiPaper: { styleOverrides: { rounded: { borderRadius: 16 } } },
    MuiAccordion: {
      defaultProps: { disableGutters: true },
      styleOverrides: { root: { borderRadius: 16, '&::before': { display: 'none' } } },
    },
    MuiAccordionSummary: { styleOverrides: { root: { minHeight: 64 } } },
    MuiToggleButton: { styleOverrides: { root: { minHeight: 48, minWidth: 48 } } },
    MuiChip: { styleOverrides: { root: { borderRadius: 8 } } },
    MuiMenuItem: { styleOverrides: { root: { minHeight: 48 } } },
    MuiTextField: { defaultProps: { fullWidth: true } },
    MuiStepButton: { styleOverrides: { root: { minHeight: 48 } } },
  },
});
