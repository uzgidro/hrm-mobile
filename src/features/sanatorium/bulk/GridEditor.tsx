// The edit grid of the selected rows, full screen (web `BulkEditGrid`): one line per record with its present
// values, a tap edits the cell in place, the arrow in a header copies the first line's value to all lines, and only
// the changed cells are saved. The first column stays while the others scroll sideways.
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Modal } from '@/components/LockAwareModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { DatePickerModal } from '@/components/DatePicker';
import { Icon } from '@/components/Icon';
import { KeyboardAvoider } from '@/components/KeyboardAvoider';
import { PickerModal } from '@/components/PickerModal';
import { ModalToasts } from '@/components/ToastHost';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useTextScale } from '@/store/textSizeStore';
import { useTheme } from '@/theme/ThemeProvider';
import { ff } from '@/theme/typography';
import { Button, Chip, IconButton, Text } from '@/ui';
import { TextInput } from '@/ui/scaled';
import { sheetClosed, sheetOpened } from '@/ui/sheetStore';
import { TimeSheet } from '../components/TimeField';
import { fmtDate } from '../utils/sanatorium';
import { bulkErrorText, saveGrid, useRefreshSan } from './api';
import { useGridFields } from './fields';
import { buildPatches, cellOf, fillDown, readCell, withCell, type Draft, type GridField, type GridRow, type GridRows } from './grid';
import { SelectBox } from './SelectBox';
import type { BulkEntity } from './types';

type At = { id: number; key: string };
const ROW_H = 48;
const NATIVE = Platform.OS !== 'web';

function shown(f: GridField, v: string): string {
  if (v === '') return '—';
  if (f.type === 'date') return fmtDate(v);
  if (f.type === 'select') return f.options?.find((o) => o.value === v)?.label ?? (f.loading ? '…' : v);
  return v;
}

type RowProps = {
  row: GridRow;
  fields: GridField[];
  widths: number[];
  cells: Record<string, string> | undefined;
  active: string | null;
  error?: string;
  bad: string;
  left: Animated.Value;
  viewport: number;
  onPress: (row: GridRow, f: GridField) => void;
  onType: (row: GridRow, f: GridField, v: string) => void;
  onNext: (row: GridRow, f: GridField) => void;
  onBlur: (id: number, key: string) => void;
};

