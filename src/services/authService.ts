import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import {
  mapAuthError,
  mapProfileError,
  isDuplicateRegistrationError,
  isMissingProfileTableError,
  type AuthErrorLike,
} from '../lib/authErrors';
import type { UserProfile, UserRole } from '../types/user';

/**
 * Thin, typed wrapper around Supabase Auth and the profiles table.
 *
 * SECURITY INVARIANTS
 * -------------------
 * 1. The application role is ALWAYS read from `public.profiles` (server data,
 *    protected by RLS). It is never taken from form input, localStorage or
 *    client state.
 * 2. Signup never submits a role. The `handle_new_user` DB trigger creates the
 *    profile with the default `spectator` role; promotions are performed by a
 *    Super Admin and enforced by `prevent_role_self_elevation` + RLS.
 * 3. Only the publishable (anon) key is used, from VITE_* env vars. The
 *    service-role key must never reach the browser bundle.
 */

const PROFILE_COLUMNS =
  'id, email, full_name, avatar_url, role, phone, organization, created_at, updated_at';

export interface SignUpPayload {
  email: string;
  password: string;
  fullName: string;
}

export interface AuthFailure {
  ok: false;
  error: string;
  reason:
    | 'invalid_credentials'
    | 'duplicate'
    | 'email_not_confirmed'
    | 'invalid_email'
    | 'weak_password'
    | 'rate_limited'
    | 'network'
    | 'unknown';
}

export interface SignUpSuccess {
  ok: true;
  /** True when the project requires email confirmation before login. */
  needsEmailConfirmation: boolean;
}

export interface SignInSuccess {
  ok: true;
  user: User | null;
}

export type SignUpResult = SignUpSuccess | AuthFailure;
export type SignInResult = SignInSuccess | AuthFailure;

export interface ProfileResult {
  profile: UserProfile | null;
  /** Row is absent (trigger did not run / profile not provisioned). */
  missing: boolean;
  /** The profiles relation itself is missing from the deployed schema. */
  schemaMissing: boolean;
  error: string | null;
}

const toErrorLike = (error: unknown): AuthErrorLike | null => {
  if (!error || typeof error !== 'object') return null;
  const candidate = error as AuthErrorLike;
  return {
    message: candidate.message,
    code: (candidate as { code?: string }).code,
    status: (candidate as { status?: number }).status,
    name: (candidate as { name?: string }).name,
  };
};

const classifyFailure = (error: unknown): AuthFailure['reason'] => {
  const like = toErrorLike(error);
  const message = (like?.message ?? '').toLowerCase();
  const code = (like?.code ?? '').toLowerCase();

  if (message.includes('invalid login credentials')) return 'invalid_credentials';
  if (message.includes('email not confirmed')) return 'email_not_confirmed';
  if (code === 'email_address_invalid' || message.includes('is invalid')) return 'invalid_email';
  if (isDuplicateRegistrationError(like)) return 'duplicate';
  if (
    code === 'weak_password' ||
    message.includes('password should be at least') ||
    message.includes('password is too short')
  ) {
    return 'weak_password';
  }
  if (
    like?.status === 429 ||
    code === 'over_email_send_rate_limit' ||
    message.includes('rate limit')
  ) {
    return 'rate_limited';
  }
  if (
    like?.name?.toLowerCase() === 'typeerror' ||
    message.includes('failed to fetch') ||
    message.includes('network')
  ) {
    return 'network';
  }
  return 'unknown';
};

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

/** Email/password registration. Role is intentionally NOT part of the payload. */
export const signUpWithPassword = async (
  payload: SignUpPayload
): Promise<SignUpResult> => {
  const email = normalizeEmail(payload.email);
  const fullName = payload.fullName.trim();

  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password: payload.password,
      // Only non-privileged display metadata. No role, no permissions.
      options: { data: { full_name: fullName } },
    });

    if (error) {
      return {
        ok: false,
        error: mapAuthError(toErrorLike(error)),
        reason: classifyFailure(error),
      };
    }

    // Supabase returns a user with an empty identities array when the email is
    // already registered and email confirmation is enabled (anti-enumeration).
    const identities = (data.user as { identities?: unknown[] } | null)?.identities;
    if (data.user && Array.isArray(identities) && identities.length === 0) {
      return {
        ok: false,
        error: mapAuthError({ message: 'User already registered' }),
        reason: 'duplicate',
      };
    }

    // No session => the project requires email confirmation before login.
    return { ok: true, needsEmailConfirmation: data.session === null };
  } catch (error) {
    return {
      ok: false,
      error: mapAuthError(toErrorLike(error)),
      reason: classifyFailure(error),
    };
  }
};

/** Email/password login. */
export const signInWithPassword = async (
  email: string,
  password: string
): Promise<SignInResult> => {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: normalizeEmail(email),
      password,
    });

    if (error) {
      return {
        ok: false,
        error: mapAuthError(toErrorLike(error)),
        reason: classifyFailure(error),
      };
    }

    return { ok: true, user: data.user ?? null };
  } catch (error) {
    return {
      ok: false,
      error: mapAuthError(toErrorLike(error)),
      reason: classifyFailure(error),
    };
  }
};

/** Global sign-out (revokes the refresh token server-side). */
export const signOutCurrentUser = async (): Promise<{ error: string | null }> => {
  try {
    const { error } = await supabase.auth.signOut();
    return { error: error ? mapAuthError(toErrorLike(error)) : null };
  } catch (error) {
    return { error: mapAuthError(toErrorLike(error)) };
  }
};

/** Current persisted session (restores after refresh via localStorage). */
export const getCurrentSession = async (): Promise<Session | null> => {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) return null;
    return data.session ?? null;
  } catch {
    return null;
  }
};

/**
 * Read the caller's application profile (and therefore role) from the database.
 * RLS restricts this to the caller's own row (or Super Admin).
 */
export const fetchProfile = async (userId: string): Promise<ProfileResult> => {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      const schemaMissing = isMissingProfileTableError(toErrorLike(error));
      return {
        profile: null,
        missing: false,
        schemaMissing,
        error: mapProfileError(toErrorLike(error)),
      };
    }

    if (!data) {
      return {
        profile: null,
        missing: true,
        schemaMissing: false,
        error: null,
      };
    }

    const profile = data as unknown as UserProfile;
    return {
      profile,
      missing: false,
      schemaMissing: false,
      error: null,
    };
  } catch (error) {
    return {
      profile: null,
      missing: false,
      schemaMissing: false,
      error: mapProfileError(toErrorLike(error)),
    };
  }
};

/** Type guard used by the context before exposing a role to the UI. */
export const isKnownRole = (value: unknown): value is UserRole =>
  value === 'super_admin' ||
  value === 'tournament_admin' ||
  value === 'scorer' ||
  value === 'spectator';

/** Subscribe to Supabase auth state changes. Returns an unsubscribe function. */
export const onAuthStateChange = (
  handler: (session: Session | null) => void
): (() => void) => {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    handler(session);
  });
  return () => data.subscription.unsubscribe();
};
