// PAGE_OPEN / PAGE_LEAVE. The time on a screen excludes the time the app spent in the background:
// going there closes the visit (the app may never come back), returning starts counting again.
import { currentPage, setCurrentPage, track } from './queue';

let openPath: string | null = null;
let since = 0;
let away = false;

function leave(): void {
  if (openPath == null || away) return;
  const seconds = Math.round((Date.now() - since) / 1000);
  track('PAGE_LEAVE', { data: { seconds } });
}

/** The server accepts `^/[A-Za-z0-9/_\-.:]{0,299}$`. */
export const safePath = (path: string) => `/${path.replace(/^\/+/, '').replace(/[^A-Za-z0-9/_\-.:]/g, '_')}`.slice(0, 300);

export function screenChanged(path: string, title: string): void {
  const next = safePath(path);
  if (next === openPath && currentPage().title === title) return;
  leave();
  openPath = next;
  since = Date.now();
  away = false;
  setCurrentPage(next, title);
  track('PAGE_OPEN');
}

export function appHidden(): void {
  leave();
  away = true;
}

export function appShown(): void {
  if (!away) return;
  away = false;
  since = Date.now();
}

/** Sign-out: the visit ends here, and the next person's first screen is opened afresh. */
export function closeScreen(): void {
  leave();
  openPath = null;
}

/** Sign-in on a screen already shown (the queue had no owner when it opened). */
export function reopenScreen(): void {
  if (openPath == null) return;
  since = Date.now();
  track('PAGE_OPEN');
}
