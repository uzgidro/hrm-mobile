// Co-executors of one job (web v2 StepPanel): who works it alongside the executor,
// adding one, taking off the one I added, or rejecting it with a reason (ijro).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { PickerModal } from '@/components/PickerModal';
import { confirm } from '@/lib/confirm';
import { useEmployeeOptionsPicker } from '@/lib/useInfinitePicker';
import { Button, IconButton, SelectField, Text } from '@/ui';
import { addCoexecutor, removeCoexecutor } from '../api/mutations';
import { coexecutorAction, type ChronoCoexecutor, type ChronoStep } from '../utils/chrono';
import { PersonLine } from './PersonLine';
import { NoteForm } from './TaskParts';

export function CoexecutorsBlock({
  step,
  busy,
  run,
}: {
  step: ChronoStep;
  busy: boolean;
  /** Runs the write with the sheet's toasts; rejects when the server refuses. */
  run: (write: () => Promise<unknown>, ok: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<{ id: number; name: string } | null>(null);
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState<number | null>(null);
  const options = useEmployeeOptionsPicker(search, { enabled: picking });
  const list = step.coexecutors ?? [];
  if (!list.length && !step.can_add_coexecutor) return null;

  const taken = new Set([step.assignee?.id, ...list.map((c) => c.employee?.id)]);
  const rows = options.rows.filter((r) => !taken.has(r.id));

  const take = async (c: ChronoCoexecutor) => {
    const id = c.employee?.id;
    if (!id) return;
    if (coexecutorAction(c) === 'reject') return setRejecting(rejecting === id ? null : id);
    const ok = await confirm({
      title: t('chrono.removeCoexecutor'),
      message: t('chrono.removeCoexecutorConfirm', { name: c.employee?.legal_name ?? '' }),
      confirmLabel: t('chrono.removeCoexecutor'),
      cancelLabel: t('common.cancel'),
      icon: 'close',
      destructive: true,
    });
    if (ok) await run(() => removeCoexecutor(step.id, id), 'chrono.coexecutorRemoved').catch(() => undefined);
  };

  const add = () => {
    if (!picked) return;
    void run(() => addCoexecutor(step.id, picked.id, reason), 'chrono.coexecutorAdded')
      .then(() => {
        setAdding(false);
        setPicked(null);
        setReason('');
      })
      .catch(() => undefined);
  };

  return (
    <View style={styles.gap}>
      <Text variant="caption" tone="subtle">
        {t('chrono.coexecutors')}
      </Text>
      {list.map((c, i) => {
        const id = c.employee?.id;
        const action = coexecutorAction(c);
        return (
          <View key={id ?? i} style={styles.gap}>
            <View style={styles.row}>
              <View style={styles.flex}>
                <PersonLine p={c.employee} note={c.reason} size={28} />
                {!!c.added_by?.legal_name && (
                  <Text variant="caption" tone="subtle">
                    {t('chrono.coexecutorAddedBy', { name: c.added_by.legal_name })}
                  </Text>
                )}
              </View>
              {!!action && !!id && (
                <IconButton
                  icon="close"
                  disabled={busy}
                  testID={`coexecutor-remove-${id}`}
                  accessibilityLabel={t(action === 'remove' ? 'chrono.removeCoexecutor' : 'chrono.rejectCoexecutor')}
                  onPress={() => void take(c)}
                />
              )}
            </View>
            {!!id && rejecting === id && (
              <NoteForm
                label={t('chrono.rejectCoexecutorReason')}
                required
                danger
                submitLabel={t('chrono.rejectCoexecutor')}
                busy={busy}
                onSubmit={(note) =>
                  run(() => removeCoexecutor(step.id, id, note), 'chrono.coexecutorRejected').then(() => setRejecting(null))
                }
              />
            )}
          </View>
        );
      })}
      {step.can_add_coexecutor && !adding && (
        <Button label={t('chrono.addCoexecutor')} icon="plus" variant="ghost" onPress={() => setAdding(true)} />
      )}
      {step.can_add_coexecutor && adding && (
        <View style={styles.gap}>
          <SelectField
            label={t('chrono.coexecutorEmployee')}
            value={picked?.name}
            placeholder={t('chrono.coexecutorPick')}
            onPress={() => setPicking(true)}
            testID="coexecutor-pick"
          />
          <FormInput label={t('chrono.coexecutorReason')} value={reason} onChangeText={setReason} multiline />
          <Text variant="caption" tone="subtle">
            {t('chrono.coexecutorJobHint')}
          </Text>
          <Button label={t('chrono.addCoexecutor')} disabled={!picked} loading={busy} onPress={add} full testID="coexecutor-add" />
          <Button label={t('common.cancel')} variant="neutral" onPress={() => setAdding(false)} />
        </View>
      )}
      <PickerModal
        visible={picking}
        title={t('chrono.coexecutorPick')}
        options={rows.map((r) => ({
          value: r.id,
          label: r.legal_name ?? `#${r.id}`,
          subLabel: [r.job_position_name, r.organization_name].filter(Boolean).join(' · ') || undefined,
          photo: r.photo_path,
        }))}
        loading={options.loading}
        loadingMore={options.loadingMore}
        onEndReached={options.onEndReached}
        onSearchChange={setSearch}
        selected={picked?.id ?? null}
        onClose={() => setPicking(false)}
        onSelect={(value) => {
          const r = rows.find((x) => x.id === value);
          if (r) setPicked({ id: r.id, name: r.legal_name ?? `#${r.id}` });
          setPicking(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
