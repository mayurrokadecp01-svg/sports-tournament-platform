export interface NavItem {
  title: string;
  href: string;
  icon?: string;
  badge?: string;
  external?: boolean;
}

export const PUBLIC_NAV_ITEMS: NavItem[] = [
  { title: 'Home', href: '/' },
  { title: 'Sports', href: '/sports' },
  { title: 'Tournaments', href: '/tournaments' },
  { title: 'Live Scores', href: '/live', badge: 'LIVE' },
  { title: 'Results', href: '/results' },
  { title: 'About', href: '/about' },
];

export const ADMIN_NAV_ITEMS: NavItem[] = [
  { title: 'Dashboard', href: '/admin', icon: 'LayoutDashboard' },
  { title: 'Tournaments', href: '/admin/tournaments', icon: 'Trophy' },
  { title: 'Players', href: '/admin/players', icon: 'Users' },
  { title: 'Teams', href: '/admin/teams', icon: 'Shield' },
  { title: 'Courts', href: '/admin/courts', icon: 'Layers' },
  { title: 'Matches', href: '/admin/matches', icon: 'Calendar' },
  { title: 'Live Scoring', href: '/admin/scoring', icon: 'Radio', badge: 'Active' },
  { title: 'Users & Roles', href: '/admin/users', icon: 'UserCheck' },
  { title: 'Settings', href: '/admin/settings', icon: 'Settings' },
];
