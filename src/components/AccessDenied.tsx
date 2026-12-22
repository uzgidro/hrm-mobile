// Shown when a user opens a page their role can't access (mirrors the web,
// where the page simply isn't in their nav). Keeps a back button via ScreenHeader.
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/ui/StateViews';
import { ScreenHeader } from './ScreenHeader';

export function AccessDenied({ title }: { title?: string }) {
  const { t } = useTranslation();
  return (
    <SafeAreaView style={styles.safe} edges={['top']} testID="access-denied">
      <ScreenHeader title={title ?? ''} />
      <View style={styles.body}>
        <EmptyState icon="lock" pose="sad" title={t('components.accessDeniedTitle')} message={t('components.accessDeniedText')} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  body: { flex: 1, paddingHorizontal: 16 },
});
