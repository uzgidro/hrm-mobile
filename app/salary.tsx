import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/ui';
import { Screen } from '../src/components/Screen';
import { ScreenHeader } from '../src/components/ScreenHeader';

export default function SalaryScreen() {
  const { t } = useTranslation();
  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader title={t('modules.labels.salary')} />
      <View style={{ paddingHorizontal: 16 }}>
        <EmptyState icon="chart" title={t('modules.salary.title')} message={t('modules.salary.description')} />
      </View>
    </Screen>
  );
}
