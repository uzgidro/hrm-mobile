import { isUzPhoneEmpty } from '@/utils/phone';
import type { PhonePatch } from './api/mutations';

/** Web v2 `maskValue('internalPhone')`. */
export const maskInternalPhone = (raw: string) => raw.replace(/\D+/g, '').slice(0, 6);

/** Changed fields only; a cleared field (or the bare +998 prefix) is sent as null. */
export function phonePatch(
  before: { phone_number?: string | null; internal_phone_number?: string | null },
  personal: string,
  internal: string,
): PhonePatch {
  const body: PhonePatch = {};
  if (personal !== (before.phone_number ?? '')) body.phone_number = isUzPhoneEmpty(personal) ? null : personal;
  if (internal !== (before.internal_phone_number ?? '')) body.internal_phone_number = internal || null;
  return body;
}
