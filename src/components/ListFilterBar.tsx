// Filters of a list: the search and one «Filters» button (2026-10-06, the user: rows of chips under
// the search only confuse). The choices are made in a sheet; what is chosen stands under the search
// as chips that are removed with a tap. Nothing chosen: no row at all.
//
// In the sheet a short group is a set of chips, a yes/no group is a switch, and a long group
// (departments, order types) is one row that opens its own list with a search (2026-12-23: two long
// lists in one sheet could not be scrolled past).
import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { trackFilter } from "@/services/actionLog/events";
import { useTheme } from "@/theme/ThemeProvider";
import { pill, radii } from "@/theme/tokens";
import { Button, Chip, SearchField, Sheet, Text, Toggle } from "@/ui";
import { CountBadge } from "@/ui/CountBadge";
import { foldText } from "@/utils/searchFold";
import { ChipScroll } from "./ChipScroll";
import { Icon } from "./Icon";
import { SearchBox } from "./SearchBox";

export type FilterGroup = {
  key: string;
  title: string;
  /** The value that means «nothing chosen». */
  allValue: string;
  /** «All» by default. */
  allLabel?: string;
  /** One option: a switch between `allValue` and it. */
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
  /** A field of its own instead of the options (a date); `valueLabel` is what its chip says. */
  control?: React.ReactNode;
  valueLabel?: string;
};

/** Too many options, or names too long, for chips. */
const isLong = (g: FilterGroup): boolean => g.options.length > 10 || g.options.some((o) => o.label.length > 28);
/** From here on a list is searched, not read. */
const SEARCH_FROM = 12;

/** The round button beside a search: tinted and numbered while something is chosen. */
export function FilterButton({ count, onPress, expanded, testID }: { count: number; onPress: () => void; expanded?: boolean; testID?: string }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const on = count > 0;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={on ? t("common.filtersCount", { count }) : t("common.filters")}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      style={({ pressed }) => [styles.btn, on ? { backgroundColor: c.brandSoft } : pill(c), pressed && styles.pressed]}
    >
      <Icon name="filter" size={20} color={on ? c.brandStrong : c.fg} />
      {on && (
        <View style={styles.badge}>
          <CountBadge count={count} />
        </View>
      )}
    </Pressable>
  );
}

