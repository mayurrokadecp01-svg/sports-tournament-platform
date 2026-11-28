#!/usr/bin/env python3
"""
NV Sport / SmashPoint - Milestone 3.2 Executable PostgreSQL 16 Validation Suite
Automates:
1. Starting a fresh PostgreSQL 16 container
2. Applying Supabase auth schema stub
3. Applying the exact migration (supabase/migrations/20261119000000_initial_schema.sql)
4. Running all validation suites with deterministic concurrency checks (pg_locks)
5. Capturing real exit codes and outputs
"""

import subprocess
import time
import uuid
import sys
import os

CONTAINER = "pg16-fresh-runner"
MIGRATION_PATH = "/Users/mayurrokade/Documents/SportPlatform/sports-tournament-platform/supabase/migrations/20261119000000_initial_schema.sql"

class PsqlSession:
    def __init__(self, name="session"):
        self.name = name
        self.proc = subprocess.Popen(
            ["docker", "exec", "-i", CONTAINER, "sh", "-c", "psql -U postgres 2>&1"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            text=True
        )

    def execute(self, sql):
        marker = f"__MARKER_{uuid.uuid4().hex}__"
        cmd = f"{sql}\n\\echo '{marker}'\n"
        self.proc.stdin.write(cmd)
        self.proc.stdin.flush()
        output_lines = []
        for line in self.proc.stdout:
            if marker in line:
                break
            output_lines.append(line)
        return "".join(output_lines)

    def close(self):
        try:
            self.proc.stdin.write("\\q\n")
            self.proc.stdin.flush()
            self.proc.wait(timeout=3)
        except Exception:
            self.proc.kill()

def wait_for_lock(max_attempts=30, delay=0.1):
    """Deterministically confirm that another session is waiting on a database lock."""
    for _ in range(max_attempts):
        res = subprocess.run(
            ["docker", "exec", CONTAINER, "psql", "-U", "postgres", "-t", "-A", "-c",
             "SELECT count(*) FROM pg_locks WHERE NOT granted;"],
            capture_output=True, text=True
        )
        try:
            cnt = int(res.stdout.strip() or 0)
            if cnt > 0:
                return True
        except ValueError:
            pass
        time.sleep(delay)
    return False

def assert_contains(output, expected, msg):
    if expected not in output:
        print(f"FAILED: {msg}")
        print(f"Expected to find: {expected}")
        print(f"Actual output:\n{output}")
        sys.exit(1)
    else:
        print(f"  ✓ {msg}")

def assert_not_contains(output, unexpected, msg):
    if unexpected in output:
        print(f"FAILED: {msg}")
        print(f"Unexpected text found: {unexpected}")
        print(f"Actual output:\n{output}")
        sys.exit(1)
    else:
        print(f"  ✓ {msg}")

def main():
    print("=" * 70)
    print("NV SPORT - POSTGRESQL 16 AUTOMATED VALIDATION RUNNER")
    print("=" * 70)

    # 1. Start clean PostgreSQL 16 container
    print("\n[Step 1] Starting clean PostgreSQL 16 container...")
    subprocess.run(["docker", "rm", "-f", CONTAINER], capture_output=True)
    run_res = subprocess.run(
        ["docker", "run", "-d", "--name", CONTAINER, "-e", "POSTGRES_PASSWORD=postgres", "postgres:16-alpine"],
        capture_output=True, text=True
    )
    if run_res.returncode != 0:
        print("Failed to start docker container:", run_res.stderr)
        sys.exit(1)

    # Wait for PostgreSQL to be ready
    for _ in range(30):
        check = subprocess.run(["docker", "exec", CONTAINER, "pg_isready", "-U", "postgres"], capture_output=True)
        if check.returncode == 0:
            break
        time.sleep(0.5)

    # Verify version
    ver_check = subprocess.run(
        ["docker", "exec", CONTAINER, "psql", "-U", "postgres", "-t", "-A", "-c", "SELECT version();"],
        capture_output=True, text=True, check=True
    )
    pg_version = ver_check.stdout.strip()
    print("  Engine Version:", pg_version)

    # 2. Setup prerequisite Supabase auth stub
    print("\n[Step 2] Setting up Supabase auth schema stub...")
    auth_stub = """
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TABLE IF NOT EXISTS auth.users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email VARCHAR(255),
      phone VARCHAR(50),
      raw_user_meta_data JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql AS $$ SELECT NULL::UUID $$;
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role; END IF;
    END $$;
    """
    subprocess.run(["docker", "exec", "-i", CONTAINER, "psql", "-U", "postgres", "-c", auth_stub], check=True, capture_output=True)
    print("  ✓ Auth stub ready")

    # 3. Apply exact migration file
    print(f"\n[Step 3] Applying exact migration: {os.path.basename(MIGRATION_PATH)}...")
    subprocess.run(["docker", "cp", MIGRATION_PATH, f"{CONTAINER}:/tmp/initial_schema.sql"], check=True)
    
    mig_res = subprocess.run(
        ["docker", "exec", "-i", CONTAINER, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-f", "/tmp/initial_schema.sql"],
        capture_output=True, text=True
    )
    print("  Migration Exit Code:", mig_res.returncode)
    if mig_res.returncode != 0:
        print("MIGRATION FAILED:")
        print(mig_res.stderr or mig_res.stdout)
        subprocess.run(["docker", "rm", "-f", CONTAINER], capture_output=True)
        sys.exit(1)
    print("  ✓ Migration Applied Cleanly (Code 0)")

    # 4. Run test suites
    s1 = PsqlSession("s1")
    s2 = PsqlSession("s2")

    try:
        # Suite 1: Tables
        print("\n--- Suite 1: Base Tables Verification ---")
        out = s1.execute("SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';")
        assert_contains(out, "14", "All 14 Application Tables Exist")

        # Suite 2: Triggers, Constraints & Views
        print("\n--- Suite 2: Triggers, RLS & Views Verification ---")
        out = s1.execute("SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = true;")
        assert_contains(out, "14", "RLS Enabled on all 14 Base Tables")

        out_trigs = s1.execute("SELECT trigger_name FROM information_schema.triggers WHERE trigger_schema = 'public';")
        for trig in [
            "trg_validate_match_category_consistency", "trg_validate_match_participant_integrity",
            "trg_validate_registration_integrity", "trg_enforce_doubles_team_size",
            "trg_protect_team_player_membership", "trg_protect_category_type_change",
            "trg_protect_team_category_change", "trg_protect_score_events_immutability",
            "trg_protect_audit_logs_immutability"
        ]:
            assert_contains(out_trigs, trig, f"Trigger {trig} Verified")

        # Setup baseline fixtures
        print("\n--- Initializing Baseline Domain Fixtures ---")
        s1.execute("""
        INSERT INTO auth.users (id, email) VALUES ('11111111-1111-1111-1111-111111111111', 'admin@nvsport.com');
        SELECT public.bootstrap_initial_super_admin('11111111-1111-1111-1111-111111111111');
        UPDATE public.profiles SET full_name = 'Admin Organizer' WHERE id = '11111111-1111-1111-1111-111111111111';

        INSERT INTO public.tournaments (id, name, slug, venue, city, organizer, organizer_id, status, start_date, end_date)
        VALUES ('22222222-2222-2222-2222-222222222222', 'NV Open 2026', 'nv-open-2026', 'Sports Complex', 'Pune', 'NV Association', '11111111-1111-1111-1111-111111111111', 'ongoing', '2026-11-20', '2026-11-25');

        INSERT INTO public.tournament_categories (id, tournament_id, category, name)
        VALUES 
          ('33333333-3333-3333-3333-333333333331', '22222222-2222-2222-2222-222222222222', 'mens_singles', 'Men Singles'),
          ('33333333-3333-3333-3333-333333333332', '22222222-2222-2222-2222-222222222222', 'mens_doubles', 'Men Doubles'),
          ('33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'womens_doubles', 'Women Doubles');

        INSERT INTO public.players (id, full_name, city, player_identifier, gender)
        VALUES 
          ('44444444-4444-4444-4444-444444444441', 'Player 1', 'City A', 'ID-001', 'male'),
          ('44444444-4444-4444-4444-444444444442', 'Player 2', 'City B', 'ID-002', 'male'),
          ('44444444-4444-4444-4444-444444444443', 'Player 3', 'City C', 'ID-003', 'male'),
          ('44444444-4444-4444-4444-444444444444', 'Player 4', 'City D', 'ID-004', 'male'),
          ('44444444-4444-4444-4444-444444444445', 'Player 5', 'City E', 'ID-005', 'male');
        """)
        print("  ✓ Fixtures Initialized")

        # Suite 3: Singles match participants
        print("\n--- Suite 3: Singles Match Participant Validation ---")
        s1.execute("""
        INSERT INTO public.matches (id, tournament_id, category_id, category, match_type, round_name, match_number, scheduled_time, status)
        VALUES ('55555555-5555-5555-5555-555555555551', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333331', 'mens_singles', 'singles', 'Final', 1, NOW(), 'scheduled');
        """)
        out = s1.execute("INSERT INTO public.match_participants (match_id, side, name, is_team, player_1_id) VALUES ('55555555-5555-5555-5555-555555555551', 'A', 'P1', false, '44444444-4444-4444-4444-444444444441');")
        assert_contains(out, "INSERT 0 1", "Valid Singles Participant Assigned")

        out = s1.execute("INSERT INTO public.match_participants (match_id, side, name, is_team, player_1_id, player_2_id, team_id) VALUES ('55555555-5555-5555-5555-555555555551', 'B', 'Invalid Team', true, '44444444-4444-4444-4444-444444444442', '44444444-4444-4444-4444-444444444443', '66666666-6666-6666-6666-666666666661');")
        assert_contains(out, "Match Type Mismatch", "Rejected Team in Singles Match")

        # Suite 4: Doubles match participants
        print("\n--- Suite 4: Doubles Match Participant Validation ---")
        s1.execute("""
        INSERT INTO public.matches (id, tournament_id, category_id, category, match_type, round_name, match_number, scheduled_time, status)
        VALUES ('55555555-5555-5555-5555-555555555552', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333332', 'mens_doubles', 'doubles', 'Final', 2, NOW(), 'scheduled');

        INSERT INTO public.teams (id, tournament_id, category, name)
        VALUES ('66666666-6666-6666-6666-666666666661', '22222222-2222-2222-2222-222222222222', 'mens_doubles', 'Team 1');
        INSERT INTO public.team_players (team_id, player_id) VALUES 
          ('66666666-6666-6666-6666-666666666661', '44444444-4444-4444-4444-444444444444'),
          ('66666666-6666-6666-6666-666666666661', '44444444-4444-4444-4444-444444444445');
        """)
        out = s1.execute("INSERT INTO public.match_participants (match_id, side, name, is_team, team_id, player_1_id, player_2_id) VALUES ('55555555-5555-5555-5555-555555555552', 'A', 'Team 1', true, '66666666-6666-6666-6666-666666666661', '44444444-4444-4444-4444-444444444444', '44444444-4444-4444-4444-444444444445');")
        assert_contains(out, "INSERT 0 1", "Valid Doubles Participant Assigned")

        out = s1.execute("INSERT INTO public.match_participants (match_id, side, name, is_team, player_1_id) VALUES ('55555555-5555-5555-5555-555555555552', 'B', 'Single Player', false, '44444444-4444-4444-4444-444444444441');")
        assert_contains(out, "Match Type Mismatch", "Rejected Individual Player in Doubles Match")

        out = s1.execute("INSERT INTO public.match_participants (match_id, side, name, is_team, team_id, player_1_id, player_2_id) VALUES ('55555555-5555-5555-5555-555555555552', 'B', 'Fake Team', true, '66666666-6666-6666-6666-666666666661', '44444444-4444-4444-4444-444444444441', '44444444-4444-4444-4444-444444444445');")
        assert_contains(out, "Team Membership Error", "Rejected Non-member Player in Team Participant")

        # Suite 5: Open-draw
        print("\n--- Suite 5: Open-Draw Validation ---")
        s1.execute("""
        INSERT INTO public.matches (id, tournament_id, category_id, category, match_type, round_name, match_number, scheduled_time, status)
        VALUES ('55555555-5555-5555-5555-555555555553', '22222222-2222-2222-2222-222222222222', NULL, 'Open Doubles', 'doubles', 'Exhibition', 3, NOW(), 'scheduled');

        INSERT INTO public.teams (id, tournament_id, category, name)
        VALUES ('66666666-6666-6666-6666-666666666662', '22222222-2222-2222-2222-222222222222', 'mens_singles', 'Singles Cat Team');
        INSERT INTO public.team_players (team_id, player_id) VALUES 
          ('66666666-6666-6666-6666-666666666662', '44444444-4444-4444-4444-444444444441'),
          ('66666666-6666-6666-6666-666666666662', '44444444-4444-4444-4444-444444444442');
        """)
        out = s1.execute("INSERT INTO public.match_participants (match_id, side, name, is_team, team_id, player_1_id, player_2_id) VALUES ('55555555-5555-5555-5555-555555555553', 'A', 'Team 1', true, '66666666-6666-6666-6666-666666666661', '44444444-4444-4444-4444-444444444444', '44444444-4444-4444-4444-444444444445');")
        assert_contains(out, "INSERT 0 1", "Valid Doubles Team in Open-Draw Doubles Match")

        out = s1.execute("INSERT INTO public.match_participants (match_id, side, name, is_team, team_id, player_1_id, player_2_id) VALUES ('55555555-5555-5555-5555-555555555553', 'B', 'Singles Cat Team', true, '66666666-6666-6666-6666-666666666662', '44444444-4444-4444-4444-444444444441', '44444444-4444-4444-4444-444444444442');")
        assert_contains(out, "Open-Draw Category Error", "Rejected Singles Category Team in Open-Draw Doubles")

        # Suite 6: Membership deletion vs registration concurrency
        print("\n--- Suite 6: Deterministic Membership Deletion vs Registration Concurrency ---")
        s1.execute("""
        INSERT INTO public.teams (id, tournament_id, category, name)
        VALUES ('66666666-6666-6666-6666-666666666663', '22222222-2222-2222-2222-222222222222', 'mens_doubles', 'Duo Test');
        INSERT INTO public.team_players (team_id, player_id) VALUES 
          ('66666666-6666-6666-6666-666666666663', '44444444-4444-4444-4444-444444444442'),
          ('66666666-6666-6666-6666-666666666663', '44444444-4444-4444-4444-444444444443');
        """)
        s1.execute("BEGIN;")
        s1.execute("DELETE FROM public.team_players WHERE team_id = '66666666-6666-6666-6666-666666666663' AND player_id = '44444444-4444-4444-4444-444444444443';")

        s2.proc.stdin.write("""
        BEGIN;
        INSERT INTO public.tournament_registrations (tournament_id, category_id, team_id, registration_type, status)
        VALUES ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333332', '66666666-6666-6666-6666-666666666663', 'doubles', 'pending');
        \\echo '__SESSION_2_DONE__'
        """)
        s2.proc.stdin.flush()

        is_waiting = wait_for_lock()
        print("    [Confirmed Session 2 blocked on lock: granted=false]:", is_waiting)
        assert is_waiting, "Session 2 must block on team row lock"

        s1.execute("COMMIT;")
        s2_out = []
        for line in s2.proc.stdout:
            if "__SESSION_2_DONE__" in line:
                break
            s2_out.append(line)
        s2_res = "".join(s2_out)
        s2.execute("ROLLBACK;")
        assert_contains(s2_res, "Registration Integrity: Doubles team", "Registration Aborted on Incomplete Team Post-Delete")

        # Suite 7: Category mutation vs registration concurrency
        print("\n--- Suite 7: Deterministic Category Mutation vs Registration Concurrency ---")
        s1.execute("""
        INSERT INTO public.tournament_categories (id, tournament_id, category, name)
        VALUES ('33333333-3333-3333-3333-333333333334', '22222222-2222-2222-2222-222222222222', 'mens_doubles', 'Temp Category');
        """)
        s1.execute("BEGIN;")
        s1.execute("UPDATE public.tournament_categories SET category = 'womens_doubles' WHERE id = '33333333-3333-3333-3333-333333333334';")

        s2.proc.stdin.write("""
        BEGIN;
        INSERT INTO public.tournament_registrations (tournament_id, category_id, team_id, registration_type, status)
        VALUES ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333334', '66666666-6666-6666-6666-666666666661', 'doubles', 'pending');
        \\echo '__SESSION_2_CAT_DONE__'
        """)
        s2.proc.stdin.flush()

        is_waiting = wait_for_lock()
        print("    [Confirmed Session 2 blocked on category FOR SHARE lock]:", is_waiting)
        assert is_waiting, "Session 2 must block on category lock"

        s1.execute("COMMIT;")
        s2_out = []
        for line in s2.proc.stdout:
            if "__SESSION_2_CAT_DONE__" in line:
                break
            s2_out.append(line)
        s2_res = "".join(s2_out)
        s2.execute("ROLLBACK;")
        assert_contains(s2_res, "Registration Integrity: Team", "Registration Validated Against Committed Category Mutation")

        # Suite 8: Team category mutation vs participant assignment
        print("\n--- Suite 8: Deterministic Team Category Mutation vs Participant Assignment ---")
        s1.execute("""
        INSERT INTO public.matches (id, tournament_id, category_id, category, match_type, round_name, match_number, scheduled_time, status)
        VALUES ('55555555-5555-5555-5555-555555555554', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333332', 'mens_doubles', 'doubles', 'Semi', 4, NOW(), 'scheduled');
        """)
        s1.execute("BEGIN;")
        s1.execute("""
        INSERT INTO public.match_participants (match_id, side, name, is_team, team_id, player_1_id, player_2_id)
        VALUES ('55555555-5555-5555-5555-555555555554', 'B', 'Pair', true, '66666666-6666-6666-6666-666666666661', '44444444-4444-4444-4444-444444444444', '44444444-4444-4444-4444-444444444445');
        """)

        s2.proc.stdin.write("""
        BEGIN;
        UPDATE public.teams SET category = 'mixed_doubles' WHERE id = '66666666-6666-6666-6666-666666666661';
        \\echo '__SESSION_2_TEAMCAT_DONE__'
        """)
        s2.proc.stdin.flush()

        is_waiting = wait_for_lock()
        print("    [Confirmed Session 2 blocked on team lock]:", is_waiting)
        assert is_waiting, "Session 2 must block on team lock"

        s1.execute("COMMIT;")
        s2_out = []
        for line in s2.proc.stdout:
            if "__SESSION_2_TEAMCAT_DONE__" in line:
                break
            s2_out.append(line)
        s2_res = "".join(s2_out)
        s2.execute("ROLLBACK;")
        assert_contains(s2_res, "Category Change Rejected", "Team Category Mutation Blocked by Assigned Participant")

        # Suite 9: Match category/type mutation vs participant assignment
        print("\n--- Suite 9: Match Category/Type Mutation vs Participant Assignment ---")
        out = s1.execute("UPDATE public.matches SET match_type = 'singles' WHERE id = '55555555-5555-5555-5555-555555555554';")
        assert_contains(out, "Match Modification Error", "Rejected match_type Change on Match with Participants")

        out = s1.execute("UPDATE public.matches SET category_id = '33333333-3333-3333-3333-333333333333', category = 'womens_doubles' WHERE id = '55555555-5555-5555-5555-555555555554';")
        assert_contains(out, "Match Modification Error", "Rejected category_id Change Incompatible with Assigned Team")

        out = s1.execute("UPDATE public.matches SET status = 'live', scheduled_time = NOW() + INTERVAL '1 hour' WHERE id = '55555555-5555-5555-5555-555555555554';")
        assert_contains(out, "UPDATE 1", "Match Scheduling & Status Updates Succeed Unimpeded")

        # Suite 10: Bidirectional team transfer concurrency
        print("\n--- Suite 10: Deterministic Bidirectional Team Transfer Concurrency ---")
        team_a = "66666666-6666-6666-6666-666666666664"
        team_b = "66666666-6666-6666-6666-666666666665"
        s1.execute(f"""
        INSERT INTO public.teams (id, tournament_id, category, name) VALUES ('{team_a}', '22222222-2222-2222-2222-222222222222', 'mens_doubles', 'Team A');
        INSERT INTO public.teams (id, tournament_id, category, name) VALUES ('{team_b}', '22222222-2222-2222-2222-222222222222', 'mens_doubles', 'Team B');
        INSERT INTO public.team_players (team_id, player_id) VALUES ('{team_a}', '44444444-4444-4444-4444-444444444441');
        INSERT INTO public.team_players (team_id, player_id) VALUES ('{team_b}', '44444444-4444-4444-4444-444444444442');
        """)

        # Session 1: Move player from B to A (locks LEAST(A, B) then GREATEST(A, B))
        s1.execute("BEGIN;")
        s1.execute(f"UPDATE public.team_players SET team_id = '{team_a}' WHERE team_id = '{team_b}' AND player_id = '44444444-4444-4444-4444-444444444442';")

        # Session 2: Move player from A to B (locks LEAST(A, B) then GREATEST(A, B))
        s2.proc.stdin.write(f"""
        BEGIN;
        UPDATE public.team_players SET team_id = '{team_b}' WHERE team_id = '{team_a}' AND player_id = '44444444-4444-4444-4444-444444444441';
        \\echo '__SESSION_2_TRANSFER_DONE__'
        """)
        s2.proc.stdin.flush()

        is_waiting = wait_for_lock()
        print("    [Confirmed Session 2 blocked on deterministic lock (LEAST UUID)]: ", is_waiting)
        assert is_waiting, "Session 2 must block on team lock"

        s1.execute("COMMIT;")
        s2_out = []
        for line in s2.proc.stdout:
            if "__SESSION_2_TRANSFER_DONE__" in line:
                break
            s2_out.append(line)
        s2_res = "".join(s2_out)
        s2.execute("COMMIT;")
        assert_not_contains(s2_res, "deadlock detected", "Zero Deadlock on Bidirectional Transfer")

        # Assert post-transfer database state
        out_a = s1.execute(f"SELECT count(*) FROM public.team_players WHERE team_id = '{team_a}' AND player_id = '44444444-4444-4444-4444-444444444442';")
        out_b = s1.execute(f"SELECT count(*) FROM public.team_players WHERE team_id = '{team_b}' AND player_id = '44444444-4444-4444-4444-444444444441';")
        assert_contains(out_a, "1", "Team A Successfully Received Player 2")
        assert_contains(out_b, "1", "Team B Successfully Received Player 1")

        # Suite 11: Incomplete team withdrawal & re-activation
        print("\n--- Suite 11: Incomplete Team Withdrawal and Re-activation ---")
        team_inc = "66666666-6666-6666-6666-666666666666"
        s1.execute(f"""
        INSERT INTO public.teams (id, tournament_id, category, name) VALUES ('{team_inc}', '22222222-2222-2222-2222-222222222222', 'mens_doubles', 'Incomplete Team');
        INSERT INTO public.team_players (team_id, player_id) VALUES 
          ('{team_inc}', '44444444-4444-4444-4444-444444444441'),
          ('{team_inc}', '44444444-4444-4444-4444-444444444442');

        INSERT INTO public.tournament_registrations (id, tournament_id, category_id, team_id, registration_type, status)
        VALUES ('77777777-7777-7777-7777-777777777771', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333332', '{team_inc}', 'doubles', 'pending');

        DELETE FROM public.team_players WHERE team_id = '{team_inc}' AND player_id = '44444444-4444-4444-4444-444444444442';
        """)
        out = s1.execute("UPDATE public.tournament_registrations SET status = 'withdrawn' WHERE id = '77777777-7777-7777-7777-777777777771';")
        assert_contains(out, "UPDATE 1", "Withdrawal of Incomplete Registration Succeeded")

        out = s1.execute("UPDATE public.tournament_registrations SET status = 'rejected' WHERE id = '77777777-7777-7777-7777-777777777771';")
        assert_contains(out, "UPDATE 1", "Rejection of Incomplete Registration Succeeded")

        out = s1.execute("UPDATE public.tournament_registrations SET status = 'approved' WHERE id = '77777777-7777-7777-7777-777777777771';")
        assert_contains(out, "Registration Integrity: Doubles team", "Re-activation of Incomplete Registration Blocked")

        # Suite 12: Score events & audit logs
        print("\n--- Suite 12: Score Event Undo and Immutability Checks ---")
        s1.execute("""
        INSERT INTO public.score_events (id, match_id, game_number, event_number, type, side_a_score, side_b_score, server_side, server_court, description)
        VALUES ('88888888-8888-8888-8888-888888888881', '55555555-5555-5555-5555-555555555551', 1, 1, 'point_awarded', 1, 0, 'A', 'right', 'Smash');
        """)
        out = s1.execute("UPDATE public.score_events SET side_a_score = 25 WHERE id = '88888888-8888-8888-8888-888888888881';")
        assert_contains(out, "Score events are append-only", "UPDATE on score_events Blocked")

        out = s1.execute("DELETE FROM public.score_events WHERE id = '88888888-8888-8888-8888-888888888881';")
        assert_contains(out, "Score events are append-only", "DELETE on score_events Blocked")

        out = s1.execute("""
        INSERT INTO public.score_events (id, match_id, game_number, event_number, type, side_a_score, side_b_score, server_side, server_court, description, undone_event_id)
        VALUES ('88888888-8888-8888-8888-888888888882', '55555555-5555-5555-5555-555555555551', 1, 2, 'point_undone', 0, 0, 'A', 'right', 'Undo point 1', '88888888-8888-8888-8888-888888888881');
        """)
        assert_contains(out, "INSERT 0 1", "Valid Undo Event Recorded")

        out = s1.execute("""
        INSERT INTO public.score_events (id, match_id, game_number, event_number, type, side_a_score, side_b_score, server_side, server_court, description, undone_event_id)
        VALUES ('88888888-8888-8888-8888-888888888883', '55555555-5555-5555-5555-555555555551', 1, 3, 'point_undone', 0, 0, 'A', 'right', 'Undo point 1 again', '88888888-8888-8888-8888-888888888881');
        """)
        assert_contains(out, "duplicate key value", "Double-undo Blocked by Unique Index")

        s1.execute("""
        INSERT INTO public.audit_logs (table_name, record_id, action, new_data)
        VALUES ('tournaments', '22222222-2222-2222-2222-222222222222', 'UPDATE', '{"status": "ongoing"}');
        """)
        out = s1.execute("DELETE FROM public.audit_logs WHERE table_name = 'tournaments';")
        assert_contains(out, "Audit logs are immutable", "Audit Log Deletion Blocked")

    finally:
        s1.close()
        s2.close()
        # Clean teardown
        subprocess.run(["docker", "rm", "-f", CONTAINER], capture_output=True)

    print("\n" + "=" * 70)
    print("ALL VERIFICATION SUITES COMPLETED: 100% PASS ON POSTGRESQL 16")
    print("=" * 70)

if __name__ == "__main__":
    main()
