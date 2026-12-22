// Search input of list screens. Presentational: each screen keeps its own filter, since the
// searched fields differ.
import React from 'react';
import { View } from 'react-native';
import { SearchField } from '@/ui/SearchField';

export function SearchBox({
  value,
  onChangeText,
  placeholder,
  testID,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  testID?: string;
}) {
  return (
    <View testID={testID}>
      <SearchField value={value} onChangeText={onChangeText} placeholder={placeholder} />
    </View>
  );
}
