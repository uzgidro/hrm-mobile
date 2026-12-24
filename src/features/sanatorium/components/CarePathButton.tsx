// «To'liq yo'li» button: opens the care-path timeline of a stay (read only, so the chairman may use it too).
import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui';

export function CarePathButton({ stayId, full = true, size, style, testID }: { stayId: number; full?: boolean; size?: 'sm' | 'md' | 'lg'; style?: StyleProp<ViewStyle>; testID?: string }) {
  const { t } = useTranslation();
  return (
    <Button
      testID={testID ?? `care-path-${stayId}`}
      label={t('sanCare.care.open')}
      icon="target"
      variant="soft"
      size={size}
      full={full}
      style={style}
      onPress={() => router.push({ pathname: '/sanatorium-care-path', params: { stayId: String(stayId) } })}
    />
  );
}
