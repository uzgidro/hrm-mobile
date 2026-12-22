// The barrier manager's way into the guest car requests, with the number waiting.
import React from 'react';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Badge, Card, ListRow } from '@/ui';
import { guestCarsPendingQuery } from '../api/guestCars';

export function GuestCarsEntry() {
  const { t } = useTranslation();
  const pending = useQuery(guestCarsPendingQuery()).data ?? 0;
  return (
    <Card>
      <ListRow
        testID="guest-cars-entry"
        title={t('vehicles.guestCars.title')}
        subtitle={pending > 0 ? t('vehicles.guestCars.waiting', { count: pending }) : t('vehicles.guestCars.noneWaiting')}
        right={pending > 0 ? <Badge label={String(pending)} tone="danger" /> : undefined}
        chevron
        onPress={() => router.push('/mashina-sorovlari')}
      />
    </Card>
  );
}
