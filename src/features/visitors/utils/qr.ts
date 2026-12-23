import { Linking, Share } from 'react-native';
import i18n from '@/i18n';
import { isHttpUrl } from '@/utils/safeUrl';
import type { Visitor } from '@/types';

/** Opens the guest's QR image, where the phone lets it be saved. */
export function openVisitorQr(v: Visitor) {
  if (isHttpUrl(v.qr_path)) void Linking.openURL(v.qr_path);
}

/** Sends one guest's QR to a messenger, with their name on it. */
export function shareVisitorQr(v: Visitor) {
  if (!v.qr_path) return;
  const name = v.legal_name || i18n.t('visitors.nameFallback');
  void Share.share({ message: `${i18n.t('visitors.qrShareMessage', { name })}\n${v.qr_path}`, url: v.qr_path });
}