export function ListFilterBar({
  search = "",
  onSearch,
  placeholder = "",
  lead,
  groups,
  resultCount,
  flush = false,
  testID = "list-filters",
}: {
  search?: string;
  onSearch?: (v: string) => void;
  placeholder?: string;
  /** What stands beside the button where there is nothing to search: the status chips. */
  lead?: React.ReactNode;
  /** Without groups only the search is drawn. */
  groups: FilterGroup[];
  /** How many rows the present choice gives: shown on the button that closes the sheet. */
  resultCount?: number;
  /** Inside a padded `Screen`: no side margins of its own. */
  flush?: boolean;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const [open, setOpen] = useState(false);
  const [inside, setInside] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const active = groups.filter((g) => g.value !== g.allValue);
  const allLabel = (g: FilterGroup) => g.allLabel ?? t("common.filterAll");
  const labelOf = (g: FilterGroup) => g.valueLabel ?? g.options.find((o) => o.value === g.value)?.label ?? allLabel(g);
  // Every way a choice changes (chip, switch, list, removing) goes through here, for the journal.
  const labelFor = (g: FilterGroup, v: string) =>
    v === g.allValue ? allLabel(g) : g.options.find((o) => o.value === v)?.label ?? g.valueLabel ?? v;
  const choose = (g: FilterGroup, v: string) => {
    if (v !== g.value) trackFilter(g.title, { [g.title]: [labelOf(g), labelFor(g, v)] });
    g.onChange(v);
  };
  const clearAll = () => {
    trackFilter(t("common.filters"), Object.fromEntries(active.map((g) => [g.title, [labelOf(g), allLabel(g)]])));
    groups.forEach((g) => g.onChange(g.allValue));
  };
  const enter = (key: string | null) => {
    setFind("");
    setInside(key);
  };
  const close = () => {
    setOpen(false);
    enter(null);
  };
  const long = groups.find((g) => g.key === inside);
  const needle = foldText(find.trim());
  const found = long
    ? [{ value: long.allValue, label: allLabel(long) }, ...long.options].filter((o) => !needle || foldText(o.label).includes(needle))
    : [];

  return (
    <View style={[styles.wrap, flush && styles.flush]} testID={testID}>
      <View style={styles.row}>
        <View style={styles.flex}>
          {onSearch ? <SearchBox value={search} onChangeText={onSearch} placeholder={placeholder} /> : lead}
        </View>
        {groups.length > 0 && <FilterButton testID={`${testID}-open`} count={active.length} onPress={() => setOpen(true)} />}
      </View>

      {active.length > 0 && (
        <ChipScroll bleed>
          {active.map((g) => (
            <Pressable
              key={g.key}
              testID={`${testID}-active-${g.key}`}
              onPress={() => choose(g, g.allValue)}
              hitSlop={{ top: 4, bottom: 4 }}
              accessibilityRole="button"
              accessibilityLabel={`${labelOf(g)}, ${t("common.clear")}`}
              style={({ pressed }) => [styles.activeChip, { backgroundColor: c.brandSoft }, pressed && styles.pressed]}
            >
              <Text variant="label" weight="600" style={[styles.shrink, { color: c.brandStrong }]} numberOfLines={1}>
                {labelOf(g)}
              </Text>
              <Icon name="close" size={14} color={c.brandStrong} strokeWidth={2.6} />
            </Pressable>
          ))}
          {active.length > 1 && (
            <Pressable testID={`${testID}-clear`} onPress={clearAll} hitSlop={{ top: 4, bottom: 4 }} accessibilityRole="button" style={styles.clear}>
              <Text variant="label" weight="600" tone="muted">
                {t("common.clear")}
              </Text>
            </Pressable>
          )}
        </ChipScroll>
      )}

      <Sheet visible={open} onClose={long ? () => enter(null) : close} title={long ? long.title : t("common.filters")}>
        {long ? (
          <View style={styles.sheet}>
            {long.options.length >= SEARCH_FROM && <SearchField value={find} onChangeText={setFind} placeholder={t("common.search")} />}
            <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
              {found.length === 0 && (
                <Text tone="muted" style={styles.none}>
                  {t("common.noMatch")}
                </Text>
              )}
              {found.map((o, i) => {
                const sel = long.value === o.value;
                return (
                  <Pressable
                    key={o.value}
                    testID={`${testID}-${long.key}-${o.value}`}
                    onPress={() => {
                      choose(long, o.value);
                      enter(null);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: sel }}
                    style={({ pressed }) => [styles.option, i > 0 && [styles.line, { borderTopColor: c.border }], pressed && { backgroundColor: c.press }]}
                  >
                    <Text variant="body" weight={sel ? "700" : undefined} style={[styles.flex, sel && { color: c.brandStrong }]}>
                      {o.label}
                    </Text>
                    {sel && <Icon name="check" size={18} color={c.brandStrong} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : (
          <View style={styles.sheet}>
            {/* The groups scroll, the buttons stay in place under them. */}
            <ScrollView style={styles.scroll} contentContainerStyle={styles.groups} keyboardShouldPersistTaps="handled">
              {groups.map((g) => {
                if (g.control) return <View key={g.key}>{g.control}</View>;
                if (g.options.length === 1) {
                  const only = g.options[0]!;
                  return (
                    <View key={g.key} style={styles.option}>
                      <Text variant="body" style={styles.flex}>
                        {only.label}
                      </Text>
                      <Toggle
                        testID={`${testID}-${g.key}-${only.value}`}
                        value={g.value === only.value}
                        onValueChange={(v) => choose(g, v ? only.value : g.allValue)}
                        accessibilityLabel={only.label}
                      />
                    </View>
                  );
                }
                if (isLong(g)) {
                  const chosen = g.value !== g.allValue;
                  return (
                    <Pressable
                      key={g.key}
                      testID={`${testID}-${g.key}`}
                      onPress={() => enter(g.key)}
                      accessibilityRole="button"
                      accessibilityLabel={`${g.title}: ${labelOf(g)}`}
                      style={({ pressed }) => [styles.option, pressed && styles.pressed]}
                    >
                      <View style={styles.flex}>
                        <Text variant="label" tone="muted">
                          {g.title}
                        </Text>
                        <Text variant="body" weight="600" numberOfLines={2} style={chosen && { color: c.brandStrong }}>
                          {labelOf(g)}
                        </Text>
                      </View>
                      <Icon name="chevronRight" size={18} color={c.fgMuted} />
                    </Pressable>
                  );
                }
                return (
                  <View key={g.key} style={styles.group}>
                    <Text variant="label" tone="muted">
                      {g.title}
                    </Text>
                    <View style={styles.chips}>
                      {[{ value: g.allValue, label: allLabel(g) }, ...g.options].map((o) => (
                        <Chip
                          key={o.value}
                          testID={`${testID}-${g.key}-${o.value}`}
                          label={o.label}
                          selected={g.value === o.value}
                          onPress={() => choose(g, o.value)}
                        />
                      ))}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
            <View style={styles.footer}>
              <View style={styles.flex}>
                <Button label={t("common.clear")} variant="ghost" full disabled={!active.length} onPress={clearAll} />
              </View>
              <View style={styles.apply}>
                <Button
                  testID={`${testID}-apply`}
                  label={resultCount === undefined ? t("common.filtersApply") : `${t("common.filtersApply")} (${resultCount})`}
                  full
                  onPress={close}
                />
              </View>
            </View>
          </View>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingBottom: 10, gap: 8 },
  flush: { paddingHorizontal: 0, paddingBottom: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  btn: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.7 },
  badge: { position: "absolute", top: -6, right: -6 },
  activeChip: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, minHeight: 38, borderRadius: radii.pill, maxWidth: 260 },
  clear: { minHeight: 38, justifyContent: "center", paddingHorizontal: 6 },
  sheet: { gap: 12, paddingBottom: 8, flexShrink: 1 },
  // Room for the shadows of the chips, which the scroll view would cut.
  scroll: { flexShrink: 1, marginHorizontal: -6 },
  groups: { gap: 16, paddingHorizontal: 6, paddingBottom: 4 },
  group: { gap: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 6, minHeight: 48 },
  line: { borderTopWidth: StyleSheet.hairlineWidth },
  none: { paddingVertical: 24, textAlign: "center" },
  apply: { flex: 2, minWidth: 0 },
  footer: { flexDirection: "row", gap: 10, marginTop: 4 },
});
