import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { UserProfile, UserRole } from '../types/user';
import {
  fetchProfile,
  getCurrentSession,
  onAuthStateChange,
  signInWithPassword,
  signOutCurrentUser,
  signUpWithPassword,
  type AuthFailure,
  type SignUpPayload,
} from '../services/authService';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

/**
 * idle      – no session yet
 * loading   – fetching the profiles row
 * ready     – profile + role loaded from the database
 * missing   – session exists but no profiles row (provisioning gap)
 * error     – profile lookup failed (network / schema)
 */
export type ProfileState = 'idle' | 'loading' | 'ready' | 'missing' | 'error';

export interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  /** Verified application role from public.profiles — never from client input. */
  role: UserRole | null;
  profileState: ProfileState;
  profileError: string | null;
  signIn: (email: string, password: string) => Promise<AuthFailure | { ok: true; role: UserRole | null }>;
  signUp: (payload: SignUpPayload) => Promise<AuthFailure | { ok: true; needsEmailConfirmation: boolean }>;
  signOut: () => Promise<{ error: string | null }>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [profileState, setProfileState] = useState<ProfileState>('idle');
  const [profileError, setProfileError] = useState<string | null>(null);

  // Guards against out-of-order profile responses when auth events fire rapidly.
  const profileRequestRef = useRef(0);
  const mountedRef = useRef(true);
  // Tracks which user's profile is already loaded, so INITIAL_SESSION and
  // TOKEN_REFRESHED events do not trigger redundant database reads.
  const loadedUserIdRef = useRef<string | null>(null);
  // True once onAuthStateChange has delivered a session for this mount.
  const sessionDeliveredRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const clearProfile = useCallback(() => {
    loadedUserIdRef.current = null;
    setProfile(null);
    setRole(null);
    setProfileState('idle');
    setProfileError(null);
  }, []);

  const loadProfile = useCallback(async (userId: string) => {
    const requestId = profileRequestRef.current + 1;
    profileRequestRef.current = requestId;

    setProfileState('loading');
    setProfileError(null);

    const result = await fetchProfile(userId);

    // A newer request superseded this one — discard the stale result.
    if (!mountedRef.current || profileRequestRef.current !== requestId) return;

    if (result.profile) {
      loadedUserIdRef.current = userId;
      setProfile(result.profile);
      setRole(result.profile.role);
      setProfileState('ready');
      return;
    }

    setProfile(null);
    setRole(null);

    if (result.missing || result.schemaMissing) {
      setProfileState('missing');
      setProfileError(result.error);
      return;
    }

    setProfileState('error');
    setProfileError(result.error);
  }, []);

  const applySession = useCallback(
    (nextSession: Session | null) => {
      if (!mountedRef.current) return;

      sessionDeliveredRef.current = true;
      setSession(nextSession);

      if (!nextSession?.user) {
        setStatus('unauthenticated');
        clearProfile();
        return;
      }

      setStatus('authenticated');

      // Same user already loaded (token refresh / re-emitted session): skip.
      if (loadedUserIdRef.current === nextSession.user.id) return;

      void loadProfile(nextSession.user.id);
    },
    [clearProfile, loadProfile]
  );

  // 1. Restore the persisted session, then 2. follow Supabase auth events.
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const restored = await getCurrentSession();
      if (cancelled || !mountedRef.current) return;

      // onAuthStateChange usually delivers INITIAL_SESSION first; when it has,
      // it owns the state transition and we must not clobber or duplicate it.
      if (sessionDeliveredRef.current) return;

      setSession(restored);

      if (restored?.user) {
        setStatus('authenticated');
        await loadProfile(restored.user.id);
      } else {
        setStatus('unauthenticated');
        clearProfile();
      }
    })();

    const unsubscribe = onAuthStateChange((nextSession) => {
      applySession(nextSession);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [applySession, clearProfile, loadProfile]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const result = await signInWithPassword(email, password);
      if (!result.ok) return result;

      const user = result.user;
      if (!user) {
        return {
          ok: false as const,
          error: 'Sign in succeeded but no user was returned. Please try again.',
          reason: 'unknown' as const,
        };
      }

      // Load the role BEFORE returning so callers can route deterministically.
      const profileResult = await fetchProfile(user.id);
      if (!mountedRef.current) return { ok: true as const, role: null };

      if (profileResult.profile) {
        loadedUserIdRef.current = user.id;
        setProfile(profileResult.profile);
        setRole(profileResult.profile.role);
        setProfileState('ready');
        setProfileError(null);
        return { ok: true as const, role: profileResult.profile.role };
      }

      loadedUserIdRef.current = null;
      setProfile(null);
      setRole(null);
      setProfileState(profileResult.missing || profileResult.schemaMissing ? 'missing' : 'error');
      setProfileError(profileResult.error);
      return { ok: true as const, role: null };
    },
    []
  );

  const signUp = useCallback(async (payload: SignUpPayload) => {
    return signUpWithPassword(payload);
  }, []);

  const signOut = useCallback(async () => {
    const result = await signOutCurrentUser();
    if (mountedRef.current) {
      setSession(null);
      setStatus('unauthenticated');
      clearProfile();
    }
    return result;
  }, [clearProfile]);

  const refreshProfile = useCallback(async () => {
    const current = session?.user?.id;
    if (!current) return;
    await loadProfile(current);
  }, [loadProfile, session]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      user: session?.user ?? null,
      profile,
      role,
      profileState,
      profileError,
      signIn,
      signUp,
      signOut,
      refreshProfile,
    }),
    [
      status,
      session,
      profile,
      role,
      profileState,
      profileError,
      signIn,
      signUp,
      signOut,
      refreshProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// The provider and its hook share a module, matching the established
// TournamentContext pattern; Fast Refresh can still remount the tree safely
// because the context value is memoised and re-created on mount.
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an <AuthProvider>.');
  }
  return context;
};
