import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { Chip } from '@/ui';
import { BOARD_SWATCHES } from '../boardRules';

/** Stored-colour picker; `onNone` adds the «no colour» choice. */
export function Swatches({ value, onChange, allowNone }: { value: string; onChange: (v: string) => void; allowNone?: boolean }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  return (
    <View style={styles.row}>
      {BOARD_SWATCHES.map((color, i) => {
        const on = value.toUpperCase() === color;
        return (
          <Pressable
            key={color}
            testID={`swatch-${i}`}
            accessibilityRole="button"
            accessibilityLabel={t('projects.colorOption', { number: i + 1 })}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(color)}
            style={[styles.hit, on && { borderColor: c.fg }]}
          >
            <View style={[styles.dot, { backgroundColor: color }]} />
          </Pressable>
        );
      })}
      {allowNone && <Chip label={t('projects.noColor')} selected={!value} onPress={() => onChange('')} />}
    </View>
  );
}

/** The small mark of a stored colour; falls back to the brand colour. */
export function ColorDot({ color }: { color?: string | null }) {
  const { colors: c } = useTheme();
  return <View style={[styles.mark, { backgroundColor: color || c.brand }]} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  hit: { width: 44, height: 44, borderRadius: radii.pill, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  dot: { width: 30, height: 30, borderRadius: radii.pill },
  mark: { width: 12, height: 12, borderRadius: radii.pill },
});
