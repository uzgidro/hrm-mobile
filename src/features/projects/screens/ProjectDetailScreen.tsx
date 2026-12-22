import { useMemo, useState } from 'react';
import { View, ScrollView, StyleSheet, ActivityIndicator, TouchableOpacity, Modal } from 'react-native';
import { Text, TextInput } from '@/ui/scaled';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useAuthStore } from '@/store/authStore';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { useBreakpoint } from '@/utils/responsive';
import { ScreenHeader, HeaderAction } from '@/components/ScreenHeader';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { LoadingView, EmptyState, ErrorState } from '@/components/StateViews';
import { EmployeeAvatar } from '@/components/EmployeeAvatar';
import { getApiErrorMessage } from '@/api/errors';
import { confirm } from '@/lib/confirm';
import type { Workspace, WorkspaceCard, WorkspaceColumn } from '@/types';
import { workspaceDetailQuery, columnCardsQuery } from '../api/queries';
import {
  useCreateColumn, useCreateCard, useToggleCardComplete, useDeleteWorkspace,
} from '../api/mutations';
import { toast } from '@/lib/toast';
import { IconButton } from '@/ui';
import { canCreateCard, cardRights, isBoardOwner } from '../permissions';
import { checklistProgress } from '../boardRules';
import { ColumnSheet } from '../components/ColumnSheet';
import { goBackOr } from '@/lib/goBack';

