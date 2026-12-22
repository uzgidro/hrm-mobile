// The type is the phone's own: SF Pro on iOS, Roboto on Android, the browser's system
// font on the web. Nothing is loaded, so text is right from the first frame and Cyrillic
// comes from the same family as Latin.
//
// `ff(weight, role)` stays because hundreds of styles call it. The old display face
// (Nunito) was drawn light, so those styles asked for 700 on ordinary text and 900 on
// titles. In a system face that is far too heavy: the `display` role maps them down.
import type { TextStyle } from 'react-native';

export type FontWeight = '400' | '500' | '600' | '700' | '800' | '900';
export type FontRole = 'display' | 'text';

const DISPLAY: Record<FontWeight, FontWeight> = {
  '400': '400',
  '500': '400',
  '600': '500',
  '700': '500',
  '800': '600',
  '900': '700',
};
const TEXT: Record<FontWeight, FontWeight> = {
  '400': '400',
  '500': '500',
  '600': '600',
  '700': '600',
  '800': '700',
  '900': '700',
};

export function ff(weight: FontWeight = '700', role: FontRole = 'display'): Pick<TextStyle, 'fontWeight'> {
  return { fontWeight: (role === 'display' ? DISPLAY : TEXT)[weight] };
}
