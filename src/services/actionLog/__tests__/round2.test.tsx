import React from 'react';
import fs from 'fs';
import path from 'path';
import * as RealDocumentPicker from 'expo-document-picker';
import * as RealImagePicker from 'expo-image-picker';
import { AppState, type AppStateStatus } from 'react-native';
import { renderWithProviders, screen, fireEvent } from '@/test/renderWithProviders';
import { ListFilterBar } from '@/components/ListFilterBar';
import { PickerModal } from '@/components/PickerModal';
import * as DocumentPicker from '@/lib/documentPicker';
import * as ImagePicker from '@/lib/imagePicker';
import { toast } from '@/lib/toast';
import { SearchField } from '@/ui/SearchField';
import i18n from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { __queued, __resetActionQueue, notePress, setActionOwner, setCurrentPage } from '../queue';
import {
  __resetSearches, TYPED_PAUSE_MS, trackNotification, trackScan, trackSearch, trackSubmit,
} from '../events';
import { AWAY_FROM_MS, installActionLog } from '../install';

jest.mock('../store', () => ({ readEvents: jest.fn(async () => []), writeEvents: jest.fn() }));

const of = (event: string) => __queued().filter((e) => e.event === event);

beforeEach(async () => {
  await i18n.changeLanguage('uz-Latn');
  __resetActionQueue();
  __resetSearches();
  global.fetch = jest.fn(async () => ({ status: 204 })) as never;
  await setActionOwner(1);
});
afterEach(() => {
  __resetActionQueue();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('choices and filters', () => {
  it('a filter chip tells the old and the new value', async () => {
    const onChange = jest.fn();
    await renderWithProviders(
      <ListFilterBar groups={[{ key: 's', title: 'Holat', allValue: '', value: '', onChange, options: [{ value: 'n', label: 'Yangi' }] }]} />,
    );
    await fireEvent.press(screen.getByTestId('list-filters-open'));
    await fireEvent(screen.getByTestId('list-filters-s-n'), 'valueChange', true);
    expect(onChange).toHaveBeenCalledWith('n');
    expect(of('FILTER')[0]).toMatchObject({ target: 'Holat', data: { changes: { Holat: [i18n.t('common.filterAll'), 'Yangi'] } } });
  });

  it('a picked option is named, but not on a medical screen', async () => {
    const picker = <PickerModal visible title="Filial" options={[{ value: 1, label: 'Chorvoq GES' }]} selected={null} onClose={() => {}} onSelect={() => {}} />;
    await renderWithProviders(picker);
    await fireEvent.press(screen.getByText('Chorvoq GES'));
    expect(of('CHOICE')[0]).toMatchObject({ target: 'Filial', data: { value: 'Chorvoq GES' } });

    setCurrentPage('/medical/exam', 'Tibbiy ko‘rik');
    await fireEvent.press(screen.getByText('Chorvoq GES'));
    // The window's title is the app's own caption; the chosen name is not sent.
    expect(of('CHOICE')[1]).toMatchObject({ target: 'Filial', data: {} });
  });
});

describe('sending a form', () => {
  it('is the first write request after a pressed button, once', () => {
    notePress('Saqlash', 'button');
    trackSubmit({ method: 'get', url: 'employees' });
    trackSubmit({ method: 'post', url: 'auth/token/refresh' });
    trackSubmit({ method: 'put', url: 'employees/1' });
    trackSubmit({ method: 'post', url: 'employees/1/files' });
    expect(of('SUBMIT')).toEqual([expect.objectContaining({ target: 'Saqlash' })]);
    notePress('Qator', 'row');
    trackSubmit({ method: 'post', url: 'x' });
    expect(of('SUBMIT')).toHaveLength(1);
  });
});

describe('a search the phone does by itself', () => {
  it('is journalled after a pause, and not twice when the server was asked', async () => {
    await renderWithProviders(<SearchField value="" onChangeText={() => {}} placeholder="q" />);
    jest.useFakeTimers();
    await fireEvent.changeText(screen.getByPlaceholderText('q'), 'al');
    await fireEvent.changeText(screen.getByPlaceholderText('q'), 'ali');
    jest.advanceTimersByTime(TYPED_PAUSE_MS);
    expect(of('SEARCH')).toEqual([expect.objectContaining({ target: 'ali' })]);

    await fireEvent.changeText(screen.getByPlaceholderText('q'), 'vali');
    trackSearch({ url: 'employees', params: { search: 'vali' } });
    jest.advanceTimersByTime(TYPED_PAUSE_MS);
    expect(of('SEARCH').filter((e) => e.target === 'vali')).toHaveLength(1);
  });
});

describe('files, messages, the way out and back', () => {
  it('a picked file is named with its size; a cancelled pick is not journalled', async () => {
    jest.spyOn(RealDocumentPicker, 'getDocumentAsync')
      .mockResolvedValueOnce({ canceled: true, assets: null })
      .mockResolvedValueOnce({ canceled: false, assets: [{ name: 'a.pdf', size: 2048, uri: 'file:///a.pdf', lastModified: 0 }] });
    jest.spyOn(RealImagePicker, 'launchImageLibraryAsync').mockResolvedValue({
      canceled: false, assets: [{ fileName: 'b.jpg', fileSize: 1024, uri: 'file:///b.jpg', width: 1, height: 1 }],
    });
    notePress('Fayl tanlash', 'button');
    await DocumentPicker.getDocumentAsync();
    await DocumentPicker.getDocumentAsync();
    await ImagePicker.launchImageLibraryAsync();
    expect(of('FILE_PICK').map((e) => [e.target, e.data])).toEqual([
      ['Fayl tanlash', { names: ['a.pdf'], count: 1, size_kb: 2 }],
      ['Fayl tanlash', { names: ['b.jpg'], count: 1, size_kb: 1 }],
    ]);
  });

  it('screens import the journalling pickers, never the libraries', () => {
    const root = path.join(__dirname, '../../..');
    const raw: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) {
          if (e.name !== '__tests__') walk(p);
        } else if (/\.tsx?$/.test(e.name) && /from 'expo-(image|document)-picker'/.test(fs.readFileSync(p, 'utf8'))) {
          raw.push(path.relative(root, p));
        }
      }
    };
    walk(root);
    // The wrappers themselves, and the permission helper that picks nothing.
    expect(raw.sort()).toEqual(['lib/documentPicker.ts', 'lib/imagePicker.ts', 'lib/mediaLibraryAccess.ts']);
  });

  it('a toast is a NOTICE, and ten seconds elsewhere an AWAY', async () => {
    let change: (s: AppStateStatus) => void = () => {};
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, cb) => {
      change = cb as never;
      return { remove: () => {} } as never;
    });
    useAuthStore.setState({ user: { id: 1 } as never });
    installActionLog();
    toast.success('Saqlandi');
    expect(of('NOTICE')).toEqual([expect.objectContaining({ target: 'Saqlandi', data: { tone: 'success' } })]);

    let now = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    change('background');
    now += AWAY_FROM_MS - 1000;
    change('active');
    expect(of('AWAY')).toEqual([]);
    change('background');
    now += 3 * 60_000;
    change('active');
    expect(of('AWAY')).toEqual([expect.objectContaining({ data: { seconds: 180 } })]);
  });

  it('a scan says only that a code was read; a private notification keeps its title to itself', () => {
    trackScan();
    trackNotification('Yangi buyruq', '/order-detail?id=1');
    trackNotification('Tahlil natijasi', '/medical');
    expect(of('CLICK').map((e) => e.target)).toEqual(['QR kod skanerladi', 'Bildirishnoma: Yangi buyruq', 'Bildirishnoma']);
  });
});
