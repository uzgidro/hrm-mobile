// One branch request: who asked, what was asked and the answer, with the actions the server allows.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { Badge, Button, Card, Text } from '@/ui';
import type { Tone } from '@/ui/Chip';
import { spanText, type ExamRequest, type RequestStatus } from '../../utils/requests';

export const REQUEST_TONE: Record<RequestStatus, Tone> = {
  new: 'warning',
  accepted: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

const stamp = (iso: string | null) => (iso ? dayjs(iso).format('DD.MM.YYYY HH:mm') : '');

export function RequestCard({
  request: r,
  cancelling,
  onAccept,
  onReject,
  onCancel,
}: {
  request: ExamRequest;
  cancelling: boolean;
  onAccept: (r: ExamRequest) => void;
  onReject: (r: ExamRequest) => void;
  onCancel: (r: ExamRequest) => void;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const wanted = spanText(r.preferred_from, r.preferred_to);
  const planned = spanText(r.scheduled_from, r.scheduled_to);
  return (
    <Card testID={`medreq-${r.id}`} icon="building" tint="green" title={r.branch.name ?? '—'}>
      <View style={styles.body}>
        <View style={styles.row}>
          <Text variant="caption" tone="muted" style={styles.flex}>
            {r.requested_by ?? '—'} · {stamp(r.created_at)}
          </Text>
          <Badge testID={`medreq-status-${r.id}`} label={t(`medicalRequest.status_${r.status}`)} tone={REQUEST_TONE[r.status]} />
        </View>
        <Text variant="body">{t('medicalRequest.people', { n: r.employee_count })}</Text>
        {!!wanted && r.status === 'new' && (
          <Text variant="body" tone="muted">
            {t('medicalRequest.wanted', { span: wanted })}
          </Text>
        )}
        {!!r.note && (
          <View style={[styles.note, { backgroundColor: c.surface2 }]}>
            <Text variant="label" tone="muted">
              {r.note}
            </Text>
          </View>
        )}
        {r.status === 'accepted' && !!planned && (
          <View style={[styles.note, { backgroundColor: c.successSoft }]} testID={`medreq-scheduled-${r.id}`}>
            <Text variant="label" tone="success" style={styles.bold}>
              {t('medicalRequest.scheduled', { span: planned, hour: r.scheduled_time ?? '' })}
            </Text>
            <Text variant="caption" tone="success">
              {t('medicalRequest.plannedCount', { n: r.planned_count ?? 0 })}
              {r.campaign ? ` · «${r.campaign.name}»` : ''}
            </Text>
          </View>
        )}
        {(r.status === 'accepted' || r.status === 'rejected') && !!r.answer_note && (
          <Text variant="label" tone={r.status === 'rejected' ? 'danger' : 'muted'}>
            {t(r.status === 'rejected' ? 'medicalRequest.reasonLabel' : 'medicalRequest.answerNoteLabel')}: {r.answer_note}
          </Text>
        )}
        {!!r.handled_by && r.status !== 'new' && (
          <Text variant="caption" tone="subtle">
            {t('medicalRequest.handledBy', { name: r.handled_by, at: stamp(r.handled_at) })}
          </Text>
        )}
        {(r.can_answer || r.can_cancel) && (
          <View style={styles.actions}>
            {r.can_cancel && (
              <Button testID={`medreq-cancel-${r.id}`} label={t('medicalRequest.cancel')} variant="ghost" size="sm" loading={cancelling} onPress={() => onCancel(r)} />
            )}
            {r.can_answer && (
              <>
                <Button testID={`medreq-reject-${r.id}`} label={t('medicalRequest.reject')} variant="dangerGhost" size="sm" onPress={() => onReject(r)} />
                <Button testID={`medreq-accept-${r.id}`} label={t('medicalRequest.accept')} size="sm" onPress={() => onAccept(r)} />
              </>
            )}
          </View>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  note: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  bold: { fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
});
