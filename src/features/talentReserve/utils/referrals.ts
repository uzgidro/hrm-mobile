import type { Tone } from '@/ui/Chip';

export type ReferralStatus = 'pending' | 'interested' | 'interview' | 'declined';
export type ReferralDecision = Exclude<ReferralStatus, 'pending'>;

export const REFERRAL_STATUSES: ReferralStatus[] = ['pending', 'interested', 'interview', 'declined'];

export const REFERRAL_TONE: Record<ReferralStatus, Tone> = {
  pending: 'neutral',
  interested: 'success',
  interview: 'info',
  declined: 'danger',
};

export interface ReferralRow {
  id: number;
  user_id: number;
  department_name: string;
  full_name: string;
  photo_url?: string | null;
  desired_position?: string | null;
  message?: string | null;
  status: ReferralStatus;
  referred_by_name?: string | null;
  created_at: string;
  viewed_at?: string | null;
}

export interface Referral {
  id: number;
  department_id: number;
  department_name: string;
  message?: string | null;
  status: ReferralStatus;
  referred_by_name?: string | null;
  created_at: string;
  decided_by_name?: string | null;
  decision_comment?: string | null;
  decided_at?: string | null;
}

export interface CandidateDocument {
  id: number;
  kind: string;
  title?: string | null;
  original_name?: string | null;
  url?: string | null;
}

export interface CandidateProfile {
  identity: {
    full_name: string;
    photo_url?: string | null;
    birth_date?: string | null;
    phone_number?: string | null;
    email?: string | null;
    address?: string | null;
    nationality_name?: string | null;
    citizenship_name?: string | null;
  };
  desired_position?: string | null;
  about?: string | null;
  skills?: string | null;
  education?: { institution?: string | null; specialty?: string | null; degree?: string | null; from_year?: string | null; to_year?: string | null }[];
  experience?: { organization?: string | null; position?: string | null; from?: string | null; to?: string | null; description?: string | null }[];
  languages?: { name?: string | null; level?: string | null }[];
  documents?: CandidateDocument[];
}

export interface CandidateTest {
  id: number;
  course_title?: string | null;
  status: string;
  score?: number | null;
  passed: boolean;
  violation_count: number;
  started_at?: string | null;
}

export interface CandidateCard {
  mode: 'manage' | 'view' | 'head';
  profile: CandidateProfile;
  tests: CandidateTest[];
  referrals: Referral[];
}

/**
 * The referrals this head may answer. In `head` mode the server already sends only those; someone
 * who also manages or views the reserve gets every department's, and `decide` takes only headed ones.
 */
export function answerableReferrals(card: CandidateCard, headedIds: number[] | null | undefined): Referral[] {
  if (card.mode === 'head') return card.referrals;
  const mine = new Set(headedIds ?? []);
  return card.referrals.filter((r) => mine.has(r.department_id));
}

/** Declining needs a reason (`comment_required`); the body carries only what the server declares. */
export function decisionBody(decision: ReferralDecision, comment: string): { decision: ReferralDecision; comment?: string } | 'comment_required' {
  const text = comment.trim();
  if (decision === 'declined' && !text) return 'comment_required';
  return text ? { decision, comment: text } : { decision };
}

export function yearsRange(from?: string | null, to?: string | null): string {
  return from || to ? `${from || '…'} – ${to || '…'}` : '';
}
