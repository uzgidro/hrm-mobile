/** Share of the width after which a slow drag turns the page. */
const TURN = 0.3;
/** Points per second that turn it whatever the distance. */
const FLING = 500;

/** Which way a finished swipe goes: -1 previous, 1 next, 0 stays. `dx` > 0 — finger went right. */
export function swipeTurn(dx: number, velocity: number, width: number, hasPrev: boolean, hasNext: boolean): -1 | 0 | 1 {
  'worklet';
  const dir = dx < 0 ? 1 : -1;
  if (dir === 1 ? !hasNext : !hasPrev) return 0;
  const along = dir === 1 ? -velocity : velocity;
  // Thrown back towards the start: the person changed their mind.
  if (along < -FLING) return 0;
  return along > FLING || Math.abs(dx) > width * TURN ? dir : 0;
}

/**
 * Pages where a swipe from anywhere must not go back: forms (typed text would be lost), and
 * maps, documents, cameras and grids that are themselves moved sideways. The back button and
 * the system gesture from the very edge still work there.
 */
const NO_SWIPE_BACK = new Set([
  '(auth)',
  '(tabs)',
  'assistant',
  'chairman-task-form',
  'change-pin',
  'create-leave',
  'create-letter',
  'create-order',
  'doctor-desk',
  'doctor-patient',
  'doctor-scan',
  'home-customise',
  'hujjat-viewer',
  'keldim',
  'kpi-entry',
  'kurs-dars',
  'kurs-player',
  'kurs-tahrir',
  'letter-document',
  'loyiha-form',
  'media',
  'medical-exam-scan',
  'mehmon-form',
  'navbatchilik-grid',
  'news',
  'order-document',
  'profile-edit',
  'qr-scan',
  'sanatorium-appointment',
  'sanatorium-card-scan',
  'sanatorium-doc-templates',
  'sanatorium-location',
  'sanatorium-quote',
  'sanatorium-scan',
  'sanatorium-setup',
  'sanatorium-territory',
  'submit-report',
  'tabel-sozlamalari',
  'texnik-yordam-form',
  'topshiriq-fayl',
  'topshiriq-form',
  'video-qollanma',
]);

export const swipeBackAllowed = (routeName: string): boolean => !NO_SWIPE_BACK.has(routeName);
