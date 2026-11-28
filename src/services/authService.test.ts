import { describe, it, expect, vi, beforeEach } from 'vitest';

// The service module imports the singleton client; mock it before importing the
// module under test so no network/env dependency is involved.
const mockSignUp = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignOut = vi.fn();
const mockGetSession = vi.fn();
const mockFrom = vi.fn();

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      signUp: (...args: unknown[]) => mockSignUp(...args),
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signOut: (...args: unknown[]) => mockSignOut(...args),
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
    },
    from: (...args: unknown[]) => mockFrom(...args),
  },
}));

import {
  fetchProfile,
  signInWithPassword,
  signUpWithPassword,
  isKnownRole,
} from './authService';

const rows = (result: unknown) => ({
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn().mockResolvedValue(result),
});

describe('authService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('signUpWithPassword', () => {
    it('never submits an application role in signup metadata', async () => {
      mockSignUp.mockResolvedValue({ data: { user: { id: 'u1', identities: [{}] }, session: null }, error: null });

      await signUpWithPassword({
        email: 'New.User@Example.COM ',
        password: 'secret123',
        fullName: '  New User  ',
      });

      expect(mockSignUp).toHaveBeenCalledTimes(1);
      const payload = mockSignUp.mock.calls[0][0] as {
        email: string;
        password: string;
        options?: { data?: Record<string, unknown> };
      };

      expect(payload.email).toBe('new.user@example.com');
      expect(payload.options?.data).toEqual({ full_name: 'New User' });
      expect(payload.options?.data).not.toHaveProperty('role');
      expect(JSON.stringify(payload)).not.toContain('super_admin');
      expect(JSON.stringify(payload)).not.toContain('tournament_admin');
    });

    it('reports email confirmation when no session is returned', async () => {
      mockSignUp.mockResolvedValue({ data: { user: { id: 'u1', identities: [{}] }, session: null }, error: null });
      await expect(
        signUpWithPassword({ email: 'a@b.co', password: 'secret123', fullName: 'A B' })
      ).resolves.toEqual({ ok: true, needsEmailConfirmation: true });
    });

    it('treats an empty identities array as a duplicate registration', async () => {
      mockSignUp.mockResolvedValue({ data: { user: { id: 'u1', identities: [] }, session: null }, error: null });
      const result = await signUpWithPassword({
        email: 'a@b.co',
        password: 'secret123',
        fullName: 'A B',
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe('duplicate');
        expect(result.error).toContain('already exists');
      }
    });

    it('classifies provider errors', async () => {
      mockSignUp.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'User already registered', status: 400 },
      });
      const result = await signUpWithPassword({
        email: 'a@b.co',
        password: 'secret123',
        fullName: 'A B',
      });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe('duplicate');
    });
  });

  describe('signInWithPassword', () => {
    it('returns a friendly message for invalid credentials', async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'Invalid login credentials', status: 400 },
      });

      const result = await signInWithPassword('a@b.co', 'wrong');
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe('invalid_credentials');
        expect(result.error).toBe('Incorrect email or password. Please try again.');
      }
    });

    it('returns the signed-in user on success', async () => {
      mockSignInWithPassword.mockResolvedValue({
        data: { user: { id: 'u1' }, session: { access_token: 't' } },
        error: null,
      });

      const result = await signInWithPassword('A@B.co', 'secret123');
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.user).toEqual({ id: 'u1' });
      expect(mockSignInWithPassword).toHaveBeenCalledWith({
        email: 'a@b.co',
        password: 'secret123',
      });
    });
  });

  describe('fetchProfile', () => {
    it('reads the role from the profiles table for the given user', async () => {
      const profileRow = {
        id: 'u1',
        email: 'a@b.co',
        full_name: 'A B',
        role: 'tournament_admin',
        created_at: 'now',
        updated_at: 'now',
      };
      mockFrom.mockReturnValue(rows({ data: profileRow, error: null }));

      const result = await fetchProfile('u1');

      expect(mockFrom).toHaveBeenCalledWith('profiles');
      expect(result.profile?.role).toBe('tournament_admin');
      expect(result.missing).toBe(false);
      expect(result.error).toBeNull();
    });

    it('flags a missing profile row', async () => {
      mockFrom.mockReturnValue(rows({ data: null, error: null }));

      const result = await fetchProfile('u1');
      expect(result.profile).toBeNull();
      expect(result.missing).toBe(true);
      expect(result.schemaMissing).toBe(false);
    });

    it('flags a missing profiles table separately from a missing row', async () => {
      mockFrom.mockReturnValue(
        rows({
          data: null,
          error: {
            code: 'PGRST205',
            message: "Could not find the table 'public.profiles' in the schema cache",
          },
        })
      );

      const result = await fetchProfile('u1');
      expect(result.schemaMissing).toBe(true);
      expect(result.missing).toBe(false);
      expect(result.error).toContain('schema is not available');
    });

    it('never derives a role from user metadata', async () => {
      mockFrom.mockReturnValue(
        rows({
          data: {
            id: 'u1',
            email: 'a@b.co',
            full_name: 'A B',
            role: 'spectator',
            created_at: 'now',
            updated_at: 'now',
          },
          error: null,
        })
      );

      const result = await fetchProfile('u1');
      expect(result.profile?.role).toBe('spectator');
      expect(isKnownRole(result.profile?.role)).toBe(true);
      expect(isKnownRole('root')).toBe(false);
    });
  });
});
