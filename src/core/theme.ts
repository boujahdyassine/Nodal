import type { PaletteId, ThemeMode } from './types';

export interface DepthColorStop {
  bgDark: string;
  borderDark: string;
  textDark: string;
  lineDark: string;
  bgLight: string;
  borderLight: string;
  textLight: string;
  lineLight: string;
}

export interface PaletteDefinition {
  id: PaletteId;
  name: string;
  preview: string[];
  depths: DepthColorStop[];
}

export const DESIGN_TOKENS = {
  radii: {
    panel: 24,
    rail: 20,
    node: 14,
    swatch: 10,
    control: 10,
    pill: 9999,
  },
  space: [4, 8, 12, 16, 20, 24, 32] as const,
  sizes: {
    railWidth: 56,
    inspectorWidth: 296,
    topBarHeight: 48,
    bottomPillHeight: 48,
    iconButton: 40,
    collapseButton: 20,
    handle: 10,
    sliderTrack: 6,
    sliderThumb: 20,
    toggleW: 40,
    toggleH: 24,
    segmentedH: 34,
    swatch: 32,
  },
  motion: {
    fastMs: 150,
    baseMs: 220,
    slowMs: 300,
    easeOut: 'cubic-bezier(0.16, 1, 0.3, 1)',
    springStiffness: 0.22,
    springDamping: 0.78,
  },
} as const;

export const SWATCH_COLORS = [
  '#0A84FF',
  '#30B0C7',
  '#34C759',
  '#FF9F0A',
  '#FF6482',
  '#BF5AF2',
  '#5E5CE6',
  '#FF453A',
  '#1C1C22',
  '#272A34',
  '#1F3229',
  '#34261E',
  '#2D2136',
  '#1C2C3C',
  '#3A3A40',
  '#6E6E73',
];

