// Self-registration form (web v2 RegisterPage / useRegistration): masks, checks and the request body.
import dayjs from 'dayjs';
import { isLoginNameValid } from '@/lib/loginName';
import { checkPassword } from '@/lib/passwordStrength';
import { isUzPhoneEmpty, UZ_PHONE_PREFIX } from '@/utils/phone';

export const EMPTY_FORM = {
  last_name: '',
  first_name: '',
  middle_name: '',
  /** Dates are typed as DD.MM.YYYY and sent as ISO. */
  birth_date: '',
  gender: null as number | null,
  birth_place: '',
  address: '',
  phone_number: UZ_PHONE_PREFIX,
  birth_country_id: null as number | null,
  nationality_id: null as number | null,
  citizenship_id: null as number | null,
  pinfl: '',
  inn: '',
  passport_number: '',
  passport_issued_by: '',
  passport_issue_date: '',
  passport_expiry_date: '',
  photo_base64: '',
  username: '',
  email: '',
  password: '',
  password2: '',
  is_uge_employee: false,
  claimed_branch_id: null as number | null,
  claimed_department_id: null as number | null,
  claimed_job_position_id: null as number | null,
};
export type RegisterForm = typeof EMPTY_FORM;

export const STEPS = ['personal', 'docs', 'account'] as const;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

export const MASKS = {
  // One or two series letters, then up to eight digits.
  passport_number: (v: string) =>
    v.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() + v.replace(/[^0-9]/g, '').slice(0, 8),
  inn: (v: string) => v.replace(/[^0-9]/g, '').slice(0, 9),
  pinfl: (v: string) => v.replace(/[^0-9]/g, '').slice(0, 14),
  date: (v: string) => {
    const d = v.replace(/[^0-9]/g, '').slice(0, 8);
    return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('.');
  },
} as const;

/** `DD.MM.YYYY` → ISO; `null` for an empty field, `undefined` for a date that does not exist. */
export function isoDate(v: string): string | null | undefined {
  if (!v) return null;
  const m = v.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return undefined;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = dayjs(iso);
  return Number(m[3]) >= 1900 && d.isValid() && d.format('YYYY-MM-DD') === iso ? iso : undefined;
}

const DATE_FIELDS = ['birth_date', 'passport_issue_date', 'passport_expiry_date'] as const;
const DOC_RULES: ['passport_number' | 'inn' | 'pinfl', RegExp, string][] = [
  ['passport_number', /^(?:[A-Z]{2}\d{7}|[A-Z]\d{7,8})$/, 'regStatus.form.errPassport'],
  ['inn', /^\d{9}$/, 'regStatus.form.errInn'],
  ['pinfl', /^\d{14}$/, 'regStatus.form.errPinfl'],
];

/** The i18n key of the first problem on `step`, or `null`. The last step also re-checks the documents. */
export function validateStep(form: RegisterForm, step: number): string | null {
  if (step === 0 && (!form.last_name.trim() || !form.first_name.trim())) return 'regStatus.form.errName';
  if (step === 0 && isoDate(form.birth_date) === undefined) return 'regStatus.form.errDate';
  if (step === 2) {
    if (!form.username) return 'regStatus.form.errUsername';
    if (!isLoginNameValid(form.username)) return 'errors.login_name_invalid';
    if (!form.email.trim()) return 'regStatus.form.errEmail';
    if (checkPassword(form.password, form.email, form.username).failed.length) return 'password.notStrongEnough';
    if (form.password !== form.password2) return 'regStatus.form.errPasswordMismatch';
    if (form.is_uge_employee && !form.claimed_branch_id) return 'regStatus.form.errBranch';
  }
  if (step >= 1) {
    for (const [key, re, message] of DOC_RULES) {
      const v = form[key].trim();
      if (v && !re.test(v)) return message;
    }
    if (DATE_FIELDS.some((k) => isoDate(form[k]) === undefined)) return 'regStatus.form.errDate';
  }
  return null;
}

const trimOrNull = (v: string) => v.trim() || null;

/** Exactly the web's `RegistrationPayload`. */
export function buildRegisterBody(f: RegisterForm) {
  return {
    username: f.username,
    password: f.password,
    email: f.email.trim(),
    last_name: f.last_name.trim(),
    first_name: f.first_name.trim(),
    middle_name: trimOrNull(f.middle_name),
    pinfl: trimOrNull(f.pinfl),
    inn: trimOrNull(f.inn),
    passport_number: trimOrNull(f.passport_number),
    passport_issued_by: trimOrNull(f.passport_issued_by),
    passport_issue_date: isoDate(f.passport_issue_date) ?? null,
    passport_expiry_date: isoDate(f.passport_expiry_date) ?? null,
    birth_date: isoDate(f.birth_date) ?? null,
    gender: f.gender,
    address: trimOrNull(f.address),
    birth_place: trimOrNull(f.birth_place),
    birth_country_id: f.birth_country_id,
    nationality_id: f.nationality_id,
    citizenship_id: f.citizenship_id,
    phone_number: isUzPhoneEmpty(f.phone_number) ? null : f.phone_number,
    photo_base64: f.photo_base64 || null,
    is_uge_employee: f.is_uge_employee,
    claimed_branch_id: f.claimed_branch_id,
    claimed_department_id: f.claimed_department_id,
    claimed_job_position_id: f.claimed_job_position_id,
  };
}

export type RegisterOption = { id: number; name: string; parent_id?: number | null };

/** Departments and positions belong to the chosen branch (`parent_id`). */
export const ofBranch = (list: RegisterOption[] | undefined, branchId: number | null) =>
  (list ?? []).filter((o) => branchId != null && o.parent_id === branchId);

/** Refusals the server words in English or without a catalogue entry. */
export const REGISTER_ERRORS: Record<string, string> = {
  login_name_taken: 'errors.login_name_taken',
  login_name_invalid: 'errors.login_name_invalid',
  email_already_taken: 'regStatus.form.errEmailTaken',
  pinfl_already_registered: 'regStatus.form.errPinflRegistered',
  registration_already_submitted: 'regStatus.form.errAlreadySubmitted',
  too_many_registration_attempts: 'regStatus.form.errTooMany',
  manual_registration_disabled: 'regStatus.form.errDisabled',
};
