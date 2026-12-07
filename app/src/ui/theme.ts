// Design tokens: the single source for colour, type, spacing, radii, materials and motion.
//
// Visual idea: the app is a graphite instrument in a dark room, lit by the TV. The only colour
// comes from that light: a glow at the top of every screen whose hue is the TV's state (blue when
// connected, amber when it needs pairing, none when it is off), and the accent that lights a key
// while you press it. Controls that float over everything (header buttons, tab bar, sheets) are
// Liquid Glass; the remote's own keys are an opaque "key" material, per Apple's two-layer rule.
import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export const color = {
  // Surfaces
  canvas: '#050608', // app background
  surface: '#101216', // grouped lists, cards
  surfaceRaised: '#171A20', // rows inside sheets, PIN cells
  sheet: '#0C0E12', // sheet background
  separator: 'rgba(235,240,255,0.10)',

  // Labels (on dark), contrast on canvas: label2 7.3:1, label3 4.8:1 (both pass 4.5:1); label4 is decoration only
  label: '#F4F6FA',
  label2: 'rgba(235,240,250,0.64)',
  label3: 'rgba(235,240,250,0.50)',
  label4: 'rgba(235,240,250,0.22)',

  // Accent: Philips-like electric blue. `accentFill` carries white text at 4.75:1; `accent` on canvas is 6.2:1.
  accent: '#3C8CFF',
  accentFill: '#1F6BF0',
  onAccent: '#FFFFFF',

  // Signals (always paired with a word or symbol, never colour alone)
  green: '#30D158',
  amber: '#FFB340',
  red: '#FF5147',

  // TV colour keys
  keyRed: '#FF453A',
  keyGreen: '#30D158',
  keyYellow: '#FFD60A',
  keyBlue: '#0A84FF',
} as const;

/** Light that tints the glow and key highlights, per TV state. */
export type Tone = 'live' | 'busy' | 'warn' | 'off' | 'none';
export const toneColor: Record<Tone, string> = {
  live: '#2F7BFF',
  busy: '#6F8BB8',
  warn: '#FF9F2E',
  off: '#3A3F4A',
  none: '#2A3140',
};

// Apple's Dynamic Type sizes (Large). No letterSpacing: iOS already tracks SF Pro per size, so
// adding Apple's tracking table again would double it. Bold only for the large title (iOS
// convention); everything else gets hierarchy from size and the label grays.
// Rounded is used for numbers people read at a glance.
// iOS maps 'ui-rounded' to SF Pro Rounded; browsers need a CSS fallback list (web preview only).
const rounded = Platform.OS === 'web' ? 'ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", sans-serif' : 'ui-rounded';
export const type = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700' },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '600' },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600' },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400' },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400' },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  caption2: { fontSize: 11, lineHeight: 13, fontWeight: '600' },
  digit: { fontFamily: rounded, fontSize: 28, lineHeight: 34, fontWeight: '500', fontVariant: ['tabular-nums'] },
  numeral: { fontFamily: rounded, fontSize: 17, lineHeight: 22, fontWeight: '600', fontVariant: ['tabular-nums'] },
  pin: { fontFamily: rounded, fontSize: 34, lineHeight: 41, fontWeight: '600', fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;
export type TypeStyle = keyof typeof type;

/** 8-pt grid, with 4 for tight pairs. */
export const space = { xxs: 2, xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 24, xxxl: 32, huge: 44 } as const;
export const margin = 20; // screen side margin (remote screens breathe a little more than 16)

/** Corner radii. Inner = outer − padding (concentric). */
export const radius = { s: 10, m: 14, key: 16, l: 20, xl: 26, sheet: 38, pill: 999 } as const;

/** Icon sizes by role: xs chevrons and inline marks, s list tiles and HUD, m keys and glass
 *  buttons, l the clickpad and the main key row, xl empty states. One weight: medium. */
export const icon = { xs: 13, s: 15, m: 17, l: 20, xl: 28 } as const;

/** Hit areas: never below 44. */
export const hit = { min: 44, key: 60, keySmall: 52 } as const;

// The key material: soft-touch graphite, lit from above. A top inner highlight and a bottom
// inner shade give the edge; one soft drop shadow lifts it off the canvas.
export const material = {
  key: {
    backgroundColor: '#14171C',
    backgroundImage: 'linear-gradient(180deg, #1D2027 0%, #121418 100%)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.09), inset 0 -1px 0 rgba(0,0,0,0.45), 0 8px 20px rgba(0,0,0,0.42)',
  },
  keyRaised: {
    backgroundColor: '#1D2027',
    backgroundImage: 'linear-gradient(180deg, #2A2E37 0%, #1A1D23 100%)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -1px 0 rgba(0,0,0,0.5), 0 10px 26px rgba(0,0,0,0.55)',
  },
  well: {
    backgroundColor: '#0C0E11',
    boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.6), inset 0 -1px 0 rgba(255,255,255,0.05)',
  },
  card: {
    backgroundColor: color.surface,
  },
} satisfies Record<string, ViewStyle>;

/** Motion: springs for touch, timings for light. All are skipped or shortened with Reduce Motion. */
export const motion = {
  // Critically damped (damping ≥ 2·√(stiffness·mass)): fast, no overshoot, no bounce.
  press: { damping: 34, stiffness: 560, mass: 0.5 }, // key goes down
  release: { damping: 28, stiffness: 320, mass: 0.6 }, // key comes back
  settle: { damping: 30, stiffness: 220, mass: 0.9 }, // HUD, level meter
  pressScale: 0.94,
  lightIn: 70, // ms: key light on
  lightOut: 320, // ms: key light fades
  glow: 700, // ms: state glow cross-fade
  breathe: 1600, // ms: half period of the "connecting" glow
} as const;
