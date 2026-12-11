// The reception's «prescribe for a guest» entry on the treatment schedule: find the guest first, then the same
// prescribe window as on the stay card. Only guests with a booked or checked-in stay can be picked.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { Badge, Button, ListRow, SearchField, Sheet, Text } from '@/ui';
import { guestsQuery } from '../api/queries';
import { fmtDate, stayTone } from '../utils/sanatorium';
import { ReceptionPrescribeSheet } from './ProcedureSheet';

export function GuestPrescribeButton() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<{ stayId: number; name: string } | null>(null);
  return (
    <>
      <Button testID="sched-prescribe" label={t('sanDay.rx.receptionGuest')} variant="soft" size="sm" icon="plus" onPress={() => setOpen(true)} />
      <Sheet visible={open && !picked} onClose={() => setOpen(false)} title={t('sanDay.rx.receptionGuest')} scroll>
        {open && !picked && <GuestFinder onPick={(stayId, name) => setPicked({ stayId, name })} />}
      </Sheet>
      <ReceptionPrescribeSheet
        stayId={picked?.stayId ?? null}
        guestName={picked?.name}
        visible={!!picked}
        onClose={() => { setPicked(null); setOpen(false); }}
      />
    </>
  );
}

function GuestFinder({ onPick }: { onPick: (stayId: number, name: string) => void }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const text = useDebouncedValue(search, 300);
  const q = useQuery(guestsQuery(text));
  const fresh = text.trim() === search.trim();
  const enough = text.trim().length >= 2;
  const hits = enough && fresh ? (q.data ?? []).filter((g) => g.active_stay && (g.active_stay.status === 'booked' || g.active_stay.status === 'checked_in')) : [];
  return (
    <View style={styles.body} testID="sched-guest-finder">
      <SearchField value={search} onChangeText={setSearch} placeholder={t('sanDay.rx.typeGuest')} testID="sched-guest-search" />
      {hits.map((g) => (
        <ListRow
          key={g.id}
          pressable
          chevron
          testID={`sched-guest-${g.id}`}
          title={g.full_name}
          subtitle={[g.phone, `${fmtDate(g.active_stay!.planned_from)} → ${fmtDate(g.active_stay!.planned_to)}`].filter(Boolean).join(' · ')}
          right={<Badge label={t(`sanatorium.stayStatus.${g.active_stay!.status}`)} tone={stayTone(g.active_stay!.status)} />}
          onPress={() => onPick(g.active_stay!.id, g.full_name)}
        />
      ))}
      {q.isSuccess && enough && fresh && hits.length === 0 && <Text variant="caption" tone="muted" testID="sched-guest-none">{t('sanDay.rx.noGuest')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({ body: { gap: 8, paddingBottom: 8 } });
