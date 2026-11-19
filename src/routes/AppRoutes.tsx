import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';
import { AdminLayout } from '../layouts/AdminLayout';

// Public Pages
import { HomePage } from '../pages/public/HomePage';
import { SportsPage } from '../pages/public/SportsPage';
import { SportDetailPage } from '../pages/public/SportDetailPage';
import { TournamentsPage } from '../pages/public/TournamentsPage';
import { TournamentDetailPage } from '../pages/public/TournamentDetailPage';
import { LiveScoresPage } from '../pages/public/LiveScoresPage';
import { MatchLivePage } from '../pages/public/MatchLivePage';
import { ResultsPage } from '../pages/public/ResultsPage';
import { AboutPage } from '../pages/public/AboutPage';
import { NotFoundPage } from '../pages/public/NotFoundPage';

// Admin Pages
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { AdminTournamentsPage } from '../pages/admin/AdminTournamentsPage';
import { AdminTournamentDetailPage } from '../pages/admin/AdminTournamentDetailPage';
import { AdminPlayersPage } from '../pages/admin/AdminPlayersPage';
import { AdminTeamsPage } from '../pages/admin/AdminTeamsPage';
import { AdminCourtsPage } from '../pages/admin/AdminCourtsPage';
import { AdminMatchesPage } from '../pages/admin/AdminMatchesPage';
import { AdminMatchDetailPage } from '../pages/admin/AdminMatchDetailPage';
import { AdminScoringPage } from '../pages/admin/AdminScoringPage';
import { LiveScoringConsolePage } from '../pages/admin/LiveScoringConsolePage';
import { AdminUsersPage } from '../pages/admin/AdminUsersPage';
import { AdminSettingsPage } from '../pages/admin/AdminSettingsPage';

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Public Website Experience */}
      <Route path="/" element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="sports" element={<SportsPage />} />
        <Route path="sports/:sportId" element={<SportDetailPage />} />
        <Route path="tournaments" element={<TournamentsPage />} />
        <Route path="tournaments/:id" element={<TournamentDetailPage />} />
        <Route path="live" element={<LiveScoresPage />} />
        <Route path="live/:matchId" element={<MatchLivePage />} />
        <Route path="results" element={<ResultsPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Admin Application Experience */}
      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminDashboardPage />} />
        <Route path="tournaments" element={<AdminTournamentsPage />} />
        <Route path="tournaments/:id" element={<AdminTournamentDetailPage />} />
        <Route path="players" element={<AdminPlayersPage />} />
        <Route path="teams" element={<AdminTeamsPage />} />
        <Route path="courts" element={<AdminCourtsPage />} />
        <Route path="matches" element={<AdminMatchesPage />} />
        <Route path="matches/:id" element={<AdminMatchDetailPage />} />
        <Route path="scoring" element={<AdminScoringPage />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="settings" element={<AdminSettingsPage />} />
      </Route>

      {/* Dedicated Full-Screen Umpire Scoring Console */}
      <Route path="/admin/scoring/:matchId" element={<LiveScoringConsolePage />} />
    </Routes>
  );
};