export default function LoyihaDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const workspaceId = Number(id);
  const { user } = useAuthStore();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const bp = useBreakpoint();
  // Tablet-landscape only: lay the board out as a horizontally-scrolling row
  // of wider tracks (several columns visible at once) instead of the phone's
  // single-track vertical stack. Portrait tablet and phone are unchanged.
  const isBoardLandscape = bp.isTablet && bp.isLandscape;

  const [modal, setModal] = useState<null | { type: 'column' } | { type: 'card'; columnId: number }>(null);
  const [field1, setField1] = useState('');
  const [field2, setField2] = useState('');
  const [busy, setBusy] = useState(false);
  // Save error stays INSIDE the open modal (a toast renders beneath an RN Modal).
  const [modalError, setModalError] = useState<string | null>(null);

  const [editingColumn, setEditingColumn] = useState<WorkspaceColumn | null>(null);
  const createColumn = useCreateColumn(workspaceId);
  const createCard = useCreateCard();
  const toggleCard = useToggleCardComplete();
  const deleteWs = useDeleteWorkspace();

  // A deleted board's query was dropped from the cache (`afterWorkspaceDeleted`);
  // this still-mounted screen must not re-create and refetch it (404 → a stray
  // error toast, QA 2026-10-05). The last data stays while the stack pops.
  const deleted = deleteWs.isSuccess;
  const { data: ws, isLoading, isError, refetch } = useQuery({
    ...workspaceDetailQuery(workspaceId),
    enabled: !!workspaceId && !deleted,
    placeholderData: deleted ? (prev: Workspace | undefined) => prev : undefined,
  });

  const columns = useMemo(() => (ws?.columns ?? []).filter((c) => !c.is_archived), [ws]);

  const cardQueries = useQueries({
    queries: columns.map((col) => columnCardsQuery(col.id)),
  });

  const members = ws?.members ?? [];
  const owner = isBoardOwner(ws, user);
  const canAddCard = canCreateCard(user);

  const openColumn = () => { setField1(''); setModalError(null); setModal({ type: 'column' }); };
  const openCard = (columnId: number) => { setField1(''); setField2(''); setModalError(null); setModal({ type: 'card', columnId }); };

  const submitModal = async () => {
    if (!field1.trim() || !modal) return;
    setModalError(null);
    setBusy(true);
    try {
      if (modal.type === 'column') {
        await createColumn.mutateAsync(field1.trim());
      } else {
        await createCard.mutateAsync({
          title: field1.trim(),
          description: field2.trim() || undefined,
          column_id: modal.columnId,
        });
      }
      setModal(null);
    } catch (e) {
      setModalError(getApiErrorMessage(e, t('errors.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const toggleComplete = async (card: WorkspaceCard, columnId: number) => {
    try {
      await toggleCard.mutateAsync({ card, columnId });
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('projects.toggleError')));
    }
  };

  const onDelete = async () => {
    const ok = await confirm({
      title: t('projects.deleteTitle'),
      message: t('projects.deleteConfirm'),
      confirmLabel: t('projects.deleteYes'),
      cancelLabel: t('common.cancel'),
      icon: 'trash',
      destructive: true,
    });
    if (!ok) return;
    deleteWs.mutate(workspaceId, {
      onSuccess: () => goBackOr('/loyihalar'),
      onError: (e) => toast.error(getApiErrorMessage(e, t('projects.deleteError'))),
    });
  };

  // Renders a single column's header/cards/add-card-button. Shared by the
  // phone vertical stack and the tablet-landscape horizontal row so the
  // kanban logic (drag-free reorder isn't a thing here, but statuses/cards/
  // completion toggling) has exactly one render path regardless of layout.
  const renderColumn = (col: (typeof columns)[number], idx: number) => {
    const cards = (cardQueries[idx]?.data ?? []) as WorkspaceCard[];
    const loading = cardQueries[idx]?.isLoading;
    return (
      <View key={col.id} style={[styles.column, isBoardLandscape && styles.columnLandscape]}>
        <View style={styles.columnHeader}>
          <View style={[styles.colDot, { backgroundColor: col.color || colors.primary }]} />
          <Text style={styles.columnName} numberOfLines={1} grow>{col.name || t('projects.columnFallback')}</Text>
          <Text style={styles.columnCount}>{cards.length}</Text>
          {owner && (
            <IconButton testID={`column-edit-${col.id}`} icon="edit" accessibilityLabel={t('projects.editColumn')} onPress={() => setEditingColumn(col)} />
          )}
        </View>
        {cardQueries[idx]?.isError ? (
          <ErrorState title={t('projects.cardsLoadError')} onRetry={() => cardQueries[idx]?.refetch()} />
        ) : loading ? (
          <ActivityIndicator style={{ marginVertical: 12 }} color={colors.primary} />
        ) : (
          cards.map((cd) => (
            <View key={cd.id} style={[styles.taskCard, cd.is_completed && styles.taskDone]}>
              <TouchableOpacity
                testID={`card-toggle-${cd.id}`}
                onPress={() => toggleComplete(cd, col.id)}
                disabled={toggleCard.isPending || !cardRights(cd, user).status}
                hitSlop={12}
                accessibilityRole="checkbox"
                accessibilityLabel={cd.title || t('projects.taskFallback')}
                accessibilityState={{ checked: !!cd.is_completed }}
                style={[styles.checkbox, cd.is_completed && styles.checkboxOn]}
              >
                {cd.is_completed && <Icon name="check" size={13} color={colors.onPrimary} />}
              </TouchableOpacity>
              <TouchableOpacity
                style={{ flex: 1 }}
                activeOpacity={0.7}
                onPress={() => router.push({ pathname: '/loyiha-card-detail', params: { id: String(cd.id) } })}
              >
                <Text style={[styles.taskTitle, cd.is_completed && styles.taskTitleDone]} numberOfLines={2}>
                  {cd.title || t('projects.taskFallback')}
                </Text>
                {!!cd.description && <Text style={styles.taskDesc} numberOfLines={2}>{cd.description}</Text>}
                {(!!cd.end_date || !!cd.checklist?.length) && (
                  <View style={styles.taskMeta}>
                    {!!cd.end_date && (
                      <>
                        <Icon name="calendar" size={12} color={colors.textMuted} />
                        <Text style={styles.taskDate}>{dayjs(cd.end_date).format('DD.MM.YYYY')}</Text>
                      </>
                    )}
                    {!!cd.checklist?.length && (
                      <>
                        <Icon name="checklist" size={12} color={colors.textMuted} />
                        <Text style={styles.taskDate}>{`${checklistProgress(cd.checklist).done}/${cd.checklist.length}`}</Text>
                      </>
                    )}
                  </View>
                )}
              </TouchableOpacity>
            </View>
          ))
        )}
        {canAddCard && (
          <TouchableOpacity style={styles.addCardBtn} onPress={() => openCard(col.id)} activeOpacity={0.8}>
            <Icon name="plus" size={15} color={colors.textSecondary} />
            <Text style={styles.addCardText}>{t('projects.taskAdd')}</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <Screen edges={['top']} maxWidth={isBoardLandscape ? 'full' : undefined}>
      <ScreenHeader
        title={ws?.name || t('projects.nameFallback')}
        right={
          owner ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <HeaderAction icon="edit" accessibilityLabel={t('projects.editTitle')} onPress={() => router.push({ pathname: '/loyiha-form', params: { id: String(workspaceId) } })} />
              <HeaderAction icon="trash" onPress={onDelete} color={colors.error} disabled={deleteWs.isPending} accessibilityLabel={t('projects.deleteTitle')} />
            </View>
          ) : undefined
        }
      />
      {isError && !ws ? (
        <ErrorState title={t('projects.boardLoadError')} onRetry={() => refetch()} />
      ) : isLoading || !ws ? (
        <LoadingView />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {!!ws.description && (
            <View style={styles.card}><Text style={styles.desc}>{ws.description}</Text></View>
          )}

          {members.length > 0 && (
            <>
              <Text style={styles.sectionLabel}>{t('projects.membersTitle', { count: members.length })}</Text>
              <View style={styles.card}>
                <View style={styles.memberWrap}>
                  {members.map((m, i) => (
                    <View key={m.id ?? i} style={styles.memberChip}>
                      <EmployeeAvatar emp={m.member ?? {}} size={26} />
                      <Text style={styles.memberName} numberOfLines={1} grow>{m.member?.legal_name || t('projects.memberFallback')}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </>
          )}

          <View style={styles.colHeaderRow}>
            <Text style={styles.sectionLabel}>{t('projects.columnsTitle')}</Text>
            {owner && (
              <TouchableOpacity style={styles.addColBtn} onPress={openColumn} activeOpacity={0.8} hitSlop={8}>
                <Icon name="plus" size={15} color={colors.primary} />
                <Text style={styles.addColText}>{t('projects.columnAdd')}</Text>
              </TouchableOpacity>
            )}
          </View>

          {columns.length === 0 ? (
            <EmptyState icon="board" title={t('projects.columnsEmpty')} />
          ) : isBoardLandscape ? (
            // Tablet landscape: a horizontally-scrolling row of wider tracks so
            // several columns are visible at once instead of one cramped
            // full-width column per screen.
            <ScrollView
              testID="projects-board-scroll"
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.boardRow}
            >
              {columns.map((col, idx) => renderColumn(col, idx))}
            </ScrollView>
          ) : (
            columns.map((col, idx) => renderColumn(col, idx))
          )}
          <View style={{ height: 24 }} />
        </ScrollView>
      )}

      {editingColumn && <ColumnSheet column={editingColumn} onClose={() => setEditingColumn(null)} />}

      {/* Add column / card modal */}
      <Modal visible={!!modal} transparent animationType="fade" onRequestClose={() => setModal(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{modal?.type === 'column' ? t('projects.newColumn') : t('projects.newTask')}</Text>
            <TextInput
              style={styles.modalInput}
              value={field1}
              onChangeText={setField1}
              placeholder={modal?.type === 'column' ? t('projects.columnNamePlaceholder') : t('projects.taskTitlePlaceholder')}
              placeholderTextColor={colors.textMuted}
              autoFocus
            />
            {modal?.type === 'card' && (
              <TextInput
                style={[styles.modalInput, styles.modalMultiline]}
                value={field2}
                onChangeText={setField2}
                placeholder={t('projects.taskDescPlaceholder')}
                placeholderTextColor={colors.textMuted}
                multiline
              />
            )}
            {!!modalError && <Text style={styles.modalError} testID="project-modal-error">{modalError}</Text>}
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setModal(null)} disabled={busy}>
                <Text style={styles.modalCancelText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.modalSave, (busy || !field1.trim()) && { opacity: 0.5 }]} onPress={submitModal} disabled={busy || !field1.trim()}>
                {busy ? <ActivityIndicator color={colors.onPrimary} size="small" /> : <Text style={styles.modalSaveText}>{t('common.save')}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24 },

    card: { backgroundColor: c.card, borderRadius: 16, borderWidth: 2, borderBottomWidth: 4, borderColor: c.cardBorder, padding: 16, marginBottom: 12 },
    desc: { fontSize: 14, color: c.textSecondary, lineHeight: 20, ...ff('700') },

    sectionLabel: { fontSize: 12, ...ff('800'), color: c.textMuted, textTransform: 'uppercase', letterSpacing: 0.6, marginLeft: 4 },
    colHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, marginTop: 4 },
    addColBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.primarySoft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
    addColText: { fontSize: 13, color: c.primary, ...ff('800') },

    memberWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    memberChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.bg, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 4, paddingRight: 12, borderWidth: 2, borderColor: c.cardBorder },
    memberName: { fontSize: 12, color: c.text, ...ff('700'), maxWidth: 130 },

    // Tablet-landscape board row: tracks sit side by side and scroll
    // horizontally instead of stacking full-width down the screen.
    boardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingBottom: 12 },

    column: { backgroundColor: c.card, borderRadius: 16, borderWidth: 2, borderColor: c.cardBorder, padding: 12, marginBottom: 12 },
    // Fixed, wider track width so 2-3+ columns are visible at once on a
    // landscape tablet without shrinking to fit the whole board.
    columnLandscape: { width: 320, marginBottom: 0 },
    columnHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
    colDot: { width: 10, height: 10, borderRadius: 5 },
    columnName: { flex: 1, fontSize: 15, ...ff('800'), color: c.text },
    columnCount: { fontSize: 12, ...ff('800'), color: c.textMuted, backgroundColor: c.bg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },

    taskCard: { flexDirection: 'row', gap: 10, backgroundColor: c.bg, borderRadius: 12, borderWidth: 2, borderBottomWidth: 4, borderColor: c.cardBorder, padding: 12, marginTop: 8 },
    taskDone: { opacity: 0.7 },
    checkbox: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, borderColor: c.cardBorder, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
    checkboxOn: { backgroundColor: c.success, borderColor: c.success },
    taskTitle: { fontSize: 14, ...ff('700'), color: c.text },
    taskTitleDone: { textDecorationLine: 'line-through', color: c.textSecondary },
    taskDesc: { fontSize: 12, color: c.textSecondary, lineHeight: 17, marginTop: 4, ...ff('700') },
    taskMeta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
    taskDate: { fontSize: 12, color: c.textMuted, ...ff('700') },

    addCardBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, marginTop: 8, borderRadius: 10, borderWidth: 2, borderColor: c.cardBorder, borderStyle: 'dashed' },
    addCardText: { fontSize: 13, color: c.textSecondary, ...ff('700') },

    modalOverlay: { flex: 1, backgroundColor: c.overlay, justifyContent: 'center', paddingHorizontal: 28 },
    modalCard: { backgroundColor: c.card, borderRadius: 18, padding: 18 },
    modalTitle: { fontSize: 17, ...ff('900'), color: c.text, marginBottom: 14 },
    modalError: { fontSize: 13, color: c.error, marginBottom: 10, ...ff('700') },
    modalInput: { minHeight: 46, backgroundColor: c.bg, borderWidth: 2, borderColor: c.cardBorder, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: c.text, marginBottom: 10, ...ff('700') },
    modalMultiline: { minHeight: 80, textAlignVertical: 'top' },
    modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
    modalCancel: { flex: 1, paddingVertical: 13, borderRadius: 12, backgroundColor: c.bg, borderWidth: 2, borderColor: c.cardBorder, alignItems: 'center' },
    modalCancelText: { fontSize: 15, ...ff('800'), color: c.textSecondary },
    modalSave: { flex: 1, paddingVertical: 13, borderRadius: 12, backgroundColor: c.primary, alignItems: 'center' },
    modalSaveText: { fontSize: 15, ...ff('800'), color: c.onPrimary },
  });
