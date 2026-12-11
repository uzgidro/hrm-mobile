// Pure text helpers for dictation (port of v2 features/medical/dictation/insertText.ts).

/** Put spoken text into `value` in place of [start, end), adding the spaces speech does not carry. */
export function insertSpoken(value: string, start: number, end: number, spoken: string, maxLength?: number): { value: string; caret: number } {
  const before = value.slice(0, start)
  const after = value.slice(end)
  const lead = before && !/\s$/.test(before) ? ' ' : ''
  const tail = after && !/^[\s.,;:!?)]/.test(after) ? ' ' : ''
  const room = maxLength == null ? Infinity : Math.max(0, maxLength - before.length - after.length - lead.length - tail.length)
  const text = spoken.slice(0, room)
  if (!text) return { value, caret: start }
  return { value: before + lead + text + tail + after, caret: before.length + lead.length + text.length }
}

/** A diagnosis name is one line and not a sentence. */
export const asName = (spoken: string): string => spoken.replace(/\s+/g, ' ').trim().replace(/\.+$/, '')

/**
 * Numbers in the spoken text, for the "check the numbers" line. Recognition can
 * mishear a dose, and a wrong digit reads as perfectly normal text.
 */
export function spokenNumbers(spoken: string): string[] {
  const found = spoken.match(/\d+(?:[  ]\d{3}(?!\d))*(?:[.,/:–-]\d+)*(?:\s?%)?/g) ?? []
  return [...new Set(found.map((x) => x.trim()))]
}