export const PALETTES: Record<PaletteId, PaletteDefinition> = {
  studio: {
    id: 'studio',
    name: 'Studio Blue',
    preview: ['#0A84FF', '#3E6B99', '#2E7D6E', '#7A639E'],
    depths: [
      {
        bgDark: '#162436',
        borderDark: '#0A84FF',
        textDark: '#F5F5F7',
        lineDark: '#0A84FF',
        bgLight: '#E8F3FF',
        borderLight: '#0A84FF',
        textLight: '#0B2B4C',
        lineLight: '#0A84FF',
      },
      {
        bgDark: '#1B2230',
        borderDark: '#3E6FA8',
        textDark: '#F2F4F8',
        lineDark: '#4D88CC',
        bgLight: '#EFF4FA',
        borderLight: '#6EA1D8',
        textLight: '#172A40',
        lineLight: '#4D88CC',
      },
      {
        bgDark: '#172627',
        borderDark: '#2F8F83',
        textDark: '#ECF5F4',
        lineDark: '#3CA89A',
        bgLight: '#EBF6F4',
        borderLight: '#58B5A8',
        textLight: '#123632',
        lineLight: '#3CA89A',
      },
      {
        bgDark: '#231F2E',
        borderDark: '#7C65B8',
        textDark: '#F1EFF7',
        lineDark: '#927BD0',
        bgLight: '#F3F0FA',
        borderLight: '#9A86CC',
        textLight: '#281F40',
        lineLight: '#8E78C9',
      },
      {
        bgDark: '#26211B',
        borderDark: '#B07B40',
        textDark: '#F5F1EB',
        lineDark: '#C99050',
        bgLight: '#FBF4EC',
        borderLight: '#D2A168',
        textLight: '#3E2A14',
        lineLight: '#C28A4A',
      },
    ],
  },
  ocean: {
    id: 'ocean',
    name: 'Pacific',
    preview: ['#007AFF', '#20A4B8', '#2A8F9D', '#4A6FA5'],
    depths: [
      {
        bgDark: '#102636',
        borderDark: '#0A84FF',
        textDark: '#F2F8FD',
        lineDark: '#0A84FF',
        bgLight: '#E5F2FF',
        borderLight: '#0A84FF',
        textLight: '#0A2C4A',
        lineLight: '#0A84FF',
      },
      {
        bgDark: '#11292F',
        borderDark: '#22A2B6',
        textDark: '#EAF7F9',
        lineDark: '#2CB7CC',
        bgLight: '#E7F6F8',
        borderLight: '#49BCCD',
        textLight: '#0E3940',
        lineLight: '#2CB7CC',
      },
      {
        bgDark: '#152536',
        borderDark: '#4D7DB8',
        textDark: '#EDF3FA',
        lineDark: '#6393CE',
        bgLight: '#EDF3FA',
        borderLight: '#75A1D6',
        textLight: '#182C45',
        lineLight: '#5C8BC4',
      },
      {
        bgDark: '#1A2B2C',
        borderDark: '#3E9B8F',
        textDark: '#EBF6F5',
        lineDark: '#51B2A5',
        bgLight: '#EAF5F3',
        borderLight: '#68BFB3',
        textLight: '#143833',
        lineLight: '#46A699',
      },
    ],
  },
  forest: {
    id: 'forest',
    name: 'Canopy',
    preview: ['#2EB872', '#4D9E7A', '#6D9E5B', '#8F8A4D'],
    depths: [
      {
        bgDark: '#162720',
        borderDark: '#30B56E',
        textDark: '#ECF7F1',
        lineDark: '#34C77B',
        bgLight: '#EAF7F0',
        borderLight: '#2EB872',
        textLight: '#113A24',
        lineLight: '#2EB872',
      },
      {
        bgDark: '#182522',
        borderDark: '#3E8F79',
        textDark: '#ECF5F3',
        lineDark: '#52A890',
        bgLight: '#ECF6F3',
        borderLight: '#62B39C',
        textLight: '#14352C',
        lineLight: '#459B83',
      },
      {
        bgDark: '#1E251A',
        borderDark: '#6B9952',
        textDark: '#F0F5EC',
        lineDark: '#7EB062',
        bgLight: '#F0F6EC',
        borderLight: '#89B670',
        textLight: '#24381A',
        lineLight: '#6D9E52',
      },
      {
        bgDark: '#262419',
        borderDark: '#9A904A',
        textDark: '#F6F4EA',
        lineDark: '#B3A85A',
        bgLight: '#F7F5EA',
        borderLight: '#BCB16E',
        textLight: '#3B3615',
        lineLight: '#9A904A',
      },
    ],
  },
  sunset: {
    id: 'sunset',
    name: 'Solstice',
    preview: ['#FF7A45', '#D65B7A', '#9A63B5', '#4D80C4'],
    depths: [
      {
        bgDark: '#2C1E19',
        borderDark: '#E67A4D',
        textDark: '#FBF1EC',
        lineDark: '#F28B5E',
        bgLight: '#FDF1EB',
        borderLight: '#E67A4D',
        textLight: '#472112',
        lineLight: '#E67A4D',
      },
      {
        bgDark: '#2B1D24',
        borderDark: '#C95E7C',
        textDark: '#FAF0F3',
        lineDark: '#DB7290',
        bgLight: '#FCEFF3',
        borderLight: '#D87C97',
        textLight: '#421A26',
        lineLight: '#C95E7C',
      },
      {
        bgDark: '#241E2D',
        borderDark: '#9466B5',
        textDark: '#F3EFF7',
        lineDark: '#A87BC9',
        bgLight: '#F4EFFA',
        borderLight: '#AC88C9',
        textLight: '#2D1D3B',
        lineLight: '#9466B5',
      },
      {
        bgDark: '#1B2230',
        borderDark: '#5582BD',
        textDark: '#EFF3F9',
        lineDark: '#6A96CF',
        bgLight: '#EEF3FA',
        borderLight: '#7BA1D4',
        textLight: '#192C45',
        lineLight: '#5582BD',
      },
    ],
  },
  mono: {
    id: 'mono',
    name: 'Graphite',
    preview: ['#0A84FF', '#63636B', '#4A4A52', '#3A3A40'],
    depths: [
      {
        bgDark: '#232329',
        borderDark: '#0A84FF',
        textDark: '#F5F5F7',
        lineDark: '#0A84FF',
        bgLight: '#FFFFFF',
        borderLight: '#0A84FF',
        textLight: '#1D1D1F',
        lineLight: '#0A84FF',
      },
      {
        bgDark: '#1D1D22',
        borderDark: '#4D4D57',
        textDark: '#ECECF0',
        lineDark: '#666673',
        bgLight: '#F8F8FA',
        borderLight: '#B4B4BC',
        textLight: '#1D1D1F',
        lineLight: '#8E8E98',
      },
      {
        bgDark: '#18181C',
        borderDark: '#3E3E46',
        textDark: '#DEDEE3',
        lineDark: '#54545E',
        bgLight: '#F2F2F5',
        borderLight: '#C5C5CC',
        textLight: '#2C2C2E',
        lineLight: '#9C9CA6',
      },
      {
        bgDark: '#151518',
        borderDark: '#323238',
        textDark: '#D2D2D8',
        lineDark: '#45454E',
        bgLight: '#ECECF0',
        borderLight: '#D0D0D6',
        textLight: '#3A3A3C',
        lineLight: '#AEAEB6',
      },
    ],
  },
};

export function getDepthColors(
  paletteId: PaletteId,
  depth: number,
  theme: ThemeMode,
): { bg: string; border: string; text: string; line: string } {
  const palette = PALETTES[paletteId] ?? PALETTES.studio;
  const idx = Math.min(Math.max(0, depth), palette.depths.length - 1);
  const stop = palette.depths[idx];
  return theme === 'dark'
    ? { bg: stop.bgDark, border: stop.borderDark, text: stop.textDark, line: stop.lineDark }
    : { bg: stop.bgLight, border: stop.borderLight, text: stop.textLight, line: stop.lineLight };
}

export function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 155;
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
