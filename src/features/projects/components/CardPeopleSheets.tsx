import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { FormInput } from '@/components/FormInput';
import { Icon } from '@/components/Icon';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import type { Employee, WorkspaceCardFull, WorkspaceLabel } from '@/types';
import { Avatar, Button, EmptyState, ListRow, SearchField, Sheet, Text } from '@/ui';
import { foldText } from '@/utils/searchFold';
import { useCreateLabel, useSetCardLabel, useSetCardMember } from '../api/mutations';
import { BOARD_SWATCHES } from '../boardRules';
import { ColorDot, Swatches } from './Swatches';

function useToggle() {
  const { t } = useTranslation();
  return async (on: boolean, name: string, run: () => Promise<unknown>) => {
    if (!on) {
      const ok = await confirm({
        title: t('projects.removeTitle'),
        message: t('projects.removeMessage', { name }),
        confirmLabel: t('projects.remove'),
        cancelLabel: t('common.cancel'),
        destructive: true,
      });
      if (!ok) return;
    }
    try {
      await run();
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('projects.actionError')));
    }
  };
}

/** Candidates are the project's members, as on the web. */
export function CardMembersSheet({
  card,
  candidates,
  onClose,
}: {
  card: WorkspaceCardFull;
  candidates: Employee[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const set = useSetCardMember(card.id);
  const toggle = useToggle();
  const [q, setQ] = useState('');

  const assigned = (card.members ?? []).flatMap((m) => (m.member ? [m.member] : []));
  const picked = new Set(assigned.map((m) => m.id));
  // Someone who has left the project stays listed so they can still be removed.
  const people = [...candidates, ...assigned.filter((a) => !candidates.some((p) => p.id === a.id))];
  const shown = people.filter((p) => foldText(p.legal_name ?? '').includes(foldText(q.trim())));

  return (
    <Sheet visible onClose={onClose} title={t('projects.assignees')} scroll>
      <View style={styles.body}>
        <SearchField value={q} onChangeText={setQ} placeholder={t('common.search')} />
        {shown.length === 0 ? (
          <EmptyState icon="users" title={t('projects.noPeople')} />
        ) : (
          shown.map((p) => (
            <ListRow
              key={p.id}
              testID={`card-member-${p.id}`}
              title={p.legal_name}
              titleLines={2}
              left={<Avatar name={p.legal_name} uri={p.photo_path} thumb={p.photo_thumb_path} size={32} />}
              right={picked.has(p.id) ? <Icon name="check" size={18} color={c.brandStrong} /> : undefined}
              onPress={
                set.isPending
                  ? undefined
                  : () => void toggle(!picked.has(p.id), p.legal_name, () => set.mutateAsync({ id: p.id, on: !picked.has(p.id) }))
              }
            />
          ))
        )}
      </View>
    </Sheet>
  );
}

export function CardLabelsSheet({
  card,
  labels,
  workspaceId,
  onClose,
}: {
  card: WorkspaceCardFull;
  labels: WorkspaceLabel[];
  workspaceId: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const set = useSetCardLabel(card.id);
  const create = useCreateLabel(card.id, workspaceId);
  const toggle = useToggle();
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(BOARD_SWATCHES[0]);
  const picked = new Set((card.labels ?? []).map((l) => l.label?.id));

  const add = async () => {
    try {
      await create.mutateAsync({ name, color });
      setName('');
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('errors.saveFailed')));
    }
  };

  return (
    <Sheet visible onClose={onClose} title={t('projects.labels')} scroll>
      <View style={styles.body}>
        {labels.length === 0 && <Text variant="body" tone="subtle">{t('projects.noLabels')}</Text>}
        {labels.map((l) => (
          <ListRow
            key={l.id}
            testID={`card-label-${l.id}`}
            title={l.name ?? ''}
            titleLines={2}
            left={<ColorDot color={l.color} />}
            right={picked.has(l.id) ? <Icon name="check" size={18} color={c.brandStrong} /> : undefined}
            onPress={
              set.isPending
                ? undefined
                : () => void toggle(!picked.has(l.id), l.name ?? '', () => set.mutateAsync({ id: l.id, on: !picked.has(l.id) }))
            }
          />
        ))}
        <View>
          <FormInput testID="label-name" label={t('projects.newLabel')} value={name} onChangeText={setName} maxLength={50} />
          <Swatches value={color} onChange={setColor} />
        </View>
        <Button
          testID="label-create"
          variant="soft"
          icon="plus"
          label={t('projects.createLabel')}
          loading={create.isPending}
          disabled={!name.trim() || !workspaceId}
          onPress={() => void add()}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: 10, paddingBottom: 8 } });
