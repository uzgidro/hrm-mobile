// Values the category's body template asks for (web CreateOrderModal helper inputs).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { DatePickerModal } from '@/components/DatePicker';
import { PickerModal, type PickerOption } from '@/components/PickerModal';
import { SelectField } from '@/ui';

export function OrderTemplateInputs({
  employeeOptions, employeesLoading, employeeId, onEmployee, start, onStart, end, onEnd,
}: {
  employeeOptions: PickerOption[];
  employeesLoading: boolean;
  employeeId: number | null;
  onEmployee: (id: number) => void;
  start: string | null;
  onStart: (iso: string) => void;
  end: string | null;
  onEnd: (iso: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<'employee' | 'start' | 'end' | null>(null);
  const fmt = (d: string | null) => (d ? dayjs(d).format('DD.MM.YYYY') : undefined);
  return (
    <View style={styles.wrap} testID="order-template-inputs">
      <SelectField
        label={t('orders.tplEmployee')}
        value={employeeOptions.find((o) => o.value === employeeId)?.label}
        placeholder={t('orders.selectPlaceholder')}
        onPress={() => setOpen('employee')}
      />
      <View style={styles.row}>
        <View style={styles.half}>
          <SelectField label={t('orders.tplStart')} value={fmt(start)} icon="calendar" onPress={() => setOpen('start')} />
        </View>
        <View style={styles.half}>
          <SelectField label={t('orders.tplEnd')} value={fmt(end)} icon="calendar" onPress={() => setOpen('end')} />
        </View>
      </View>
      <PickerModal
        visible={open === 'employee'}
        title={t('orders.tplEmployee')}
        options={employeeOptions}
        loading={employeesLoading}
        selected={employeeId}
        onClose={() => setOpen(null)}
        onSelect={(v) => {
          onEmployee(v);
          setOpen(null);
        }}
      />
      {(open === 'start' || open === 'end') && (
        <DatePickerModal
          visible
          value={(open === 'start' ? start : end) ?? undefined}
          title={t(open === 'start' ? 'orders.tplStart' : 'orders.tplEnd')}
          onConfirm={open === 'start' ? onStart : onEnd}
          onClose={() => setOpen(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, marginBottom: 12 },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
});
