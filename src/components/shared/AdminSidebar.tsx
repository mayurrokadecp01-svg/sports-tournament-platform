import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Trophy,
  LayoutDashboard,
  Users,
  Shield,
  Layers,
  Calendar,
  Radio,
  UserCheck,
  Settings,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { ADMIN_NAV_ITEMS } from '../../config/navigation';
import { Badge } from '../ui/badge';

const iconMap: Record<string, React.ReactNode> = {
  LayoutDashboard: <LayoutDashboard className="h-5 w-5" />,
  Trophy: <Trophy className="h-5 w-5" />,
  Users: <Users className="h-5 w-5" />,
  Shield: <Shield className="h-5 w-5" />,
  Layers: <Layers className="h-5 w-5" />,
  Calendar: <Calendar className="h-5 w-5" />,
  Radio: <Radio className="h-5 w-5 text-red-500 animate-pulse" />,
  UserCheck: <UserCheck className="h-5 w-5" />,
  Settings: <Settings className="h-5 w-5" />,
};

interface AdminSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const location = useLocation();

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-slate-900 text-slate-300">
      {/* Brand area */}
      <div>
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          <Link
            to="/admin"
            className="flex items-center gap-2.5 overflow-hidden"
            onClick={onCloseMobile}
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
              <Trophy className="h-4.5 w-4.5 text-lime-400" />
            </div>
            {!collapsed && (
              <div className="flex flex-col">
                <span className="text-base font-black tracking-tight text-white whitespace-nowrap">
                  SMASH<span className="text-blue-400">ADMIN</span>
                </span>
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 -mt-0.5">
                  Tournament Control
                </span>
              </div>
            )}
          </Link>
          <button
            onClick={onToggleCollapse}
            className="hidden md:flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Navigation list */}
        <nav className="space-y-1.5 p-3">
          {ADMIN_NAV_ITEMS.map((item) => {
            const isActive =
              item.href === '/admin'
                ? location.pathname === '/admin'
                : location.pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                to={item.href}
                onClick={onCloseMobile}
                title={collapsed ? item.title : undefined}
                className={`group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="shrink-0">
                  {iconMap[item.icon || ''] || <Trophy className="h-5 w-5" />}
                </span>
                {!collapsed && (
                  <span className="flex-1 truncate">{item.title}</span>
                )}
                {!collapsed && item.badge && (
                  <span className="rounded-full bg-red-500/20 text-red-400 border border-red-500/40 text-[10px] px-1.5 py-0.2 font-bold uppercase">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer link to public spectator site */}
      <div className="border-t border-slate-800 p-3 space-y-2">
        <Link
          to="/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
        >
          <ExternalLink className="h-4 w-4 shrink-0 text-blue-400" />
          {!collapsed && <span>View Spectator Site</span>}
        </Link>
        {!collapsed && (
          <div className="px-3 py-2 bg-slate-950/60 rounded-lg border border-slate-800 text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5 text-emerald-400 font-semibold mb-0.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Realtime Engine Connected
            </div>
            <span>PostgreSQL RLS Active</span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside
        className={`hidden md:block fixed inset-y-0 left-0 z-30 transition-all duration-200 border-r border-slate-800 ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative flex w-72 max-w-[80vw] flex-1 flex-col z-50">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
