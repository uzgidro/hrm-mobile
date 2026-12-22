import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useQueries, useQuery } from '@tanstack/react-query';
import { getApiErrorMessage } from '@/api/errors';
import { toast } from '@/lib/toast';
import type { User, WorkspaceCardFull, WorkspaceColumn } from '@/types';
import { Badge, Button, ListRow, Sheet, Text } from '@/ui';
import { useMoveCard, useReorderCards } from '../api/mutations';
import { columnCardsQuery } from '../api/queries';
import { orderCards, reorderPlan, type PositionPatch } from '../boardRules';
import { cardRights } from '../permissions';
import { ColorDot } from './Swatches';

/** Column picker plus the place inside the current column. */
export function MoveCardSheet({
  card,
  columns,
  user,
  onClose,
}: {
  card: WorkspaceCardFull;
  columns: WorkspaceColumn[];
  user: User | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const move = useMoveCard();
  const reorder = useReorderCards();
  const columnId = card.column_id ?? 0;
  const { data: siblings = [] } = useQuery(columnCardsQuery(columnId));
  // Loaded so the optimistic move has a target list to append to.
  useQueries({ queries: columns.filter((c) => c.id !== columnId).map((c) => columnCardsQuery(c.id)) });
  const index = orderCards(siblings).findIndex((c) => c.id === card.id);
  const busy = move.isPending || reorder.isPending;

  // Numbering may touch neighbouring cards, and the server checks the move right on each one.
  const planFor = (step: -1 | 1): PositionPatch[] | null => {
    const plan = reorderPlan(siblings, card.id, step);
    const allowed = plan?.every((p) => cardRights(siblings.find((c) => c.id === p.id), user).work);
    return allowed ? plan : null;
  };
  const up = planFor(-1);
  const down = planFor(1);

  const fail = (e: unknown) => toast.error(getApiErrorMessage(e, t('projects.moveError')));
  const moveTo = (to: number) => {
    // mutateAsync: this sheet closes at once, and `mutate` callbacks die with it.
    move.mutateAsync({ card, from: columnId, to }).catch(fail);
    onClose();
  };
  const shift = (patches: PositionPatch[]) => void reorder.mutateAsync({ columnId, patches }).catch(fail);

  return (
    <Sheet visible onClose={onClose} title={t('projects.moveCard')} scroll>
      <View style={styles.body}>
        {columns.map((col) => (
          <ListRow
            key={col.id}
            testID={`move-to-${col.id}`}
            title={col.name || t('projects.columnFallback')}
            titleLines={2}
            left={<ColorDot color={col.color} />}
            right={col.id === columnId ? <Badge tone="brand" label={t('projects.currentColumn')} /> : undefined}
            onPress={col.id === columnId || busy ? undefined : () => moveTo(col.id)}
          />
        ))}
        {index >= 0 && siblings.length > 1 && (
          <>
            <Text variant="label" tone="muted">
              {t('projects.placeInColumn', { number: index + 1, total: siblings.length })}
            </Text>
            <View style={styles.row}>
              <Button testID="move-up" style={styles.flex} variant="soft" icon="arrowUp" label={t('projects.moveUp')} disabled={!up || busy} onPress={() => up && shift(up)} />
              <Button testID="move-down" style={styles.flex} variant="soft" icon="arrowDown" label={t('projects.moveDown')} disabled={!down || busy} onPress={() => down && shift(down)} />
            </View>
          </>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 8, paddingBottom: 8 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
});
