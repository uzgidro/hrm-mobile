// Registrar's rooms: capacity, price, a 14-day occupancy strip per room and create / edit.
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { Badge, Button, Card, Chip, EmptyState, PageHeader, Screen, Segmented, Sheet, Text } from '@/ui';
import { toneColors } from '@/ui/Chip';
import { useSaveRoom } from '../api/mutations';
import { useSingleFlight } from '../simple/useSingleFlight';
import { availabilityQuery, roomsQuery, sanKeys } from '../api/queries';
import { ChoiceField, ErrorLine, opt, optNull, SwitchRow } from '../components/forms';
import { Denied, QueryBlock, useSanAccess, useSanReadOnly } from '../components/common';
import { OccupancyGrid } from '../components/OccupancyGrid';
import { BulkToolbar, RowBox, useSelection, type Selection } from '../bulk';
import { PoiField, usePoiOn } from '../components/sections1/PoiField';
import { RoomCover } from '../components/RoomCover';
import { RoomGallery, type GalleryState } from '../components/RoomGallery';
import { RoomPhotoManager } from '../components/RoomPhotoManager';
import type { AvailabilityRoom, PriceMode, Room } from '../types';
import { addDays, sanErrorMessage, todayIso, roomLabel, buildingName } from '../utils/sanatorium';
import { roomPrices } from '../utils/treatmentPrice';

const DAYS = 14;

type View_ = 'grid' | 'rooms';

export default function RoomsScreen() {
  const { t } = useTranslation();
  // The occupancy grid is for the registrar and the room keeper; the rooms CRUD list stays registrar-only.
  const allowed = useSanAccess('registrar', 'room_keeper');
  const registrar = useSanAccess('registrar');
  const params = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<View_>(params.view === 'rooms' ? 'rooms' : 'grid');
  const showList = registrar && view === 'rooms';
  const qc = useQueryClient();
  if (!allowed) return <Denied />;
  return (
    <Screen refreshing={false} onRefresh={() => {
        void qc.invalidateQueries({ queryKey: [...sanKeys.all, 'availability'] });
        void qc.invalidateQueries({ queryKey: sanKeys.rooms() });
      }} testID="sanatorium-rooms-screen">
      {registrar ? (
        <>
          <PageHeader title={t('sanatorium.nav.rooms')} />
          <Segmented
            testID="rooms-seg"
            value={view}
            onChange={setView}
            options={[{ value: 'grid', label: t('sanGuests.gridTab') }, { value: 'rooms', label: t('sanGuests.listTab') }]}
          />
        </>
      ) : (
        <PageHeader title={t('sanatorium.nav.rooms')} />
      )}
      {showList ? <RoomsList /> : <OccupancyGrid />}
    </Screen>
  );
}

function RoomsList() {
  const { t } = useTranslation();
  const readOnly = useSanReadOnly();
  const start = todayIso();
  const rooms = useQuery(roomsQuery(true));
  const avail = useQuery(availabilityQuery(start, DAYS, true));
  const [edit, setEdit] = useState<Room | 'new' | null>(null);
  const [gallery, setGallery] = useState<GalleryState>(null);
  const sel = useSelection();
  const byId = new Map((avail.data?.rooms ?? []).map((r) => [r.id, r]));
  return (
    <View testID="rooms-list">
      <BulkToolbar entity="rooms" filter={{ include_inactive: true }} sel={sel} allIds={(rooms.data ?? []).map((r) => r.id)} />
      {!readOnly && <Button testID="room-add" label={t('sanatorium.addRoom')} icon="plus" size="sm" variant="soft" onPress={() => setEdit('new')} />}
      <QueryBlock query={rooms}>
        {(items) =>
          items.length === 0 ? (
            <EmptyState title={t('sanatorium.noRooms')} />
          ) : (
            <View style={styles.stack}>
              {items.map((r) => (
                <RoomCard key={r.id} sel={sel} room={r} occ={byId.get(r.id)} start={start} onEdit={readOnly ? undefined : () => setEdit(r)} onGallery={() => setGallery({ title: `${t('sanatorium.room')} ${roomLabel(r)}`, photos: r.photos ?? [], index: 0 })} />
              ))}
            </View>
          )
        }
      </QueryBlock>
      <RoomSheet room={edit} onClose={() => setEdit(null)} onCreated={(r) => setEdit(r)} />
      <RoomGallery state={gallery} onClose={() => setGallery(null)} />
    </View>
  );
}

