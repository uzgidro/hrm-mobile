// Mint glass (approved 2026-12-21). Values are measured from the approved prototype
// (light) and from the sanatorium Telegram app (dark). Every text token reads at 4.5:1 or
// better on the lightest and the darkest wave of its own theme.
//
// `surface` / `elevated` are solid on purpose: a style that is not built on `glass()` must
// stay readable over the wallpaper and inside a Modal. Cards get their glass from
// `tokens.glass()`, never from a translucent `surface`.
//
// Old keys (primary, card, text, ...) are aliases for screens not yet moved to the new names.

type Core = {
  bg: string;
  surface: string;
  surface2: string;
  elevated: string;
  border: string;
  borderStrong: string;
  fg: string;
  fgMuted: string;
  fgSubtle: string;
  fgOnBrand: string;
  brand: string;
  brandStrong: string;
  brandSoft: string;
  brandDeep: string;
  brandLip: string;
  accent: string;
  success: string;
  successSoft: string;
  successMark: string;
  warning: string;
  warningSoft: string;
  warningMark: string;
  danger: string;
  dangerSoft: string;
  dangerMark: string;
  info: string;
  infoSoft: string;
  chart1: string;
  chart2: string;
  chart3: string;
  chart4: string;
  chart5: string;
  chart6: string;
  ring: string;
  drop: string;
  dropSoft: string;
  logo: string;
  overlay: string;
  skeleton: string;
  shadow: string;
  /** Card glass: flat ground, then the light that falls on it from the top left. */
  glass: string;
  glassTop: string;
  glassBottom: string;
  glassRim: string;
  glassEdge: string;
  glassShadow: string;
  /** Raised light spot on glass: avatars, round buttons, secondary buttons. */
  pill: string;
  pillShadow: string;
  /** Icon or initials on `pill`. */
  onPill: string;
  /** Input field and its outline. */
  field: string;
  fieldBorder: string;
  /** Rail of a progress bar, ring or switch. */
  track: string;
  segTrack: string;
  segThumb: string;
  /** Row or tile under the finger. */
  press: string;
  chevron: string;
  /** Data marks: bars, rings, the second series. */
  mark: string;
  markSoft: string;
  /** The one solid green card of a screen. */
  heroTop: string;
  heroBottom: string;
  sheetTop: string;
  sheetBottom: string;
  /** Floating tab bar, rail and header buttons. */
  barTop: string;
  barBottom: string;
  barRim: string;
  barShadow: string;
  tabSpot: string;
  /** Colour the page fades to under the status bar and behind the tab bar. */
  edge: string;
};

type Legacy = {
  card: string;
  cardElevated: string;
  cardBorder: string;
  inputBg: string;
  primary: string;
  primaryLight: string;
  primarySoft: string;
  primaryShadow: string;
  hero: string;
  heroText: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  onPrimary: string;
  error: string;
  errorSoft: string;
  tabBar: string;
  tabBarBorder: string;
  tabBarActive: string;
  tabBarInactive: string;
  tabBarActiveBg: string;
  tabBarActiveBorder: string;
  present: string;
  absent: string;
  weekend: string;
  today: string;
};

export type ThemeColors = Core & Legacy;

function withLegacy(c: Core): ThemeColors {
  return {
    ...c,
    card: c.surface,
    cardElevated: c.elevated,
    cardBorder: c.border,
    inputBg: c.field,
    primary: c.brand,
    primaryLight: c.brandStrong,
    primarySoft: c.brandSoft,
    primaryShadow: c.brandLip,
    hero: c.brand,
    heroText: c.fgOnBrand,
    text: c.fg,
    textSecondary: c.fgMuted,
    textMuted: c.fgSubtle,
    onPrimary: c.fgOnBrand,
    error: c.danger,
    errorSoft: c.dangerSoft,
    tabBar: c.surface,
    tabBarBorder: c.border,
    tabBarActive: c.brandStrong,
    tabBarInactive: c.fg,
    tabBarActiveBg: c.brandSoft,
    tabBarActiveBorder: c.brandSoft,
    present: c.successMark,
    absent: c.dangerMark,
    weekend: c.surface2,
    today: c.brand,
  };
}

