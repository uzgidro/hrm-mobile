// Plays one recording. The audio endpoint needs the Bearer token, so the bytes are fetched through
// apiClient: on web they become an object URL, on native a file in the cache; the player then reads
// that local source (no custom headers needed). expo-audio is native and only required lazily.
import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/api/client';
import { SPEECH_SAMPLES } from '@/api/urls';
import { Button, Skeleton, Text } from '@/ui';

type Player = {
  play: () => void;
  pause: () => void;
  remove: () => void;
  addListener: (ev: 'playbackStatusUpdate', cb: (s: { playing?: boolean; didJustFinish?: boolean }) => void) => { remove: () => void };
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const audio = (): typeof import('expo-audio') => require('expo-audio');

async function prepare(id: number): Promise<{ uri: string; cleanup: () => void }> {
  const res = await apiClient.get<ArrayBuffer>(`${SPEECH_SAMPLES}/${id}/audio`, { responseType: 'arraybuffer', timeout: 60_000 });
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([res.data]));
    return { uri: url, cleanup: () => URL.revokeObjectURL(url) };
  }
  const fs = await import('expo-file-system');
  const file = new fs.File(fs.Paths.cache, `speech-sample-${id}.audio`);
  if (file.exists) file.delete();
  file.create();
  file.write(new Uint8Array(res.data));
  return { uri: file.uri, cleanup: () => { try { file.delete(); } catch { /* already gone */ } } };
}

export function SamplePlayer({ id }: { id: number }) {
  const { t } = useTranslation();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [playing, setPlaying] = useState(false);
  const player = useRef<Player | null>(null);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    let sub: { remove: () => void } | null = null;
    setState('loading');
    setPlaying(false);
    prepare(id)
      .then(({ uri, cleanup: c }) => {
        cleanup = c;
        if (cancelled) return;
        const p = audio().createAudioPlayer({ uri }) as unknown as Player;
        player.current = p;
        sub = p.addListener('playbackStatusUpdate', (s) => {
          if (typeof s.playing === 'boolean') setPlaying(s.playing);
        });
        setState('ready');
        p.play();
      })
      .catch(() => !cancelled && setState('failed'));
    return () => {
      cancelled = true;
      sub?.remove();
      try { player.current?.remove(); } catch { /* player already released */ }
      player.current = null;
      cleanup?.();
    };
  }, [id]);

  if (state === 'failed') {
    return <Text variant="caption" tone="danger" testID="speech-audio-failed">{t('speechSamples.audioFailed')}</Text>;
  }
  if (state === 'loading') return <Skeleton height={44} />;
  return (
    <View style={styles.row}>
      <Button
        testID="speech-audio"
        label={playing ? t('speechSamples.pause') : t('speechSamples.play')}
        variant="soft"
        size="sm"
        onPress={() => (playing ? player.current?.pause() : player.current?.play())}
      />
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row' } });
