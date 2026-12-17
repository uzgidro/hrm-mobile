// «Hammasi / Lyuks / Standart»: one tap leaves the rooms of one type. Nothing to choose from = nothing is drawn.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Chip, Text } from '@/ui';
import { ofType, roomTypes } from '../simple/rooms';

export function RoomTypeChips({ rooms, value, onChange }: { rooms: { room_type?: string | null }[]; value?: string; onChange: (type: string | undefined) => void }) {
  const { t } = useTranslation();
  const types = roomTypes(rooms);
  // A type that has just disappeared from the list (other dates) stays visible while it is chosen: it can be let go.
  if (value && !types.some((x) => ofType({ room_type: x }, value))) types.push(value);
  if (types.length < 2) return null;
  return (
    <View style={styles.box} testID="room-types">
      <Text variant="label" tone="muted">{t('sanTurn.room.type')}</Text>
      <View style={styles.wrap}>
        <Chip label={t('sanTurn.room.all')} selected={!value} onPress={() => onChange(undefined)} testID="room-type-all" />
        {types.map((x) => <Chip key={x} label={x} selected={!!value && ofType({ room_type: x }, value)} onPress={() => onChange(x)} testID={`room-type-${x}`} />)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: 6 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
