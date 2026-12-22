import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { FormInput } from '@/components/FormInput';
import { KeyboardAvoider } from '@/components/KeyboardAvoider';
import { confirm } from '@/lib/confirm';
import { goBackOr } from '@/lib/goBack';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import type { CardComment, WorkspaceCardFull } from '@/types';
import { Avatar, Badge, Button, Card, ErrorState, ListRow, LoadingView, PageHeader, Screen, Text } from '@/ui';
import { cardDetailQuery, cardCommentsQuery, columnQuery, workspaceDetailQuery } from '../api/queries';
import { useCardActions } from '../hooks/useCardActions';
import { useCreateCardComment, useDeleteCard, useToggleCardComplete } from '../api/mutations';
import { cardStatus } from '../cardStatus';
import { cardRights } from '../permissions';
import { AttachmentsCard } from '../components/AttachmentsCard';
import { CardEditSheet } from '../components/CardEditSheet';
import { CardLabelsSheet, CardMembersSheet } from '../components/CardPeopleSheets';
import { ChecklistCard } from '../components/ChecklistCard';
import { MoveCardSheet } from '../components/MoveCardSheet';
import { ColorDot } from '../components/Swatches';

type OpenSheet = null | 'edit' | 'move' | 'members' | 'labels';

export default function CardDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const cardId = Number(id);
  const user = useAuthStore((s) => s.user);
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const remove = useDeleteCard();

  // A deleted card must not be fetched again by this still-mounted screen.
  const { data: card, isLoading, isError, refetch } = useQuery({
    ...cardDetailQuery(cardId),
    enabled: !!cardId && !remove.isSuccess,
  });
  const comments = useQuery({ ...cardCommentsQuery(cardId), enabled: !!cardId && !remove.isSuccess });
  // Kept while a move is in flight, so the pickers do not blink.
  const column = useQuery({ ...columnQuery(card?.column_id ?? 0), placeholderData: keepPreviousData });
  const workspaceId = column.data?.workspace_id ?? 0;
  const workspace = useQuery(workspaceDetailQuery(workspaceId));
  const columns = (workspace.data?.columns ?? []).filter((c) => !c.is_archived);
  const currentColumn = columns.find((c) => c.id === card?.column_id) ?? column.data;

  const rights = cardRights(card, user);
  const { busy, reject } = useCardActions(cardId, refetch);
  const toggle = useToggleCardComplete();

  const [commentText, setCommentText] = useState('');
  const createComment = useCreateCardComment(cardId);
  const sendComment = () => {
    const text = commentText.trim();
    if (!text || createComment.isPending) return;
    createComment.mutate(text, { onSuccess: () => setCommentText('') });
  };

  const toggleDone = (current: WorkspaceCardFull) =>
    toggle.mutate(
      { card: current, columnId: current.column_id ?? 0 },
      { onError: (e) => toast.error(getApiErrorMessage(e, t('projects.toggleError'))) }
    );

  const onDelete = async () => {
    const ok = await confirm({
      title: t('projects.cardDeleteTitle'),
      message: t('projects.removeMessage', { name: card?.title ?? '' }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      icon: 'trash',
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(cardId, {
      onSuccess: () => {
        toast.success(t('projects.cardDeleted'));
        goBackOr('/loyihalar');
      },
      onError: (e) => toast.error(getApiErrorMessage(e, t('projects.actionError'))),
    });
  };

  const status = card ? cardStatus(card) : 'active';
  const statusMeta = {
    active: { label: t('projects.statusActive'), tone: 'brand' },
    completed: { label: t('projects.statusCompleted'), tone: 'success' },
    rejected: { label: t('projects.statusRejected'), tone: 'danger' },
  } as const;

  const body = () => {
    // After a delete the query is gone; show loading, not an error, while the screen closes.
    if (isLoading || remove.isSuccess) return <LoadingView />;
    if (isError || !card) return <ErrorState title={t('projects.cardLoadError')} onRetry={() => refetch()} />;
    return (
      <View style={styles.list}>
        <Card>
          <View style={styles.block}>
            <Badge label={statusMeta[status].label} tone={statusMeta[status].tone} />
            <Text variant="title">{card.title || t('projects.taskFallback')}</Text>
            {!!card.description && <Text variant="body" tone="muted">{card.description}</Text>}
            {!!card.priority && (
              <Text variant="label" tone="muted">{`${t('projects.priority')}: ${t(`projects.priority${card.priority as 1}`)}`}</Text>
            )}
            {!!card.start_date && (
              <Text variant="label" tone="muted">{`${t('projects.startDate')}: ${dayjs(card.start_date).format('DD.MM.YYYY')}`}</Text>
            )}
            {!!card.end_date && (
              <Text variant="label" tone="muted">{`${t('projects.endDate')}: ${dayjs(card.end_date).format('DD.MM.YYYY')}`}</Text>
            )}
            {rights.edit && (
              <Button testID="card-edit" variant="soft" icon="edit" label={t('common.edit')} onPress={() => setSheet('edit')} />
            )}
          </View>
        </Card>

        {!!currentColumn && (
          <Card title={t('projects.columnFallback')} icon="board">
            <ListRow
              testID="card-column"
              title={currentColumn.name || t('projects.columnFallback')}
              titleLines={2}
              left={<ColorDot color={currentColumn.color} />}
              subtitle={rights.work ? t('projects.moveCard') : undefined}
              chevron={rights.work}
              onPress={rights.work && columns.length > 0 ? () => setSheet('move') : undefined}
            />
          </Card>
        )}

        {(rights.edit || (card.members?.length ?? 0) > 0) && (
          <Card title={t('projects.assignees')} icon="users">
            {(card.members ?? []).map((m) => (
              <ListRow
                key={m.id ?? m.member?.id}
                title={m.member?.legal_name ?? t('projects.memberFallback')}
                titleLines={2}
                left={<Avatar name={m.member?.legal_name ?? ''} uri={m.member?.photo_path} thumb={m.member?.photo_thumb_path} size={32} />}
              />
            ))}
            {rights.edit && (
              <Button testID="card-members" variant="soft" size="md" icon="users" label={t('projects.changeAssignees')} disabled={!workspace.data} onPress={() => setSheet('members')} />
            )}
          </Card>
        )}

        {(rights.edit || (card.labels?.length ?? 0) > 0) && (
          <Card title={t('projects.labels')} icon="filter">
            {(card.labels ?? []).map((l, i) => (
              <ListRow key={l.label?.id ?? i} title={l.label?.name ?? ''} titleLines={2} left={<ColorDot color={l.label?.color} />} />
            ))}
            {rights.edit && (
              <Button testID="card-labels" variant="soft" size="md" icon="edit" label={t('projects.changeLabels')} disabled={!workspace.data} onPress={() => setSheet('labels')} />
            )}
          </Card>
        )}

        <ChecklistCard card={card} canWork={rights.work} />
        <AttachmentsCard card={card} canWork={rights.work} />

        <Card title={t('projects.commentsTitle')} icon="doc">
          {comments.isError ? (
            <ErrorState title={t('projects.commentsLoadError')} onRetry={() => comments.refetch()} />
          ) : (comments.data ?? []).length === 0 ? (
            <Text variant="body" tone="subtle">{t('projects.commentsEmpty')}</Text>
          ) : (
            (comments.data ?? []).map((c: CardComment) => (
              <View key={c.id} style={styles.comment}>
                <Text variant="label">{c.author?.legal_name ?? '—'}</Text>
                <Text variant="body" tone="muted">{c.text ?? ''}</Text>
                {!!c.created_at && <Text variant="caption" tone="subtle">{dayjs(c.created_at).format('DD.MM.YYYY HH:mm')}</Text>}
              </View>
            ))
          )}
          <FormInput testID="comment-input" label={t('projects.commentPlaceholder')} value={commentText} onChangeText={setCommentText} multiline />
          <Button testID="comment-send" variant="soft" icon="arrowUp" label={t('projects.sendComment')} loading={createComment.isPending} disabled={!commentText.trim()} onPress={sendComment} />
        </Card>

        {rights.status && (
          <View style={styles.block}>
            <Button
              testID="card-done"
              full
              variant={status === 'completed' ? 'soft' : 'primary'}
              icon={status === 'completed' ? undefined : 'check'}
              label={t(status === 'completed' ? 'projects.uncomplete' : 'projects.complete')}
              loading={toggle.isPending}
              disabled={busy}
              onPress={() => toggleDone(card)}
            />
            {status !== 'rejected' && (
              <Button testID="card-reject" full variant="dangerGhost" icon="close" label={t('projects.reject')} disabled={busy || toggle.isPending} onPress={reject} />
            )}
          </View>
        )}
        {rights.edit && (
          <Button testID="card-delete" full variant="dangerGhost" icon="trash" label={t('projects.cardDeleteTitle')} loading={remove.isPending} onPress={() => void onDelete()} />
        )}
      </View>
    );
  };

  const close = () => setSheet(null);

  return (
    <KeyboardAvoider>
      <Screen edges={['top', 'bottom', 'left', 'right']} persistTaps maxWidth={720}>
        <PageHeader title={t('projects.cardDetailSubtitle')} subtitle={workspace.data?.name} />
        {body()}
      </Screen>
      {!!card && sheet === 'edit' && <CardEditSheet card={card} onClose={close} />}
      {!!card && sheet === 'move' && <MoveCardSheet card={card} columns={columns} user={user} onClose={close} />}
      {!!card && sheet === 'members' && (
        <CardMembersSheet
          card={card}
          candidates={(workspace.data?.members ?? []).flatMap((m) => (m.member ? [m.member] : []))}
          onClose={close}
        />
      )}
      {!!card && sheet === 'labels' && (
        <CardLabelsSheet card={card} labels={workspace.data?.labels ?? []} workspaceId={workspaceId} onClose={close} />
      )}
    </KeyboardAvoider>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  block: { gap: 8 },
  comment: { gap: 2, paddingVertical: 8 },
});
