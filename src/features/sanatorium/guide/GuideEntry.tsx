// «Sihatgoh qo‘llanmasi» on the home screens: reopens the walk at any moment.
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui';
import { useGuideWalk } from './guideStore';

export function GuideEntry() {
  const { t } = useTranslation();
  return <Button testID="guide-entry" label={t('sanGuide.entry')} variant="soft" icon="help" full style={{ marginTop: 12 }} onPress={() => useGuideWalk.getState().show()} />;
}
