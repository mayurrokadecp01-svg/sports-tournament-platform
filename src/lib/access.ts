import type { UserRole } from '../types/user';

export type { UserRole };

/**
 * Frontend route access rules for the organizer console.
 *
 * SECURITY NOTE: this module is UX gating only — it decides which screens are
 * *shown*, never whether data may be *read or written*. The authoritative
 * boundary is PostgreSQL Row Level Security (Milestone 3.3), which evaluates
 * `auth.uid()` / profiles.role on the server for every request. Hiding a route
 * here never grants access, and a user who edits this file in devtools still
 * receives zero rows from protected tables.
 */
export const ADMIN_ROLES: UserRole[] = ['super_admin', 'tournament_admin', 'scorer'];

/** Roles that may reach the user & role administration screen. */
export const USER_ADMIN_ROLES: UserRole[] = ['super_admin'];

/** Roles that may reach platform settings. */
export const PLATFORM_SETTINGS_ROLES: UserRole[] = ['super_admin'];

/** Roles that may manage tournament-scoped master data. */
export const TOURNAMENT_MANAGER_ROLES: UserRole[] = ['super_admin', 'tournament_admin'];

export interface AdminPathRule {
  /** Route prefix, matched against the pathname (longest match wins). */
  path: string;
  roles: UserRole[];
}

/**
 * Ordered most-specific-first. `canAccessAdminPath` picks the longest matching
 * prefix so `/admin/users` cannot be reached through a broader `/admin` rule.
 */
export const ADMIN_PATH_RULES: AdminPathRule[] = [
  { path: '/admin/users', roles: USER_ADMIN_ROLES },
  { path: '/admin/settings', roles: PLATFORM_SETTINGS_ROLES },
  { path: '/admin/tournaments', roles: TOURNAMENT_MANAGER_ROLES },
  { path: '/admin/players', roles: TOURNAMENT_MANAGER_ROLES },
  { path: '/admin/teams', roles: TOURNAMENT_MANAGER_ROLES },
  { path: '/admin/courts', roles: TOURNAMENT_MANAGER_ROLES },
  { path: '/admin/matches', roles: ADMIN_ROLES },
  { path: '/admin/scoring', roles: ADMIN_ROLES },
  { path: '/admin', roles: ADMIN_ROLES },
];

export const isAdminRole = (role: UserRole | null | undefined): role is UserRole =>
  role === 'super_admin' || role === 'tournament_admin' || role === 'scorer';

export const isSpectatorRole = (role: UserRole | null | undefined): boolean =>
  role === 'spectator';

/** Strip query/hash and trailing slashes so `/admin/users/` matches `/admin/users`. */
const normalizePath = (pathname: string): string => {
  const withoutQuery = pathname.split('?')[0].split('#')[0];
  const trimmed = withoutQuery.replace(/\/+$/, '');
  return trimmed.length === 0 ? '/' : trimmed;
};

export const matchesPathPrefix = (pathname: string, prefix: string): boolean => {
  const path = normalizePath(pathname);
  if (prefix === '/') return path === '/';
  return path === prefix || path.startsWith(`${prefix}/`);
};

/** Resolve the rule that governs a pathname (longest matching prefix). */
export const resolveAdminRule = (pathname: string): AdminPathRule | null => {
  const candidates = ADMIN_PATH_RULES.filter((rule) =>
    matchesPathPrefix(pathname, rule.path)
  );
  if (candidates.length === 0) return null;
  return candidates.reduce((longest, rule) =>
    rule.path.length > longest.path.length ? rule : longest
  );
};

/**
 * May this application role open this path?
 * Spectators and unauthenticated visitors are denied every /admin path.
 * Non-/admin paths are public by definition.
 */
export const canAccessPath = (
  role: UserRole | null | undefined,
  pathname: string
): boolean => {
  if (!matchesPathPrefix(pathname, '/admin')) return true;
  if (!isAdminRole(role)) return false;
  const rule = resolveAdminRule(pathname);
  if (!rule) return false;
  return rule.roles.includes(role);
};

/** Where to send a user after login, based on their verified application role. */
export const getDefaultPathForRole = (role: UserRole | null | undefined): string =>
  isAdminRole(role) ? '/admin' : '/';

/** Human-readable role label for the UI. */
export const getRoleLabel = (role: UserRole | null | undefined): string => {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'tournament_admin':
      return 'Tournament Admin';
    case 'scorer':
      return 'Scorer';
    case 'spectator':
      return 'Spectator';
    default:
      return 'Unknown';
  }
};

/** Initials for avatar fallbacks, e.g. "Aarav Mehta" -> "AM". */
export const getInitials = (fullName: string | null | undefined): string => {
  if (!fullName) return '??';
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

/** Only same-origin, absolute in-app paths are accepted as post-login targets. */
export const sanitizeRedirectPath = (candidate: unknown): string | null => {
  if (typeof candidate !== 'string') return null;
  if (!candidate.startsWith('/')) return null;
  // Reject protocol-relative URLs such as //evil.example
  if (candidate.startsWith('//')) return null;
  return candidate;
};
