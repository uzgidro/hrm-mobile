// The body of the home screen: the person's blocks, placed by `homeLayout`. A block is mounted
// when the scroll comes near it, so opening the screen asks the server only for what is seen.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/authStore';
import { useActiveBranchId } from '@/lib/useActiveBranch';
import { resolveEmployeeBranchId } from '@/utils/branch';
import { useBreakpoint } from '@/utils/responsive';
import { Bento, Button, EmptyState, Skeleton } from '@/ui';
// Cards of other features: the buttons must stand on the home screen, the logic stays
// with its own feature (the same exception HomeScreen has always had).
import { CheckinQueueFlusher, TripCheckinCard, useTripCardShown } from '@/features/checkin/components/TripCheckinCard';
import { accentTint, withAccent } from '@/theme/accents';
import { useLargeText } from '@/store/textSizeStore';
import { CardLookProvider } from '@/theme/CardLook';
import { ThemeColorsOverride, useTheme } from '@/theme/ThemeProvider';
import { customOf, entryOf, type BuiltinKey, type HomeBlockKey, type HomeBoardKind } from '../board/homeBlocks';
import { DEFAULT_GAP, type BlockLook, type HomeLook } from '../board/homeLook';
import { ModuleFace, isFacePage } from '../faces';
import { BlockTint, NoteCard, PageButton } from './custom/customBlocks';
import { TOP_CARDS, homeLayout, type HomeSection } from '../board/homeLayout';
import { BlockError, SilenceProvider } from './blockState';
import { AgendaBlock, DeskBlock, LeavesBlock, RequestBlock, SigningBlock } from './blocks/ActBlocks';
import { LateBlock, PresenceBlock, PulseBlock, SystemBlock } from './blocks/CompanyBlocks';
import { DoctorBlock, HealthBlock, SanatoriumBlock } from './blocks/DutyBlocks';
import { NewsBlock, QuickBlock, QuizBlock, TodayBlock } from './blocks/PersonalBlocks';
import { LiveBlock, StatusBlock, TilesBlock } from './leader/dayBlocks';
import { useBoardDay } from './leader/useBoardDay';
import { CompositionCard } from './leader/CompositionCard';
import { DisciplineCard } from './leader/DisciplineCard';
import { BirthdaysCard } from './shared/BirthdaysCard';
import { HeroBlock, MyDayBlock, StatsBlock, TimelineBlock, WeekBlock } from './employee/myDayBlocks';

const NO_ITEMS: Record<string, BlockLook> = {};

/** The person's design around whatever stands inside: accent, cards, corners. */
export function HomeDesign({ look, children }: { look?: HomeLook; children: React.ReactNode }) {
  const { colors: c } = useTheme();
  const accent = look?.accent;
  const colors = React.useMemo(() => (accent ? withAccent(c, accent) : c), [c, accent]);
  const card = React.useMemo(
    () => ({
      style: look?.card,
      radius: look?.radius,
      ground: look?.card !== 'tint' ? undefined : accent ? accentTint(accent, c) : c.brandSoft,
    }),
    [look?.card, look?.radius, accent, c],
  );
  return (
    <ThemeColorsOverride colors={colors}>
      <CardLookProvider look={card}>{children}</CardLookProvider>
    </ThemeColorsOverride>
  );
}

/** Sections drawn at once, before anything is measured. */
const FIRST = 2;

/** Holds the place of a section until the scroll comes near it; once shown it stays. */
function Near({
  show,
  keys,
  reach,
  see,
  style,
  children,
}: {
  show: boolean;
  keys: readonly HomeBlockKey[];
  reach: number;
  see: (keys: readonly HomeBlockKey[]) => void;
  style?: StyleProp<ViewStyle>;
  children: () => React.ReactNode;
}) {
  const [top, setTop] = useState<number | null>(null);
  const near = top !== null && top <= reach;
  const id = keys.join('|');
  useEffect(() => {
    // Remembered above, by block: sections are rebuilt when a silent block leaves or returns.
    if (near || show) see(id.split('|') as HomeBlockKey[]);
  }, [near, show, id, see]);
  return (
    <View style={style} onLayout={show ? undefined : (e) => setTop(e.nativeEvent.layout.y)}>
      {show || near ? (
        children()
      ) : (
        <>
          {keys.map((k) => (
            <View key={k} testID={`home-later-${k}`} />
          ))}
          <Skeleton height={220} radius={30} />
        </>
      )}
    </View>
  );
}

