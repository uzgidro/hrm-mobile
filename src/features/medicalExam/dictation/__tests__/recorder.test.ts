import { Platform } from 'react-native';
import { askMicPermission, canRecord, deleteRecording, startRecording } from '../recorder';

const mockRec = { prepareToRecordAsync: jest.fn(), record: jest.fn(), stop: jest.fn(), release: jest.fn(), uri: 'file:///cache/Audio/r.m4a' };
const mockCtor = jest.fn((_: unknown) => mockRec);
const mockMode = jest.fn(async (_: unknown) => undefined);
const mockGet = jest.fn();
const mockRequest = jest.fn();
jest.mock('expo-audio', () => ({
  AudioModule: { AudioRecorder: function (o: unknown) { return mockCtor(o); } },
  IOSOutputFormat: { MPEG4AAC: 'aac ' },
  AudioQuality: { HIGH: 96 },
  setAudioModeAsync: (m: unknown) => mockMode(m),
  getRecordingPermissionsAsync: () => mockGet(),
  requestRecordingPermissionsAsync: () => mockRequest(),
}));
const mockNative = jest.fn();
jest.mock('expo', () => ({ requireOptionalNativeModule: (n: string) => mockNative(n) }));
const mockDelete = jest.fn();
jest.mock('expo-file-system', () => ({ File: class { exists = true; delete = mockDelete; } }));

afterEach(() => jest.replaceProperty(Platform, 'OS', 'ios'));

it('a build without the native module has no microphone', () => {
  mockNative.mockReturnValue(null);
  expect(canRecord()).toBe(false);
  mockNative.mockReturnValue({});
  expect(canRecord()).toBe(true);
});

it('tells a permission that was there from one the dialog has just given', async () => {
  mockGet.mockResolvedValueOnce({ granted: true });
  expect(await askMicPermission()).toBe('granted');
  expect(mockRequest).not.toHaveBeenCalled();
  mockGet.mockResolvedValue({ granted: false });
  mockRequest.mockResolvedValueOnce({ granted: true }).mockResolvedValueOnce({ granted: false });
  expect(await askMicPermission()).toBe('asked');
  expect(await askMicPermission()).toBe('denied');
});

it.each([
  ['android', { outputFormat: 'mpeg4', audioEncoder: 'aac', numberOfChannels: 1 }],
  ['ios', { outputFormat: 'aac ', audioQuality: 96, numberOfChannels: 1 }],
])('%s records mono AAC, then releases the microphone and the audio mode', async (os, want) => {
  jest.replaceProperty(Platform, 'OS', os as 'ios');
  const rec = await startRecording();
  expect(mockCtor).toHaveBeenCalledWith(expect.objectContaining(want));
  expect(mockMode).toHaveBeenLastCalledWith(expect.objectContaining({ allowsRecording: true }));
  expect(await rec.stop()).toEqual({ uri: mockRec.uri, name: 'speech.m4a', mimeType: 'audio/mp4' });
  expect(mockRec.release).toHaveBeenCalledTimes(1);
  expect(mockMode).toHaveBeenLastCalledWith(expect.objectContaining({ allowsRecording: false }));
});

it('a microphone that would not start is released too', async () => {
  mockRec.prepareToRecordAsync.mockRejectedValueOnce(new Error('busy'));
  await expect(startRecording()).rejects.toThrow('busy');
  expect(mockRec.release).toHaveBeenCalledTimes(1);
});

it('too short for the encoder → nothing recorded, no crash', async () => {
  mockRec.stop.mockRejectedValueOnce(new Error('stop failed'));
  expect(await (await startRecording()).stop()).toBeNull();
});

it('the recording is deleted from the phone', async () => {
  await deleteRecording({ uri: mockRec.uri, name: 'speech.m4a' });
  expect(mockDelete).toHaveBeenCalledTimes(1);
});
