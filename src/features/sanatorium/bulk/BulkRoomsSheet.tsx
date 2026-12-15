// «Add many rooms»: numbers like "101-120, 201, 203" with shared building, floor, type, capacity and prices.
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { toast } from '@/lib/toast';
import { Badge, Button, Card, Sheet, Text } from '@/ui';
import { ChoiceField, ErrorLine, optNull } from '../components/forms';
import { bulkErrorText, createRooms, isLostAnswer, isStillRunning, newOpId, useRefreshSan } from './api';
import type { BulkResult } from './types';

export function BulkRoomsSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const refresh = useRefreshSan();
  const [numbers, setNumbers] = useState('');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('');
  const [type, setType] = useState('');
  const [capacity, setCapacity] = useState('2');
  const [price, setPrice] = useState('0');
  const [priceT, setPriceT] = useState('');
  const [mode, setMode] = useState<'per_bed' | 'per_room'>('per_bed');
  const [result, setResult] = useState<BulkResult | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opId, setOpId] = useState(newOpId);
  const [lost, setLost] = useState(false);
  const [running, setRunning] = useState(false);
  // Any change of the form drops the old check and makes a new operation id; Save needs a fresh check.
  useEffect(() => {
    setChecked(false);
    setResult(null);
    setLost(false);
    setOpId(newOpId());
  }, [numbers, building, floor, type, capacity, price, priceT, mode]);

  const cap = Number.parseInt(capacity, 10);
  const pr = Number(price.replace(',', '.'));
  const prT = priceT.trim() ? Number(priceT.replace(',', '.')) : null;
  const reason = !numbers.trim() ? t('sanBulk.rooms.needNumbers') : !Number.isFinite(cap) || cap < 1 || cap > 50 ? t('sanatorium.capacityRange') : !Number.isFinite(pr) || pr < 0 || (prT !== null && (!Number.isFinite(prT) || prT < 0)) ? t('sanatorium.priceInvalid') : null;

  const run = async (dry: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const r = await createRooms({
        numbers: numbers.trim(),
        building: optNull(building),
        floor: floor.trim() ? Number.parseInt(floor, 10) : null,
        room_type: optNull(type),
        capacity: cap,
        price_per_day: pr.toFixed(2),
        price_per_day_treatment: prT === null ? null : prT.toFixed(2),
        price_mode: mode,
        dry_run: dry,
        ...(dry ? {} : { op_id: opId }),
      });
      setLost(false);
      setResult(r);
      setChecked(dry);
      if (!dry) {
        refresh();
        toast.success(t('sanBulk.rooms.done', { count: r.succeeded }));
      }
    } catch (e) {
      // No answer: the rooms may or may not have been added. Repeating with the same id is safe.
      if (!dry && (isLostAnswer(e) || isStillRunning(e))) {
        setLost(true);
        setRunning(isStillRunning(e));
      }
      else setError(bulkErrorText(e, t('errors.generic')));
    } finally {
      setBusy(false);
    }
  };

  const saved = !!result && !checked;
  const canSave = checked && (result?.succeeded ?? 0) > 0;
  return (
    <Sheet visible onClose={onClose} title={t('sanBulk.rooms.title')} scroll>
      <View style={styles.body} testID="bulk-rooms-sheet">
        {!saved && !lost && (
          <>
            <FormInput label={t('sanBulk.rooms.numbers')} value={numbers} onChangeText={(v) => { setNumbers(v); setChecked(false); setResult(null); }} placeholder="101-120, 201, 203" required testID="bulk-rooms-numbers" />
            <Text variant="caption" tone="muted">{t('sanBulk.rooms.hint')}</Text>
            <FormInput label={t('sanatorium.building')} value={building} onChangeText={setBuilding} testID="bulk-rooms-building" />
            <FormInput label={t('sanatorium.floorLabel')} value={floor} onChangeText={setFloor} keyboardType="number-pad" testID="bulk-rooms-floor" />
            <FormInput label={t('sanatorium.roomType')} value={type} onChangeText={setType} testID="bulk-rooms-type" />
            <FormInput label={t('sanatorium.capacity')} value={capacity} onChangeText={setCapacity} keyboardType="number-pad" required testID="bulk-rooms-capacity" />
            <FormInput label={t('sanatorium.price.room')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" testID="bulk-rooms-price" />
            <FormInput label={t('sanatorium.price.roomTreatment')} value={priceT} onChangeText={setPriceT} placeholder={price} keyboardType="decimal-pad" testID="bulk-rooms-price-treatment" />
            <ChoiceField
              label={t('sanatorium.priceMode')}
              value={mode}
              options={[{ value: 'per_bed' as const, label: t('sanatorium.perBed') }, { value: 'per_room' as const, label: t('sanatorium.perRoom') }]}
              onChange={(v) => v && setMode(v)}
              testID="bulk-rooms-mode"
            />
          </>
        )}
        <ErrorLine message={error} testID="bulk-rooms-error" />
        {lost && (
          <View style={styles.body} testID="bulk-rooms-lost">
            <Text variant="caption" tone="danger">{t(running ? 'sanBulk.running' : 'sanBulk.lost')}</Text>
            <Button testID="bulk-rooms-repeat" label={t('sanBulk.repeat')} variant="soft" full loading={busy} onPress={() => void run(false)} />
          </View>
        )}
        {result && (
          <View style={styles.body} testID="bulk-rooms-result">
            <View style={styles.pair}>
              <Badge label={`${t(saved ? 'sanBulk.rooms.created' : 'sanBulk.rooms.willCreate')}: ${result.succeeded}`} tone="success" />
              {result.failed > 0 && <Badge label={`${t('sanBulk.result.failed')}: ${result.failed}`} tone="danger" />}
            </View>
            {result.results.filter((r) => !r.ok).map((r) => (
              <Card key={`${r.id}-${r.title}`}>
                <Text variant="label">{r.title}</Text>
                <Text variant="caption" tone="danger">{r.message}</Text>
              </Card>
            ))}
          </View>
        )}
        {saved ? (
          <Button testID="bulk-rooms-close" label={t('common.close')} full onPress={onClose} />
        ) : (
          <>
            <Button testID="bulk-rooms-check" label={t('sanBulk.edit.check')} variant="soft" full disabled={!!reason} loading={busy && !checked} onPress={() => void run(true)} />
            <Button testID="bulk-rooms-save" label={t('sanBulk.rooms.save')} icon="check" full disabled={!canSave || lost} loading={busy && checked} onPress={() => void run(false)} />
            {(!canSave || !!reason) && <Text variant="caption" tone="muted" testID="bulk-rooms-reason">{reason ?? (checked ? t('sanBulk.rooms.nothingNew') : t('sanBulk.edit.checkFirst'))}</Text>}
          </>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 8, paddingBottom: 8 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
