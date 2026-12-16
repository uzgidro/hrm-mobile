// The app is updated over the air, the server by hand, so the app may be the newer one for some days.
// The server's strict bodies refuse a field they do not know (422 `extra_forbidden`) and with it the whole
// action: without this a guest could not be settled until the server is updated. The fields below only
// refine an action the older server does in its own way, so they are taken out and the request goes once more.
const OPTIONAL_FIELDS = new Set(['with_treatment', 'guest_type', 'allow_busy', 'organization_id']);
/** Money somebody typed is never dropped in silence: these go away only while they are empty. */
const ONLY_WHEN_EMPTY = new Set(['price_per_day', 'price_per_day_treatment']);

type Issue = { type?: unknown; loc?: unknown };

/** The same JSON body without the refused optional fields, or null when the answer is about something else. */
export function withoutUnknownFields(url: string | undefined, body: unknown, answer: unknown): string | null {
  if (!url || !/^\/?sanatorium\//.test(url) || typeof body !== 'string') return null;
  const issues = (answer as { detail?: unknown } | null | undefined)?.detail;
  if (!Array.isArray(issues)) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  let removed = false;
  for (const i of issues as Issue[]) {
    if (i?.type !== 'extra_forbidden' || !Array.isArray(i.loc) || i.loc[0] !== 'body') continue;
    const path = i.loc.slice(1) as (string | number)[];
    const key = String(path.pop());
    const owner = path.reduce<unknown>((o, k) => (o as Record<string | number, unknown> | null | undefined)?.[k], parsed) as Record<string, unknown> | undefined;
    if (!owner || typeof owner !== 'object' || !(key in owner)) continue;
    if (OPTIONAL_FIELDS.has(key) || (ONLY_WHEN_EMPTY.has(key) && owner[key] == null)) {
      delete owner[key];
      removed = true;
    }
  }
  return removed ? JSON.stringify(parsed) : null;
}
