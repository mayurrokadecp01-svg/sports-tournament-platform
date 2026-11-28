import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Menu,
  Bell,
  Plus,
  ChevronDown,
  ExternalLink,
  LogOut,
  Loader2,
  UserCircle2,
} from 'lucide-react';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Avatar } from '../ui/avatar';
import { useAuth } from '../../context/AuthContext';
import { getInitials, getRoleLabel, isAdminRole } from '../../lib/access';
import { useTournament } from '../../context/TournamentContext';

interface AdminTopbarProps {
  onOpenMobile: () => void;
  collapsed: boolean;
}

export const AdminTopbar: React.FC<AdminTopbarProps> = ({
  onOpenMobile,
  collapsed,
}) => {
  const { user, profile, role, signOut } = useAuth();
  const { tournaments } = useTournament();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const displayName = profile?.full_name || user?.email || 'Signed-in user';
  const displayEmail = profile?.email || user?.email || '';
  const initials = getInitials(displayName);

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
    setMenuOpen(false);
    navigate('/', { replace: true });
  };

  return (
    <header
      className={`sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 backdrop-blur-md px-4 sm:px-6 transition-all duration-200 ${
        collapsed ? 'md:pl-20' : 'md:pl-68'
      }`}
    >
      {/* Left side: Mobile menu toggle + Context title */}
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobile}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
        >
          <Menu className="h-5 w-5" />
          <span className="sr-only">Open navigation menu</span>
        </button>

        {/* Tournament Scope Selector */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider hidden sm:inline">
            Tournament:
          </span>
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-800">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="truncate max-w-[150px] sm:max-w-[220px]">
              {tournaments[0]?.name || 'No tournament available'}
            </span>
          </div>
        </div>
      </div>

      {/* Right side: actions + authenticated profile */}
      <div className="flex items-center gap-3">
        <Link
          to="/admin/scoring"
          className="hidden lg:flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <span>4 Courts Active</span>
        </Link>

        <Link to="/admin/matches">
          <Button size="sm" variant="outline" className="hidden sm:inline-flex gap-1 text-xs font-bold border-slate-300">
            <Plus className="h-3.5 w-3.5" />
            Schedule Match
          </Button>
        </Link>

        <Link
          to="/"
          className="hidden md:flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          title="Open the public site"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Public site
        </Link>

        <button
          className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          title="Match alerts & system notifications"
        >
          <Bell className="h-5 w-5" />
          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-blue-600" />
        </button>

        <div className="h-6 w-px bg-slate-200" />

        {/* Authenticated user menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex items-center gap-2.5 rounded-lg px-1.5 py-1 hover:bg-slate-100 transition-colors"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <Avatar
              src={profile?.avatar_url || undefined}
              fallback={initials}
              size="sm"
              className="bg-blue-600 text-white ring-2 ring-blue-100"
            />
            <div className="hidden sm:flex flex-col text-left">
              <span className="text-xs font-bold text-slate-900 leading-tight max-w-[160px] truncate">
                {displayName}
              </span>
              <div className="flex items-center gap-1">
                <Badge variant="secondary" className="text-[9px] px-1.5 py-0 font-bold uppercase">
                  {getRoleLabel(role)}
                </Badge>
              </div>
            </div>
            <ChevronDown className="hidden sm:block h-4 w-4 text-slate-400" />
          </button>

          {menuOpen && (
            <>
              {/* Click-away layer */}
              <div
                className="fixed inset-0 z-30"
                onClick={() => setMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                role="menu"
                className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
              >
                <div className="flex items-start gap-2 rounded-lg px-2 py-2">
                  <UserCircle2 className="mt-0.5 h-4 w-4 text-slate-400" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{displayName}</p>
                    <p className="truncate text-xs text-slate-500">{displayEmail}</p>
                    <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      {getRoleLabel(role)}
                    </p>
                  </div>
                </div>

                {isAdminRole(role) && (
                  <Link
                    to="/admin"
                    onClick={() => setMenuOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <ExternalLink className="h-4 w-4 text-slate-400" />
                    Organizer dashboard
                  </Link>
                )}

                <Link
                  to="/"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <ExternalLink className="h-4 w-4 text-slate-400" />
                  Public website
                </Link>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => void handleSignOut()}
                  disabled={signingOut}
                  className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                >
                  {signingOut ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogOut className="h-4 w-4" />
                  )}
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
