// Free-text fields of the sanatorium screens with a microphone under them (port of v2 `spoken/MicArea`).
// Where the server has no speech recognition, or the phone has no microphone/permission, it is the plain field.
//
// ⚠️ A recording belongs to ONE record (`speech.record`). Its text returns to that record's form only:
// an edit form is keyed by the record id, a create form by an id made when the form was opened, so
// words said for one guest can never be inserted into another guest's form.
import React, { createContext, useCallback, useContext, useState } from 'react';
import type { ComponentProps } from 'react';
import { FormInput } from '@/components/FormInput';
import { DictatedInput } from '@/features/medicalExam/dictation/DictatedInput';
import type { ClipKey } from '@/features/medicalExam/dictation/useDictation';

export interface Speech {
  /** What the recordings belong to (the record id, or a per-opening id of a create form). */
  record: string;
  /** > 0 while a recording is being made, recognised, or waits for the connection: the form must not be saved. */
  speaking: number;
  onBusy: (delta: 1 | -1) => void;
}

let opened = 0;

/** A form made of many small components (the arrival wizard) gives its speech scope to all of them here. */
export const SpeechContext = createContext<Speech | undefined>(undefined);

/** One per form. `record` = the id of the edited record; leave it empty for a create form. */
export function useSpeech(record?: string | number | null): Speech {
  // A create form has no record: every opening gets its own key so that a late answer never reaches the next form.
  const [own] = useState(() => `new${Date.now().toString(36)}${(opened += 1)}`);
  const [speaking, setSpeaking] = useState(0);
  const onBusy = useCallback((delta: 1 | -1) => setSpeaking((n) => n + delta), []);
  return { record: record == null || record === '' ? own : String(record), speaking, onBusy };
}

type Props = ComponentProps<typeof FormInput> & {
  /** Without it (a shared field whose form has no speech scope) this is the plain field. */
  speech?: Speech;
  /** The field's name inside its form (unique per form). */
  field: string;
  /** One-line text (a short note) instead of sentences. Defaults to the field's `maxLength`. */
  limit?: number;
};

export function MicInput({ speech: given, field, limit, ...rest }: Props) {
  const scope = useContext(SpeechContext);
  const speech = given ?? scope;
  if (!speech) return <FormInput {...rest} />;
  return <DictatedInput {...rest} clip={`sanatorium|${speech.record}|${field}` as ClipKey} limit={limit ?? rest.maxLength} onBusy={speech.onBusy} />;
}
