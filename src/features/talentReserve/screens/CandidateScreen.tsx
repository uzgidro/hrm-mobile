// The candidate card a department head opens: answer the referral, read the profile and the tests
// (web v2 TalentCardModal `HeadCard`).
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { getApiErrorMessage } from '@/api/errors';
import { FormInput } from '@/components/FormInput';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import { formatUzPhone, telUrl } from '@/utils/phone';
import { isHttpUrl } from '@/utils/safeUrl';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, ListRow, LoadingView, PageHeader, Screen, Text } from '@/ui';
import { candidateCardQuery, decideReferral, talentKeys } from '../api';
import {
  answerableReferrals, decisionBody, REFERRAL_TONE, yearsRange,
  type CandidateProfile, type Referral, type ReferralDecision,
} from '../utils/referrals';

const date = (iso?: string | null) => (iso ? dayjs(iso).format('DD.MM.YYYY') : '');

export default function CandidateScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const userId = Number(id) || 0;
  const headed = useAuthStore((s) => s.user?.headed_department_ids);
  const qc = useQueryClient();
  const q = useQuery(candidateCardQuery(userId));
  const card = q.data;

  // Opening the card marks it viewed on the server; the list's dot follows.
  useEffect(() => {
    if (card) void qc.invalidateQueries({ queryKey: [...talentKeys.all, 'my-referrals'] });
  }, [card, qc]);

  return (
    <Screen edges={['top', 'bottom']} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} persistTaps>
      <PageHeader title={t('talent.card')} />
      {!userId ? (
        <EmptyState title={t('talent.empty')} />
      ) : q.isLoading ? (
        <LoadingView />
      ) : !card ? (
        <ErrorState message={getApiErrorMessage(q.error, t('errors.refreshFailed'))} onRetry={() => void q.refetch()} />
      ) : (
        <View style={styles.body}>
          <View style={styles.head}>
            <Avatar name={card.profile.identity.full_name} uri={card.profile.identity.photo_url} size={64} />
            <View style={styles.flex}>
              <Text variant="title">{card.profile.identity.full_name}</Text>
              {!!card.profile.desired_position && <Text variant="label" tone="muted">{card.profile.desired_position}</Text>}
            </View>
          </View>

          {answerableReferrals(card, headed).map((r) => (
            <DecisionCard key={r.id} referral={r} />
          ))}

          <Profile profile={card.profile} />

          <Card title={t('talent.tests')} icon="graduation">
            {card.tests.length === 0 ? (
              <Text variant="label" tone="muted">{t('talent.noTests')}</Text>
            ) : (
              card.tests.map((a) => (
                <ListRow
                  key={a.id}
                  title={a.course_title || '—'}
                  titleLines={2}
                  subtitle={[date(a.started_at), t('talent.violations', { count: a.violation_count }), a.score != null ? `${Math.round(a.score)}%` : '']
                    .filter(Boolean)
                    .join(' · ')}
                  right={
                    <Badge
                      tone={a.status === 'in_progress' ? 'info' : a.passed ? 'success' : 'danger'}
                      label={t(a.status === 'in_progress' ? 'talent.testRunning' : a.passed ? 'talent.testPassed' : 'talent.testFailed')}
                    />
                  }
                />
              ))
            )}
          </Card>
        </View>
      )}
    </Screen>
  );
}

