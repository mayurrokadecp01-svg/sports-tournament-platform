# Database Architecture & PostgreSQL Schema Documentation
## Sports Tournament Management & Live Scoring Platform (NV Sport / SmashPoint)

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
         | 1:1 (Trigger: handle_new_user)
         v
   [profiles] ---------------------------------------------+
         |                                                 |
         | 1:N (organizer / scorer)                        | 1:N (performed_by / registered_by)
         v                                                 v
   [tournaments] <----+                              [score_events] <----+
         |            |                                    |             |
         | 1:N        | 1:N                                | 1:N         | 1:N (undone_event_id)
         v            v                                    v             v
  [tournament_    [courts]                           [commentaries] [audit_logs]
   categories]        |                                    ^
     |       |        | 1:N                                |
     | 1:N   |        v                                    |
     |       +---> [matches] ------------------------------+
     v                |       |
  [tournament_   1:N  |       | 1:N
  registrations]      v       v
         |       [match_participants] [match_games]
         |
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

## 2. Table Specifications & Integrity Constraints

### 2.1 `profiles`
Stores extended user profile information linked to Supabase Auth (`auth.users`).
- `id`: UUID (Primary Key, References `auth.users(id)` ON DELETE CASCADE)
- `email`: VARCHAR(255) UNIQUE (Nullable to support phone-only auth)
- `full_name`: VARCHAR(255) NOT NULL
- `avatar_url`: TEXT
- `role`: VARCHAR(50) NOT NULL DEFAULT 'spectator' CHECK (role IN ('super_admin', 'tournament_admin', 'scorer', 'spectator'))
- `phone`: VARCHAR(50)
- `organization`: VARCHAR(255)
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- **Trigger `trg_protect_profiles_role`**: Prohibits user self-elevation. Only a verified `super_admin` can update the `role` column.

### 2.2 `tournaments`
Master tournament entities across supported sports disciplines (Badminton active).
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `name`: VARCHAR(255) NOT NULL
- `slug`: VARCHAR(255) NOT NULL UNIQUE
- `description`: TEXT
- `sport`: VARCHAR(50) NOT NULL DEFAULT 'badminton'
- `format`: VARCHAR(50) NOT NULL DEFAULT 'single_elimination' CHECK (format IN ('single_elimination', 'double_elimination', 'round_robin', 'group_stage_knockout'))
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
- `contact_email`: VARCHAR(255)
- `contact_phone`: VARCHAR(50)
- `total_courts`: INTEGER NOT NULL DEFAULT 1 CHECK (total_courts > 0)
- `total_players`: INTEGER NOT NULL DEFAULT 0 CHECK (total_players >= 0)
- `total_matches`: INTEGER NOT NULL DEFAULT 0 CHECK (total_matches >= 0)
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `CONSTRAINT chk_tournament_dates CHECK (end_date >= start_date)`
- **Trigger `audit_tournaments`**: Automatically captures administrative changes into `audit_logs`.

### 2.3 `tournament_categories`
Sub-brackets within tournaments (e.g., Men's Singles, Mixed Doubles).
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `tournament_id`: UUID NOT NULL REFERENCES `tournaments(id)` ON DELETE CASCADE
- `name`: VARCHAR(100) NOT NULL
- `category`: VARCHAR(50) NOT NULL CHECK (category IN ('mens_singles', 'womens_singles', 'mens_doubles', 'womens_doubles', 'mixed_doubles', 'boys_singles_u19', 'girls_singles_u19', 'open'))
- `max_participants`: INTEGER NOT NULL DEFAULT 32 CHECK (max_participants > 0)
- `entry_fee`: NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (entry_fee >= 0)
- `prize_pool`: VARCHAR(100)
- `status`: VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'in_progress', 'completed'))
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `CONSTRAINT uq_tournament_category_id UNIQUE (tournament_id, id)`

