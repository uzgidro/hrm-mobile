import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { act, fireEvent, renderWithProviders } from '@/test/renderWithProviders';
import type { DocumentFolder, HrmFile, User } from '@/types';
import { createShareLink, deleteFile, deleteFolder, renameFile, renameFolder, uploadFile } from '../api/mutations';
import { canUploadTo, fileActions, keepExtension } from '../permissions';
import DocumentsListScreen from '../screens/DocumentsListScreen';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useFocusEffect: jest.fn(),
}));

const mock = new MockAdapter(apiClient);
afterEach(() => mock.reset());

const file = { uri: 'file:///a.docx', name: 'a.docx' };

describe('requests', () => {
  it('uploads into a folder with its access in the query', async () => {
    mock.onPost('files/upload').reply(200, { id: 1 });
    await uploadFile(file, { id: 4, scope: 'branch', group_can_edit: true, shared_branch_ids: [2] });
    await uploadFile(file, null);
    expect(mock.history.post[0].params).toEqual({ scope: 'branch', folder_id: 4, group_can_edit: true, shared_branch_ids: [2] });
    expect(mock.history.post[1].params).toEqual({ scope: 'private', group_can_edit: false });
    expect(mock.history.post[0].timeout).toBe(0);
  });

  it('renames, deletes and builds the share address', async () => {
    mock.onPatch('files/1').reply(200, {});
    mock.onPatch('folders/2').reply(200, {});
    mock.onDelete('files/1').reply(200, {});
    mock.onDelete('folders/2').reply(200, {});
    mock.onPost('files/1/share-link').reply(200, { share_slug: 'abc', path: '/document/abc' });
    await renameFile(1, 'b.docx');
    await renameFolder(2, 'Yangi');
    await deleteFile(1);
    await deleteFolder(2);
    expect(mock.history.patch.map((r) => JSON.parse(r.data))).toEqual([{ original_filename: 'b.docx' }, { name: 'Yangi' }]);
    expect(mock.history.delete.map((r) => r.url)).toEqual(['files/1', 'folders/2']);
    expect(await createShareLink(1)).toBe('https://hr.uzgidro.uz/document/abc');
  });

  it('surfaces a refusal', async () => {
    mock.onDelete('files/1').reply(403, { detail: 'no' });
    await expect(deleteFile(1)).rejects.toBeDefined();
  });
});

describe('rules', () => {
  const user = { type: 'employee', employee: { id: 7 } } as unknown as User;

  it('uploads only where the server lets the folder be written', () => {
    expect(canUploadTo(null, user)).toBe(true);
    expect(canUploadTo(null, { type: 'employee' } as unknown as User)).toBe(false);
    expect(canUploadTo({ id: 1, can_add_file: false }, user)).toBe(false);
    expect(canUploadTo({ id: 1, can_add_file: true }, user)).toBe(true);
  });

  it('shares only with sharing rights, not plain edit rights', () => {
    const f = { id: 1, can_edit: true, created_by_id: 9 } as HrmFile;
    const folder = { id: 2, created_by_id: 7 } as DocumentFolder;
    expect(fileActions(f, null, 7)).toEqual({ rename: true, remove: true, share: false });
    expect(fileActions(f, folder, 7).share).toBe(true);
    expect(fileActions({ ...f, editors: [{ id: 7 }] }, null, 7).share).toBe(true);
    expect(fileActions({ ...f, can_edit: false, created_by_id: 7 }, null, 7)).toEqual({ rename: false, remove: false, share: false });
  });

  it('keeps the extension on rename', () => {
    expect(keepExtension('hisobot', 'a.docx')).toBe('hisobot.docx');
    expect(keepExtension('hisobot.DOCX', 'a.docx')).toBe('hisobot.DOCX');
  });
});

it('shows actions only on rows the server allows, and renames from the sheet', async () => {
  useAuthStore.setState({ user: { type: 'employee', employee: { id: 7 } } as never });
  mock.onGet('folders').reply(200, [{ id: 2, name: 'Papka', can_edit: false, files: [] }]);
  mock.onGet('files').reply(200, [
    { id: 1, original_filename: 'a.docx', can_edit: true, created_by_id: 7 },
    { id: 3, original_filename: 'b.docx', can_edit: false },
  ]);
  mock.onPatch('files/1').reply(200, {});
  const view = await renderWithProviders(<DocumentsListScreen />);
  const more = await view.findByTestId('documents-actions-file-1');
  expect(view.queryByTestId('documents-actions-file-3')).toBeNull();
  expect(view.queryByTestId('documents-actions-folder-2')).toBeNull();
  expect(view.getByTestId('documents-upload')).toBeTruthy();

  await fireEvent.press(more);
  await fireEvent.press(view.getByText('Nomini o‘zgartirish'));
  await fireEvent.press(view.getByTestId('documents-save-name'));
  await act(() => new Promise<void>((r) => setTimeout(r, 200)));
  expect(JSON.parse(mock.history.patch[0].data)).toEqual({ original_filename: 'a.docx' });
}, 20000);
