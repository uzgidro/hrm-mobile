// HR actions on an employee card: issue a password, send to the turnstile again.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Card } from '@/ui';
import { IssuePasswordSheet } from './IssuePasswordSheet';
import { useTurnstileSync } from './useTurnstileSync';

export function AccountActions({
  employeeId,
  name,
  email,
  isSelf,
}: {
  employeeId: number;
  name: string;
  email?: string | null;
  isSelf: boolean;
}) {
  const { t } = useTranslation();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const turnstile = useTurnstileSync();
  return (
    <Card padded style={styles.card}>
      <View style={styles.body}>
        <Button
          label={t('employees.account.password')}
          icon="lock"
          variant="soft"
          onPress={() => setPasswordOpen(true)}
          full
          testID="issue-password"
        />
        <Button
          label={t('employees.account.turnstileSend')}
          icon="refresh"
          variant="soft"
          loading={turnstile.pendingId === employeeId}
          onPress={() => void turnstile.send(employeeId, name)}
          full
          testID="sync-turnstile"
        />
      </View>
      {passwordOpen && (
        <IssuePasswordSheet
          employeeId={employeeId}
          name={name}
          email={email}
          isSelf={isSelf}
          onClose={() => setPasswordOpen(false)}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 12 },
  body: { gap: 8 },
});