### 2.4 `players`
Player registry and athletic profile details.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `full_name`: VARCHAR(255) NOT NULL
- `avatar_url`: TEXT
- `gender`: VARCHAR(20) NOT NULL CHECK (gender IN ('male', 'female', 'other'))
- `date_of_birth`: DATE *(Private PII)*
- `email`: VARCHAR(255) *(Private PII)*
- `phone`: VARCHAR(50) *(Private PII)*
- `city`: VARCHAR(100) NOT NULL
- `country`: VARCHAR(100) NOT NULL DEFAULT 'India'
- `player_identifier`: VARCHAR(100) NOT NULL UNIQUE -- e.g., National ID or BWF #
- `ranking`: INTEGER CHECK (ranking > 0)
- `seed`: INTEGER CHECK (seed > 0)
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
- `seed`: INTEGER CHECK (seed > 0)
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `CONSTRAINT uq_tournament_team_id UNIQUE (tournament_id, id)`

### 2.6 `team_players`
Join table mapping players into doubles teams.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `team_id`: UUID NOT NULL REFERENCES `teams(id)` ON DELETE CASCADE
- `player_id`: UUID NOT NULL REFERENCES `players(id)` ON DELETE CASCADE
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `CONSTRAINT uq_team_player UNIQUE (team_id, player_id)`

### 2.7 `tournament_registrations`
Official participant registration entries into specific tournament categories.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `tournament_id`: UUID NOT NULL
- `category_id`: UUID NOT NULL
- `player_id`: UUID REFERENCES `players(id)` ON DELETE CASCADE -- for singles
- `team_id`: UUID REFERENCES `teams(id)` ON DELETE CASCADE -- for doubles
- `registration_type`: VARCHAR(20) NOT NULL CHECK (registration_type IN ('singles', 'doubles'))
- `status`: VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn', 'waitlist'))
- `seed`: INTEGER CHECK (seed > 0)
- `entry_fee_paid`: BOOLEAN NOT NULL DEFAULT FALSE
- `payment_reference`: VARCHAR(100)
- `registered_by`: UUID REFERENCES `profiles(id)` ON DELETE SET NULL
- `notes`: TEXT
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `CONSTRAINT fk_registration_tournament_category FOREIGN KEY (tournament_id, category_id) REFERENCES public.tournament_categories(tournament_id, id) ON DELETE CASCADE`
- `CONSTRAINT chk_registration_participant CHECK ((registration_type = 'singles' AND player_id IS NOT NULL AND team_id IS NULL) OR (registration_type = 'doubles' AND team_id IS NOT NULL AND player_id IS NULL))`
- **Partial Unique Indexes**:
  - `uq_active_player_category_registration`: `(category_id, player_id) WHERE player_id IS NOT NULL AND status NOT IN ('rejected', 'withdrawn')`
  - `uq_active_team_category_registration`: `(category_id, team_id) WHERE team_id IS NOT NULL AND status NOT IN ('rejected', 'withdrawn')`
  *(Allows re-registration after a prior attempt was withdrawn or rejected while preventing concurrent duplicate active entries).*

### 2.8 `courts`
Physical court allocations within a tournament venue.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `tournament_id`: UUID NOT NULL REFERENCES `tournaments(id)` ON DELETE CASCADE
- `name`: VARCHAR(100) NOT NULL -- e.g. "Court 1", "Centre Court"
- `court_number`: INTEGER NOT NULL CHECK (court_number > 0)
- `is_available`: BOOLEAN NOT NULL DEFAULT TRUE
- `current_match_id`: UUID
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `CONSTRAINT uq_tournament_court_number UNIQUE (tournament_id, court_number)`
- `CONSTRAINT uq_tournament_court_id UNIQUE (tournament_id, id)`
- `CONSTRAINT fk_courts_current_match FOREIGN KEY (current_match_id) REFERENCES public.matches(id) ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED`
- `INDEX uq_single_court_per_current_match (current_match_id) WHERE current_match_id IS NOT NULL`

