import { useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { Text, TextInput } from '@/ui/scaled';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useLocalSearchParams } from 'expo-router';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { LoadingView, EmptyState, ErrorState } from '@/components/StateViews';
import { PickerModal, type PickerOption } from '@/components/PickerModal';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { Badge, Button } from '@/ui';
import { useAuthStore } from '@/store/authStore';
import { isMasterAdmin } from '@/utils/roles';
import type { KpiTask } from '@/types';
import { kpiEntryQuery, entryBonusesQuery, taskStatusesQuery, myPermissionsQuery } from '../api/queries';
import { KeyboardAvoider } from '@/components/KeyboardAvoider';
import {
  useAddKpiTask, useUpdateKpiTask, useDeleteKpiTask, useSetTaskStatus, useSetTaskGrade,
  useSubmitKpiTask, useSetEntryStatus,
} from '../api/mutations';
import { isEntryLocked, canAddTaskV2, canGradeTask, factSum, entryResultDisplay, parseScore } from '../utils';
import { taskActions, statusChoices, canEnterFact, entryActions, type EntryAction } from '../permissions';
import { TaskReviewSheet } from '../components/TaskReviewSheet';
import { FactSheet } from '../components/FactSheet';
import { confirmEntryAction, ENTRY_ACTION_KEY, isReturnAction } from '../components/entryStatus';

