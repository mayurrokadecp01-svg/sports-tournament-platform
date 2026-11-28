import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { PublicLayout } from '../layouts/PublicLayout';
import { AdminLayout } from '../layouts/AdminLayout';
import { RequireAuth, RequireRole, UnauthorizedPage } from '../components/auth/ProtectedRoute';
import {
  ADMIN_ROLES,
  PLATFORM_SETTINGS_ROLES,
  TOURNAMENT_MANAGER_ROLES,
  USER_ADMIN_ROLES,
} from '../lib/access';

const HomePage = React.lazy(() => import('../pages/public/HomePage').then((page) => ({ default: page.HomePage })));
const SportsPage = React.lazy(() => import('../pages/public/SportsPage').then((page) => ({ default: page.SportsPage })));
const SportDetailPage = React.lazy(() => import('../pages/public/SportDetailPage').then((page) => ({ default: page.SportDetailPage })));
const TournamentsPage = React.lazy(() => import('../pages/public/TournamentsPage').then((page) => ({ default: page.TournamentsPage })));
const TournamentDetailPage = React.lazy(() => import('../pages/public/TournamentDetailPage').then((page) => ({ default: page.TournamentDetailPage })));
const LiveScoresPage = React.lazy(() => import('../pages/public/LiveScoresPage').then((page) => ({ default: page.LiveScoresPage })));
const MatchLivePage = React.lazy(() => import('../pages/public/MatchLivePage').then((page) => ({ default: page.MatchLivePage })));
const ResultsPage = React.lazy(() => import('../pages/public/ResultsPage').then((page) => ({ default: page.ResultsPage })));
const AboutPage = React.lazy(() => import('../pages/public/AboutPage').then((page) => ({ default: page.AboutPage })));
const NotFoundPage = React.lazy(() => import('../pages/public/NotFoundPage').then((page) => ({ default: page.NotFoundPage })));
const LoginPage = React.lazy(() => import('../pages/auth/LoginPage').then((page) => ({ default: page.LoginPage })));
const RegisterPage = React.lazy(() => import('../pages/auth/RegisterPage').then((page) => ({ default: page.RegisterPage })));
const RequestAccessPage = React.lazy(() => import('../pages/auth/RequestAccessPage').then((page) => ({ default: page.RequestAccessPage })));
const AdminDashboardPage = React.lazy(() => import('../pages/admin/AdminDashboardPage').then((page) => ({ default: page.AdminDashboardPage })));
const AdminTournamentsPage = React.lazy(() => import('../pages/admin/AdminTournamentsPage').then((page) => ({ default: page.AdminTournamentsPage })));
const AdminTournamentDetailPage = React.lazy(() => import('../pages/admin/AdminTournamentDetailPage').then((page) => ({ default: page.AdminTournamentDetailPage })));
const AdminPlayersPage = React.lazy(() => import('../pages/admin/AdminPlayersPage').then((page) => ({ default: page.AdminPlayersPage })));
const AdminTeamsPage = React.lazy(() => import('../pages/admin/AdminTeamsPage').then((page) => ({ default: page.AdminTeamsPage })));
const AdminCourtsPage = React.lazy(() => import('../pages/admin/AdminCourtsPage').then((page) => ({ default: page.AdminCourtsPage })));
const AdminMatchesPage = React.lazy(() => import('../pages/admin/AdminMatchesPage').then((page) => ({ default: page.AdminMatchesPage })));
const AdminMatchDetailPage = React.lazy(() => import('../pages/admin/AdminMatchDetailPage').then((page) => ({ default: page.AdminMatchDetailPage })));
const AdminScoringPage = React.lazy(() => import('../pages/admin/AdminScoringPage').then((page) => ({ default: page.AdminScoringPage })));
const LiveScoringConsolePage = React.lazy(() => import('../pages/admin/LiveScoringConsolePage').then((page) => ({ default: page.LiveScoringConsolePage })));
const AdminUsersPage = React.lazy(() => import('../pages/admin/AdminUsersPage').then((page) => ({ default: page.AdminUsersPage })));
const AdminSettingsPage = React.lazy(() => import('../pages/admin/AdminSettingsPage').then((page) => ({ default: page.AdminSettingsPage })));

export const AppRoutes: React.FC = () => {
  return (
    <React.Suspense fallback={<div role="status" className="p-8 text-center text-sm text-slate-500">Loading page…</div>}>
    <Routes>
      {/* Public website experience — accessible without login (spectators) */}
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

        {/* Authentication */}
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="request-access" element={<RequireAuth><RequestAccessPage /></RequireAuth>} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Authenticated 403 screen */}
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      {/* Admin application experience — requires a session AND a verified role */}
      <Route element={<RequireAuth />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route element={<RequireRole roles={ADMIN_ROLES} />}>
            <Route index element={<AdminDashboardPage />} />
            <Route
              path="tournaments"
              element={
                <RequireRole roles={TOURNAMENT_MANAGER_ROLES}>
                  <AdminTournamentsPage />
                </RequireRole>
              }
            />
            <Route
              path="tournaments/:id"
              element={
                <RequireRole roles={TOURNAMENT_MANAGER_ROLES}>
                  <AdminTournamentDetailPage />
                </RequireRole>
              }
            />
            <Route
              path="players"
              element={
                <RequireRole roles={TOURNAMENT_MANAGER_ROLES}>
                  <AdminPlayersPage />
                </RequireRole>
              }
            />
            <Route
              path="teams"
              element={
                <RequireRole roles={TOURNAMENT_MANAGER_ROLES}>
                  <AdminTeamsPage />
                </RequireRole>
              }
            />
            <Route
              path="courts"
              element={
                <RequireRole roles={TOURNAMENT_MANAGER_ROLES}>
                  <AdminCourtsPage />
                </RequireRole>
              }
            />
            <Route path="matches" element={<AdminMatchesPage />} />
            <Route path="matches/:id" element={<AdminMatchDetailPage />} />
            <Route path="scoring" element={<AdminScoringPage />} />
            <Route
              path="users"
              element={
                <RequireRole roles={USER_ADMIN_ROLES}>
                  <AdminUsersPage />
                </RequireRole>
              }
            />
            <Route
              path="settings"
              element={
                <RequireRole roles={PLATFORM_SETTINGS_ROLES}>
                  <AdminSettingsPage />
                </RequireRole>
              }
            />
          </Route>
        </Route>

        {/* Dedicated full-screen umpire scoring console */}
        <Route
          path="/admin/scoring/:matchId"
          element={
            <RequireRole roles={ADMIN_ROLES}>
              <LiveScoringConsolePage />
            </RequireRole>
          }
        />
      </Route>

      {/* Any other path falls back to the public 404 */}
      <Route path="*" element={<PublicLayout />}>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
    </React.Suspense>
  );
};
