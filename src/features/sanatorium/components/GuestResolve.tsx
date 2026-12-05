// Decisions the registrar takes after a 409 of the guests audit package: which existing card a person is
// (possible_duplicate), is it the same person (identity_mismatch), save an organization twin anyway.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import i18n from '@/i18n';
import { confirm } from '@/lib/confirm';
import { Button, Card, Sheet, Text } from '@/ui';
import type { DupInfo, IdentityInfo, OrgDupInfo } from '../utils/guestsAudit';
import { fmtDate } from '../utils/sanatorium';

/** Candidates of a possible duplicate: «this card» per row, or a new card. */
export function DuplicateSheet({ info, onPick, onNew, onClose }: { info: DupInfo | null; onPick: (id: number) => void; onNew: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={!!info} onClose={onClose} title={t('sanatorium.dup.title')} scroll>
      {info && (
        <View style={styles.stack} testID="dup-sheet">
          <Text variant="body">{t('sanatorium.dup.text', { name: info.name })}</Text>
          {info.candidates.map((c) => (
            <Card key={c.id} testID={`dup-${c.id}`}>
              <Text variant="body" weight="600">{c.full_name}</Text>
              <Text variant="caption" tone="muted">
                {[c.birth_date ? fmtDate(c.birth_date) : null, c.has_passport ? null : t('sanatorium.dup.noPassport')].filter(Boolean).join(' · ')}
              </Text>
              {!!c.last_stay && (
                <Text variant="caption" tone="muted">{t('sanatorium.dup.lastStay')}: {fmtDate(c.last_stay.planned_from)} → {fmtDate(c.last_stay.planned_to)}</Text>
              )}
              <Button testID={`dup-pick-${c.id}`} label={t('sanatorium.dup.pick')} size="sm" onPress={() => onPick(c.id)} />
            </Card>
          ))}
          <Button testID="dup-new" label={t('sanatorium.dup.createNew')} variant="soft" full onPress={onNew} />
          <Button testID="dup-cancel" label={t('common.cancel')} variant="neutral" full onPress={onClose} />
        </View>
      )}
    </Sheet>
  );
}

/** «The card says: X. Is it the same person?» -> true = resend with confirm_identity. */
export const confirmIdentity = (info: IdentityInfo): Promise<boolean> =>
  confirmText('sanatorium.identity.title', 'sanatorium.identity.text', { name: info.name }, 'sanatorium.identity.yes');

/** «Such an organization exists: X. Save anyway?» -> true = resend with force. */
export const confirmOrgDuplicate = (info: OrgDupInfo): Promise<boolean> =>
  confirmText('sanatorium.orgDup.title', 'sanatorium.orgDup.text', { name: info.name }, 'sanatorium.orgDup.force');

function confirmText(title: string, text: string, vars: Record<string, string>, yes: string): Promise<boolean> {
  return confirm({ title: i18n.t(title), message: i18n.t(text, vars), confirmLabel: i18n.t(yes), cancelLabel: i18n.t('sanatorium.orgDup.cancel') });
}

const styles = StyleSheet.create({ stack: { gap: 10, paddingBottom: 8 } });