const Row = memo(function Row({ row, fields, widths, cells, active, error, bad, left, viewport, onPress, onType, onNext, onBlur }: RowProps) {
  const { colors: c } = useTheme();
  const badKeys = bad.split(',');
  return (
    <View testID={`grid-row-${row.id}`}>
      <View style={styles.line}>
        {fields.map((f, i) => {
          const was = readCell(row, f);
          const value = cells?.[f.key] ?? was;
          const changed = value !== was;
          const wrong = badKeys.includes(f.key);
          const box = [
            styles.cell,
            { width: widths[i], borderColor: c.border, backgroundColor: wrong ? c.dangerSoft : changed ? c.warningSoft : c.surface },
            i === 0 && [styles.first, { borderRightColor: c.borderStrong, transform: [{ translateX: left }] }],
          ];
          const id = `cell-${row.id}-${f.key}`;
          const a11y = `${f.label} — ${row.title}`;
          if (f.type === 'bool') {
            return (
              <Animated.View key={f.key} style={[box, styles.center]}>
                <SelectBox on={value === '1'} onPress={() => onPress(row, f)} testID={id} />
              </Animated.View>
            );
          }
          if (active === f.key) {
            return (
              <Animated.View key={f.key} style={[box, { borderColor: c.brand, borderWidth: 2, backgroundColor: c.surface }]}>
                <TextInput
                  testID={`${id}-input`}
                  accessibilityLabel={a11y}
                  autoFocus
                  value={value}
                  onChangeText={(v) => onType(row, f, v)}
                  onBlur={() => onBlur(row.id, f.key)}
                  onSubmitEditing={() => onNext(row, f)}
                  submitBehavior="submit"
                  returnKeyType="next"
                  maxLength={f.maxLength}
                  keyboardType={f.type === 'number' ? 'numbers-and-punctuation' : f.type === 'typedDate' ? 'number-pad' : f.key.includes('phone') ? 'phone-pad' : 'default'}
                  placeholder={f.type === 'typedDate' ? '14.03.1985' : undefined}
                  placeholderTextColor={c.fgSubtle}
                  style={[styles.input, { color: c.fg }, ff('600')]}
                />
              </Animated.View>
            );
          }
          const opens = f.type === 'select' || f.type === 'date' || f.type === 'time';
          return (
            <Animated.View key={f.key} style={box}>
              <Pressable
                testID={id}
                accessibilityRole={f.type === 'static' ? 'text' : 'button'}
                accessibilityLabel={`${a11y}: ${shown(f, value)}`}
                disabled={f.type === 'static'}
                onPress={() => onPress(row, f)}
                style={styles.press}
              >
                <Text variant="label" weight={changed || f.type === 'static' ? '700' : '500'} tone={value === '' ? 'subtle' : wrong ? 'danger' : 'fg'} numberOfLines={1} style={styles.flex}>
                  {shown(f, value)}
                </Text>
                {opens && (
                  <View style={f.type === 'select' && styles.down}>
                    <Icon name={f.type === 'date' ? 'calendar' : f.type === 'time' ? 'clock' : 'chevronRight'} size={14} color={c.fgSubtle} />
                  </View>
                )}
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
      {!!error && (
        <View style={[styles.errLine, { backgroundColor: c.dangerSoft }]}>
          <Animated.View style={{ width: viewport, transform: [{ translateX: left }] }}>
            <Text variant="label" tone="danger" style={styles.errText} accessibilityRole="alert" testID={`grid-error-${row.id}`}>{error}</Text>
          </Animated.View>
        </View>
      )}
    </View>
  );
});

export function GridEditor({ entity, data, onClose, onSaved }: { entity: BulkEntity; data: GridRows; onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: viewport } = useWindowDimensions();
  const scale = useTextScale();
  const refresh = useRefreshSan();
  const { rows } = data;
  const fields = useGridFields(entity, data);
  const [draft, setDraft] = useState<Draft>({});
  const [typing, setTyping] = useState<At | null>(null);
  const [picking, setPicking] = useState<At | null>(null);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const list = useRef<FlatList<GridRow>>(null);
  const [left] = useState(() => new Animated.Value(0));
  const side = useRef<ScrollView>(null);
  const scrolled = useRef(0);
  const onScroll = useMemo(
    () => Animated.event([{ nativeEvent: { contentOffset: { x: left } } }], {
      useNativeDriver: NATIVE,
      listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => { scrolled.current = e.nativeEvent.contentOffset.x; },
    }),
    [left],
  );

  useEffect(() => {
    sheetOpened();
    return sheetClosed;
  }, []);

  // The first column never takes more than two fifths of a phone, the rest is for what is being edited.
  const widths = useMemo(() => {
    const w = fields.map((f, i) => Math.round(Math.min(f.width * scale, i === 0 ? Math.max(120, viewport * 0.4) : Infinity)));
    const spare = viewport - w.reduce((a, b) => a + b, 0);
    if (spare > 0 && w.length) w[w.length - 1]! += spare;
    return w;
  }, [fields, scale, viewport]);

  const { patches, bad } = useMemo(() => buildPatches(rows, fields, draft), [rows, fields, draft]);
  const changed = Object.keys(patches).length;
  const badField = bad[0] ? fields.find((f) => f.key === bad[0]!.key) : undefined;

  const put = useCallback((row: GridRow, f: GridField, value: string) => setDraft((d) => withCell(d, row.id, f, value)), []);
  const onPress = useCallback((row: GridRow, f: GridField) => {
    if (f.type === 'bool') {
      setDraft((d) => withCell(d, row.id, f, cellOf(d, row, f) === '1' ? '0' : '1'));
    } else if (f.type === 'select' || f.type === 'date' || f.type === 'time') {
      Keyboard.dismiss();
      setTyping(null);
      setPicking({ id: row.id, key: f.key });
    } else {
      setTyping({ id: row.id, key: f.key });
    }
  }, []);
  const onType = useCallback((row: GridRow, f: GridField, v: string) => {
    setDraft((d) => {
      const cell = (key: string) => d[row.id]?.[key] ?? String(row[key] ?? '');
      return withCell(d, row.id, f, f.mask ? f.mask(v, cell, cellOf(d, row, f)) : v);
    });
  }, []);
  // «Next» on the keyboard goes down the column, as in a spreadsheet.
  const onNext = useCallback((row: GridRow, f: GridField) => {
    const next = rows[rows.findIndex((r) => r.id === row.id) + 1];
    setTyping(next ? { id: next.id, key: f.key } : null);
  }, [rows]);
  const onBlur = useCallback((id: number, key: string) => setTyping((a) => (a && a.id === id && a.key === key ? null : a)), []);

  // The keyboard takes half of the screen: the line being typed in comes above it.
  const typingId = typing?.id;
  useEffect(() => {
    if (typingId === undefined) return undefined;
    const index = rows.findIndex((r) => r.id === typingId);
    const show = () => list.current?.scrollToIndex({ index, viewPosition: 0.3, animated: true });
    const sub = Keyboard.addListener('keyboardDidShow', show);
    if (Keyboard.isVisible?.()) show();
    return () => sub.remove();
  }, [typingId, rows]);

  // A cell half under the first column or past the edge slides fully into view.
  const typingKey = typing?.key;
  useEffect(() => {
    const i = typingKey === undefined ? 0 : fields.findIndex((f) => f.key === typingKey);
    if (i <= 0) return;
    const from = widths.slice(0, i).reduce((a, b) => a + b, 0);
    const room = viewport - widths[0]!;
    const x = scrolled.current;
    const hiddenRight = from + widths[i]! - (x + viewport);
    if (from - widths[0]! < x || widths[i]! > room) side.current?.scrollTo({ x: from - widths[0]!, animated: true });
    else if (hiddenRight > 0) side.current?.scrollTo({ x: x + hiddenRight, animated: true });
  }, [typingKey, fields, widths, viewport]);

  const close = async () => {
    if (busy) return;
    if (changed > 0 && !(await confirm({ title: t('sanBulk.grid.leaveTitle'), message: t('sanBulk.grid.leaveText', { count: changed }), confirmLabel: t('sanBulk.grid.leave'), cancelLabel: t('sanBulk.grid.stay'), destructive: true }))) return;
    onClose();
  };

  const save = async () => {
    Keyboard.dismiss();
    setBusy(true);
    try {
      const r = await saveGrid(entity, patches);
      const failed = r.results.filter((x) => !x.ok && x.id !== null);
      setErrors(Object.fromEntries(failed.map((x) => [x.id!, x.message ?? t('errors.generic')])));
      if (failed.length === 0) {
        toast.success(t('sanBulk.grid.saved', { count: r.succeeded }));
        onSaved();
      } else {
        // The typed values stay: the reasons stand under their lines.
        toast.error(t(r.succeeded ? 'sanBulk.grid.partSaved' : 'sanBulk.grid.noneSaved', { ok: r.succeeded, count: failed.length }));
        const index = rows.findIndex((x) => x.id === failed[0]!.id);
        if (index >= 0) list.current?.scrollToIndex({ index, viewPosition: 0.3, animated: true });
      }
    } catch (e) {
      toast.error(bulkErrorText(e, t('errors.generic')));
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const at = (a: At | null) => {
    const row = a && rows.find((r) => r.id === a.id);
    const f = a && fields.find((x) => x.key === a.key);
    return row && f ? { row, f, value: cellOf(draft, row, f) } : null;
  };
  const pick = at(picking);
  const typed = at(typing);
  const hints = typed?.f.suggestions?.filter((s) => s !== typed.value && s.toLowerCase().includes(typed.value.trim().toLowerCase())).slice(0, 12) ?? [];

  return (
    <Modal visible animationType="slide" onRequestClose={() => void close()}>
      <KeyboardAvoider style={{ backgroundColor: c.surface }}>
        <View style={[styles.head, { paddingTop: insets.top + 8, borderBottomColor: c.border }]}>
          <View style={styles.flex}>
            <Text variant="title" numberOfLines={1} style={styles.title}>{`${t(`sanBulk.grid.list.${entity}`)}: ${rows.length}`}</Text>
            <Text variant="caption" tone="muted">{t('sanBulk.grid.hint')}</Text>
          </View>
          <IconButton icon="close" onPress={() => void close()} accessibilityLabel={t('common.close')} testID="grid-close" />
        </View>
        <Animated.ScrollView ref={side} horizontal bounces={false} onScroll={onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" style={styles.flex} testID="grid-scroll">
          <View>
            <View style={[styles.line, styles.headLine]}>
              {fields.map((f, i) => (
                <Animated.View key={f.key} style={[styles.cell, styles.headCell, { width: widths[i], borderColor: c.border, backgroundColor: c.surface2 }, i === 0 && [styles.first, { borderRightColor: c.borderStrong, transform: [{ translateX: left }] }]]}>
                  <Text variant="caption" weight="700" tone="muted" numberOfLines={2} style={styles.flex}>{f.label}</Text>
                  {f.fillable && rows.length > 1 && (
                    <Pressable testID={`grid-fill-${f.key}`} accessibilityRole="button" accessibilityLabel={t('sanBulk.grid.fill', { field: f.label })} hitSlop={10} onPress={() => setDraft((d) => fillDown(d, rows, f))} style={[styles.fill, { backgroundColor: c.brandSoft }]}>
                      <Icon name="arrowDown" size={14} color={c.brandStrong} />
                    </Pressable>
                  )}
                </Animated.View>
              ))}
            </View>
            <FlatList
              ref={list}
              data={rows}
              keyExtractor={(r) => String(r.id)}
              style={styles.flex}
              keyboardShouldPersistTaps="handled"
              removeClippedSubviews={false}
              initialNumToRender={14}
              windowSize={7}
              onScrollToIndexFailed={() => undefined}
              testID="grid-list"
              renderItem={({ item }) => (
                <Row
                  row={item}
                  fields={fields}
                  widths={widths}
                  cells={draft[item.id]}
                  active={typing?.id === item.id ? typing.key : null}
                  error={errors[item.id]}
                  bad={bad.filter((b) => b.id === item.id).map((b) => b.key).join(',')}
                  left={left}
                  viewport={viewport}
                  onPress={onPress}
                  onType={onType}
                  onNext={onNext}
                  onBlur={onBlur}
                />
              )}
              extraData={[draft, typing, errors, widths, bad]}
            />
          </View>
        </Animated.ScrollView>
        {typed && hints.length > 0 && (
          <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={[styles.hints, { borderTopColor: c.border }]} contentContainerStyle={styles.hintsIn} testID="grid-hints">
            {hints.map((h) => <Chip key={h} label={h} testID={`grid-hint-${h}`} onPress={() => { put(typed.row, typed.f, h); setTyping(null); }} />)}
          </ScrollView>
        )}
        <View style={[styles.foot, { borderTopColor: c.border, paddingBottom: insets.bottom + 10 }]}>
          <Text variant="label" tone={badField ? 'danger' : 'muted'} style={styles.flex} testID="grid-status">
            {badField ? t('sanBulk.grid.bad', { field: badField.label }) : changed ? t('sanBulk.grid.changed', { count: changed }) : t('sanBulk.grid.unchanged')}
          </Text>
          <Button testID="grid-save" label={t('common.save')} icon="check" disabled={changed === 0 || !!badField} loading={busy} onPress={() => void save()} />
        </View>
      </KeyboardAvoider>
      {pick?.f.type === 'select' && (
        <PickerModal
          visible
          title={pick.f.label}
          loading={pick.f.loading}
          avatars={false}
          // The picker speaks numbers: 0 = empty, i + 1 = options[i].
          options={[...(pick.f.required && pick.value ? [] : [{ value: 0, label: t('sanBulk.grid.empty') }]), ...(pick.f.options ?? []).map((o, i) => ({ value: i + 1, label: o.label }))]}
          selected={(pick.f.options ?? []).findIndex((o) => o.value === pick.value) + 1}
          onClose={() => setPicking(null)}
          onSelect={(n) => { put(pick.row, pick.f, n === 0 ? '' : pick.f.options![n - 1]!.value); setPicking(null); }}
        />
      )}
      {pick?.f.type === 'date' && <DatePickerModal visible value={pick.value || null} title={pick.f.label} onConfirm={(v) => put(pick.row, pick.f, v)} onClose={() => setPicking(null)} />}
      {pick?.f.type === 'time' && <TimeSheet label={pick.f.label} value={pick.value} onChange={(v) => put(pick.row, pick.f, v)} onClose={() => setPicking(null)} testID="grid-time" />}
      <ModalToasts visible />
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: 1 },
  title: { fontSize: 18 },
  line: { flexDirection: 'row' },
  headLine: { zIndex: 3 },
  cell: { minHeight: ROW_H, borderBottomWidth: 1, borderRightWidth: StyleSheet.hairlineWidth, justifyContent: 'center' },
  headCell: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, minHeight: 44 },
  first: { zIndex: 2, borderRightWidth: 1 },
  center: { alignItems: 'center' },
  down: { transform: [{ rotate: '90deg' }] },
  press: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10 },
  input: { flex: 1, paddingHorizontal: 8, paddingVertical: 0, fontSize: 14 },
  fill: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  errLine: { flexDirection: 'row' },
  errText: { paddingHorizontal: 10, paddingVertical: 8 },
  hints: { flexGrow: 0, borderTopWidth: 1 },
  hintsIn: { gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1 },
});