export function HomeBlocks({
  board,
  blocks,
  look,
  items = NO_ITEMS,
  onCustomise,
  reach = Infinity,
}: {
  board: HomeBoardKind;
  /** In the person's order, already limited to what the account may see. */
  blocks: readonly HomeBlockKey[];
  look?: HomeLook;
  items?: Record<string, BlockLook>;
  onCustomise?: () => void;
  /** How far down the blocks are wanted, in points from the top of the first one. */
  reach?: number;
}) {
  const { t } = useTranslation();
  const employee = useAuthStore((s) => s.user?.employee);
  const activeBranchId = useActiveBranchId() ?? undefined;
  const { sizeClass } = useBreakpoint();
  const large = useLargeText();

  // Blocks with nothing to say take no room. They stay mounted out of sight, so a new request
  // or a quiz result brings them back.
  const [silent, setSilent] = useState<Partial<Record<HomeBlockKey, boolean>>>({});
  const [seen, setSeen] = useState<ReadonlySet<HomeBlockKey>>(new Set());
  const see = useCallback((keys: readonly HomeBlockKey[]) => setSeen((s) => (keys.every((k) => s.has(k)) ? s : new Set([...s, ...keys]))), []);
  const ids = blocks.join('|');
  const reports = useMemo(() => {
    const report = (k: HomeBlockKey) => (value: boolean) => setSilent((s) => (!!s[k] === value ? s : { ...s, [k]: value }));
    return new Map((ids.split('|') as HomeBlockKey[]).map((k) => [k, report(k)] as const));
  }, [ids]);

  // The trip card speaks only on trip days; its own hook knows without mounting it.
  const tripShown = useTripCardShown(blocks.includes('trip'));
  const wanted = blocks.filter((k) => k !== 'trip' || tripShown);
  const keys = wanted.filter((k) => !silent[k]);
  const parked = wanted.filter((k) => silent[k]);

  // Watches the shared day data without asking for it: the day blocks themselves ask.
  const day = useBoardDay(activeBranchId, false);
  const sections = homeLayout({ keys, sizeClass, pairs: !large, dayError: day.isError });
  // The employee board shows the employee's own branch, the leader board the chosen one.
  const birthdaysBranch = board === 'employee' ? (resolveEmployeeBranchId(employee) ?? undefined) : activeBranchId;

  const gap = look?.gap ?? DEFAULT_GAP;
  const below = { marginBottom: gap };

  /** `small` — half of a row, `alone` — the whole width of the screen. */
  const draw = (key: HomeBlockKey, small = false, alone = false): React.ReactElement => (
    <SilenceProvider value={reports.get(key)!}>
      <BlockTint accent={items[key]?.accent}>{drawBlock(key, small, alone)}</BlockTint>
    </SilenceProvider>
  );
  const drawBlock = (key: HomeBlockKey, small: boolean, alone: boolean): React.ReactElement | null => {
    const custom = customOf(key);
    if (custom) {
      const own = items[key];
      if (custom.kind === 'note') return <NoteCard title={own?.title} text={own?.text} />;
      const entry = entryOf(custom.id);
      if (!entry) return null;
      if (custom.kind === 'page') return <PageButton entry={entry} title={own?.title} accent={own?.accent} />;
      return isFacePage(entry.page) ? <ModuleFace page={entry.page} title={own?.title} /> : null;
    }
    switch (key as BuiltinKey) {
      case 'sanatorium':
        return <SanatoriumBlock />;
      case 'health':
        return <HealthBlock />;
      case 'doctor':
        return <DoctorBlock />;
      case 'trip':
        return <TripCheckinCard />;
      case 'agenda':
        return <AgendaBlock />;
      case 'signing':
        return <SigningBlock />;
      case 'desk':
        return <DeskBlock shown={blocks} />;
      case 'leaves':
        return <LeavesBlock create={!blocks.includes('quick')} />;
      case 'request':
        return <RequestBlock />;
      case 'today':
        return <TodayBlock agendaShown={blocks.includes('agenda')} />;
      case 'quick':
        return <QuickBlock />;
      case 'system':
        return <SystemBlock />;
      case 'hero':
        return <HeroBlock />;
      case 'myday':
        return <MyDayBlock />;
      case 'timeline':
        return <TimelineBlock />;
      case 'stats':
        return <StatsBlock />;
      case 'week':
        return <WeekBlock small={small} />;
      case 'presence':
        return <PresenceBlock branchId={activeBranchId} />;
      case 'pulse':
        return <PulseBlock branchId={activeBranchId} columns={alone && sizeClass !== 'compact' ? 4 : 2} />;
      case 'late':
        return <LateBlock branchId={activeBranchId} />;
      case 'tiles':
        return <TilesBlock branchId={activeBranchId} columns={alone && sizeClass !== 'compact' ? 4 : 2} />;
      case 'live':
        return <LiveBlock branchId={activeBranchId} />;
      case 'status':
        return <StatusBlock branchId={activeBranchId} />;
      case 'quiz':
        // The leader board asks about the chosen branch, an employee about their own.
        return <QuizBlock branchId={board === 'employee' ? undefined : activeBranchId} />;
      case 'news':
        return <NewsBlock />;
      case 'birthdays':
        return <BirthdaysCard branchId={birthdaysBranch} small={small} />;
      case 'composition':
        return <CompositionCard branchId={activeBranchId} />;
      case 'discipline':
        return <DisciplineCard branchId={activeBranchId} />;
    }
  };

  const block = (k: HomeBlockKey, small = false, alone = false) => (
    <View key={k} testID={`home-block-${k}`} style={small && styles.half}>
      {draw(k, small, alone)}
    </View>
  );
  const body = (s: HomeSection) => {
    if (s.dayError) return <BlockError title={t('dashboard.home.todayStatus')} onRetry={() => void day.refetch()} />;
    if (s.grid) {
      const columns = sizeClass === 'compact' ? (large ? 1 : 2) : sizeClass === 'medium' ? 3 : 4;
      return (
        <View style={[styles.grid, { margin: -gap / 2 }]}>
          {s.cells.map(({ keys: [k] }) => (
            <View key={k} style={{ width: `${100 / columns}%`, padding: gap / 2 }}>
              {block(k!)}
            </View>
          ))}
        </View>
      );
    }
    const cells = s.cells.map((cell) => ({
      id: cell.keys.join('+'),
      node: cell.keys.length > 1 ? <View style={[styles.pair, { gap }]}>{cell.keys.map((k) => block(k, true))}</View> : block(cell.keys[0]!, false, s.cells.length === 1),
    }));
    if (cells.length === 1) return cells[0]!.node;
    return (
      <Bento gap={gap}>
        {cells.map((cell) => (
          <Bento.Item key={cell.id}>{cell.node}</Bento.Item>
        ))}
      </Bento>
    );
  };

  return (
    <HomeDesign look={look}>
      <View testID={`board-${board}`}>
        {/* Exactly one of the two sends the offline marks: the card itself, or this. */}
        {tripShown ? null : <CheckinQueueFlusher />}
        {sections.length === 0 ? (
          <EmptyState
            title={t('dashboard.customise.emptyTitle')}
            message={t('dashboard.customise.emptyHint')}
            action={onCustomise && { label: t('dashboard.customise.button'), onPress: onCustomise }}
          />
        ) : (
          sections.map((s, i) => {
            const inside = s.cells.flatMap((cell) => cell.keys);
            // The trip card carries its own bottom margin.
            const own = TOP_CARDS.includes(inside[0]!);
            return (
              <Near
                key={inside[0] ?? 'error'}
                show={i < FIRST || reach === Infinity || inside.some((k) => seen.has(k))}
                keys={inside}
                reach={reach}
                see={see}
                style={!own && i < sections.length - 1 && below}
              >
                {() => body(s)}
              </Near>
            );
          })
        )}
        {parked.length > 0 ? <View style={styles.parked}>{parked.map((k) => <React.Fragment key={k}>{draw(k)}</React.Fragment>)}</View> : null}
        {onCustomise && sections.length > 0 ? (
          <View style={styles.customise}>
            <Button testID="home-customise" label={t('dashboard.customise.button')} icon="edit" variant="neutral" onPress={onCustomise} />
          </View>
        ) : null}
      </View>
    </HomeDesign>
  );
}

const styles = StyleSheet.create({
  half: { flex: 1, minWidth: 0 },
  pair: { flexDirection: 'row', flexGrow: 1 },
  parked: { display: 'none' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  customise: { alignItems: 'center', marginTop: DEFAULT_GAP },
});
