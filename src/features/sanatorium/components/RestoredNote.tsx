// «Tiklandi» above a form that was filled from a draft, with the way to throw it away.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from '@/ui';

export function RestoredNote({ text, action, onClear, testID }: { text: string; action?: string; onClear?: () => void; testID: string }) {
  return (
    <View style={styles.box} testID={testID}>
      <Text variant="label" tone="muted">{text}</Text>
      {!!action && !!onClear && <Button testID={`${testID}-clear`} label={action} variant="link" size="sm" onPress={onClear} />}
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: 4, marginBottom: 10, alignItems: 'flex-start' } });