function RoomCard({ sel, room, occ, start, onEdit, onGallery }: { sel: Selection; room: Room; occ?: AvailabilityRoom; start: string; onEdit?: () => void; onGallery: () => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const price = room.price_per_day ? `${roomPrices(t, room)} / ${t(room.price_mode === 'per_room' ? 'sanatorium.perRoom' : 'sanatorium.perBed')}` : null;
  return (
    <Card testID={`room-${room.id}`}>
      <View style={styles.head}>
        <RowBox sel={sel} id={room.id} testID={`room-check-${room.id}`} />
        <RoomCover photos={room.photos} onOpen={onGallery} testID={`cover-${room.id}`} />
        <View style={styles.flex}>
          <Text variant="heading">{t('sanatorium.room')} {room.number}</Text>
          <Text variant="caption" tone="muted">
            {[buildingName(room.building), room.floor != null ? `${room.floor}-${t('sanatorium.floor')}` : null, room.room_type, `${room.capacity} ${t('sanatorium.beds')}`].filter(Boolean).join(' · ')}
          </Text>
          {!!price && <Text variant="caption" tone="muted">{price}</Text>}
        </View>
        {!room.is_active ? <Badge label={t('sanatorium.inactive')} tone="neutral" testID={`room-inactive-${room.id}`} /> : room.out_of_service ? <Badge label={t('sanatorium.outOfService')} tone="danger" /> : null}
        {onEdit && <Button label={t('sanatorium.edit')} variant="soft" size="sm" icon="edit" onPress={onEdit} testID={`room-edit-${room.id}`} />}
      </View>
      {room.out_of_service && !!room.out_of_service_note && (
        <Text variant="caption" tone="danger" testID={`room-oos-note-${room.id}`}>{room.out_of_service_note}</Text>
      )}
      {occ && !room.out_of_service && (
        <View style={styles.strip} testID={`strip-${room.id}`}>
          {occ.occupancy.map((n, i) => {
            const tone = n >= room.capacity ? 'danger' : n > 0 ? 'warning' : 'success';
            const col = toneColors(c, tone);
            return (
              <View key={i} style={[styles.cell, { backgroundColor: col.soft }]}>
                <Text variant="caption" style={{ color: col.fg, fontSize: 10, lineHeight: 12 }}>{addDays(start, i).slice(8)}</Text>
                <Text variant="caption" weight="700" style={{ color: col.fg }}>{n}</Text>
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );
}

function RoomSheet({ room, onClose, onCreated }: { room: Room | 'new' | null; onClose: () => void; onCreated: (r: Room) => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={!!room} onClose={onClose} title={room === 'new' ? t('sanatorium.addRoom') : t('sanatorium.editRoom')} scroll>
      {room && <RoomForm key={room === 'new' ? 'new' : room.id} room={room === 'new' ? null : room} onClose={onClose} onCreated={onCreated} />}
    </Sheet>
  );
}

function RoomForm({ room, onClose, onCreated }: { room: Room | null; onClose: () => void; onCreated: (r: Room) => void }) {
  const { t } = useTranslation();
  const sp = useSpeech(room?.id);
  const save = useSaveRoom();
  const flight = useSingleFlight();
  const [number, setNumber] = useState(room?.number ?? '');
  const [building, setBuilding] = useState(room?.building ?? '');
  // Existing buildings to pick from: one spelling per building keeps the per-building number rule meaningful.
  const allRooms = useQuery(roomsQuery());
  const buildings = useMemo(() => [...new Set((allRooms.data ?? []).map((r) => r.building).filter((b): b is string => !!b))]
    .sort((x, y) => x.localeCompare(y, undefined, { numeric: true })), [allRooms.data]);
  const [floor, setFloor] = useState(room?.floor != null ? String(room.floor) : '');
  // Existing room types to pick from: a season rule matches the type by text, so one spelling helps.
  const roomTypes = useMemo(() => [...new Set((allRooms.data ?? []).map((r) => r.room_type?.trim()).filter((x): x is string => !!x))]
    .sort((x, y) => x.localeCompare(y)), [allRooms.data]);
  const [type, setType] = useState(room?.room_type ?? '');
  const [capacity, setCapacity] = useState(String(room?.capacity ?? 2));
  const [price, setPrice] = useState(room?.price_per_day ? String(Number(room.price_per_day)) : '0');
  // Empty = the same as the price without treatment.
  const [priceTreatment, setPriceTreatment] = useState(room?.price_per_day_treatment ? String(Number(room.price_per_day_treatment)) : '');
  const [mode, setMode] = useState<PriceMode>(room?.price_mode ?? 'per_bed');
  const [desc, setDesc] = useState(room?.description ?? '');
  const [oos, setOos] = useState(room?.out_of_service ?? false);
  const [oosNote, setOosNote] = useState(room?.out_of_service_note ?? '');
  const [active, setActive] = useState(room?.is_active ?? true);
  const poiOn = usePoiOn();
  const [poiId, setPoiId] = useState<number | null>(room?.poi_id ?? null);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const cap = Number.parseInt(capacity, 10);
    const fl = floor.trim() ? Number.parseInt(floor, 10) : null;
    const pr = Number(price.replace(',', '.'));
    const prT = priceTreatment.trim() ? Number(priceTreatment.replace(',', '.')) : null;
    if (!number.trim()) return setError(t('sanatorium.numberRequired'));
    if (!Number.isFinite(cap) || cap < 1 || cap > 50) return setError(t('sanatorium.capacityRange'));
    if (!Number.isFinite(pr) || pr < 0) return setError(t('sanatorium.priceInvalid'));
    if (prT !== null && (!Number.isFinite(prT) || prT < 0)) return setError(t('sanatorium.priceInvalid'));
    try {
      const saved = (await save.mutateAsync({
        id: room?.id,
        body: {
          number: number.trim(),
          building: optNull(building),
          floor: fl,
          room_type: optNull(type),
          capacity: cap,
          price_per_day: pr.toFixed(2),
          price_per_day_treatment: prT === null ? null : prT.toFixed(2),
          price_mode: mode,
          description: optNull(desc),
          out_of_service: oos,
          out_of_service_note: oos ? opt(oosNote) ?? null : null,
          is_active: active,
          ...(poiOn ? { poi_id: poiId } : {}),
        },
      })) as Room;
      toast.success(t('sanatorium.saved'));
      // A new room reopens in edit mode so photos can be added right away (they need the room id).
      if (room) onClose();
      else onCreated(saved);
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };
  return (
    <View style={styles.form} testID="room-sheet">
      {room ? <RoomPhotoManager roomId={room.id} title={`${t('sanatorium.room')} ${roomLabel(room)}`} /> : <Text variant="caption" tone="muted">{t('sanatorium.photosAfterSave')}</Text>}
      <FormInput label={t('sanatorium.roomNumber')} value={number} onChangeText={setNumber} required testID="room-number" />
      <FormInput label={t('sanatorium.building')} value={building} onChangeText={setBuilding} testID="room-building" />
      {buildings.length > 0 && (
        <View style={styles.buildings}>
          {buildings.map((b) => (
            <Chip key={b} testID={`room-building-${b}`} label={buildingName(b)} selected={building.trim() === b} onPress={() => setBuilding(b)} />
          ))}
        </View>
      )}
      <FormInput label={t('sanatorium.floorLabel')} value={floor} onChangeText={setFloor} keyboardType="number-pad" testID="room-floor" />
      <FormInput label={t('sanatorium.roomType')} value={type} onChangeText={setType} testID="room-type" />
      {roomTypes.length > 0 && (
        <View style={styles.buildings}>
          {roomTypes.map((x) => (
            <Chip key={x} testID={`room-type-${x}`} label={x} selected={type.trim().toLowerCase() === x.toLowerCase()} onPress={() => setType(x)} />
          ))}
        </View>
      )}
      <FormInput label={t('sanatorium.capacity')} value={capacity} onChangeText={setCapacity} keyboardType="number-pad" required testID="room-capacity" />
      <FormInput label={t('sanatorium.price.room')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" testID="room-price" />
      <FormInput label={t('sanatorium.price.roomTreatment')} value={priceTreatment} onChangeText={setPriceTreatment} placeholder={price} keyboardType="decimal-pad" testID="room-price-treatment" />
      <Text variant="caption" tone="muted">{t('sanatorium.price.roomTreatmentHint')}</Text>
      <ChoiceField
        label={t('sanatorium.priceMode')}
        value={mode}
        options={[{ value: 'per_bed' as PriceMode, label: t('sanatorium.perBed') }, { value: 'per_room' as PriceMode, label: t('sanatorium.perRoom') }]}
        onChange={(v) => v && setMode(v)}
        testID="room-mode"
      />
      <MicInput speech={sp} field="desc" label={t('sanatorium.description')} value={desc} onChangeText={setDesc} multiline testID="room-desc" />
      <PoiField value={poiId} onChange={setPoiId} testID="room-poi" />
      <SwitchRow label={t('sanatorium.outOfService')} value={oos} onChange={setOos} testID="room-oos" />
      {oos && <MicInput speech={sp} field="oosnote" label={t('sanatorium.outOfServiceNote')} value={oosNote} onChangeText={setOosNote} testID="room-oos-note-input" />}
      <SwitchRow label={t('sanatorium.active')} value={active} onChange={setActive} testID="room-active" />
      <ErrorLine message={error} testID="room-error" />
      <Button testID="room-save" label={t('common.save')} full disabled={sp.speaking > 0} loading={save.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  strip: { flexDirection: 'row', flexWrap: 'wrap', gap: 3, marginTop: 10 },
  buildings: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: -4 },
  cell: { width: 22, borderRadius: 6, alignItems: 'center', paddingVertical: 2 },
  form: { gap: 2, paddingBottom: 8 },
});
