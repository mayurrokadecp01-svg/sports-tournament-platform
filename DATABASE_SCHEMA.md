# Database Architecture & PostgreSQL Schema Documentation
## Sports Tournament Management & Live Scoring Platform (SmashPoint)

---

## 1. Schema Overview

SmashPoint uses a fully normalized PostgreSQL 16 schema on Supabase.
PostgreSQL acts as the single source of truth for all tournament configurations, player records, court reservations, live scoring events, and commentary feeds.
Supabase Realtime listens to PostgreSQL WAL (Write-Ahead Logging) changes and broadcasts them to subscribed spectators and admin clients.

```
+---------------------------------------------------------------------------------------------------------+
|                                        POSTGRESQL RELATIONAL MODEL                                      |
+---------------------------------------------------------------------------------------------------------+

   [auth.users] (Supabase Auth)
         |
         | 1:1
         v
   [profiles] ---------------------------------------------+
         |                                                 |
         | 1:N (organizer / scorer)                        | 1:N (created_by)
         v                                                 v
   [tournaments] <----+                              [score_events] <----+
         |            |                                    |             |
         | 1:N        | 1:N                                | 1:N         | 1:N
         v            v                                    v             v
  [tournament_    [courts]                           [commentaries] [audit_logs]
   categories]        |                                    ^
         |            | 1:N                                |
         |            v                                    |
         +--------> [matches] -----------------------------+
                      |       |
                 1:N  |       | 1:N
                      v       v
         [match_participants] [match_games]

   [players] <----------+
         |              |
         | 1:N          | 1:N
         v              |
   [team_players]       |
         ^              |
         | N:1          |
      [teams] ----------+
```

---

## 2. Table Specifications

### 2.1 `profiles`
Stores extended user profile information linked to Supabase Auth.
- `id`: UUID (Primary Key, References `auth.users(id)` ON DELETE CASCADE)
- `email`: VARCHAR(255) NOT NULL UNIQUE
- `full_name`: VARCHAR(255) NOT NULL
- `avatar_url`: TEXT
- `role`: VARCHAR(50) NOT NULL DEFAULT 'spectator' CHECK (role IN ('super_admin', 'tournament_admin', 'scorer', 'spectator'))
- `phone`: VARCHAR(50)
- `organization`: VARCHAR(255)
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()

### 2.2 `tournaments`
Tournament entities across supported sports disciplines.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `name`: VARCHAR(255) NOT NULL
- `slug`: VARCHAR(255) NOT NULL UNIQUE
- `description`: TEXT
- `sport`: VARCHAR(50) NOT NULL DEFAULT 'badminton'
- `format`: VARCHAR(50) NOT NULL DEFAULT 'single_elimination'
- `status`: VARCHAR(50) NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'ongoing', 'completed', 'cancelled'))
- `banner_url`: TEXT
- `logo_url`: TEXT
- `start_date`: DATE NOT NULL
- `end_date`: DATE NOT NULL
- `venue`: VARCHAR(255) NOT NULL
- `city`: VARCHAR(100) NOT NULL
- `country`: VARCHAR(100) NOT NULL DEFAULT 'India'
- `organizer`: VARCHAR(255) NOT NULL
- `organizer_id`: UUID REFERENCES `profiles(id)` ON DELETE SET NULL
- `total_courts`: INTEGER NOT NULL DEFAULT 1
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()

### 2.3 `tournament_categories`
Sub-brackets within tournaments (e.g., Men's Singles, Mixed Doubles).
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `tournament_id`: UUID NOT NULL REFERENCES `tournaments(id)` ON DELETE CASCADE
- `name`: VARCHAR(100) NOT NULL
- `category`: VARCHAR(50) NOT NULL
- `max_participants`: INTEGER NOT NULL DEFAULT 32
- `entry_fee`: NUMERIC(10, 2) DEFAULT 0.00
- `prize_pool`: VARCHAR(100)
- `status`: VARCHAR(50) NOT NULL DEFAULT 'open'
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()

### 2.4 `players`
Player registry and athletic profile details.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `full_name`: VARCHAR(255) NOT NULL
- `avatar_url`: TEXT
- `gender`: VARCHAR(20) NOT NULL CHECK (gender IN ('male', 'female', 'other'))
- `date_of_birth`: DATE
- `email`: VARCHAR(255)
- `phone`: VARCHAR(50)
- `city`: VARCHAR(100) NOT NULL
- `country`: VARCHAR(100) DEFAULT 'India'
- `player_identifier`: VARCHAR(100) NOT NULL UNIQUE -- e.g., National ID or BWF #
- `ranking`: INTEGER
- `seed`: INTEGER
- `status`: VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'injured', 'suspended', 'inactive'))
- `club`: VARCHAR(255)
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()

### 2.5 `teams`
Doubles pairs or team rosters.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `name`: VARCHAR(255) NOT NULL
- `tournament_id`: UUID REFERENCES `tournaments(id)` ON DELETE CASCADE
- `category`: VARCHAR(50) NOT NULL
- `seed`: INTEGER
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()

### 2.6 `team_players`
Join table mapping players into doubles teams.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `team_id`: UUID NOT NULL REFERENCES `teams(id)` ON DELETE CASCADE
- `player_id`: UUID NOT NULL REFERENCES `players(id)` ON DELETE CASCADE
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- UNIQUE (team_id, player_id)

