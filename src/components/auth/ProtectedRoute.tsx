import React from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert, LogIn, RefreshCw, LogOut, Wrench } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { canAccessPath, getDefaultPathForRole, type UserRole } from '../../lib/access';
import { Button } from '../ui/button';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';

/** Full-screen gate used while the session/profile is being resolved. */
export const AuthLoadingScreen: React.FC<{ message?: string }> = ({
  message = 'Verifying your session…',
}) => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 text-slate-600">
    <Loader2 className="h-8 w-8 animate-spin text-blue-600 mb-3" />
    <p className="text-sm font-semibold">{message}</p>
    <p className="mt-1 text-xs text-slate-400">Checking your permissions</p>
  </div>
);

/**
 * Requires a signed-in user. Unauthenticated visitors are redirected to /login
 * and returned to the requested page after signing in.
 */
export const RequireAuth: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <AuthLoadingScreen />;

  if (status === 'unauthenticated') {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  return <>{children ?? <Outlet />}</>;
};

const ProfileMissingPanel: React.FC = () => {
  const { user, profileError, refreshProfile, signOut } = useAuth();

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <Alert variant="warning">
        <AlertTitle>Account profile not found</AlertTitle>
        <AlertDescription>
          <p className="mb-3">
            You are signed in as <span className="font-semibold">{user?.email}</span>, but no
            application profile exists for this account. The organizer console requires a
            profile with a verified role.
          </p>
          {profileError && <p className="mb-3 text-xs opacity-80">{profileError}</p>}
          <p className="mb-4 text-xs opacity-80">
            Ask a Super Admin to provision your profile, then refresh. You can keep browsing the
            public site in the meantime.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => void refreshProfile()}>
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Retry
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void signOut()}>
              <LogOut className="h-3.5 w-3.5 mr-1.5" />
              Sign out
            </Button>
            <Link to="/">
              <Button size="sm" variant="ghost">
                Back to public site
              </Button>
            </Link>
          </div>
        </AlertDescription>
      </Alert>
    </div>
  );
};

const ProfileErrorPanel: React.FC = () => {
  const { profileError, refreshProfile, signOut } = useAuth();

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <Alert variant="destructive">
        <AlertTitle>Unable to load your permissions</AlertTitle>
        <AlertDescription>
          <p className="mb-3">
            {profileError ?? 'Your profile could not be loaded from the database.'}
          </p>
          <p className="mb-4 text-xs opacity-80">
            Access to the organizer console is blocked until your role can be verified.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => void refreshProfile()}>
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
              Retry
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void signOut()}>
              <LogOut className="h-3.5 w-3.5 mr-1.5" />
              Sign out
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    </div>
  );
};

interface RequireRoleProps {
  /** Roles permitted by this route. Evaluated against the DB-verified role. */
  roles: UserRole[];
  children?: React.ReactNode;
}

/**
 * Role gate. Order of checks:
 *   1. session/profile still resolving -> loading screen
 *   2. profile missing / failed        -> actionable panel (never a silent 403)
 *   3. no role on the row              -> 403
 *   4. role not permitted              -> 403
 *   5. path not permitted for role     -> 403 (defence in depth alongside routing)
 */
export const RequireRole: React.FC<RequireRoleProps> = ({ roles, children }) => {
  const { status, role, profileState } = useAuth();
  const location = useLocation();

  if (status === 'loading' || profileState === 'loading') return <AuthLoadingScreen />;

  if (status === 'unauthenticated') {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  if (profileState === 'missing') return <ProfileMissingPanel />;
  if (profileState === 'error') return <ProfileErrorPanel />;

  if (!role || !roles.includes(role) || !canAccessPath(role, location.pathname)) {
    return <Navigate to="/unauthorized" replace state={{ from: location.pathname }} />;
  }

  return <>{children ?? <Outlet />}</>;
};

/** 403 screen shown when an authenticated user lacks the required role. */
export const UnauthorizedPage: React.FC = () => {
  const { role, user, signOut } = useAuth();
  const home = getDefaultPathForRole(role);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-black tracking-tight text-slate-900">
          You don&apos;t have access to this area
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {user?.email ? (
            <>
              You are signed in as <span className="font-semibold">{user.email}</span>
              {role ? (
                <>
                  {' '}
                  with the <span className="font-semibold">{role}</span> role.
                </>
              ) : null}
            </>
          ) : (
            'Your account does not have permission to view this page.'
          )}{' '}
          This page requires an organizer role that your account does not hold.
        </p>
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
          <Wrench className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Permissions are managed by Super Admins. If you believe you should have access here,
            contact your tournament administrator.
          </span>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link to={home}>
            <Button size="sm">Go to my dashboard</Button>
          </Link>
          {role === 'spectator' && (
            <Link to="/request-access">
              <Button size="sm" variant="outline">Request platform access</Button>
            </Link>
          )}
          <Link to="/">
            <Button size="sm" variant="outline">
              Public site
            </Button>
          </Link>
          <Button size="sm" variant="ghost" onClick={() => void signOut()}>
            <LogOut className="h-3.5 w-3.5 mr-1.5" />
            Sign out
          </Button>
        </div>
      </div>
      <Link
        to="/login"
        className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
      >
        <LogIn className="h-3.5 w-3.5" />
        Sign in with a different account
      </Link>
    </div>
  );
};
