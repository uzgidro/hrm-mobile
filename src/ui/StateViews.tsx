// Loading, empty and error states. Loading is the shape of the coming cards; empty and error
// are a glass card with Tomchi, what happened, and the one thing to do about it.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { IconName } from '@/components/Icon';
import { Tomchi } from './mascot/Tomchi';
import type { TomchiMood } from './mascot/tomchiPose';
import { Text } from './Text';
import { Button } from './Button';
import { Card } from './Card';
import { useOnCard } from './cardContext';
import { IconCircle } from './IconCircle';
import { Skeleton } from './Skeleton';

export function LoadingView({ label, rows = 3, gutter = false }: { label?: string; rows?: number; gutter?: boolean }) {
  return (
    <View
      style={[styles.loading, gutter && styles.gutter]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
    >
      {Array.from({ length: rows }, (_, i) => (
        <Card key={i} testID="skeleton-card" style={styles.skelCard}>
          <Skeleton width="40%" height={16} />
          <Skeleton height={13} />
          <Skeleton width="70%" height={13} />
        </Card>
      ))}
    </View>
  );
}

function StateCard({
  mood,
  icon,
  title,
  message,
  action,
  gutter,
}: {
  mood: TomchiMood;
  gutter?: boolean;
  icon?: IconName;
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void; testID?: string };
}) {
  // On a card the state is the card's content: a patch inside a patch reads as a mistake.
  const inside = useOnCard();
  const Box = inside ? View : Card;
  return (
    <View style={[styles.center, inside && styles.inside, gutter && styles.gutter]}>
      <Box style={[styles.card, inside && styles.flat]}>
        <View>
          <Tomchi mood={mood} size={116} />
          {icon && (
            <View style={styles.mark}>
              <IconCircle icon={icon} size={38} />
            </View>
          )}
        </View>
        <Text variant="title" accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {!!message && (
          <Text variant="label" weight="400" tone="muted" style={styles.message}>
            {message}
          </Text>
        )}
        {action && <Button {...action} style={styles.action} />}
      </Box>
    </View>
  );
}

export function EmptyState({
  title,
  message,
  action,
  actionLabel,
  onAction,
  icon,
  pose = 'idle',
  gutter,
}: {
  title: string;
  /** Side margin for a state that stands straight on the page, outside a padded scroll. */
  gutter?: boolean;
  message?: string;
  /** Small mark beside the mascot: what kind of thing is missing. */
  icon?: IconName;
  action?: { label: string; onPress: () => void };
  /** Eski API — `action` bilan bir xil. */
  actionLabel?: string;
  onAction?: () => void;
  pose?: TomchiMood;
}) {
  const act = action ?? (actionLabel && onAction ? { label: actionLabel, onPress: onAction } : undefined);
  return <StateCard mood={pose} gutter={gutter} icon={icon} title={title} message={message} action={act && { ...act, testID: 'empty-action' }} />;
}

export function ErrorState({
  title,
  message,
  onRetry,
  gutter,
}: {
  gutter?: boolean;
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <StateCard
      mood="sad"
      gutter={gutter}
      title={title ?? t('errors.generic')}
      message={message}
      action={onRetry && { label: t('common.retry'), onPress: onRetry }}
    />
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, paddingVertical: 12, gap: 14 },
  skelCard: { gap: 11 },
  center: { flexGrow: 1, alignItems: 'center', paddingVertical: 16 },
  gutter: { paddingHorizontal: 16 },
  inside: { paddingVertical: 0 },
  flat: { paddingHorizontal: 8, paddingVertical: 12 },
  card: { width: '100%', maxWidth: 480, alignItems: 'center', paddingHorizontal: 24, paddingVertical: 26 },
  mark: { position: 'absolute', right: -18, bottom: 6 },
  title: { textAlign: 'center', fontSize: 20, lineHeight: 26, marginTop: 14 },
  message: { textAlign: 'center', maxWidth: 340, marginTop: 6 },
  action: { marginTop: 18, minWidth: 180 },
});
