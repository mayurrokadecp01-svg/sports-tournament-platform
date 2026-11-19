# System Architecture & Technical Specifications
## Sports Tournament Management & Live Scoring Platform (SmashPoint)

---

## 1. High-Level Architecture Overview

SmashPoint is architected as a high-performance, real-time sports technology platform designed for tournament organizers, official match scorers/umpires, and public spectators.

```
+-----------------------------------------------------------------------------------+
|                                 CLIENT APPLICATION                                |
|                                                                                   |
|  +---------------------------+             +-----------------------------------+  |
|  |     Public Spectator      |             |         Admin & Scorer            |  |
|  |   Website & Live Board    |             |       Operations Console          |  |
|  +---------------------------+             +-----------------------------------+  |
|               |                                              |                    |
|  +-----------------------------------------------------------------------------+  |
|  |                         Design System & UI Components                       |  |
|  |     Tailwind CSS v4 + Shadcn Design Tokens + Lucide Icons + Responsive      |  |
|  +-----------------------------------------------------------------------------+  |
|               |                                              |                    |
|  +---------------------------+             +-----------------------------------+  |
|  |   Spectator Live Sync     |             |      Badminton Scoring Engine     |  |
|  |  Reconnection & Snapshots |             |   BWF 21-pt Rules, Deuce, Undo    |  |
|  +---------------------------+             +-----------------------------------+  |
+-----------------------------------------------------------------------------------+
                                       |
                   REST API / Realtime WebSockets
                                       |
+-----------------------------------------------------------------------------------+
|                                 BACKEND PLATFORM                                  |
|                                                                                   |
|  +---------------------------+             +-----------------------------------+  |
|  |      Supabase Auth        |             |         Supabase Realtime         |  |
|  |   Role-Based Authorization|             |    Score & Commentary Broadcast   |  |
|  +---------------------------+             +-----------------------------------+  |
|                                      |                                            |
|  +-----------------------------------------------------------------------------+  |
|  |                        PostgreSQL Relational Storage                        |  |
|  |     Normalized Schema, RLS Security Policies, Immutable Audit Trail         |  |
|  +-----------------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------------+
```

---

## 2. Technology Stack & Decision Rationale

| Layer | Selected Tech | Rationale |
|---|---|---|
| **Framework** | React 19 + TypeScript | Strict static type safety for domain models, rapid rendering, and modern component lifecycle. |
| **Build Tool** | Vite 8 + @tailwindcss/vite | Sub-second HMR, optimized production tree-shaking, native ES modules. |
| **Styling** | Tailwind CSS v4 + Custom Tokens | Modern CSS token system, sports-tech aesthetic, responsive layouts, light/dark readiness. |
| **Icons** | Lucide React | Uniform icon geometry, consistent visual language. |
| **Routing** | React Router DOM v7 | Nested layouts (`PublicLayout`, `AdminLayout`), client-side routing, route guard support. |
| **Scoring Logic**| Isolated Pure TypeScript Engine | Independent unit-testable BWF rules engine decoupled from UI components. |
| **Testing** | Vitest | High-speed unit test runner verifying scoring rules, undo mechanics, and edge cases. |
| **Backend & DB** | Supabase (PostgreSQL 16) | Relational integrity, foreign keys, Row Level Security (RLS), and native Realtime pub/sub. |
| **Deployment** | Vercel + Supabase | Global edge CDN for static assets, serverless database scaling. |

---

## 3. Visual Design System & Tokens

A cohesive sports-tech visual language designed to look like a high-end sports management SaaS:

- **Primary**: Deep Navy / Midnight Blue (`#0a1128` / `#0f172a`) — used for headers, contrast backgrounds, and primary buttons.
- **Secondary**: Electric Blue (`#2563eb` / `#0284c7`) — interactive highlights, active route badges, focus rings.
- **Accent**: Vibrant Lime (`#84cc16`) & Sports Green (`#10b981`) — live indicators, server court dots, winner scores.
- **Background**: Soft Off-white / Slate Grey (`#f8fafc`) — clean readability with minimal eye strain.
- **Surface**: Pure White (`#ffffff`) with subtle border shadows (`border-slate-200/80`).
- **Status Colors**: Success (`#16a34a`), Warning (`#d97706`), Destructive (`#dc2626`).

---

## 4. Feature-Based Directory Structure

```
sports-tournament-platform/
├── src/
│   ├── components/
│   │   ├── ui/               # Reusable primitive UI widgets (Button, Card, Badge, Input, etc.)
│   │   └── shared/           # Cross-cutting layout components (Header, Footer, Sidebar, Topbar)
│   ├── config/               # Navigation items, sports registry, constants
│   ├── features/
│   │   └── scoring/          # Badminton pure scoring engine and Vitest test suite
│   ├── hooks/                # Custom React hooks (realtime subscriptions, auth, etc.)
│   ├── layouts/              # PublicLayout, AdminLayout
│   ├── pages/
│   │   ├── public/           # Home, Sports, Tournaments, LiveScores, Results, About, NotFound
│   │   └── admin/            # Dashboard, Tournaments, Players, Teams, Courts, Matches, Scoring
│   ├── routes/               # Centralized router configuration (AppRoutes.tsx)
│   ├── services/             # Supabase client, tournament & match services
│   ├── types/                # Domain types (tournament, player, match, scoring, user, sports)
│   ├── utils/                # Utility helpers (cn, formatters, dates)
│   ├── App.tsx               # Root application router wrapper
│   ├── index.css             # Tailwind v4 import & design tokens
│   └── main.tsx              # Application entry point
├── ARCHITECTURE.md           # This document
├── DATABASE_SCHEMA.md        # Database design, tables, foreign keys, RLS policies
└── PROJECT_STATUS.md         # Phase tracking and task checklist
```

---

## 5. Badminton Scoring Engine Architecture

The badminton scoring engine (`src/features/scoring/badmintonEngine.ts`) is designed as a pure, deterministic state machine adhering strictly to Badminton World Federation (BWF) regulations:

1. **Best-of-3 Format**: First side to win 2 games wins the match.
2. **21-Point Games**: Standard games are won by reaching 21 points with a minimum 2-point lead.
3. **Deuce Extension**: When the score is tied at 20-20 or above, play continues until one side achieves a 2-point margin.
4. **30-Point Sudden Death Cap**: At 29-29, the side scoring the 30th point wins the game (30-29).
5. **Deciding Game End Change**: When a 3rd deciding game is played, ends are changed when either side reaches 11 points.
6. **Server Parity & Court Position**:
   - Server's score is EVEN: Service is executed from the Right service court.
   - Server's score is ODD: Service is executed from the Left service court.
7. **Complete Event Audit Trail**: Every point awarded is stored as an immutable `ScoreEvent`.
8. **Deterministic Undo**: The undo operation re-evaluates the event stream to ensure mathematical integrity across score changes, game completions, and server handoffs.

---

## 6. Security & Role-Based Access Control (RBAC)

Four user roles are enforced at both frontend route levels and database RLS levels:

| Role | Permissions |
|---|---|
| **Super Admin** | Full platform management, user role assignment, all tournaments and matches. |
| **Tournament Admin** | Manage assigned tournaments, courts, players, teams, match schedules, and scorer assignments. |
| **Scorer / Umpire** | Update match scores, change ends, undo actions, publish match commentary, complete matches. |
| **Spectator** | Public read-only access. No authentication required. Live scoreboard synchronization. |