### 2.7 `courts`
Physical court allocations within a tournament venue.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `tournament_id`: UUID NOT NULL REFERENCES `tournaments(id)` ON DELETE CASCADE
- `name`: VARCHAR(100) NOT NULL -- e.g. "Court 1", "Centre Court"
- `court_number`: INTEGER NOT NULL
- `is_available`: BOOLEAN NOT NULL DEFAULT TRUE
- `current_match_id`: UUID
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- UNIQUE (tournament_id, court_number)

### 2.8 `matches`
Match fixture records and live state summaries.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `tournament_id`: UUID NOT NULL REFERENCES `tournaments(id)` ON DELETE CASCADE
- `category`: VARCHAR(50) NOT NULL
- `match_type`: VARCHAR(20) NOT NULL DEFAULT 'singles' CHECK (match_type IN ('singles', 'doubles'))
- `round_name`: VARCHAR(100) NOT NULL -- e.g. "Quarterfinal", "Final"
- `match_number`: INTEGER NOT NULL
- `court_id`: UUID REFERENCES `courts(id)` ON DELETE SET NULL
- `scheduled_time`: TIMESTAMPTZ NOT NULL
- `start_time`: TIMESTAMPTZ
- `end_time`: TIMESTAMPTZ
- `status`: VARCHAR(50) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'ready', 'live', 'paused', 'completed', 'cancelled'))
- `scorer_id`: UUID REFERENCES `profiles(id)` ON DELETE SET NULL
- `current_game`: INTEGER NOT NULL DEFAULT 1
- `winner_side`: VARCHAR(5) CHECK (winner_side IN ('A', 'B'))
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()

### 2.9 `match_participants`
Participants mapped to Side A and Side B of a match.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `match_id`: UUID NOT NULL REFERENCES `matches(id)` ON DELETE CASCADE
- `side`: VARCHAR(5) NOT NULL CHECK (side IN ('A', 'B'))
- `player_1_id`: UUID NOT NULL REFERENCES `players(id)` ON DELETE RESTRICT
- `player_2_id`: UUID REFERENCES `players(id)` ON DELETE RESTRICT -- For doubles
- `team_id`: UUID REFERENCES `teams(id)` ON DELETE SET NULL
- `seed`: INTEGER
- UNIQUE (match_id, side)

### 2.10 `match_games`
Game-by-game results for a match (Games 1, 2, 3).
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `match_id`: UUID NOT NULL REFERENCES `matches(id)` ON DELETE CASCADE
- `game_number`: INTEGER NOT NULL CHECK (game_number IN (1, 2, 3))
- `side_a_score`: INTEGER NOT NULL DEFAULT 0
- `side_b_score`: INTEGER NOT NULL DEFAULT 0
- `winner_side`: VARCHAR(5) CHECK (winner_side IN ('A', 'B'))
- `is_completed`: BOOLEAN NOT NULL DEFAULT FALSE
- `duration_seconds`: INTEGER DEFAULT 0
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- UNIQUE (match_id, game_number)

### 2.11 `score_events`
Immutable point-by-point scoring event log for auditability and undo.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `match_id`: UUID NOT NULL REFERENCES `matches(id)` ON DELETE CASCADE
- `event_number`: INTEGER NOT NULL
- `game_number`: INTEGER NOT NULL CHECK (game_number IN (1, 2, 3))
- `type`: VARCHAR(50) NOT NULL
- `awarded_to`: VARCHAR(5) CHECK (awarded_to IN ('A', 'B'))
- `side_a_score`: INTEGER NOT NULL
- `side_b_score`: INTEGER NOT NULL
- `server_side`: VARCHAR(5) NOT NULL CHECK (server_side IN ('A', 'B'))
- `description`: TEXT NOT NULL
- `is_undoable`: BOOLEAN NOT NULL DEFAULT TRUE
- `undone_at`: TIMESTAMPTZ
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `created_by`: UUID REFERENCES `profiles(id)` ON DELETE SET NULL
- INDEX (match_id, event_number)

### 2.12 `commentaries`
Chronological commentary feed (automated milestones + umpire commentary).
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `match_id`: UUID NOT NULL REFERENCES `matches(id)` ON DELETE CASCADE
- `game_number`: INTEGER NOT NULL
- `score_snapshot`: VARCHAR(50) NOT NULL -- e.g. "Game 3: 19 - 18"
- `text`: TEXT NOT NULL
- `type`: VARCHAR(50) NOT NULL DEFAULT 'auto' CHECK (type IN ('auto', 'manual', 'highlight', 'milestone'))
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- INDEX (match_id, created_at DESC)

---

## 3. Row Level Security (RLS) Policies

All tables have RLS enabled (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`).

1. **Public Spectators (Unauthenticated)**:
   - `SELECT` permitted on `tournaments`, `tournament_categories`, `players`, `teams`, `courts`, `matches`, `match_participants`, `match_games`, `score_events` (where `undone_at IS NULL`), and `commentaries`.
   - `INSERT`, `UPDATE`, `DELETE`: **DENIED** for all tables.

2. **Scorers (Authenticated)**:
   - Permitted `UPDATE` on `matches` and `match_games` only where `auth.uid() = scorer_id` OR user role is `tournament_admin`/`super_admin`.
   - Permitted `INSERT` on `score_events` and `commentaries` for assigned matches.
   - Permitted `UPDATE` (soft-undo `undone_at`) on `score_events` for assigned matches.

3. **Tournament Admins (Authenticated)**:
   - Full CRUD on tournaments where `auth.uid() = organizer_id`, as well as associated courts, matches, and players.

4. **Super Admins (Authenticated)**:
   - Full bypass across all tables via `auth.jwt() ->> 'role' = 'super_admin'`.
