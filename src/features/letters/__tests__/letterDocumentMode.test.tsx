import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { renderWithProviders } from '@/test/renderWithProviders';
import { LetterDetailView } from '../components/LetterDetailView';
import LetterDocumentScreen from '../screens/LetterDocumentScreen';

jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock('@/components/OnlyOfficeFrame', () => ({ OnlyOfficeFrame: () => null }));
jest.mock('@/components/ScreenHeader', () => {
  const { Text } = jest.requireActual('react-native');
  return { ScreenHeader: ({ title }: { title: string }) => <Text>{title}</Text> };
});

const mock = new MockAdapter(apiClient);
afterEach(() => mock.reset());

const letter = {
  id: 1, status: 'draft', letter_type: 'explanatory', creator_employee_id: 7, generated_document_path: 'a.docx',
};

async function openDocumentAs(employeeId: number) {
  useAuthStore.setState({ user: { type: 'employee', employee: { id: employeeId } } as never });
  mock.onGet(/letters\/1$/).reply(200, letter);
  const view = await renderWithProviders(<LetterDetailView id={1} embedded />);
  await fireEvent.press(await view.findByTestId('letter-open-document'));
  return (router.push as jest.Mock).mock.calls.at(-1)?.[0].params;
}

it('asks to edit for the author and only views for others', async () => {
  expect(await openDocumentAs(7)).toEqual({ id: '1', kind: 'main', mode: 'edit' });
  expect(await openDocumentAs(8)).toEqual({ id: '1', kind: 'main', mode: 'view' });
}, 20000);

it.each([
  ['edit', 'Hujjatni tahrirlash'],
  ['view', 'Hujjatni ko‘rish'],
])('titles the viewer by the mode the server granted (%s)', async (granted, title) => {
  (useLocalSearchParams as jest.Mock).mockReturnValue({ id: '1', mode: 'edit' });
  mock.onGet(/editor-config/).reply(200, { editorConfig: { mode: granted } });
  const view = await renderWithProviders(<LetterDocumentScreen />);
  await act(() => new Promise((r) => setTimeout(r, 300)));
  expect(view.getByText(title)).toBeTruthy();
  expect(mock.history.get.find((r) => r.url?.endsWith('editor-config'))?.params).toMatchObject({ mode: 'edit' });
}, 20000);
