import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral';

/** Sourced's own colours, type and corners as an Astryx theme. Values are the live app's light and dark tokens. */
export const sourcedTheme = defineTheme({
  name: 'sourced',
  extends: neutralTheme,
  typography: {
    scale: { base: 14, ratio: 1.2 },
    body: { family: 'Geist', fallbacks: 'ui-sans-serif, system-ui, sans-serif' },
    heading: { family: 'Geist', fallbacks: 'ui-sans-serif, system-ui, sans-serif' },
    code: { family: 'Geist Mono', fallbacks: 'ui-monospace, monospace' },
  },
  color: { accent: ['#17695A', '#277A65'], neutralStyle: 'neutral' },
  tokens: {
    '--color-background-body': ['#FAF9F6', '#1C1B19'],
    '--color-background-surface': ['#FAF9F6', '#1C1B19'],
    '--color-background-card': ['#FFFFFF', '#262523'],
    '--color-background-popover': ['#FFFFFF', '#262523'],
    '--color-text-primary': ['#1D1C1A', '#ECEAE5'],
    '--color-text-secondary': ['#6E6A64', '#A29E97'],
    '--color-border': ['#E7E4DE', '#363430'],
  },
});