// KPI entry detail (web KpiPage `EntryDetail`). Rights come from entry.my_access
// (filled only on this detail endpoint) plus kpi/my-permissions; the rules live
// in ../permissions. A task goes two ways, as on the web: the owner submits a
// draft and a reviewer confirms or rejects it, or whoever holds the status right
// moves it through the per-branch status catalog.
export default function KpiEntryScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const entryId = Number(id);
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  const { data: entry, isLoading, isError, refetch, isFetching } = useQuery(kpiEntryQuery(entryId));
  // Fetch the status catalog for the ENTRY's branch (web parity) — a cross-branch
  // supervisor needs the subordinate branch's statuses, not their own. Passing
  // undefined until the entry loads returns the caller's own branch catalog.
  const { data: statuses = [] } = useQuery(taskStatusesQuery(entry?.organization_branch_id ?? undefined));
  const { data: bonuses = [] } = useQuery(entryBonusesQuery(entryId));

  // New-task composer (name + optional score).
  const [newName, setNewName] = useState('');
  const [newScore, setNewScore] = useState('');
  // Inline task-name edit.
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  // Inline grade edit (task id + score string).
  const [grading, setGrading] = useState<{ id: number; score: string } | null>(null);
  // Status picker target task id.
  const [statusPickerFor, setStatusPickerFor] = useState<number | null>(null);

  const addTask = useAddKpiTask(entryId);
  const updateTask = useUpdateKpiTask();
  const deleteTask = useDeleteKpiTask();
  const setStatus = useSetTaskStatus();
  const setGrade = useSetTaskGrade();
  const submitTask = useSubmitKpiTask();
  const setEntry = useSetEntryStatus(entryId);
  const master = isMasterAdmin(useAuthStore((s) => s.user));
  const { data: perms } = useQuery(myPermissionsQuery());
  const [reviewing, setReviewing] = useState<{ task: KpiTask; approve: boolean } | null>(null);
  const [factOpen, setFactOpen] = useState(false);

  const access = entry?.my_access ?? null;
  const locked = entry ? isEntryLocked(entry) : true;
  const canGrade = canGradeTask(access);
  // Web: the grade of a new task goes to whoever may enter facts, the owner included.
  const canScoreNew = canGrade || !!access?.is_owner;
  const moves = entry ? entryActions(entry, perms) : [];
  const tasks = entry?.tasks ?? [];
  const factTotal = factSum(tasks);
  const maxPercent = entry?.indicator?.max_percent;

  const statusOptions = useMemo<PickerOption[]>(
    () => statusChoices(statuses, access, master).map((s) => ({ value: s.id, label: s.name })),
    [statuses, access, master],
  );

  const newScoreValid = newScore.trim() === '' || parseScore(newScore) != null;
  const onAdd = () => {
    const name = newName.trim();
    if (!name || addTask.isPending || !newScoreValid) return;
    addTask.mutate(
      { name, score: newScore.trim() || undefined },
      { onSuccess: () => { setNewName(''); setNewScore(''); } },
    );
  };

  const onSaveEdit = () => {
    const name = editing?.name.trim();
    if (!editing || !name || updateTask.isPending) return;
    updateTask.mutate({ id: editing.id, name }, { onSuccess: () => setEditing(null) });
  };

  // Grade is valid when parseScore accepts it (empty = 0, garbage/negative = null).
  const gradeValid = grading ? parseScore(grading.score) != null : false;
  const onSaveGrade = () => {
    if (!grading || setGrade.isPending || !gradeValid) return;
    setGrade.mutate({ id: grading.id, score: grading.score }, { onSuccess: () => setGrading(null) });
  };

  const onDeleteTask = async (task: KpiTask) => {
    const ok = await confirm({
      title: t('kpi.deleteConfirmTitle'),
      message: t('kpi.deleteConfirmMessage'),
      confirmLabel: t('kpi.deleteAction'),
      cancelLabel: t('common.cancel'),
      icon: 'trash',
      destructive: true,
    });
    if (ok) deleteTask.mutate(task.id);
  };

  const onSubmitTask = async (task: KpiTask) => {
    if (submitTask.isPending) return;
    const ok = await confirm({
      title: t('kpi.taskSubmit'),
      message: task.name ?? '',
      confirmLabel: t('kpi.taskSubmit'),
      cancelLabel: t('common.cancel'),
    });
    if (ok) submitTask.mutate(task.id, { onSuccess: () => toast.success(t('kpi.taskSubmitted')) });
  };

  const onEntryAction = async (action: EntryAction) => {
    if (setEntry.isPending || !(await confirmEntryAction(t, action, 1))) return;
    setEntry.mutate(action, { onSuccess: () => toast.success(t('kpi.statusChanged', { count: 1 })) });
  };

  const onPickStatus = (statusId: number) => {
    const taskId = statusPickerFor;
    setStatusPickerFor(null);
    if (taskId != null) setStatus.mutate({ id: taskId, statusId });
  };

  return (
    <Screen edges={['top']}>
      <ScreenHeader title={t('kpi.entryTitle')} />

      {isLoading ? (
        <LoadingView />
      ) : isError || !entry ? (
        <ErrorState title={t('kpi.loadError')} onRetry={() => refetch()} />
      ) : (
        <KeyboardAvoider>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={colors.primary} />
          }
        >
          {/* ── Summary card ── */}
          <View style={styles.card}>
            <Text style={styles.fieldLabel}>{t('kpi.indicator')}</Text>
            <Text style={styles.indicatorName}>{entry.indicator?.name || '—'}</Text>

            <View style={styles.summaryRow}>
              <Summary label={t('kpi.owner')} value={entry.employee?.legal_name || '—'} styles={styles} flex />
            </View>
            <View style={styles.summaryRow}>
              <Summary label={t('kpi.plan')} value={String(Number(entry.plan_value ?? 0))} styles={styles} />
              <Summary label={t('kpi.computedFact')} value={String(Number(entry.fact_value ?? 0))} styles={styles} />
              <Summary label={t('kpi.result')} value={entryResultDisplay(entry)} styles={styles} />
            </View>

            {entry.indicator?.has_tasks && (
              <View style={styles.confirmedRow}>
                <Text style={styles.confirmedLabel}>{t('kpi.factSum')}</Text>
                <Text style={styles.confirmedValue}>
                  {factTotal}%{maxPercent != null ? `  /  max ${Number(maxPercent)}%` : ''}
                </Text>
              </View>
            )}

            {entry.fact_manual != null && Number(entry.fact_manual) !== Number(entry.fact_value ?? 0) && (
              <Text style={styles.taskSub}>{t('kpi.factManualLabel')}: {Number(entry.fact_manual)}</Text>
            )}

            {(canEnterFact(entry, perms) || moves.length > 0) && (
              <View style={styles.entryActions}>
                {canEnterFact(entry, perms) && (
                  <Button testID="fact-open" variant="soft" icon="edit" label={t('kpi.factEnter')} onPress={() => setFactOpen(true)} />
                )}
                {moves.map((m) => (
                  <Button
                    key={m}
                    testID={`entry-${m}`}
                    variant={isReturnAction(m) ? 'soft' : 'primary'}
                    label={t(ENTRY_ACTION_KEY[m])}
                    loading={setEntry.isPending && setEntry.variables === m}
                    disabled={setEntry.isPending}
                    onPress={() => onEntryAction(m)}
                  />
                ))}
              </View>
            )}

            {locked && (
              <View style={styles.lockedNote}>
                <Icon name="lock" size={13} color={colors.textMuted} />
                <Text style={styles.lockedText}>{t('kpi.lockedNote')}</Text>
              </View>
            )}
          </View>

          {/* ── Tasks ── */}
          {entry.indicator?.has_tasks ? (
            <>
              <Text style={styles.sectionLabel}>{t('kpi.tasksTitle')}</Text>

              {canAddTaskV2(access, entry) && (
                <View style={styles.addCard}>
                  <TextInput
                    style={styles.addInput}
                    placeholder={t('kpi.addTaskPlaceholder')}
                    placeholderTextColor={colors.textMuted}
                    value={newName}
                    onChangeText={setNewName}
                    multiline
                  />
                  <View style={styles.addRow}>
                    {canScoreNew ? (
                      <TextInput
                        style={[styles.scoreInput, !newScoreValid && styles.inputInvalid]}
                        placeholder={t('kpi.scorePlaceholder')}
                        placeholderTextColor={colors.textMuted}
                        keyboardType="numeric"
                        value={newScore}
                        onChangeText={setNewScore}
                      />
                    ) : (
                      <View style={{ flex: 1 }} />
                    )}
                    <TouchableOpacity
                      style={[styles.addBtn, (!newName.trim() || !newScoreValid || addTask.isPending) && { opacity: 0.5 }]}
                      onPress={onAdd}
                      disabled={!newName.trim() || !newScoreValid || addTask.isPending}
                      activeOpacity={0.85}
                    >
                      <Icon name="plus" size={20} color={colors.onPrimary} strokeWidth={2.4} />
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {tasks.length === 0 ? (
                <EmptyState icon="checklist" title={t('kpi.emptyTasks')} />
              ) : (
                tasks.map((task) => {
                  const isEditingName = editing?.id === task.id;
                  const isGrading = grading?.id === task.id;
                  const pillColor = task.task_status?.color || colors.textMuted;
                  const can = taskActions(entry, task, master);
                  const movable = can.status && statusOptions.length > 0;
                  return (
                    <View key={task.id} style={styles.taskCard}>
                      {isEditingName ? (
                        <TextInput
                          style={styles.editInput}
                          value={editing.name}
                          onChangeText={(name) => setEditing({ id: task.id, name })}
                          multiline
                          autoFocus
                        />
                      ) : (
                        <Text style={styles.taskName}>{task.name}</Text>
                      )}
                      {/* Web EntryTasksPage parity: deadline + reviewer's note. */}
                      {!!task.deadline && (
                        <Text style={styles.taskSub}>{t('kpi.taskDeadline', { date: dayjs(task.deadline).format('DD.MM.YYYY') })}</Text>
                      )}
                      {(task.status === 'submitted' || task.status === 'rejected') && (
                        <Badge
                          tone={task.status === 'rejected' ? 'danger' : 'info'}
                          label={t(task.status === 'rejected' ? 'kpi.taskStateRejected' : 'kpi.taskStateSubmitted')}
                        />
                      )}
                      {!!task.review_note && (
                        <Text style={[styles.taskSub, { color: colors.warning }]}>{t('kpi.taskReviewNote', { note: task.review_note })}</Text>
                      )}

                      <View style={styles.taskMeta}>
                        {/* Score — tappable for graders, otherwise a plain label */}
                        {/* Verifix keeps the grade of a task already in the
                            «done» (counting) status — the server refuses it. */}
                        {can.grade ? (
                          <TouchableOpacity
                            onPress={() => setGrading({ id: task.id, score: task.score != null ? String(task.score) : '' })}
                            hitSlop={6}
                            activeOpacity={0.7}
                          >
                            <Text style={[styles.taskScore, styles.taskScoreEditable]}>
                              {task.score != null ? `${Number(task.score)}%` : t('kpi.setScore')}
                            </Text>
                          </TouchableOpacity>
                        ) : (
                          <Text style={styles.taskScore}>{task.score != null ? `${Number(task.score)}%` : '—'}</Text>
                        )}

                        {/* Status pill — tappable for status-setters, opens the catalog picker */}
                        <TouchableOpacity
                          style={[styles.statusPill, { backgroundColor: `${pillColor}22` }]}
                          disabled={!movable || setStatus.isPending}
                          onPress={() => setStatusPickerFor(task.id)}
                          activeOpacity={0.8}
                        >
                          <Text style={[styles.statusPillText, { color: pillColor }]} numberOfLines={1} grow>
                            {task.task_status?.name || t('kpi.statusNone')}
                          </Text>
                          {movable && <Icon name="chevronRight" size={13} color={pillColor} />}
                        </TouchableOpacity>

                        {(can.rename || can.remove) && (
                          <View style={styles.taskActions}>
                            {can.rename && (isEditingName ? (
                              <TaskAction label={t('common.save')} icon="check" color={colors.success} onPress={onSaveEdit} styles={styles} />
                            ) : (
                              <TaskAction label={t('common.edit')} icon="edit" color={colors.textSecondary} onPress={() => setEditing({ id: task.id, name: task.name ?? '' })} styles={styles} />
                            ))}
                            {can.remove && (
                              <TaskAction label={t('kpi.deleteAction')} icon="trash" color={colors.error} onPress={() => { if (!deleteTask.isPending) onDeleteTask(task); }} styles={styles} />
                            )}
                          </View>
                        )}
                      </View>

                      {(can.submit || can.review) && (
                        <View style={styles.entryActions}>
                          {can.submit && (
                            <Button
                              testID={`task-submit-${task.id}`}
                              label={t('kpi.taskSubmit')}
                              loading={submitTask.isPending && submitTask.variables === task.id}
                              disabled={submitTask.isPending}
                              onPress={() => onSubmitTask(task)}
                            />
                          )}
                          {can.review && (
                            <>
                              <Button testID={`task-confirm-${task.id}`} label={t('kpi.taskConfirm')} onPress={() => setReviewing({ task, approve: true })} />
                              <Button testID={`task-reject-${task.id}`} variant="dangerGhost" label={t('kpi.taskReject')} onPress={() => setReviewing({ task, approve: false })} />
                            </>
                          )}
                        </View>
                      )}

                      {/* Inline grade editor */}
                      {isGrading && can.grade && (
                        <View style={styles.gradePanel}>
                          <Text style={styles.fieldLabel}>{t('kpi.scoreLabel')}</Text>
                          <TextInput
                            style={[styles.gradeInput, !gradeValid && styles.inputInvalid]}
                            keyboardType="numeric"
                            autoFocus
                            value={grading.score}
                            onChangeText={(score) => setGrading({ id: task.id, score })}
                          />
                          <View style={styles.gradeActions}>
                            <TouchableOpacity
                              style={[styles.gradeSaveBtn, (setGrade.isPending || !gradeValid) && { opacity: 0.5 }]}
                              onPress={onSaveGrade}
                              disabled={setGrade.isPending || !gradeValid}
                              activeOpacity={0.85}
                            >
                              <Text style={styles.gradeSaveText}>{t('common.save')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.gradeCancelBtn} onPress={() => setGrading(null)} activeOpacity={0.8}>
                              <Text style={styles.gradeCancelText}>{t('common.cancel')}</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </>
          ) : bonuses.length === 0 ? (
            // Non-task indicators (manual/gather/formula) have nothing actionable
            // for the owner — the fact is computed/entered elsewhere.
            <EmptyState icon="target" title={t('kpi.noTasksIndicator')} />
          ) : null}

          {/* ── Bonuses (read-only; amount stays null until 1C payroll) ── */}
          {bonuses.length > 0 && (
            <>
              <Text style={styles.sectionLabel}>{t('kpi.bonusesTitle')}</Text>
              <View style={styles.bonusCard}>
                {bonuses.map((b, i) => (
                  <View key={b.id} style={[styles.bonusRow, i > 0 && styles.bonusRowBorder]}>
                    <Text style={styles.bonusName} numberOfLines={2}>{b.oper_type_name || '—'}</Text>
                    <Text style={styles.bonusPercent}>
                      {b.bonus_percent != null ? `${Number(b.bonus_percent)}%` : '—'}
                    </Text>
                    <Text style={styles.bonusAmount}>{b.amount != null ? String(b.amount) : '—'}</Text>
                  </View>
                ))}
              </View>
            </>
          )}
          <View style={{ height: 24 }} />
        </ScrollView>
        </KeyboardAvoider>
      )}

      {reviewing && (
        <TaskReviewSheet task={reviewing.task} approve={reviewing.approve} onClose={() => setReviewing(null)} />
      )}
      {factOpen && entry && <FactSheet entry={entry} onClose={() => setFactOpen(false)} />}

      <PickerModal
        avatars={false}
        visible={statusPickerFor != null}
        title={t('kpi.pickStatusTitle')}
        options={statusOptions}
        selected={statusPickerFor != null ? (tasks.find((x) => x.id === statusPickerFor)?.status_id ?? null) : null}
        onClose={() => setStatusPickerFor(null)}
        onSelect={onPickStatus}
      />
    </Screen>
  );
}

// ── Small presentational bits ────────────────────────────────────────────────
type Styles = ReturnType<typeof makeStyles>;

function Summary({ label, value, styles, flex }: { label: string; value: string; styles: Styles; flex?: boolean }) {
  return (
    <View style={[styles.summaryCell, flex && { flex: 1 }]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.summaryValue} numberOfLines={2}>{value}</Text>
    </View>
  );
}

function TaskAction({
  icon, color, onPress, styles, label,
}: { label: string; icon: React.ComponentProps<typeof Icon>['name']; color: string; onPress: () => void; styles: Styles }) {
  return (
    <TouchableOpacity style={styles.taskActionBtn} onPress={onPress} hitSlop={6} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={label}>
      <Icon name={icon} size={17} color={color} />
    </TouchableOpacity>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 8 },

    card: {
      backgroundColor: c.card, borderRadius: 16, borderWidth: 2, borderBottomWidth: 4, borderColor: c.cardBorder,
      padding: 16, marginBottom: 18,
    },
    fieldLabel: { fontSize: 10.5, color: c.textMuted, textTransform: 'uppercase', letterSpacing: 0.4, ...ff('700') },
    indicatorName: { fontSize: 14.5, ...ff('800'), color: c.text, lineHeight: 20, marginTop: 4 },
    summaryRow: { flexDirection: 'row', gap: 16, marginTop: 12 },
    summaryCell: { minWidth: 70 },
    summaryValue: { fontSize: 14, ...ff('800'), color: c.text, marginTop: 3 },

    confirmedRow: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      marginTop: 14, paddingTop: 12, borderTopWidth: 2, borderTopColor: c.cardBorder,
    },
    confirmedLabel: { fontSize: 12.5, color: c.textSecondary, ...ff('700') },
    confirmedValue: { fontSize: 14, ...ff('900'), color: c.primary },

    lockedNote: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
    lockedText: { fontSize: 12, color: c.textMuted, ...ff('700') },

    sectionLabel: {
      fontSize: 12, ...ff('800'), color: c.textMuted,
      textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 10, marginLeft: 2,
    },

    addCard: {
      backgroundColor: c.card, borderRadius: 14, borderWidth: 2, borderBottomWidth: 4, borderColor: c.cardBorder,
      padding: 12, marginBottom: 12, gap: 8,
    },
    addInput: {
      minHeight: 40, paddingHorizontal: 12, paddingVertical: 8,
      backgroundColor: c.bg, borderRadius: 10, borderWidth: 2, borderColor: c.cardBorder,
      fontSize: 14, color: c.text, ...ff('700') },
    addRow: { flexDirection: 'row', gap: 8 },
    scoreInput: {
      flex: 1, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10,
      backgroundColor: c.bg, borderRadius: 10, borderWidth: 2, borderColor: c.cardBorder,
      fontSize: 14, color: c.text, ...ff('700') },
    inputInvalid: { borderColor: c.error },
    addBtn: {
      width: 44, height: 44, borderRadius: 10, backgroundColor: c.primary,
      alignItems: 'center', justifyContent: 'center', borderBottomWidth: 4, borderBottomColor: c.primaryShadow },

    taskCard: {
      backgroundColor: c.card, borderRadius: 14, borderWidth: 2, borderBottomWidth: 4, borderColor: c.cardBorder,
      padding: 14, marginBottom: 10,
    },
    taskName: { fontSize: 14, color: c.text, lineHeight: 19, ...ff('700') },
    taskSub: { fontSize: 12, color: c.textMuted, marginTop: 2, ...ff('700') },
    editInput: {
      backgroundColor: c.bg, borderRadius: 10, borderWidth: 1, borderColor: c.primary,
      paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: c.text, ...ff('700') },
    taskMeta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 10 },
    entryActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    taskScore: { fontSize: 14, ...ff('900'), color: c.text, minWidth: 40 },
    taskScoreEditable: { color: c.primary },
    statusPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, maxWidth: 150 },
    statusPillText: { fontSize: 11, ...ff('800') },
    taskActions: { flexDirection: 'row', gap: 4, marginLeft: 'auto' },
    taskActionBtn: {
      width: 44, height: 44, borderRadius: 9, alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.bg, borderWidth: 2, borderColor: c.cardBorder,
    },

    gradePanel: {
      marginTop: 12, paddingTop: 12, borderTopWidth: 2, borderTopColor: c.cardBorder, gap: 8,
    },
    gradeInput: {
      backgroundColor: c.bg, borderRadius: 10, borderWidth: 1, borderColor: c.primary,
      paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, color: c.text, ...ff('700') },
    gradeActions: { flexDirection: 'row', gap: 8 },
    gradeSaveBtn: {
      flex: 1, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, borderBottomWidth: 4, borderBottomColor: c.primaryShadow },
    gradeSaveText: { color: c.onPrimary, ...ff('800'), fontSize: 14 },
    gradeCancelBtn: {
      paddingHorizontal: 16, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.bg, borderWidth: 2, borderColor: c.cardBorder,
    },
    gradeCancelText: { color: c.textSecondary, ...ff('700'), fontSize: 14 },

    bonusCard: {
      backgroundColor: c.card, borderRadius: 14, borderWidth: 2, borderBottomWidth: 4, borderColor: c.cardBorder,
      paddingHorizontal: 14,
    },
    bonusRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
    bonusRowBorder: { borderTopWidth: 2, borderTopColor: c.cardBorder },
    bonusName: { flex: 1, fontSize: 13.5, color: c.text, lineHeight: 18, ...ff('700') },
    bonusPercent: { fontSize: 14, ...ff('900'), color: c.primary, minWidth: 48, textAlign: 'right' },
    bonusAmount: { fontSize: 13, color: c.textMuted, minWidth: 40, textAlign: 'right', ...ff('700') },
  });
