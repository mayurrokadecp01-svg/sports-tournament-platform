import { describe, it, expect } from 'vitest';
import {
  ADMIN_ROLES,
  canAccessPath,
  getDefaultPathForRole,
  getInitials,
  getRoleLabel,
  isAdminRole,
  isSpectatorRole,
  matchesPathPrefix,
  resolveAdminRule,
  sanitizeRedirectPath,
} from './access';

describe('Role-based route access (frontend UX gate)', () => {
  it('keeps every public spectator route open, including for anonymous visitors', () => {
    for (const path of [
      '/',
      '/sports',
      '/sports/badminton',
      '/tournaments',
      '/tournaments/t-1',
      '/live',
      '/live/match-1',
      '/results',
      '/about',
      '/login',
      '/register',
    ]) {
      expect(canAccessPath(null, path)).toBe(true);
      expect(canAccessPath('spectator', path)).toBe(true);
    }
  });

  it('denies anonymous and spectator access to the organizer console', () => {
    for (const role of [null, 'spectator'] as const) {
      for (const path of ['/admin', '/admin/matches', '/admin/users', '/admin/scoring/m-1']) {
        expect(canAccessPath(role, path)).toBe(false);
      }
    }
  });

  it('allows super_admin into every admin route', () => {
    for (const path of [
      '/admin',
      '/admin/tournaments',
      '/admin/players',
      '/admin/teams',
      '/admin/courts',
      '/admin/matches',
      '/admin/scoring',
      '/admin/scoring/match-1',
      '/admin/users',
      '/admin/settings',
    ]) {
      expect(canAccessPath('super_admin', path)).toBe(true);
    }
  });

  it('gives tournament_admin all console areas except user and platform administration', () => {
    expect(canAccessPath('tournament_admin', '/admin')).toBe(true);
    expect(canAccessPath('tournament_admin', '/admin/tournaments')).toBe(true);
    expect(canAccessPath('tournament_admin', '/admin/tournaments/t-1')).toBe(true);
    expect(canAccessPath('tournament_admin', '/admin/players')).toBe(true);
    expect(canAccessPath('tournament_admin', '/admin/teams')).toBe(true);
    expect(canAccessPath('tournament_admin', '/admin/courts')).toBe(true);
    expect(canAccessPath('tournament_admin', '/admin/matches')).toBe(true);
    expect(canAccessPath('tournament_admin', '/admin/scoring/match-1')).toBe(true);

    expect(canAccessPath('tournament_admin', '/admin/users')).toBe(false);
    expect(canAccessPath('tournament_admin', '/admin/settings')).toBe(false);
  });

  it('limits scorer to dashboard, fixtures and live scoring', () => {
    expect(canAccessPath('scorer', '/admin')).toBe(true);
    expect(canAccessPath('scorer', '/admin/matches')).toBe(true);
    expect(canAccessPath('scorer', '/admin/matches/m-1')).toBe(true);
    expect(canAccessPath('scorer', '/admin/scoring')).toBe(true);
    expect(canAccessPath('scorer', '/admin/scoring/m-1')).toBe(true);

    expect(canAccessPath('scorer', '/admin/tournaments')).toBe(false);
    expect(canAccessPath('scorer', '/admin/players')).toBe(false);
    expect(canAccessPath('scorer', '/admin/teams')).toBe(false);
    expect(canAccessPath('scorer', '/admin/courts')).toBe(false);
    expect(canAccessPath('scorer', '/admin/users')).toBe(false);
    expect(canAccessPath('scorer', '/admin/settings')).toBe(false);
  });

  it('cannot be escaped with trailing slashes or query strings', () => {
    expect(canAccessPath('scorer', '/admin/users/')).toBe(false);
    expect(canAccessPath('scorer', '/admin/users?tab=roles')).toBe(false);
    expect(canAccessPath('scorer', '/admin/players/../users')).toBe(false);
    expect(canAccessPath('tournament_admin', '/admin/settings#rules')).toBe(false);
  });

  it('does not treat lookalike prefixes as admin routes', () => {
    expect(matchesPathPrefix('/administrator', '/admin')).toBe(false);
    expect(canAccessPath('spectator', '/administrator')).toBe(true);
  });

  it('resolves the most specific rule for nested admin paths', () => {
    expect(resolveAdminRule('/admin/users')?.roles).toEqual(['super_admin']);
    expect(resolveAdminRule('/admin/matches/m-1')?.path).toBe('/admin/matches');
    expect(resolveAdminRule('/admin/unknown-area')?.path).toBe('/admin');
    expect(resolveAdminRule('/live')).toBeNull();
  });

  it('sends each role to a safe landing page after login', () => {
    expect(getDefaultPathForRole('super_admin')).toBe('/admin');
    expect(getDefaultPathForRole('tournament_admin')).toBe('/admin');
    expect(getDefaultPathForRole('scorer')).toBe('/admin');
    expect(getDefaultPathForRole('spectator')).toBe('/');
    expect(getDefaultPathForRole(null)).toBe('/');
  });

  it('classifies roles consistently', () => {
    expect(ADMIN_ROLES).toEqual(['super_admin', 'tournament_admin', 'scorer']);
    expect(isAdminRole('super_admin')).toBe(true);
    expect(isAdminRole('spectator')).toBe(false);
    expect(isAdminRole(null)).toBe(false);
    expect(isSpectatorRole('spectator')).toBe(true);
    expect(isSpectatorRole('scorer')).toBe(false);
  });

  it('labels roles for display', () => {
    expect(getRoleLabel('super_admin')).toBe('Super Admin');
    expect(getRoleLabel('tournament_admin')).toBe('Tournament Admin');
    expect(getRoleLabel('scorer')).toBe('Scorer');
    expect(getRoleLabel('spectator')).toBe('Spectator');
    expect(getRoleLabel(null)).toBe('Unknown');
  });

  it('derives avatar initials', () => {
    expect(getInitials('Aarav Mehta')).toBe('AM');
    expect(getInitials('  Priya   Nair  ')).toBe('PN');
    expect(getInitials('Scorer')).toBe('SC');
    expect(getInitials('')).toBe('??');
    expect(getInitials(null)).toBe('??');
  });

  it('only accepts same-origin in-app redirect targets', () => {
    expect(sanitizeRedirectPath('/admin/users')).toBe('/admin/users');
    expect(sanitizeRedirectPath('/live?tab=1')).toBe('/live?tab=1');
    expect(sanitizeRedirectPath('//evil.example/login')).toBeNull();
    expect(sanitizeRedirectPath('https://evil.example')).toBeNull();
    expect(sanitizeRedirectPath('javascript:alert(1)')).toBeNull();
    expect(sanitizeRedirectPath(undefined)).toBeNull();
    expect(sanitizeRedirectPath(42)).toBeNull();
  });
});