function DecisionCard({ referral }: { referral: Referral }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [comment, setComment] = useState(referral.decision_comment ?? '');
  const [error, setError] = useState('');

  const decide = useMutation({
    mutationFn: (body: Parameters<typeof decideReferral>[1]) => decideReferral(referral.id, body),
    meta: { skipErrorToast: true },
    onSuccess: () => {
      toast.success(t('talent.saved'));
      void qc.invalidateQueries({ queryKey: talentKeys.all });
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (e) => setError(getApiErrorMessage(e, t('errors.actionFailed'))),
  });

  const send = async (decision: ReferralDecision) => {
    const body = decisionBody(decision, comment);
    if (body === 'comment_required') {
      setError(t('talent.reasonRequired'));
      return;
    }
    setError('');
    if (decision === 'declined') {
      const ok = await confirm({
        title: t('talent.declineTitle'),
        message: t('talent.declineMessage', { department: referral.department_name }),
        confirmLabel: t('talent.decision.declined'),
        cancelLabel: t('common.cancel'),
        destructive: true,
      });
      if (!ok) return;
    }
    decide.mutate(body);
  };

  const button = (decision: ReferralDecision, variant: 'primary' | 'soft' | 'dangerGhost') => (
    <Button
      testID={`decision-${decision}`}
      label={t(`talent.decision.${decision}`)}
      variant={variant}
      loading={decide.isPending && decide.variables?.decision === decision}
      disabled={decide.isPending}
      onPress={() => void send(decision)}
      full
    />
  );

  return (
    <Card testID={`referral-card-${referral.id}`}>
      <View style={styles.body}>
        <Text variant="heading">{t('talent.referredTo', { department: referral.department_name })}</Text>
        <Badge label={t(`talent.status.${referral.status}`)} tone={REFERRAL_TONE[referral.status]} />
        <Text variant="caption" tone="muted">{[referral.referred_by_name, date(referral.created_at)].filter(Boolean).join(' · ')}</Text>
        {!!referral.message && <Text variant="body">«{referral.message}»</Text>}
        {!!referral.decided_at && (
          <Text variant="caption" tone="muted">
            {[referral.decided_by_name, date(referral.decided_at), referral.decision_comment].filter(Boolean).join(' · ')}
          </Text>
        )}
        <FormInput
          testID="decision-comment"
          label={t('talent.comment')}
          value={comment}
          placeholder={t('talent.commentPlaceholder')}
          onChangeText={setComment}
          multiline
          maxLength={2000}
        />
        {!!error && <Text variant="label" tone="danger" accessibilityRole="alert">{error}</Text>}
        {button('interested', 'primary')}
        {button('interview', 'soft')}
        {button('declined', 'dangerGhost')}
      </View>
    </Card>
  );
}

function Profile({ profile }: { profile: CandidateProfile }) {
  const { t } = useTranslation();
  const id = profile.identity;
  const phone = telUrl(id.phone_number);
  const facts: [string, string][] = [
    ['birthDate', date(id.birth_date)],
    ['email', id.email ?? ''],
    ['address', id.address ?? ''],
    ['nationality', id.nationality_name ?? ''],
    ['citizenship', id.citizenship_name ?? ''],
  ];
  const languages = (profile.languages ?? []).map((l) => [l.name, l.level].filter(Boolean).join(' · ')).filter(Boolean);
  const docs = profile.documents ?? [];
  const openDoc = (url?: string | null) => {
    if (isHttpUrl(url)) void Linking.openURL(url).catch(() => toast.error(t('talent.openFailed')));
    else toast.error(t('talent.openFailed'));
  };

  return (
    <>
      <Card title={t('talent.profile')} icon="user">
        <View style={styles.facts}>
          {!!id.phone_number && (
            <ListRow
              testID="candidate-phone"
              title={formatUzPhone(id.phone_number) || id.phone_number}
              subtitle={t('talent.fact.phone')}
              onPress={phone ? () => void Linking.openURL(phone).catch(() => {}) : undefined}
            />
          )}
          {facts.filter(([, v]) => v).map(([k, v]) => (
            <View key={k}>
              <Text variant="caption" tone="muted">{t(`talent.fact.${k}`)}</Text>
              <Text variant="body">{v}</Text>
            </View>
          ))}
        </View>
      </Card>

      {!!(profile.about || profile.skills) && (
        <Card title={t('talent.about')} icon="doc">
          <View style={styles.facts}>
            {!!profile.about && <Text variant="body">{profile.about}</Text>}
            {!!profile.skills && <Text variant="label" tone="muted">{profile.skills}</Text>}
          </View>
        </Card>
      )}

      {(profile.education?.length ?? 0) > 0 && (
        <Card title={t('talent.education')} icon="graduation">
          <View style={styles.facts}>
            {profile.education!.map((e, i) => (
              <View key={i}>
                <Text variant="body">{e.institution || '—'}</Text>
                <Text variant="caption" tone="muted">
                  {[e.specialty, e.degree, yearsRange(e.from_year, e.to_year)].filter(Boolean).join(' · ')}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      )}

      {(profile.experience?.length ?? 0) > 0 && (
        <Card title={t('talent.experience')} icon="briefcase">
          <View style={styles.facts}>
            {profile.experience!.map((e, i) => (
              <View key={i}>
                <Text variant="body">{[e.position, e.organization].filter(Boolean).join(' — ') || '—'}</Text>
                <Text variant="caption" tone="muted">{yearsRange(e.from, e.to)}</Text>
                {!!e.description && <Text variant="label" tone="muted">{e.description}</Text>}
              </View>
            ))}
          </View>
        </Card>
      )}

      {languages.length > 0 && (
        <Card title={t('talent.languages')} icon="globe">
          <Text variant="body">{languages.join(', ')}</Text>
        </Card>
      )}

      <Card title={t('talent.documents')} icon="folder">
        {docs.length === 0 ? (
          <Text variant="label" tone="muted">{t('talent.noDocuments')}</Text>
        ) : (
          docs.map((d) => (
            <ListRow
              key={d.id}
              testID={`candidate-document-${d.id}`}
              title={d.title || d.original_name || '—'}
              titleLines={2}
              subtitle={t(`talent.documentKind.${['cv', 'diploma', 'certificate'].includes(d.kind) ? d.kind : 'other'}`)}
              chevron={!!d.url}
              onPress={d.url ? () => openDoc(d.url) : undefined}
            />
          ))
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  facts: { gap: 10 },
});
