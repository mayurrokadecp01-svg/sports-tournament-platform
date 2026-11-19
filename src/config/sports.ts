import { SportInfo } from '../types/sports';

export const SPORTS_REGISTRY: Record<string, SportInfo> = {
  badminton: {
    id: 'badminton',
    name: 'Badminton',
    slug: 'badminton',
    status: 'active',
    category: 'racquet',
    icon: 'Activity', // Lucide icon name or feather
    badge: 'Live & Active',
    description: 'Premier tournament bracket system, live court tracking, and official BWF scoring rules engine.',
    features: [
      'Official BWF 21-point / 30-cap scoring engine',
      'Court side changes & server court calculation',
      'Instant undo & event audit timeline',
      'Multi-spectator real-time scoreboard',
      'Automated & manual commentary feeds',
    ],
  },
  cricket: {
    id: 'cricket',
    name: 'Cricket',
    slug: 'cricket',
    status: 'coming-soon',
    category: 'team',
    icon: 'Flame',
    badge: 'Coming Soon',
    description: 'Ball-by-ball scoring, Duckworth-Lewis calculations, player wagons, and multi-format tournament support.',
    features: [
      'T20, ODI, and custom club tournament formats',
      'Ball-by-ball live tracker & run-rate projections',
      'Bowling & batting career statistics',
    ],
  },
  football: {
    id: 'football',
    name: 'Football / Soccer',
    slug: 'football',
    status: 'coming-soon',
    category: 'team',
    icon: 'Trophy',
    badge: 'Coming Soon',
    description: 'Full tournament league tables, card & penalty management, extra-time rules, and live match center.',
    features: [
      'Group stage standings and knockout brackets',
      'Live timeline: goals, assists, yellow/red cards',
      'Team sheet lineups & substitution manager',
    ],
  },
  basketball: {
    id: 'basketball',
    name: 'Basketball',
    slug: 'basketball',
    status: 'coming-soon',
    category: 'team',
    icon: 'Target',
    badge: 'Coming Soon',
    description: 'Quarterly scoring, shot-clock synchronization, team fouls tracking, and live player box scores.',
    features: [
      'FIBA and NBA rule configuration',
      'Live shot charting and foul tracking',
      'Player efficiency and +/- plus-minus stats',
    ],
  },
  tennis: {
    id: 'tennis',
    name: 'Tennis',
    slug: 'tennis',
    status: 'coming-soon',
    category: 'racquet',
    icon: 'Zap',
    badge: 'Coming Soon',
    description: 'Advantage sets, tie-break engine (7-point and 10-point match tiebreak), and ATP/WTA style live telemetry.',
    features: [
      'Game, Set & Match advantage scoring',
      'Tiebreak automation with server swap rotation',
      'Grand Slam & tournament draw generator',
    ],
  },
};

export const SPORTS_LIST: SportInfo[] = Object.values(SPORTS_REGISTRY);
