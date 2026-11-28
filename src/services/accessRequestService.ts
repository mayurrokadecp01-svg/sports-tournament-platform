import { supabase } from '../lib/supabase';
import { raiseDatabaseError } from './databaseErrors';
import type { UserRole } from '../lib/access';

export type RequestedRole = Extract<UserRole, 'tournament_admin' | 'scorer'>;
export type AccessRequestStatus = 'pending' | 'approved' | 'rejected';

export interface AccessRequest {
  id: string;
  user_id: string;
  requested_role: RequestedRole;
  message: string | null;
  status: AccessRequestStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
}

const COLUMNS = 'id, user_id, requested_role, message, status, reviewed_by, reviewed_at, review_note, created_at';

function validateRequest(value: unknown): AccessRequest {
  if (!value || typeof value !== 'object') throw new Error('The database returned an invalid access request.');
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || typeof row.user_id !== 'string' ||
      (row.requested_role !== 'tournament_admin' && row.requested_role !== 'scorer') ||
      (row.status !== 'pending' && row.status !== 'approved' && row.status !== 'rejected') ||
      typeof row.created_at !== 'string') {
    throw new Error('The database returned invalid access request details.');
  }
  return {
    id: row.id,
    user_id: row.user_id,
    requested_role: row.requested_role,
    message: typeof row.message === 'string' ? row.message : null,
    status: row.status,
    reviewed_by: typeof row.reviewed_by === 'string' ? row.reviewed_by : null,
    reviewed_at: typeof row.reviewed_at === 'string' ? row.reviewed_at : null,
    review_note: typeof row.review_note === 'string' ? row.review_note : null,
    created_at: row.created_at,
  };
}

export async function getAccessRequests(): Promise<AccessRequest[]> {
  const { data, error } = await supabase.from('access_requests').select(COLUMNS).order('created_at', { ascending: false });
  raiseDatabaseError(error, 'access requests', 'load');
  return ((data ?? []) as unknown[]).map(validateRequest);
}

export async function createAccessRequest(requestedRole: RequestedRole, message: string): Promise<AccessRequest> {
  if (requestedRole !== 'tournament_admin' && requestedRole !== 'scorer') {
    throw new Error('Select a valid access role.');
  }
  const normalizedMessage = message.trim();
  if (normalizedMessage.length > 1000) throw new Error('Your message must be 1000 characters or fewer.');
  const { data: userData, error: userError } = await supabase.auth.getUser();
  raiseDatabaseError(userError, 'current user', 'load');
  if (!userData.user) throw new Error('Sign in before requesting platform access.');
  const { data, error } = await supabase.from('access_requests')
    .insert({ user_id: userData.user.id, requested_role: requestedRole, message: normalizedMessage || null })
    .select(COLUMNS).single();
  if (error?.code === '23505') throw new Error('You already have a pending access request.');
  raiseDatabaseError(error, 'access request', 'create');
  return validateRequest(data);
}

export async function reviewAccessRequest(
  requestId: string,
  decision: Extract<AccessRequestStatus, 'approved' | 'rejected'>,
  reviewNote: string
): Promise<AccessRequest> {
  if (decision !== 'approved' && decision !== 'rejected') throw new Error('Select a valid review decision.');
  if (reviewNote.trim().length > 1000) throw new Error('Review note must be 1000 characters or fewer.');
  const { data, error } = await supabase.rpc('review_access_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_review_note: reviewNote.trim() || null,
  });
  raiseDatabaseError(error, 'access request', decision);
  return validateRequest(data);
}
