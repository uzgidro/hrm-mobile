// Two-choice dialog of a late arrival (check-in) / overstay (check-out). `useStayChoice()` gives `ask` for
// callWithChoice / runBulkWithChoice and the `sheet` element to render once in the screen.
import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Sheet, Text } from '@/ui';
import { choiceOptions, type AskChoice, type ChoiceAsk, type ChoiceBody } from '../utils/stayChoice';
import { fmtDate, fmtMoney } from '../utils/sanatorium';

type Pending = { ask: ChoiceAsk; resolve: (b: ChoiceBody | null) => void };

export function useStayChoice(): { ask: AskChoice; sheet: React.ReactElement } {
  const [pending, setPending] = useState<Pending | null>(null);
  const ask = useCallback<AskChoice>((q) => new Promise((resolve) => setPending({ ask: q, resolve })), []);
  const finish = (b: ChoiceBody | null) => {
    pending?.resolve(b);
    setPending(null);
  };
  return { ask, sheet: <StayChoiceSheet ask={pending?.ask ?? null} onAnswer={finish} /> };
}

export function StayChoiceSheet({ ask, onAnswer }: { ask: ChoiceAsk | null; onAnswer: (b: ChoiceBody | null) => void }) {
  const { t } = useTranslation();
  const late = ask?.kind === 'late';
  const k = (key: string, opts?: Record<string, unknown>) => t(`sanatorium.money.${key}`, opts);
  const many = !!ask && ask.count > 1;
  const date = ask?.date ? fmtDate(ask.date) : '—';
  const title = !ask ? '' : many ? k(late ? 'lateBulk' : 'overBulk', { count: ask.count }) : k(late ? 'lateTitle' : 'overTitle');
  const text = !ask ? '' : many ? (late ? k('lateBulkText') : '') : k(late ? 'lateText' : 'overText', { n: ask.nights, date });
  const label = { today: k('fromToday'), booked: k('byBooked'), extend: k('extend'), close: k('closeBooked') } as const;
  return (
    <Sheet visible={!!ask} onClose={() => onAnswer(null)} title={title}>
      {!!ask && (
        <View style={styles.box} testID="stay-choice-sheet">
          {!!text && <Text variant="body">{text}</Text>}
          {ask.names.length > 0 && <Text variant="caption" tone="muted">{ask.names.join(', ')}</Text>}
          {ask.amountNow != null && late && <Text variant="body" testID="choice-amount-booked">{k('amountBooked', { amount: fmtMoney(ask.amountNow) })}</Text>}
          {ask.amountAlt != null && late && ask.canMove && <Text variant="body" testID="choice-amount-today">{k('amountToday', { amount: fmtMoney(ask.amountAlt) })}</Text>}
          {ask.amountAlt != null && !late && <Text variant="body" testID="choice-amount-extra">{k('amountExtra', { amount: fmtMoney(ask.amountAlt) })}</Text>}
          {choiceOptions(ask).map((o, i) => (
            <Button key={o.id} testID={`choice-${o.id}`} label={label[o.id]} variant={i === 0 ? 'primary' : 'soft'} full onPress={() => onAnswer(o.body)} />
          ))}
          <Button testID="choice-cancel" label={t('common.cancel')} variant="soft" full onPress={() => onAnswer(null)} />
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({ box: { gap: 10, paddingBottom: 8 } });
