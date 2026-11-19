import React from 'react';
import { Link } from 'react-router-dom';
import {
  Menu,
  Bell,
  Radio,
  Plus,
  Shield,
  ChevronDown,
  ExternalLink,
} from 'lucide-react';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { Avatar } from '../ui/avatar';

interface AdminTopbarProps {
  onOpenMobile: () => void;
  collapsed: boolean;
}

export const AdminTopbar: React.FC<AdminTopbarProps> = ({
  onOpenMobile,
  collapsed,
}) => {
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
              National Badminton Open 2026
            </span>
          </div>
        </div>
      </div>

      {/* Right side: Quick stats + actions + profile */}
      <div className="flex items-center gap-3">
        {/* Live Courts pill */}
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

        {/* Quick New Match button */}
        <Link to="/admin/matches">
          <Button size="sm" variant="outline" className="hidden sm:inline-flex gap-1 text-xs font-bold border-slate-300">
            <Plus className="h-3.5 w-3.5" />
            Schedule Match
          </Button>
        </Link>

        {/* Notifications */}
        <button
          className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          title="Match alerts & system notifications"
        >
          <Bell className="h-5 w-5" />
          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-blue-600" />
        </button>

        {/* Separator */}
        <div className="h-6 w-px bg-slate-200" />

        {/* User Profile info */}
        <div className="flex items-center gap-2.5">
          <Avatar
            fallback="AD"
            size="sm"
            className="bg-blue-600 text-white ring-2 ring-blue-100"
          />
          <div className="hidden sm:flex flex-col text-left">
            <span className="text-xs font-bold text-slate-900 leading-tight">
              Admin Scorer
            </span>
            <div className="flex items-center gap-1">
              <Badge variant="secondary" className="text-[9px] px-1.5 py-0 font-bold">
                SUPER ADMIN
              </Badge>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
