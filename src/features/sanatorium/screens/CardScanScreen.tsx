// «Kartani skanerlash» for the nurse / doctor: a guest's card (camera on the phone, a USB scanner or the typed
// 6-digit ID) shows today's treatments with one big «Bajarildi» each. The scanned text lives in this component's
// memory only: never stored, never logged; it is dropped when the card is replaced or the screen closes.
import React, { useCallback, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CodeScanner } from '@/components/CodeScanner';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { Badge, Button, Card, EmptyState, PageHeader, ProgressBar, Screen, SearchField, Text } from '@/ui';
import { useScanCard, useTickProcedure } from '../api/care2';
import { Denied, useSanAccess, useSanReadOnly } from '../components/common';
import { isMissingEndpoint } from '../simple/utils';
import { useSingleFlight } from '../simple/useSingleFlight';
import type { CardScanResult, ScanItem } from '../types2';
import { fmtTime, sanErrorInfo, sanErrorMessage } from '../utils/sanatorium';

export default function CardScanScreen() {
  const { t } = useTranslation();
  const allowed = useSanAccess('nurse', 'doctor');
  const readOnly = useSanReadOnly();
  const scan = useScanCard();
  const tick = useTickProcedure();
  const flight = useSingleFlight();
  const [text, setText] = useState('');
  const [camera, setCamera] = useState(false);
  const [scanKey, setScanKey] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [card, setCard] = useState<CardScanResult | null>(null);
  const [off, setOff] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  // The scanned text of the shown card, kept for the ticks only (a ref: it never renders and never persists).
  const codeRef = useRef('');

  const lookup = useCallback(
    async (raw: string) => {
      const code = raw.trim();
      if (code.length < 6) return;
      try {
        const r = await scan.mutateAsync(code);
        codeRef.current = code;
        setCard(r);
        setText('');
        setMessage(null);
        setCamera(false);
      } catch (e) {
        if (isMissingEndpoint(e)) setOff(true);
        else setMessage(sanErrorMessage(e, t('errors.generic')));
      }
    },
    [scan, t],
  );
  const next = () => {
    codeRef.current = '';
    setCard(null);
    setMessage(null);
    setText('');
    setScanKey((k) => k + 1);
  };
  const apply = (r: ScanItem) => {
    setCard((c) => (c ? { ...c, items: c.items.map((x) => (x.id === r.id ? r : x)) } : c));
    toast.success(t('sanDay.card.marked'));
  };
  const attempt = async (item: ScanItem) => {
    let again = false;
    for (let n = 0; n < 2; n += 1) {
      try {
        apply(await tick.mutateAsync({ id: item.id, code: codeRef.current, ...(again ? { again: true } : {}) }));
        return;
      } catch (e) {
        // Already ticked today: ask once, then resend with `again`.
        const info = sanErrorInfo(e);
        const at = typeof info.params.at === 'string' ? fmtTime(info.params.at) : null;
        if (info.code === 'already_done_today' && !again && (await confirm({ title: at ? t('sanDay.card.againAt', { time: at }) : t('sanDay.card.againAsk'), message: item.name, confirmLabel: t('sanDay.card.againYes'), cancelLabel: t('common.cancel') }))) {
          again = true;
          continue;
        }
        if (isMissingEndpoint(e)) setOff(true);
        else if (sanErrorInfo(e).code !== 'already_done_today') toast.error(sanErrorMessage(e, t('errors.generic')));
        return;
      }
    }
  };

  const done = (item: ScanItem) =>
    flight.run(async () => {
      setBusyId(item.id);
      try {
        await attempt(item);
      } finally {
        setBusyId(null);
      }
    });
  if (!allowed) return <Denied />;
  return (
    <Screen testID="sanatorium-card-scan-screen">
      <PageHeader title={t('sanDay.card.title')} subtitle={t('sanDay.card.subtitle')} />
      {off ? (
        <EmptyState title={t('sanDay.card.unavailable')} />
      ) : (
        <View style={styles.stack}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <SearchField value={text} onChangeText={(v) => { setText(v); setMessage(null); }} placeholder={t('sanDay.card.field')} autoFocus={Platform.OS === 'web'} onSubmit={() => void lookup(text)} testID="card-code" />
            </View>
            <Button testID="card-find" label={t('sanDay.card.find')} loading={scan.isPending} disabled={text.trim().length < 6} onPress={() => void lookup(text)} />
          </View>
          {Platform.OS !== 'web' && !camera && <Button testID="card-camera" label={t('sanDay.card.camera')} icon="camera" variant="soft" full onPress={() => { setScanKey((k) => k + 1); setCamera(true); }} />}
          {camera && (
            <View style={styles.cam}>
              <CodeScanner key={scanKey} hint={t('sanatorium.scanHint')} busy={scan.isPending} message={message} onCode={(raw) => void lookup(raw)} onRetry={() => setMessage(null)} />
              <Button label={t('common.cancel')} variant="ghost" onPress={() => setCamera(false)} testID="card-camera-close" />
            </View>
          )}
          {!camera && !!message && <Text variant="label" tone="danger" testID="card-error">{message}</Text>}
          {card && <CardView card={card} readOnly={readOnly} busyId={busyId} anyBusy={flight.pending} onDone={(i) => void done(i)} onNext={next} />}
        </View>
      )}
    </Screen>
  );
}

function CardView({ card, readOnly, busyId, anyBusy, onDone, onNext }: { card: CardScanResult; readOnly: boolean; busyId: number | null; anyBusy: boolean; onDone: (i: ScanItem) => void; onNext: () => void }) {
  const { t } = useTranslation();
  const al = card.guest.allergies?.trim();
  return (
    <View style={styles.stack} testID="card-result">
      <Card>
        <Text variant="title" testID="card-guest">{card.guest.full_name}</Text>
        {!!card.room_number && <Text variant="caption" tone="muted">{`${t('sanatorium.room')} ${card.room_number}`}</Text>}
        {!!al && <Badge label={`${t('sanStaff.my.allergy')}: ${al}`} tone="danger" testID="card-allergy" />}
      </Card>
      {card.items.length === 0 && <EmptyState title={t('sanDay.card.nothing')} />}
      {card.items.map((p) => {
        const times = (p.sessions_today ?? []).map((x) => fmtTime(x.starts_at)).join(', ');
        const finished = p.status === 'done';
        return (
          <Card key={p.id} testID={`card-item-${p.id}`}>
            <Text variant="heading">{p.name}</Text>
            <Text variant="caption" tone="muted">{[times, p.time_text, p.place].filter(Boolean).join(' · ')}</Text>
            <View style={styles.progress}>
              <ProgressBar value={p.sessions_total ? p.sessions_done / p.sessions_total : 0} />
              <Text variant="caption" tone="muted">{`${p.sessions_done}/${p.sessions_total} ${t('sanatorium.sessions')}`}</Text>
            </View>
            {p.done_today && <Badge label={t('sanDay.card.doneToday')} tone="success" testID={`card-done-${p.id}`} />}
            {!readOnly && !finished && <Button testID={`card-tick-${p.id}`} label={t('sanDay.card.done')} icon="check" size="lg" full loading={busyId === p.id} disabled={anyBusy && busyId !== p.id} onPress={() => onDone(p)} />}
          </Card>
        );
      })}
      <Button testID="card-next" label={t('sanDay.card.next')} variant="soft" full onPress={onNext} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  cam: { height: 420, gap: 8 },
  progress: { marginVertical: 8, gap: 4 },
});
