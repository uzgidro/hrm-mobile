// «Tugallanmagan qabullar: N» above the doctor's queue: visits of any day whose text was typed and not finished.
import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card, ListRow, Text } from '@/ui';
import { apptDateTime } from '../utils/apptWhen';
import type { DraftLine } from '../utils/visitDrafts';

const FIRST = 3;

export function DraftsBlock({ rows, onOpen }: { rows: DraftLine[]; onOpen: (r: DraftLine) => void }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  if (rows.length === 0) return null;
  const more = rows.length - FIRST;
  return (
    <Card testID="desk-drafts">
      <Text variant="heading">{t('sanVisit.draft.title', { n: rows.length })}</Text>
      {(all ? rows : rows.slice(0, FIRST)).map((r) => (
        <ListRow
          key={r.id}
          testID={`desk-draft-${r.id}`}
          title={r.name}
          subtitle={[apptDateTime(r, t), r.room_number ? `${t('sanatorium.room')} ${r.room_number}` : null].filter(Boolean).join(' · ')}
          chevron
          onPress={() => onOpen(r)}
        />
      ))}
      {more > 0 && <Button testID="desk-drafts-more" label={all ? t('sanVisit.less') : t('sanDay.phrase.more', { count: more })} variant="link" size="sm" style={styles.start} onPress={() => setAll((v) => !v)} />}
    </Card>
  );
}

const styles = StyleSheet.create({ start: { alignSelf: 'flex-start' } });