export const lightColors: ThemeColors = withLegacy({
  bg: '#EFF9F1',
  surface: '#F8FDF9',
  surface2: '#E4F3E9',
  elevated: '#F3FBF6',
  border: 'rgba(20,70,45,0.16)',
  borderStrong: 'rgba(20,70,45,0.34)',
  fg: '#0B0B0D',
  fgMuted: '#454A50',
  fgSubtle: '#454A50',
  fgOnBrand: '#FFFFFF',
  brand: '#0A6440',
  brandStrong: '#085636',
  brandSoft: '#D3F0DE',
  brandDeep: '#06472C',
  brandLip: '#06472C',
  accent: '#7A4300',
  success: '#07502F',
  successSoft: '#D3F0DE',
  successMark: '#0A6440',
  warning: '#7A4300',
  warningSoft: '#FFEBC8',
  warningMark: '#B96A00',
  danger: '#A32018',
  dangerSoft: '#FFE1DC',
  dangerMark: '#A32018',
  info: '#0B4F5C',
  infoSoft: '#D2EEF0',
  chart1: '#0A6440',
  chart2: '#C98A2B',
  chart3: '#A32018',
  chart4: '#4A9B75',
  chart5: '#1F7A8C',
  chart6: '#7E9388',
  ring: '#0A6440',
  drop: '#085636',
  dropSoft: '#D3F0DE',
  logo: '#0283DE',
  overlay: 'rgba(6,30,18,0.34)',
  skeleton: 'rgba(10,90,55,0.14)',
  shadow: '#0A5032',
  glass: 'rgba(255,255,255,0.5)',
  glassTop: 'rgba(255,255,255,0.5)',
  glassBottom: 'rgba(255,255,255,0.14)',
  glassRim: 'rgba(255,255,255,0.95)',
  glassEdge: 'rgba(255,255,255,0.8)',
  glassShadow: 'rgba(10,80,50,0.12)',
  pill: 'rgba(255,255,255,0.84)',
  pillShadow: 'rgba(10,80,50,0.14)',
  onPill: '#085A39',
  field: 'rgba(255,255,255,0.8)',
  fieldBorder: 'rgba(20,90,55,0.28)',
  track: 'rgba(20,70,45,0.16)',
  segTrack: 'rgba(8,86,54,0.08)',
  segThumb: '#FFFFFF',
  press: 'rgba(255,255,255,0.6)',
  chevron: '#5E756A',
  mark: '#0A6440',
  markSoft: '#4A9B75',
  heroTop: '#0C7D4F',
  heroBottom: '#075837',
  sheetTop: '#F6FCF8',
  sheetBottom: '#E8F5ED',
  barTop: 'rgba(255,255,255,0.92)',
  barBottom: 'rgba(255,255,255,0.8)',
  barRim: 'rgba(255,255,255,0.95)',
  barShadow: 'rgba(10,80,50,0.18)',
  tabSpot: 'rgba(10,100,64,0.13)',
  edge: '#F0F9F1',
});

export const darkColors: ThemeColors = withLegacy({
  bg: '#0A1712',
  surface: '#1B382C',
  surface2: '#264739',
  elevated: '#193429',
  border: 'rgba(255,255,255,0.16)',
  borderStrong: 'rgba(255,255,255,0.32)',
  fg: '#F4FBF7',
  fgMuted: '#CFE0D7',
  fgSubtle: '#CFE0D7',
  fgOnBrand: '#FFFFFF',
  brand: '#137A54',
  brandStrong: '#A6EBC7',
  brandSoft: '#1F5139',
  brandDeep: '#0B573B',
  brandLip: '#0B573B',
  accent: '#FFD999',
  success: '#A6EBC7',
  successSoft: '#1A4A34',
  successMark: '#8FE8BB',
  warning: '#FFD999',
  warningSoft: '#52380E',
  warningMark: '#FFC466',
  danger: '#FFC8C1',
  dangerSoft: '#5C2420',
  dangerMark: '#C4382E',
  info: '#A8E3EA',
  infoSoft: '#17464C',
  chart1: '#8FE8BB',
  chart2: '#FFC466',
  chart3: '#FF9A8F',
  chart4: '#3FA97A',
  chart5: '#6CC7D3',
  chart6: '#9DB8AB',
  ring: '#A6EBC7',
  drop: '#A6EBC7',
  dropSoft: '#1F5139',
  logo: '#1899D6',
  overlay: 'rgba(0,0,0,0.5)',
  skeleton: 'rgba(255,255,255,0.16)',
  shadow: '#000000',
  glass: 'rgba(10,23,18,0.3)',
  glassTop: 'rgba(255,255,255,0.14)',
  glassBottom: 'rgba(255,255,255,0.07)',
  glassRim: 'rgba(255,255,255,0.3)',
  glassEdge: 'rgba(255,255,255,0.2)',
  glassShadow: 'rgba(0,0,0,0.16)',
  pill: 'rgba(255,255,255,0.13)',
  pillShadow: 'rgba(0,0,0,0.12)',
  onPill: '#E3F8EC',
  field: 'rgba(255,255,255,0.1)',
  fieldBorder: 'rgba(255,255,255,0.3)',
  track: 'rgba(255,255,255,0.18)',
  // Lighter than the page and the cards: a darker strip vanished on the plain dark ground.
  segTrack: 'rgba(255,255,255,0.11)',
  segThumb: 'rgba(255,255,255,0.26)',
  press: 'rgba(255,255,255,0.12)',
  chevron: '#9DB8AB',
  mark: '#8FE8BB',
  markSoft: '#3FA97A',
  heroTop: '#147E56',
  heroBottom: '#095E3E',
  sheetTop: '#1B382C',
  sheetBottom: '#0F2219',
  barTop: 'rgba(34,66,52,0.94)',
  barBottom: 'rgba(19,43,33,0.92)',
  barRim: 'rgba(255,255,255,0.3)',
  barShadow: 'rgba(0,0,0,0.35)',
  tabSpot: 'rgba(255,255,255,0.17)',
  edge: '#0A1913',
});

/** Palette of whatever lies on the solid green card: white text, light rails, white pills. */
export function heroColors(c: ThemeColors): ThemeColors {
  const white = '#FFFFFF';
  const veil = 'rgba(255,255,255,0.2)';
  return {
    ...c,
    fg: white,
    fgMuted: white,
    fgSubtle: white,
    text: white,
    textSecondary: white,
    textMuted: white,
    brand: veil,
    brandStrong: white,
    brandSoft: veil,
    drop: white,
    success: white,
    pill: 'rgba(255,255,255,0.94)',
    onPill: '#07502F',
    glass: veil,
    track: 'rgba(255,255,255,0.28)',
    border: 'rgba(255,255,255,0.25)',
    chevron: white,
    mark: white,
    markSoft: 'rgba(255,255,255,0.55)',
    skeleton: 'rgba(255,255,255,0.32)',
  };
}
