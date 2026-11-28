import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Trophy,
  Radio,
  Menu,
  X,
  ChevronRight,
  Shield,
  LogIn,
  LogOut,
  Loader2,
  LayoutDashboard,
} from 'lucide-react';
import { PUBLIC_NAV_ITEMS } from '../../config/navigation';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Avatar } from '../ui/avatar';
import { useAuth } from '../../context/AuthContext';
import { getInitials, getRoleLabel, isAdminRole } from '../../lib/access';
import { useTournament } from '../../context/TournamentContext';

export const PublicHeader: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { status, user, profile, role, signOut } = useAuth();
  const { matches } = useTournament();
  const liveMatchCount = matches.filter((match) => match.status === 'live').length;

  const isAuthenticated = status === 'authenticated';
  const displayName = profile?.full_name || user?.email || 'Account';

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOut();
    setSigningOut(false);
    setMobileMenuOpen(false);
    navigate('/', { replace: true });
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
      {/* Top Banner / Ticker */}
      <div className="bg-slate-900 text-white px-4 py-1.5 text-xs font-medium flex items-center justify-between border-b border-slate-800">
        <div className="flex items-center gap-2 overflow-hidden whitespace-nowrap">
          <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="text-emerald-400 font-bold uppercase tracking-wider text-[11px]">
            Live Center:
          </span>
          <span className="text-slate-300 truncate">
            {liveMatchCount ? `${liveMatchCount} match${liveMatchCount === 1 ? '' : 'es'} live now` : 'Tournament updates and match schedules'}
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-4 text-slate-300 text-xs">
          <Link
            to="/live"
            className="hover:text-white flex items-center gap-1 transition-colors"
          >
            <Radio className="h-3 w-3 text-red-400 animate-pulse" />
            Watch Matches
          </Link>
          <span className="text-slate-600">|</span>
          <Link
            to="/admin"
            className="hover:text-white flex items-center gap-1 transition-colors"
          >
            <Shield className="h-3 w-3 text-blue-400" />
            Organizer Console
          </Link>
        </div>
      </div>

      {/* Main Nav Bar */}
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand / Logo */}
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-blue-900 text-white shadow-sm ring-1 ring-slate-800/10 group-hover:scale-105 transition-transform">
            <Trophy className="h-5 w-5 text-lime-400" />
          </div>
          <div className="flex flex-col">
            <span className="text-lg font-black tracking-tight text-slate-900 font-heading">
              SMASH<span className="text-blue-600">POINT</span>
            </span>
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 -mt-1">
              Sports Tournament Hub
            </span>
          </div>
        </Link>

        {/* Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-1 lg:gap-2">
          {PUBLIC_NAV_ITEMS.map((item) => {
            const isActive =
              item.href === '/'
                ? location.pathname === '/'
                : location.pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                to={item.href}
                className={`relative px-3.5 py-2 text-sm font-semibold rounded-lg transition-colors flex items-center gap-1.5 ${
                  isActive
                    ? 'text-blue-600 bg-blue-50/70'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                }`}
              >
                {item.title}
                {item.badge && (
                  <span className="flex h-2 w-2 rounded-full bg-red-500 animate-ping ml-1" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Header Actions */}
        <div className="hidden md:flex items-center gap-3">
          <Link to="/live">
            <Button
              variant="outline"
              size="sm"
              className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 font-bold"
            >
              <Radio className="h-3.5 w-3.5 mr-1.5 animate-pulse text-red-500" />
              Live Scores
            </Button>
          </Link>
          {isAuthenticated ? (
            <>
              {!isAdminRole(role) && (
                <Link to="/request-access">
                  <Button variant="outline" size="sm" className="font-bold">Request Access</Button>
                </Link>
              )}
              {isAdminRole(role) && (
                <Link to="/admin">
                  <Button
                    variant="default"
                    size="sm"
                    className="bg-slate-900 hover:bg-slate-800 shadow-sm"
                  >
                    <LayoutDashboard className="h-3.5 w-3.5 mr-1.5" />
                    Console
                    <ChevronRight className="h-4 w-4 ml-0.5 opacity-70" />
                  </Button>
                </Link>
              )}
              <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1">
                <Avatar
                  src={profile?.avatar_url || undefined}
                  fallback={getInitials(displayName)}
                  size="sm"
                  className="bg-blue-600 text-white"
                />
                <div className="flex flex-col leading-tight">
                  <span className="max-w-[120px] truncate text-[11px] font-bold text-slate-900">
                    {displayName}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400">
                    {getRoleLabel(role)}
                  </span>
                </div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                title="Sign out"
              >
                {signingOut ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4" />
                )}
                <span className="sr-only">Sign out</span>
              </Button>
            </>
          ) : (
            <>
              <Link to="/login">
                <Button variant="outline" size="sm" className="font-bold">
                  <LogIn className="h-3.5 w-3.5 mr-1.5" />
                  Sign in
                </Button>
              </Link>
              <Link to="/admin">
                <Button
                  variant="default"
                  size="sm"
                  className="bg-slate-900 hover:bg-slate-800 shadow-sm"
                >
                  Admin Portal
                  <ChevronRight className="h-4 w-4 ml-1 opacity-70" />
                </Button>
              </Link>
            </>
          )}
        </div>

        {/* Mobile Hamburger Toggle */}
        <div className="flex md:hidden items-center gap-2">
          <Link to="/live">
            <Badge variant="live" className="text-[10px] px-2 py-0.5">
              Live
            </Badge>
          </Link>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus:outline-none"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? (
              <X className="h-6 w-6" />
            ) : (
              <Menu className="h-6 w-6" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 pt-3 pb-6 shadow-xl animate-in slide-in-from-top-2 duration-150">
          <div className="space-y-1">
            {PUBLIC_NAV_ITEMS.map((item) => {
              const isActive =
                item.href === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between rounded-lg px-3 py-2.5 text-base font-semibold ${
                    isActive
                      ? 'bg-blue-50 text-blue-600'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {item.title}
                    {item.badge && (
                      <Badge variant="live" className="text-[10px] px-1.5 py-0">
                        {item.badge}
                      </Badge>
                    )}
                  </span>
                  <ChevronRight className="h-4 w-4 opacity-40" />
                </Link>
              );
            })}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col gap-2.5">
            <Link to="/live" onClick={() => setMobileMenuOpen(false)}>
              <Button
                variant="outline"
                className="w-full justify-center border-red-200 text-red-600 hover:bg-red-50 font-bold"
              >
                <Radio className="h-4 w-4 mr-2 animate-pulse" />
                Spectator Live Scoreboard
              </Button>
            </Link>
            {isAuthenticated ? (
              <>
                {isAdminRole(role) && (
                  <Link to="/admin" onClick={() => setMobileMenuOpen(false)}>
                    <Button className="w-full justify-center bg-slate-900 hover:bg-slate-800">
                      <Shield className="h-4 w-4 mr-2 text-blue-400" />
                      Organizer & Admin Console
                    </Button>
                  </Link>
                )}
                <Button
                  variant="ghost"
                  className="w-full justify-center text-red-600 hover:bg-red-50"
                  onClick={() => void handleSignOut()}
                  disabled={signingOut}
                >
                  <LogOut className="h-4 w-4 mr-2" />
                  Sign out ({displayName})
                </Button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="outline" className="w-full justify-center font-bold">
                    <LogIn className="h-4 w-4 mr-2" />
                    Sign in
                  </Button>
                </Link>
                <Link to="/admin" onClick={() => setMobileMenuOpen(false)}>
                  <Button className="w-full justify-center bg-slate-900 hover:bg-slate-800">
                    <Shield className="h-4 w-4 mr-2 text-blue-400" />
                    Organizer & Admin Console
                  </Button>
                </Link>
                <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="ghost" className="w-full justify-center">
                    Create an account
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
