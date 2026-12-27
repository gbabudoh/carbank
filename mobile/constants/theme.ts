import { Platform } from 'react-native';

// Light palette — app chrome, forms, lists, detail screens
export const Colors = {
  background: '#F6FAFC',
  surface: '#FFFFFF',
  surfaceLight: '#EDF3F7',
  surfaceSunken: '#E4EDF3',

  accent: '#047857',
  accentBright: '#059669',
  accentDeep: '#065F46',
  accentTint: 'rgba(4,120,87,0.08)',
  accentTintStrong: 'rgba(4,120,87,0.14)',

  gold: '#F59E0B',
  goldText: '#B45309',
  goldDim: '#D97706',
  goldTint: 'rgba(245,158,11,0.12)',

  text: '#0F172A',
  textMuted: '#475569',
  textDim: '#64748B',
  onAccent: '#FFFFFF',

  error: '#DC2626',
  errorTint: 'rgba(220,38,38,0.10)',

  border: '#DFE8EF',
  borderStrong: '#CBD8E2',
  hairline: 'rgba(15,23,42,0.06)',
  overlay: 'rgba(15,23,42,0.45)',
};

// Dark palette — kept for surfaces that sit over live camera footage,
// where chrome cannot follow the app theme.
export const DarkColors = {
  background: '#0B0F17',
  surface: '#151C28',
  surfaceLight: '#1E2736',
  surfaceSunken: '#0F1620',

  accent: '#10B981',
  accentBright: '#34D399',
  accentDeep: '#059669',
  accentTint: 'rgba(16,185,129,0.12)',
  accentTintStrong: 'rgba(16,185,129,0.2)',

  gold: '#F59E0B',
  goldText: '#FBBF24',
  goldDim: '#D97706',
  goldTint: 'rgba(245,158,11,0.16)',

  text: '#F8FAFC',
  textMuted: '#94A3B8',
  textDim: '#64748B',
  onAccent: '#04140E',

  error: '#EF4444',
  errorTint: 'rgba(239,68,68,0.14)',

  border: '#1E293B',
  borderStrong: '#334155',
  hairline: 'rgba(248,250,252,0.08)',
  overlay: 'rgba(0,0,0,0.6)',
};

/**
 * Gradient ramps. Declared `as const` so each is a fixed-length tuple,
 * which is what LinearGradient's `colors` prop requires.
 */
export const Gradients = {
  // Ambient page wash. Deliberately low-contrast — it should register as
  // depth, not as a visible gradient.
  canvas: ['#D5EAE1', '#EDF5F2', '#F3F7F8'] as const,
  canvasStops: [0, 0.3, 1] as const,

  // Tab headers. Same emerald family as the sign-in backdrop.
  header: ['#03251C', '#07523E', '#0B6B4F'] as const,

  // Primary CTA. Light-to-dark along the diagonal gives the fill shape.
  accent: ['#059669', '#047857', '#065F46'] as const,
  accentStops: [0, 0.55, 1] as const,

  gold: ['#FBBF24', '#F59E0B', '#D97706'] as const,

  // Sign-in / register backdrop. Brightest at mid-height, behind the hero car.
  auth: ['#03251C', '#07523E', '#043528', '#021A14'] as const,
  authStops: [0, 0.36, 0.68, 1] as const,
  authSheen: ['rgba(110,231,183,0.20)', 'rgba(110,231,183,0.05)', 'rgba(110,231,183,0)'] as const,

  // Translucent card fill, so the canvas shows faintly through.
  glass: ['rgba(255,255,255,0.94)', 'rgba(255,255,255,0.74)'] as const,

  // Legibility scrim for text over imagery.
  scrim: ['rgba(15,23,42,0)', 'rgba(15,23,42,0.55)'] as const,
};

/** Layered shadows. `elevation` covers Android, the rest iOS/web. */
export const Elevation = {
  sm: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  md: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  lg: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.1,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 12 },
    elevation: 6,
  },
  accent: {
    shadowColor: '#047857',
    shadowOpacity: 0.28,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const FontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 18,
  xl: 22,
  xxl: 28,
  hero: 34,
};

export const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  xxl: 28,
  full: 9999,
};

/** Browsers frame the field being typed in, in black. On web this makes it a thin green edge. */
export const FocusRing = (
  Platform.OS === 'web'
    ? { outlineColor: Colors.accent, outlineWidth: 1.5, outlineOffset: -1 }
    : {}
) as object;
