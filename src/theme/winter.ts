/** Colours of the drawings only; text and statuses keep the usual tokens. */
export const winterInk = (isDark: boolean) => ({
  snow: isDark ? '#DCEBFA' : '#FFFFFF',
  // Dim in the dark: a bright flake shows through the glass cards and touches the text.
  flake: isDark ? '#48626B' : '#B4D3DB',
  snowShade: isDark ? '#A9C6D8' : '#C6DEE7',
  /** The snow on a menu: its shaded side, the thin line round it and the shadow it casts. */
  heapShade: isDark ? '#BCD0DC' : '#D5E2E9',
  heapEdge: isDark ? '#A3BAC8' : '#B3C8D3',
  heapCast: isDark ? '#000000' : '#3E7488',
  /** Firs on the hills of the wallpaper: quiet, they stand behind the content. */
  wood: isDark ? '#1B3D35' : '#BBDACF',
  woodSnow: isDark ? '#47706A' : '#F7FCFA',
  tree: '#15875F',
  treeEdge: '#0D6149',
  treeSnow: isDark ? '#EAF4FA' : '#DCECF3',
  fir: '#2F7D5B',
  firDeep: '#24654A',
  bark: '#6B4A38',
  bauble: '#C8453B',
  goldLight: '#FBE3A6',
  shine: '#FFFFFF',
  /** The snowmen: lit snow (not pure white in the dark), coal, carrot, knitted blue, the helmet. */
  snowLit: isDark ? '#E6EFF4' : '#FFFFFF',
  coal: '#27333A',
  carrot: '#F0812F',
  knit: '#2B86B8',
  helmet: '#FFC800',
  helmetEdge: '#E5A800',
  lights: ['#FF5A5F', '#FFC93C', '#35D07F', '#4CC2FF', '#C08BFF'],
});