### 2.9 `matches`
Match fixture records and live state summaries. **This table is authoritative for match status and court allocation.**
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `tournament_id`: UUID NOT NULL
- `category_id`: UUID
- `category`: VARCHAR(50) NOT NULL
- `match_type`: VARCHAR(20) NOT NULL DEFAULT 'singles' CHECK (match_type IN ('singles', 'doubles'))
- `round_name`: VARCHAR(100) NOT NULL -- e.g. "Quarterfinal", "Final"
- `match_number`: INTEGER NOT NULL CHECK (match_number > 0)
- `court_id`: UUID
- `scheduled_time`: TIMESTAMPTZ NOT NULL
- `start_time`: TIMESTAMPTZ
- `end_time`: TIMESTAMPTZ
- `status`: VARCHAR(50) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'ready', 'live', 'paused', 'completed', 'cancelled'))
- `scorer_id`: UUID REFERENCES `profiles(id)` ON DELETE SET NULL
- `scorer_name`: VARCHAR(255)
- `current_game`: INTEGER NOT NULL DEFAULT 1 CHECK (current_game BETWEEN 1 AND 3)
- `winner_side`: VARCHAR(5) CHECK (winner_side IN ('A', 'B'))
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `CONSTRAINT fk_matches_tournament_category FOREIGN KEY (tournament_id, category_id) REFERENCES public.tournament_categories(tournament_id, id) ON DELETE SET NULL`
- `CONSTRAINT fk_matches_tournament_court FOREIGN KEY (tournament_id, court_id) REFERENCES public.courts(tournament_id, id) ON DELETE SET NULL`
- `CONSTRAINT chk_match_times CHECK (end_time IS NULL OR start_time IS NULL OR end_time >= start_time)`
- `INDEX uq_single_active_match_per_court (court_id) WHERE status = 'live'`
- **Trigger `trg_sync_court_match_status`**: Automatically synchronizes `courts.current_match_id` whenever a match transitions in or out of `live` status.

### 2.10 `match_participants`
Participants mapped to Side A and Side B of a match.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `match_id`: UUID NOT NULL REFERENCES `matches(id)` ON DELETE CASCADE
- `side`: VARCHAR(5) NOT NULL CHECK (side IN ('A', 'B'))
- `name`: VARCHAR(255) NOT NULL
- `is_team`: BOOLEAN NOT NULL DEFAULT FALSE
- `player_1_id`: UUID NOT NULL REFERENCES `players(id)` ON DELETE RESTRICT
- `player_2_id`: UUID REFERENCES `players(id)` ON DELETE RESTRICT -- For doubles
- `team_id`: UUID REFERENCES `teams(id)` ON DELETE SET NULL
- `seed`: INTEGER CHECK (seed > 0)
- `country`: VARCHAR(100)
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `CONSTRAINT uq_match_side UNIQUE (match_id, side)`
- `CONSTRAINT chk_participant_structure CHECK ((is_team = FALSE AND player_2_id IS NULL AND team_id IS NULL) OR (is_team = TRUE AND player_2_id IS NOT NULL AND team_id IS NOT NULL AND player_1_id <> player_2_id))`
- **Trigger `trg_validate_match_participant_team`**: Enforces that for doubles teams, both `player_1_id` and `player_2_id` belong to the referenced `team_id` in `team_players`.

