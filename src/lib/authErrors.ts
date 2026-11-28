/**
 * Translates Supabase Auth / PostgREST failures into user-facing messages.
 *
 * Raw provider messages are never surfaced verbatim to the UI (they can leak
 * internal detail and are unhelpful to end users); a generic fallback is used
 * for anything unrecognised.
 */

export interface AuthErrorLike {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
}

const lower = (value?: string | null): string => (value ?? '').toLowerCase();

/** Email/password sign-in failure (wrong password, unknown account, unverified). */
export const isInvalidCredentialsError = (error: AuthErrorLike | null | undefined): boolean => {
  const message = lower(error?.message);
  return (
    message.includes('invalid login credentials') ||
    message.includes('invalid_credentials')
  );
};

/** The email already belongs to an account. */
export const isDuplicateRegistrationError = (error: AuthErrorLike | null | undefined): boolean => {
  const message = lower(error?.message);
  const code = lower(error?.code);
  return (
    code === 'user_already_exists' ||
    message.includes('user already registered') ||
    message.includes('already registered') ||
    message.includes('already been registered')
  );
};

/** Signup succeeded but the account needs email verification before login. */
export const isEmailNotConfirmedError = (error: AuthErrorLike | null | undefined): boolean => {
  const message = lower(error?.message);
  return message.includes('email not confirmed');
};

const isRateLimitError = (error: AuthErrorLike | null | undefined): boolean => {
  const message = lower(error?.message);
  const code = lower(error?.code);
  return (
    error?.status === 429 ||
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    message.includes('rate limit') ||
    message.includes('too many requests')
  );
};

const isWeakPasswordError = (error: AuthErrorLike | null | undefined): boolean => {
  const message = lower(error?.message);
  const code = lower(error?.code);
  return (
    code === 'weak_password' ||
    message.includes('password should be at least') ||
    message.includes('password is too short') ||
    message.includes('weak password')
  );
};

const isInvalidEmailError = (error: AuthErrorLike | null | undefined): boolean => {
  const message = lower(error?.message);
  const code = lower(error?.code);
  return (
    code === 'email_address_invalid' ||
    message.includes('email address') && message.includes('is invalid') ||
    message.includes('unable to validate email address')
  );
};

const isNetworkError = (error: AuthErrorLike | null | undefined): boolean => {
  const message = lower(error?.message);
  const name = lower(error?.name);
  return (
    name === 'typeerror' ||
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('network request failed') ||
    message.includes('load failed')
  );
};

const isSignupDisabledError = (error: AuthErrorLike | null | undefined): boolean => {
  const message = lower(error?.message);
  return message.includes('signups not allowed') || message.includes('signup is disabled');
};

/** Map an authentication failure to a friendly, non-leaking message. */
export const mapAuthError = (error: AuthErrorLike | null | undefined): string => {
  if (!error) return 'Something went wrong. Please try again.';

  if (isInvalidCredentialsError(error)) {
    return 'Incorrect email or password. Please try again.';
  }
  if (isInvalidEmailError(error)) {
    return 'Enter a valid email address — that address was rejected by the authentication service.';
  }
  if (isDuplicateRegistrationError(error)) {
    return 'An account with this email address already exists. Try signing in instead.';
  }
  if (isEmailNotConfirmedError(error)) {
    return 'Please verify your email address before signing in. Check your inbox for the confirmation link.';
  }
  if (isRateLimitError(error)) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (isWeakPasswordError(error)) {
    return 'That password is too weak. Use at least 6 characters.';
  }
  if (isSignupDisabledError(error)) {
    return 'New account registration is currently disabled. Please contact an administrator.';
  }
  if (isNetworkError(error)) {
    return 'Unable to reach the authentication service. Check your connection and try again.';
  }
  return 'Unable to complete the request. Please try again.';
};

/**
 * PostgREST PGRST205 / "Could not find the table" — the profiles table has not
 * been deployed to this Supabase project (schema drift), as opposed to a row
 * that legitimately does not exist.
 */
export const isMissingProfileTableError = (
  error: AuthErrorLike | null | undefined
): boolean => {
  const message = lower(error?.message);
  const code = lower(error?.code);
  return (
    code === 'pgrst205' ||
    code === '42p01' ||
    (message.includes('could not find the table') && message.includes('profiles')) ||
    (message.includes('relation') && message.includes('profiles') && message.includes('does not exist'))
  );
};

/** Human-readable message for a failed profile lookup. */
export const mapProfileError = (error: AuthErrorLike | null | undefined): string => {
  if (isMissingProfileTableError(error)) {
    return 'The user profile schema is not available on this environment. Ask an administrator to apply the database migrations.';
  }
  if (isNetworkError(error)) {
    return 'Unable to load your profile. Check your connection and try again.';
  }
  return 'Unable to load your account profile. Please try again.';
};
