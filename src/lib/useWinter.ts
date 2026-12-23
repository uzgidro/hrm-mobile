import { usePrefsStore } from '@/store/prefsStore';
import { isWinterSeason } from '@/utils/winter';

/** The season is on and the person has not turned the winter look off. */
export function useWinter(): boolean {
  // Not before the choice is read: the look would flash for someone who turned it off.
  const wanted = usePrefsStore((s) => s.hydrated && s.winterLook);
  return wanted && isWinterSeason(new Date());
}
