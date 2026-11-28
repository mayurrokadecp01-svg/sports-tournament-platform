import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';

/**
 * Route-guard integration tests.
 *
 * The Supabase client is mocked so no network is involved; the auth context and
 * guards run for real, proving:
 *   • spectators reach public pages without a session
 *   • /admin redirects unauthenticated visitors to /login
 *   • authenticated non-staff (spectator) users are sent to /unauthorized
 *   • each staff role only reaches the routes it is permitted to see
 */

const mockGetSession = vi.fn();
const mockOnAuthStateChange = vi.fn();
const mockFetchProfile = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockSignUp = vi.fn();
const mockSignOut = vi.fn();

vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (...args: unknown[]) => mockOnAuthStateChange(...args),
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signUp: (...args: unknown[]) => mockSignUp(...args),
      signOut: (...args: unknown[]) => mockSignOut(...args),
    },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => mockFetchProfile() }) }),
    }),
  },
}));

import { AuthProvider } from '../../context/AuthContext';
import { RequireAuth, RequireRole } from './ProtectedRoute';
import { ADMIN_ROLES, USER_ADMIN_ROLES } from '../../lib/access';

const sessionFor = (id = 'u-1'): Session =>
  ({ access_token: 'token', user: { id, email: 'user@example.test' } } as unknown as Session);

const profileFor = (role: string, id = 'u-1') => ({
  data: {
    id,
    email: 'user@example.test',
    full_name: 'Test User',
    role,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  error: null,
});

const renderAt = (initialPath: string) =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<div>Public home</div>} />
          <Route path="/live" element={<div>Public live scores</div>} />
          <Route path="/login" element={<div>Login screen</div>} />
          <Route path="/unauthorized" element={<div>Unauthorized screen</div>} />
          <Route
            element={
              <RequireAuth>
                <RequireRole roles={ADMIN_ROLES}>
                  <div>Admin dashboard</div>
                </RequireRole>
              </RequireAuth>
            }
          >
            <Route path="/admin" element={null} />
          </Route>
          <Route
            path="/admin/users"
            element={
              <RequireAuth>
                <RequireRole roles={USER_ADMIN_ROLES}>
                  <div>Users and roles</div>
                </RequireRole>
              </RequireAuth>
            }
          />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );

describe('Protected routes and role gating', () => {
  // Explicit cleanup: Testing Library's automatic cleanup only registers itself
  // when Vitest globals are enabled.
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockOnAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    });
    mockSignInWithPassword.mockResolvedValue({ data: { user: null }, error: null });
    mockSignUp.mockResolvedValue({ data: { user: null, session: null }, error: null });
    mockSignOut.mockResolvedValue({ error: null });
  });

  it('serves public pages to anonymous spectators', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    renderAt('/live');

    expect(await screen.findByText('Public live scores')).toBeTruthy();
  });

  it('redirects unauthenticated visitors away from /admin to /login', async () => {
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    renderAt('/admin');

    expect(await screen.findByText('Login screen')).toBeTruthy();
    expect(screen.queryByText('Admin dashboard')).toBeNull();
  });

  it('sends an authenticated spectator (non-staff) to the unauthorized screen', async () => {
    mockGetSession.mockResolvedValue({ data: { session: sessionFor() }, error: null });
    mockFetchProfile.mockResolvedValue(profileFor('spectator'));
    renderAt('/admin');

    expect(await screen.findByText('Unauthorized screen')).toBeTruthy();
    expect(screen.queryByText('Admin dashboard')).toBeNull();
  });

  it('admits a tournament_admin to the console dashboard', async () => {
    mockGetSession.mockResolvedValue({ data: { session: sessionFor() }, error: null });
    mockFetchProfile.mockResolvedValue(profileFor('tournament_admin'));
    renderAt('/admin');

    expect(await screen.findByText('Admin dashboard')).toBeTruthy();
  });

  it('admits a scorer to the console dashboard', async () => {
    mockGetSession.mockResolvedValue({ data: { session: sessionFor() }, error: null });
    mockFetchProfile.mockResolvedValue(profileFor('scorer'));
    renderAt('/admin');

    expect(await screen.findByText('Admin dashboard')).toBeTruthy();
  });

  it('blocks a tournament_admin from the super-admin-only users screen', async () => {
    mockGetSession.mockResolvedValue({ data: { session: sessionFor() }, error: null });
    mockFetchProfile.mockResolvedValue(profileFor('tournament_admin'));
    renderAt('/admin/users');

    expect(await screen.findByText('Unauthorized screen')).toBeTruthy();
    expect(screen.queryByText('Users and roles')).toBeNull();
  });

  it('admits a super_admin to the users screen', async () => {
    mockGetSession.mockResolvedValue({ data: { session: sessionFor() }, error: null });
    mockFetchProfile.mockResolvedValue(profileFor('super_admin'));
    renderAt('/admin/users');

    expect(await screen.findByText('Users and roles')).toBeTruthy();
  });

  it('shows an actionable panel when the profile row is missing', async () => {
    mockGetSession.mockResolvedValue({ data: { session: sessionFor() }, error: null });
    mockFetchProfile.mockResolvedValue({ data: null, error: null });
    renderAt('/admin');

    expect(await screen.findByText('Account profile not found')).toBeTruthy();
  });

  it('shows the schema-drift panel when the profiles table is absent', async () => {
    mockGetSession.mockResolvedValue({ data: { session: sessionFor() }, error: null });
    mockFetchProfile.mockResolvedValue({
      data: null,
      error: {
        code: 'PGRST205',
        message: "Could not find the table 'public.profiles' in the schema cache",
      },
    });
    renderAt('/admin');

    expect(await screen.findByText('Account profile not found')).toBeTruthy();
    expect(screen.getByText(/schema is not available/i)).toBeTruthy();
  });

  it('reacts to onAuthStateChange sign-out by leaving the protected area', async () => {
    mockGetSession.mockResolvedValue({ data: { session: sessionFor() }, error: null });
    mockFetchProfile.mockResolvedValue(profileFor('super_admin'));

    let authCallback: ((event: string, session: Session | null) => void) | undefined;
    mockOnAuthStateChange.mockImplementation(
      (cb: (event: string, session: Session | null) => void) => {
        authCallback = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }
    );

    renderAt('/admin/users');
    expect(await screen.findByText('Users and roles')).toBeTruthy();

    await waitFor(() => expect(authCallback).toBeDefined());

    // Simulate Supabase emitting SIGNED_OUT to every subscriber.
    authCallback?.('SIGNED_OUT', null);

    expect(await screen.findByText('Login screen')).toBeTruthy();
    expect(screen.queryByText('Users and roles')).toBeNull();
  });

  it('keeps the user signed in across a simulated page reload (session restoration)', async () => {
    mockGetSession.mockResolvedValue({ data: { session: sessionFor() }, error: null });
    mockFetchProfile.mockResolvedValue(profileFor('tournament_admin'));

    // A fresh render is what a browser refresh produces: no in-memory state,
    // only the persisted session returned by getSession().
    renderAt('/admin');

    expect(await screen.findByText('Admin dashboard')).toBeTruthy();
    expect(mockGetSession).toHaveBeenCalled();
    expect(mockFetchProfile).toHaveBeenCalled();
  });
});
