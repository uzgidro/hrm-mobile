// «?» in the header of every sanatorium screen: what this page is for, numbered steps and (when the app has one) its video.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, IconButton, Sheet, Text } from '@/ui';
import { encodeMediaUrl } from '@/features/media/mediaParam';
import { trackVideoView, videoGuidesQuery, type VideoGuide } from '@/features/videoGuide/api/queries';
import { isSafeVideoUrl } from '@/features/videoGuide/utils/format';
import { useGuideWalk } from './guideStore';
import { sanPageGuide, WEB_PAGE } from './pages';
import { sanRoles } from '../utils/sanatorium';

/** Handed to `PageHeaderAccessory`: draws nothing outside the sanatorium or without a sanatorium role. */
export function SanPageHelpButton() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const roles = sanRoles(user);
  const [open, setOpen] = useState(false);
  const guide = roles.length > 0 ? sanPageGuide(pathname, roles, t) : null;
  if (!guide) return null;
  return (
    <>
      <IconButton icon="help" tone="soft" accessibilityLabel={t('sanGuide.helpOpen')} onPress={() => setOpen(true)} testID="san-page-help" />
      <Sheet visible={open} onClose={() => setOpen(false)} title={guide.title} scroll>
        {open && <HelpBody pageKey={guide.key} about={guide.about} steps={guide.steps} onClose={() => setOpen(false)} />}
      </Sheet>
    </>
  );
}

function HelpBody({ pageKey, about, steps, onClose }: { pageKey: string; about: string; steps: string[]; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const webPage = WEB_PAGE[pageKey];
  const videos = useQuery({ ...videoGuidesQuery(), enabled: !!webPage });
  const mine = (videos.data ?? []).filter((v) => !!webPage && v.page_key === webPage && !!v.video_url);
  const play = (v: VideoGuide) => {
    if (!v.video_url || !isSafeVideoUrl(v.video_url)) return toast.error(t('videoGuide.openFailed'));
    void trackVideoView(v.id);
    onClose();
    router.push({ pathname: '/media', params: { kind: 'video', url: encodeMediaUrl(v.video_url), title: v.title ?? '' } });
  };
  return (
    <View style={styles.body} testID="page-help">
      <Text variant="body" tone="muted" testID="page-help-about">{about}</Text>
      {mine.map((v) => (
        <Button key={v.id} testID={`page-help-video-${v.id}`} label={`${t('sanGuide.video')}: ${v.title}`} variant="soft" icon="eye" full onPress={() => play(v)} />
      ))}
      <Text variant="heading">{t('sanGuide.stepsTitle')}</Text>
      {steps.map((s, i) => (
        <View key={i} style={styles.row} testID={`page-help-step-${i + 1}`}>
          <View style={[styles.num, { backgroundColor: c.brandSoft }]}><Text variant="label" weight="700" tone="brand">{i + 1}</Text></View>
          <Text variant="body" style={styles.flex}>{s}</Text>
        </View>
      ))}
      <Button testID="page-help-walk" label={t('sanGuide.walk')} variant="soft" icon="help" full onPress={() => { onClose(); useGuideWalk.getState().show(); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingBottom: 8 },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  num: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