### 2.11 `match_games`
Game-by-game results for a match (Games 1, 2, 3).
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `match_id`: UUID NOT NULL REFERENCES `matches(id)` ON DELETE CASCADE
- `game_number`: INTEGER NOT NULL CHECK (game_number BETWEEN 1 AND 3)
- `side_a_score`: INTEGER NOT NULL DEFAULT 0 CHECK (side_a_score >= 0 AND side_a_score <= 30)
- `side_b_score`: INTEGER NOT NULL DEFAULT 0 CHECK (side_b_score >= 0 AND side_b_score <= 30)
- `winner_side`: VARCHAR(5) CHECK (winner_side IN ('A', 'B'))
- `is_completed`: BOOLEAN NOT NULL DEFAULT FALSE
- `duration_seconds`: INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0)
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `updated_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `CONSTRAINT uq_match_game_number UNIQUE (match_id, game_number)`

### 2.12 `score_events`
Append-only scoring event log for auditability, idempotency, and undo.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `match_id`: UUID NOT NULL REFERENCES `matches(id)` ON DELETE CASCADE
- `event_number`: INTEGER NOT NULL CHECK (event_number > 0)
- `game_number`: INTEGER NOT NULL CHECK (game_number BETWEEN 1 AND 3)
- `type`: VARCHAR(50) NOT NULL CHECK (type IN ('point_awarded', 'point_undone', 'game_completed', 'match_completed', 'match_paused', 'match_resumed', 'court_side_swapped', 'service_fault', 'warning_card', 'timeout'))
- `awarded_to`: VARCHAR(5) CHECK (awarded_to IN ('A', 'B'))
- `side_a_score`: INTEGER NOT NULL CHECK (side_a_score >= 0 AND side_a_score <= 30)
- `side_b_score`: INTEGER NOT NULL CHECK (side_b_score >= 0 AND side_b_score <= 30)
- `server_side`: VARCHAR(5) NOT NULL CHECK (server_side IN ('A', 'B'))
- `server_court`: VARCHAR(10) NOT NULL DEFAULT 'right' CHECK (server_court IN ('right', 'left'))
- `description`: TEXT NOT NULL
- `is_undoable`: BOOLEAN NOT NULL DEFAULT TRUE
- `undone_event_id`: UUID REFERENCES `public.score_events(id)` ON DELETE RESTRICT
- `idempotency_key`: VARCHAR(100) -- Unique per match to prevent duplicate submissions
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `created_by`: UUID REFERENCES `profiles(id)` ON DELETE SET NULL
- `CONSTRAINT uq_match_event_number UNIQUE (match_id, event_number)`
- `CONSTRAINT chk_undo_event_reference CHECK ((type = 'point_undone' AND undone_event_id IS NOT NULL) OR (type <> 'point_undone'))`
- `INDEX uq_single_undo_per_point (undone_event_id) WHERE undone_event_id IS NOT NULL`
- `INDEX uq_match_idempotency_key (match_id, idempotency_key) WHERE idempotency_key IS NOT NULL`
- **Trigger `trg_protect_score_events_immutability`**: Prohibits UPDATE and DELETE operations. Undoing a point must append a new `point_undone` event.

### 2.13 `commentaries`
Chronological commentary feed (automated milestones + umpire commentary).
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `match_id`: UUID NOT NULL REFERENCES `matches(id)` ON DELETE CASCADE
- `game_number`: INTEGER NOT NULL CHECK (game_number BETWEEN 1 AND 3)
- `score_snapshot`: VARCHAR(50) NOT NULL -- e.g. "Game 3: 19 - 18"
- `text`: TEXT NOT NULL
- `type`: VARCHAR(50) NOT NULL DEFAULT 'auto' CHECK (type IN ('auto', 'manual', 'highlight', 'milestone'))
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- `created_by`: UUID REFERENCES `profiles(id)` ON DELETE SET NULL

### 2.14 `audit_logs`
System-wide administrative and security audit trail.
- `id`: UUID (Primary Key, DEFAULT gen_random_uuid())
- `table_name`: VARCHAR(100) NOT NULL
- `record_id`: UUID NOT NULL
- `action`: VARCHAR(20) NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE'))
- `old_data`: JSONB
- `new_data`: JSONB
- `performed_by`: UUID REFERENCES `profiles(id)` ON DELETE SET NULL
- `ip_address`: INET
- `user_agent`: TEXT
- `created_at`: TIMESTAMPTZ NOT NULL DEFAULT NOW()
- **Trigger `trg_protect_audit_logs_immutability`**: Absolute immutability. Rejects UPDATE and DELETE operations.

---

## 3. Profile & Player Privacy: Public Views

To protect player and organizer personal identifiable information (PII), public spectators never query `profiles` or `players` directly:

### 3.1 `public_profiles` View
Exposes safe profile information for match displays and umpire attribution:
- `id`, `full_name`, `avatar_url`, `role`, `organization`, `created_at`
*(Conceals `email` and `phone`).*

### 3.2 `public_players` View
Exposes athlete sporting records:
- `id`, `full_name`, `avatar_url`, `gender`, `city`, `country`, `player_identifier`, `ranking`, `seed`, `status`, `club`, `created_at`
*(Conceals `email`, `phone`, and `date_of_birth`).*

---

## 4. Row Level Security (RLS) Implementation Plan (Milestone 3.3)

All 14 base application tables have Row Level Security enabled in the migration:
`ALTER TABLE public.<table_name> ENABLE ROW LEVEL SECURITY;`

> **Note on Access Control State**: Without explicit RLS policies, tables with RLS enabled deny all API access by default. Granular policies will be implemented and deployed in Milestone 3.3.

### Planned Access Matrix for Milestone 3.3

| Resource | Spectator (Anon/Auth) | Scorer (Umpire) | Tournament Admin | Super Admin |
|---|---|---|---|---|
| `public_profiles` (View) | Read all | Read all | Read all | Read all |
| `profiles` (Base table) | Denied | Read/Update own profile | Read/Update own profile | Full CRUD |
| `public_players` (View) | Read all | Read all | Read all | Read all |
| `players` (Base table) | Denied | Read all | Full CRUD | Full CRUD |
| `tournaments` | Read all | Read assigned | Full CRUD on own | Full CRUD |
| `tournament_categories` | Read all | Read assigned | Full CRUD on own | Full CRUD |
| `tournament_registrations`| Read approved | Read assigned | Full CRUD on own | Full CRUD |
| `teams` & `team_players` | Read all | Read all | Full CRUD | Full CRUD |
| `courts` | Read all | Read assigned | Full CRUD on own | Full CRUD |
| `matches` | Read all | Update scores if assigned | Full CRUD on own | Full CRUD |
| `match_participants` | Read all | Read assigned | Full CRUD on own | Full CRUD |
| `match_games` | Read all | Update scores if assigned | Full CRUD on own | Full CRUD |
| `score_events` | Read active | Append & record `point_undone` | Read all | Full CRUD |
| `commentaries` | Read all | Insert if assigned | Read & Moderate | Full CRUD |
| `audit_logs` | Denied | Denied | Read own tournament logs | Full Read |

---

## 5. Transactional Requirements for Milestone 3.5 RPCs

1. **Scoring Action RPC (`record_score_event`)**:
   - Must execute within a single transaction.
   - Must lock the match record with `SELECT ... FROM public.matches WHERE id = p_match_id FOR UPDATE;` to ensure serial, race-condition-free event numbering.
   - Must atomically calculate new game scores, server side, server court, and determine game/match completion via the engine logic.
   - Must reject concurrent requests matching an existing `idempotency_key`.

2. **Undo Action RPC (`undo_score_event`)**:
   - Must lock the match record `FOR UPDATE`.
   - Must find the most recent active event in the current game.
   - Must append a new event with `type = 'point_undone'` referencing `undone_event_id`.
   - Must recalculate and write back previous scores and serve positions atomically.

3. **Category Registration Approval RPC (`approve_registration`)**:
   - Must lock the category row with `SELECT max_participants FROM public.tournament_categories WHERE id = p_category_id FOR UPDATE;`.
   - Must verify that currently approved count is strictly less than `max_participants` before updating registration status to `'approved'`.
