import { describe, it, expect } from 'vitest';
import {
  isDuplicateRegistrationError,
  isEmailNotConfirmedError,
  isInvalidCredentialsError,
  isMissingProfileTableError,
  mapAuthError,
  mapProfileError,
} from './authErrors';

describe('Authentication error mapping', () => {
  it('maps invalid credentials to a clear message', () => {
    const error = { message: 'Invalid login credentials', status: 400 };
    expect(isInvalidCredentialsError(error)).toBe(true);
    expect(mapAuthError(error)).toBe('Incorrect email or password. Please try again.');
  });

  it('maps duplicate registration', () => {
    expect(isDuplicateRegistrationError({ message: 'User already registered' })).toBe(true);
    expect(isDuplicateRegistrationError({ message: 'x', code: 'user_already_exists' })).toBe(true);
    expect(mapAuthError({ message: 'User already registered' })).toContain(
      'An account with this email address already exists'
    );
  });

  it('maps provider-rejected email addresses (email_address_invalid)', () => {
    const error = {
      code: 'email_address_invalid',
      status: 400,
      message: 'Email address "test@example.com" is invalid',
    };
    expect(mapAuthError(error)).toContain('Enter a valid email address');
  });

  it('maps unconfirmed email', () => {
    const error = { message: 'Email not confirmed' };
    expect(isEmailNotConfirmedError(error)).toBe(true);
    expect(mapAuthError(error)).toContain('verify your email address');
  });

  it('maps weak passwords, rate limiting and network failures', () => {
    expect(mapAuthError({ message: 'Password should be at least 6 characters' })).toContain(
      'at least 6 characters'
    );
    expect(mapAuthError({ message: 'Too many requests', status: 429 })).toContain(
      'Too many attempts'
    );
    expect(mapAuthError({ name: 'TypeError', message: 'Failed to fetch' })).toContain(
      'Unable to reach the authentication service'
    );
  });

  it('never echoes raw provider messages for unknown errors', () => {
    const message = mapAuthError({ message: 'internal stack trace detail XYZ' });
    expect(message).toBe('Unable to complete the request. Please try again.');
    expect(message).not.toContain('XYZ');
    expect(mapAuthError(null)).toBe('Something went wrong. Please try again.');
  });

  it('detects a missing profiles relation (PostgREST PGRST205)', () => {
    const schemaError = {
      code: 'PGRST205',
      message: "Could not find the table 'public.profiles' in the schema cache",
    };
    expect(isMissingProfileTableError(schemaError)).toBe(true);
    expect(mapProfileError(schemaError)).toContain('schema is not available');

    // A plain absent row is not a schema error.
    expect(isMissingProfileTableError(null)).toBe(false);
    expect(isMissingProfileTableError({ code: 'PGRST116' })).toBe(false);
  });

  it('maps profile network failures', () => {
    expect(mapProfileError({ name: 'TypeError', message: 'Failed to fetch' })).toContain(
      'Unable to load your profile'
    );
  });
});
