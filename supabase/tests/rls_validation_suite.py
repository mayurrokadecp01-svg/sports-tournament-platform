#!/usr/bin/env python3
"""Validate Milestone 3.3 RLS against a fresh PostgreSQL 16 container."""

import subprocess
import sys
import time
import os
import uuid
from pathlib import Path

CONTAINER = f"pg16-rls-{os.getpid()}-{uuid.uuid4().hex[:8]}"
ROOT = Path(__file__).resolve().parents[2]
MIG_SCHEMA = ROOT / "supabase/migrations/20261119000000_initial_schema.sql"
MIG_RLS = ROOT / "supabase/migrations/20261119000001_rls_policies.sql"
MIG_HARDENING = ROOT / "supabase/migrations/20261119000002_security_hardening.sql"
MIG_GRANTS = ROOT / "supabase/migrations/20261119000003_least_privilege_api_grants.sql"
MIG_OPS = ROOT / "supabase/migrations/20261121000000_database_backed_operations.sql"
MIG_ACCESS = ROOT / "supabase/migrations/20261122000000_access_requests_and_commentary_attribution.sql"

TABLES = (
    "audit_logs",
    "commentaries",
    "courts",
    "matches",
    "match_games",
    "match_participants",
    "players",
    "profiles",
    "score_events",
    "teams",
    "team_players",
    "tournaments",
    "tournament_categories",
    "tournament_registrations",
    "platform_settings",
    "access_requests",
)

ACTORS = {
    "super_admin": "11111111-1111-1111-1111-111111111111",
    "admin1": "22222222-2222-2222-2222-222222222222",
    "admin2": "33333333-3333-3333-3333-333333333333",
    "scorer": "44444444-4444-4444-4444-444444444444",
    "spectator": "55555555-5555-5555-5555-555555555555",
}


def fail(message, output=""):
    print(f"FAILED: {message}")
    if output:
        print(output)
    raise SystemExit(1)


def run_process(command, *, input_text=None, expected_code=0):
    result = subprocess.run(
        command,
        input=input_text,
        capture_output=True,
        text=True,
    )
    output = result.stdout + result.stderr
    if result.returncode != expected_code:
        fail(
            f"Command exited {result.returncode}; expected {expected_code}: "
            f"{' '.join(map(str, command))}",
            output,
        )
    return output


def run_sql(sql, *, expected_error=None):
    result = subprocess.run(
        [
            "docker",
            "exec",
            "-i",
            CONTAINER,
            "psql",
            "-X",
            "-U",
            "postgres",
            "-v",
            "ON_ERROR_STOP=1",
            "-P",
            "pager=off",
            "-t",
            "-A",
            "-F",
            "|",
        ],
        input=sql,
        capture_output=True,
        text=True,
    )
    output = result.stdout + result.stderr
    if expected_error is not None:
        if result.returncode == 0:
            fail(f"SQL unexpectedly succeeded; expected error {expected_error!r}", output)
        if expected_error not in output:
            fail(f"SQL failed for an unexpected reason; expected {expected_error!r}", output)
    elif result.returncode != 0:
        logs = subprocess.run(
            ["docker", "logs", CONTAINER],
            capture_output=True,
            text=True,
        )
        fail(
            f"SQL failed with exit code {result.returncode}",
            output + "\nContainer logs:\n" + logs.stdout + logs.stderr,
        )
    return output


def assert_contains(output, expected, message):
    if expected not in output:
        fail(f"{message}; expected {expected!r}", output)
    print(f"  PASS: {message}")


def assert_not_contains(output, unexpected, message):
    if unexpected in output:
        fail(f"{message}; unexpected {unexpected!r}", output)
    print(f"  PASS: {message}")


def assert_equal(actual, expected, message):
    if actual != expected:
        fail(f"{message}; expected {expected!r}, got {actual!r}")
    print(f"  PASS: {message}")


def role_sql(db_role, user_id, statement):
    return f"""
    SET ROLE {db_role};
    SELECT set_config('request.jwt.claim.sub', '{user_id}', false);
    SELECT set_config('request.jwt.claim.role', '{'anon' if db_role == 'anon' else 'authenticated'}', false);
    DO $role_assert$
    BEGIN
      IF current_user <> '{db_role}' THEN
        RAISE EXCEPTION 'Role test expected current_user {db_role}, got %', current_user;
      END IF;
      IF auth.uid() IS DISTINCT FROM '{user_id}'::uuid THEN
        RAISE EXCEPTION 'Role test expected auth.uid() {user_id}, got %', auth.uid();
      END IF;
      IF auth.role() <> '{'anon' if db_role == 'anon' else 'authenticated'}' THEN
        RAISE EXCEPTION 'Role test expected auth.role() {'anon' if db_role == 'anon' else 'authenticated'}, got %', auth.role();
      END IF;
    END
    $role_assert$;
    {statement}
    """


def role_test(db_role, user_id, statement, *, expected_error=None):
    return run_sql(
        role_sql(db_role, user_id, statement),
        expected_error=expected_error,
    )


def assert_table_security_and_policy_coverage():
    print("\n--- RLS enabled and command policy coverage ---")
    security_output = run_sql(
        """
        SELECT c.relname, c.relrowsecurity::text
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
          AND c.relname = ANY (ARRAY[
            'audit_logs', 'commentaries', 'courts', 'matches', 'match_games',
            'match_participants', 'players', 'profiles', 'score_events', 'teams',
            'team_players', 'tournaments', 'tournament_categories',
            'tournament_registrations', 'platform_settings', 'access_requests'
          ])
        ORDER BY c.relname;
        """
    )
    actual_security = {
        row.split("|", 1)[0]: row.split("|", 1)[1]
        for row in security_output.splitlines()
        if "|" in row
    }
    assert_equal(set(actual_security), set(TABLES), "exactly the 16 expected tables exist")
    assert_equal(
        {name for name, enabled in actual_security.items() if enabled == "true"},
        set(TABLES),
        "relrowsecurity=true on all 16 tables",
    )

    coverage_output = run_sql(
        """
        WITH expected(table_name, needs_select, needs_insert, needs_update, needs_delete) AS (
          VALUES
            ('audit_logs', true, true, false, false),
            ('commentaries', true, true, true, true),
            ('courts', true, true, true, true),
            ('matches', true, true, true, true),
            ('match_games', true, true, true, true),
            ('match_participants', true, true, true, true),
            ('players', true, true, true, true),
            ('profiles', true, true, true, true),
            ('score_events', true, true, false, false),
            ('teams', true, true, true, true),
            ('team_players', true, true, true, true),
            ('tournaments', true, true, true, true),
            ('tournament_categories', true, true, true, true),
            ('tournament_registrations', true, true, true, true),
            ('platform_settings', true, true, true, false),
            ('access_requests', true, true, false, false)
        )
        SELECT e.table_name,
          NOT e.needs_select OR COALESCE(bool_or(p.cmd IN ('SELECT', 'ALL')), false),
          NOT e.needs_insert OR COALESCE(bool_or(p.cmd IN ('INSERT', 'ALL')), false),
          NOT e.needs_update OR COALESCE(bool_or(p.cmd IN ('UPDATE', 'ALL')), false),
          NOT e.needs_delete OR COALESCE(bool_or(p.cmd IN ('DELETE', 'ALL')), false)
        FROM expected e
        LEFT JOIN pg_policies p
          ON p.schemaname = 'public' AND p.tablename = e.table_name
        GROUP BY e.table_name, e.needs_select, e.needs_insert,
                 e.needs_update, e.needs_delete
        ORDER BY e.table_name;
        """
    )
    coverage_rows = [line.split("|") for line in coverage_output.splitlines() if "|" in line]
    assert_equal(len(coverage_rows), len(TABLES), "coverage checked for all 16 tables")
    for row in coverage_rows:
        table_name, *commands = row
        if commands != ["t", "t", "t", "t"]:
            fail(f"Missing required policy command coverage for {table_name}", "|".join(row))
    print("  PASS: policy coverage for SELECT/INSERT/UPDATE/DELETE as applicable")


def main():
    print("=" * 72)
    print("NV SPORT - MILESTONE 3.3 ROW LEVEL SECURITY VALIDATION")
    print("=" * 72)

    missing = [
        path for path in (MIG_SCHEMA, MIG_RLS, MIG_HARDENING, MIG_GRANTS, MIG_OPS, MIG_ACCESS)
        if not path.is_file()
    ]
    if missing:
        fail(f"Required migration not found: {missing[0]}")

    # The PID and random suffix keep this disposable database isolated from user containers.
    container_started = False
    try:
        print("\n[1/7] Starting a fresh PostgreSQL 16 container...")
        run_process(
            [
                "docker",
                "run",
                "-d",
                "--name",
                CONTAINER,
                "-e",
                "POSTGRES_PASSWORD=postgres",
                "postgres:16-alpine",
            ]
        )
        container_started = True

        for _ in range(120):
            logs = subprocess.run(
                ["docker", "logs", CONTAINER],
                capture_output=True,
                text=True,
            )
            if logs.returncode != 0:
                fail("Could not read the PostgreSQL startup logs", logs.stdout + logs.stderr)
            ready_count = (
                logs.stdout + logs.stderr
            ).count("database system is ready to accept connections")
            if ready_count >= 2:
                ready = subprocess.run(
                    [
                        "docker",
                        "exec",
                        CONTAINER,
                        "psql",
                        "-X",
                        "-U",
                        "postgres",
                        "-d",
                        "postgres",
                        "-t",
                        "-A",
                        "-c",
                        "SELECT 1;",
                    ],
                    capture_output=True,
                    text=True,
                )
                if ready.returncode == 0 and ready.stdout.strip() == "1":
                    break
            time.sleep(0.5)
        else:
            fail("PostgreSQL container did not become ready", logs.stdout + logs.stderr)

        version_output = run_sql("SHOW server_version_num;")
        version_num = int(version_output.strip())
        if not 160000 <= version_num < 170000:
            fail(f"Expected PostgreSQL 16, got server_version_num={version_num}")
        print(f"  PASS: PostgreSQL {version_num // 10000}")

        print("\n[2/7] Installing the local auth stub and database roles...")
        run_sql(
            """
            CREATE EXTENSION IF NOT EXISTS pgcrypto;
            CREATE PUBLICATION supabase_realtime;
            CREATE SCHEMA IF NOT EXISTS auth;
            CREATE TABLE auth.users (
              id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
              email VARCHAR(255),
              phone VARCHAR(50),
              raw_user_meta_data JSONB DEFAULT '{}'::jsonb,
              created_at TIMESTAMPTZ DEFAULT NOW(),
              updated_at TIMESTAMPTZ DEFAULT NOW()
            );
            CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID
            LANGUAGE sql STABLE AS $$
              SELECT COALESCE(
                nullif(current_setting('request.jwt.claim.sub', true), '')::uuid,
                nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub', '')::uuid
              );
            $$;
            CREATE OR REPLACE FUNCTION auth.role() RETURNS TEXT
            LANGUAGE sql STABLE AS $$
              SELECT COALESCE(
                nullif(current_setting('request.jwt.claim.role', true), ''),
                nullif(current_setting('request.jwt.claims', true)::jsonb->>'role', ''),
                current_user
              );
            $$;
            DO $roles$
            BEGIN
              IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
                CREATE ROLE anon;
              END IF;
              IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
                CREATE ROLE authenticated;
              END IF;
              IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
                CREATE ROLE service_role BYPASSRLS NOLOGIN;
              END IF;
            END
            $roles$;
            GRANT USAGE ON SCHEMA auth TO anon, authenticated;
            GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
            GRANT EXECUTE ON FUNCTION auth.role() TO anon, authenticated;
            GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
            GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
            """
        )

        print("\n[3/7] Applying the initial Rev 15 migration unchanged...")
        run_process(
            [
                "docker",
                "cp",
                str(MIG_SCHEMA),
                f"{CONTAINER}:/tmp/initial_schema.sql",
            ]
        )
        run_sql("\\i /tmp/initial_schema.sql")

        # Match Supabase's PostgREST table grants before applying RLS. The RLS
        # migration explicitly narrows the profiles grants for anon/authenticated.
        run_sql(
            """
            GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated, service_role;
            GRANT SELECT ON ALL TABLES IN SCHEMA public TO anon, service_role;
            """
        )

        print("\n[4/7] Applying the Milestone 3.3 RLS migration...")
        run_process(
            [
                "docker",
                "cp",
                str(MIG_RLS),
                f"{CONTAINER}:/tmp/rls_policies.sql",
            ]
        )
        run_sql("\\i /tmp/rls_policies.sql")
        run_process(
            [
                "docker",
                "cp",
                str(MIG_HARDENING),
                f"{CONTAINER}:/tmp/security_hardening.sql",
            ]
        )
        run_sql("\\i /tmp/security_hardening.sql")
        print("  PASS: security hardening follow-up applied")
        run_process(
            [
                "docker",
                "cp",
                str(MIG_GRANTS),
                f"{CONTAINER}:/tmp/least_privilege_grants.sql",
            ]
        )
        run_sql("\\i /tmp/least_privilege_grants.sql")
        print("  PASS: least-privilege API grants applied")
        run_process(["docker", "cp", str(MIG_OPS), f"{CONTAINER}:/tmp/database_backed_operations.sql"])
        run_sql("\\i /tmp/database_backed_operations.sql")
        print("  PASS: database-backed operations and Realtime migration applied")
        run_process(["docker", "cp", str(MIG_ACCESS), f"{CONTAINER}:/tmp/access_requests_and_commentary.sql"])
        run_sql("\\i /tmp/access_requests_and_commentary.sql")
        print("  PASS: access requests and commentary attribution migration applied")
        assert_table_security_and_policy_coverage()

        print("\n[5/7] Seeding role fixtures and a known privileged audit row...")
        run_sql(
            """
            INSERT INTO auth.users (id, email) VALUES
              ('11111111-1111-1111-1111-111111111111', 'super@nvsport.com'),
              ('22222222-2222-2222-2222-222222222222', 'admin1@nvsport.com'),
              ('33333333-3333-3333-3333-333333333333', 'admin2@nvsport.com'),
              ('44444444-4444-4444-4444-444444444444', 'scorer@nvsport.com'),
              ('55555555-5555-5555-5555-555555555555', 'spectator@nvsport.com');
            SELECT public.bootstrap_initial_super_admin('11111111-1111-1111-1111-111111111111');
            UPDATE public.profiles SET full_name = 'Super Admin User',
              phone = '+10000000001'
              WHERE id = '11111111-1111-1111-1111-111111111111';
            SELECT set_config('request.jwt.claim.sub',
                              '11111111-1111-1111-1111-111111111111', false);
            SELECT set_config('request.jwt.claim.role', 'authenticated', false);
            UPDATE public.profiles SET role = 'tournament_admin',
              full_name = 'Tournament Admin One'
              WHERE id = '22222222-2222-2222-2222-222222222222';
            UPDATE public.profiles SET role = 'tournament_admin',
              full_name = 'Tournament Admin Two'
              WHERE id = '33333333-3333-3333-3333-333333333333';
            UPDATE public.profiles SET role = 'scorer',
              full_name = 'Official Scorer'
              WHERE id = '44444444-4444-4444-4444-444444444444';
            UPDATE public.profiles SET full_name = 'Fan Spectator',
              phone = '+10000000005'
              WHERE id = '55555555-5555-5555-5555-555555555555';

            INSERT INTO public.tournaments
              (id, name, slug, venue, city, organizer, organizer_id, status,
               start_date, end_date)
            VALUES
              ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Admin 1 Open', 'admin-1-open',
               'Stadium 1', 'Pune', 'Club 1', '22222222-2222-2222-2222-222222222222',
               'ongoing', '2026-11-20', '2026-11-25'),
              ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Admin 2 Open', 'admin-2-open',
               'Stadium 2', 'Mumbai', 'Club 2', '33333333-3333-3333-3333-333333333333',
               'ongoing', '2026-11-20', '2026-11-25');
            UPDATE public.tournaments SET is_public = true
              WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

            INSERT INTO public.tournament_categories (id, tournament_id, category, name)
            VALUES
              ('caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
               'mens_singles', 'T1 Men Singles'),
              ('cbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
               'mens_singles', 'T2 Men Singles');

            -- Courts are created before matches so match 1 can reference its
            -- assigned court; the current_match_id pointer is left NULL so the
            -- scorer live-transition test proves the (SECURITY DEFINER) sync
            -- trigger sets it, rather than inheriting a seeded value.
            INSERT INTO public.courts
              (id, tournament_id, name, court_number)
            VALUES
              ('e1111111-1111-1111-1111-111111111111',
               'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Court 1', 1),
              ('e2222222-2222-2222-2222-222222222222',
               'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Court 2', 2);

            INSERT INTO public.matches
              (id, tournament_id, category_id, category, match_type, round_name,
               match_number, scheduled_time, scorer_id, status, court_id)
            VALUES
              ('d1111111-1111-1111-1111-111111111111',
               'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
               'caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'mens_singles', 'singles',
               'Final', 1, NOW(), '44444444-4444-4444-4444-444444444444', 'scheduled',
               'e1111111-1111-1111-1111-111111111111'),
              ('d2222222-2222-2222-2222-222222222222',
               'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
               'cbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'mens_singles', 'singles',
               'Final', 1, NOW(), NULL, 'scheduled', NULL);

            INSERT INTO public.players
              (id, full_name, gender, city, player_identifier, email, phone, date_of_birth)
            VALUES
              ('f1111111-1111-1111-1111-111111111111', 'Player One', 'male', 'Pune',
               'P-1', 'player1@example.test', '+15550000001', '2000-01-01'),
              ('f2222222-2222-2222-2222-222222222222', 'Player Two', 'male', 'Mumbai',
               'P-2', 'player2@example.test', '+15550000002', '2001-02-02'),
              ('f3333333-3333-3333-3333-333333333333', 'Player Shared', 'male', 'Pune',
               'P-3', 'player3@example.test', '+15550000003', '2002-03-03');

            INSERT INTO public.teams (id, name, tournament_id, category)
            VALUES
              ('a1111111-1111-1111-1111-111111111111', 'T1 Doubles', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'mens_doubles'),
              ('a2222222-2222-2222-2222-222222222222', 'T1 Doubles B', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'mens_doubles'),
              ('b1111111-1111-1111-1111-111111111111', 'T2 Doubles', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'mens_doubles');

            INSERT INTO public.team_players (team_id, player_id)
            VALUES ('a1111111-1111-1111-1111-111111111111',
                    'f1111111-1111-1111-1111-111111111111');

            INSERT INTO public.tournament_registrations
              (tournament_id, category_id, player_id, registration_type, registered_by)
            VALUES
              ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
               'caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
               'f1111111-1111-1111-1111-111111111111', 'singles',
               '22222222-2222-2222-2222-222222222222'),
              ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
               'cbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
               'f2222222-2222-2222-2222-222222222222', 'singles',
               '33333333-3333-3333-3333-333333333333'),
              ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
               'caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
               'f3333333-3333-3333-3333-333333333333', 'singles',
               '22222222-2222-2222-2222-222222222222'),
              ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
               'cbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
               'f3333333-3333-3333-3333-333333333333', 'singles',
               '33333333-3333-3333-3333-333333333333');

            -- Ghost auth user with no profile: exercises the profiles INSERT
            -- policy (signup profiles are created only by the auth trigger).
            INSERT INTO auth.users (id, email) VALUES
              ('66666666-6666-6666-6666-666666666666', 'ghost@example.test');
            DELETE FROM public.profiles WHERE id = '66666666-6666-6666-6666-666666666666';

            -- An unattached player (no tournament associations) for the owned-team
            -- membership positive test once foreign-binding is forbidden (F-03).
            INSERT INTO public.players
              (id, full_name, gender, city, player_identifier)
            VALUES
              ('f4444444-4444-4444-4444-444444444444', 'Player Unattached', 'male',
               'Nagpur', 'P-4');

            INSERT INTO public.match_participants
              (match_id, side, name, player_1_id)
            VALUES
              ('d1111111-1111-1111-1111-111111111111', 'A', 'Public Player',
              'f1111111-1111-1111-1111-111111111111'),
              ('d2222222-2222-2222-2222-222222222222', 'A', 'Private Player',
              'f2222222-2222-2222-2222-222222222222');

            INSERT INTO public.match_games (match_id, game_number, side_a_score, side_b_score)
            VALUES
              ('d1111111-1111-1111-1111-111111111111', 1, 0, 0),
              ('d2222222-2222-2222-2222-222222222222', 1, 0, 0);

            INSERT INTO public.score_events
              (match_id, event_number, game_number, type, side_a_score, side_b_score,
              server_side, server_court, description)
            VALUES
              ('d1111111-1111-1111-1111-111111111111', 1, 1, 'point_awarded',
              1, 0, 'A', 'right', 'Public fixture event'),
              ('d2222222-2222-2222-2222-222222222222', 1, 1, 'point_awarded',
              1, 0, 'A', 'right', 'Private fixture event');

            INSERT INTO public.commentaries
              (match_id, game_number, score_snapshot, text, type)
            VALUES
              ('d1111111-1111-1111-1111-111111111111', 1, '0-0', 'Public fixture', 'manual'),
              ('d2222222-2222-2222-2222-222222222222', 1, '0-0', 'Private fixture', 'manual');

            INSERT INTO public.audit_logs
              (id, table_name, record_id, action, new_data, performed_by, performed_by_email)
            VALUES
              ('99999999-9999-9999-9999-999999999999', 'validation_fixture',
               '99999999-9999-9999-9999-999999999999', 'INSERT',
               '{"fixture":"known audit row"}'::jsonb,
               '11111111-1111-1111-1111-111111111111', 'super@nvsport.com');
            """
        )

        print("\n[6/7] Validating global settings, fixture creation, scoring, idempotency, and undo...")
        default_settings = role_test(
            "authenticated", ACTORS["scorer"],
            "SELECT points_per_game::text || '|' || point_cap::text || '|' || lead_to_win::text "
            "FROM public.platform_settings WHERE id = TRUE;",
        )
        assert_equal(default_settings.strip().splitlines()[-1], "21|30|2",
                     "assigned scorers can read the persisted global scoring rules")
        role_test(
            "anon", "00000000-0000-0000-0000-000000000000",
            "SELECT points_per_game FROM public.platform_settings;",
            expected_error="permission denied",
        )
        denied_settings_write = role_test(
            "authenticated", ACTORS["scorer"],
            "UPDATE public.platform_settings SET audio_beep = false WHERE id = TRUE;",
        )
        assert_contains(denied_settings_write, "UPDATE 0", "scorers cannot modify platform-wide settings")
        super_settings = role_test(
            "authenticated", ACTORS["super_admin"],
            "UPDATE public.platform_settings SET points_per_game = 2, point_cap = 3, "
            "lead_to_win = 1, decider_swap_point = 1 WHERE id = TRUE;",
        )
        assert_contains(super_settings, "UPDATE 1", "super admin can persist scoring defaults")

        created_match = role_test(
            "authenticated", ACTORS["super_admin"],
            "SELECT public.create_match_with_participants(" 
            "'{\"tournament_id\":\"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa\","
            "\"category_id\":\"caaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa\","
            "\"category\":\"mens_singles\",\"match_type\":\"singles\","
            "\"round_name\":\"RPC Test\",\"court_id\":\"e1111111-1111-1111-1111-111111111111\","
            "\"scheduled_time\":\"2026-11-21T12:00:00Z\",\"status\":\"ready\","
            "\"scorer_id\":\"44444444-4444-4444-4444-444444444444\",\"current_game\":1}'::jsonb, "
            "'["
            "{\"side\":\"A\",\"name\":\"Player One\",\"is_team\":false,"
            "\"player_1_id\":\"f1111111-1111-1111-1111-111111111111\"},"
            "{\"side\":\"B\",\"name\":\"Player Shared\",\"is_team\":false,"
            "\"player_1_id\":\"f3333333-3333-3333-3333-333333333333\"}]'::jsonb) AS id;",
        )
        match_id = created_match.strip().splitlines()[-1]
        try:
            uuid.UUID(match_id)
        except ValueError:
            fail("Fixture RPC did not return a match UUID", created_match)
        print("  PASS: match and participants are created atomically with a database-assigned ID")

        def record_test_point(key):
            return role_test(
                "authenticated", ACTORS["scorer"],
                "SELECT public.record_match_point("
                f"'{match_id}'::uuid, 'A', '{key}') ->> 'id';",
            ).strip().splitlines()[-1]

        first_point = record_test_point("settings-rpc-point-1")
        duplicate_point = record_test_point("settings-rpc-point-1")
        assert_equal(first_point, duplicate_point, "replayed point request is idempotent")
        assert_contains(
            role_test("authenticated", ACTORS["super_admin"],
                      "UPDATE public.platform_settings SET points_per_game = 3, point_cap = 4, "
                      "lead_to_win = 1, decider_swap_point = 2 WHERE id = TRUE;",
                      expected_error="Scoring rules cannot change while a match is live."),
            "Scoring rules cannot change while a match is live.",
            "database prevents scoring-rule changes during a live match",
        )
        record_test_point("settings-rpc-point-2")
        record_test_point("settings-rpc-point-3")
        record_test_point("settings-rpc-point-4")
        completed_game_match = run_sql(
            "SELECT status || '|' || current_game FROM public.matches WHERE id = "
            f"'{match_id}'::uuid;"
        )
        assert_equal(completed_game_match.strip().splitlines()[-1], "completed|2",
                     "database rules record match completion and current game")
        undo_result = role_test(
            "authenticated", ACTORS["scorer"],
            "SELECT public.undo_last_match_point("
            f"'{match_id}'::uuid, 'settings-rpc-undo-1') ->> 'type';",
        )
        assert_equal(undo_result.strip().splitlines()[-1], "point_undone",
                     "undo is persisted as an append-only event")
        restored_score = run_sql(
            "SELECT m.status || '|' || g.side_a_score || '|' || g.side_b_score || '|' || g.is_completed "
            "FROM public.matches m JOIN public.match_games g ON g.match_id = m.id "
            f"WHERE m.id = '{match_id}'::uuid AND g.game_number = 2;"
        )
        assert_equal(restored_score.strip().splitlines()[-1], "live|1|0|false",
                     "undo restores the authoritative match and game state")

        print("\n[7/7] Checking PostgREST grants and role-specific access...")
        grants = run_sql(
            """
            SELECT has_table_privilege('anon', 'public.profiles', 'SELECT')::text,
                   has_column_privilege('anon', 'public.profiles', 'email', 'SELECT')::text,
                   has_column_privilege('anon', 'public.profiles', 'phone', 'SELECT')::text,
                   has_table_privilege('anon', 'public.public_profiles', 'SELECT')::text,
                   has_table_privilege('anon', 'public.players', 'SELECT')::text,
                   has_column_privilege('anon', 'public.players', 'email', 'SELECT')::text,
                   has_column_privilege('anon', 'public.players', 'phone', 'SELECT')::text,
                   has_column_privilege('anon', 'public.players', 'date_of_birth', 'SELECT')::text,
                   has_table_privilege('anon', 'public.public_players', 'SELECT')::text,
                   (SELECT count(*)::text FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'public_profiles'
                      AND column_name IN ('email', 'phone')),
                   (SELECT count(*)::text FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'public_players'
                      AND column_name IN ('email', 'phone', 'date_of_birth')),
                   has_column_privilege('authenticated', 'public.players', 'email', 'SELECT')::text,
                   has_column_privilege('authenticated', 'public.players', 'date_of_birth', 'SELECT')::text,
                   has_table_privilege('authenticated', 'public.players', 'SELECT')::text,
                   has_table_privilege('authenticated', 'public.admin_player_contacts', 'SELECT')::text,
                   (SELECT count(*)::text FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'public_profiles'
                      AND column_name = 'role');
            """
        ).strip()
        assert_equal(
            grants,
            "false|false|false|true|false|false|false|false|true|0|0"
            "|false|false|false|true|0",
            "base/view permissions exclude all player and profile PII from client roles (F-01, F-09)",
        )

        player_write_privileges = run_sql(
            """
            SELECT has_table_privilege('authenticated', 'public.players', 'INSERT')::text,
                   has_table_privilege('authenticated', 'public.players', 'UPDATE')::text,
                   has_table_privilege('authenticated', 'public.players', 'DELETE')::text,
                   has_table_privilege('anon', 'public.players', 'INSERT')::text,
                   has_table_privilege('anon', 'public.players', 'UPDATE')::text,
                   has_table_privilege('anon', 'public.players', 'DELETE')::text,
                   has_column_privilege('authenticated', 'public.players', 'full_name', 'INSERT')::text,
                   has_column_privilege('authenticated', 'public.players', 'city', 'UPDATE')::text,
                   has_column_privilege('authenticated', 'public.players', 'email', 'INSERT')::text,
                   has_column_privilege('authenticated', 'public.players', 'email', 'UPDATE')::text,
                   has_column_privilege('authenticated', 'public.players', 'phone', 'INSERT')::text,
                   has_column_privilege('authenticated', 'public.players', 'phone', 'UPDATE')::text,
                   has_column_privilege('authenticated', 'public.players', 'date_of_birth', 'INSERT')::text,
                   has_column_privilege('authenticated', 'public.players', 'date_of_birth', 'UPDATE')::text;
            """
        ).strip()
        assert_equal(
            player_write_privileges,
            "false|false|true|false|false|false|true|true"
            "|false|false|false|false|false|false",
            "player writes are column-limited, PII writes are revoked, and DELETE remains granted",
        )

        anon_profiles = role_test(
            "anon",
            "00000000-0000-0000-0000-000000000000",
            "SELECT count(*) FROM public.public_profiles;",
        )
        assert_equal(anon_profiles.strip().splitlines()[-1], "0",
                     "anon cannot enumerate a user directory through public_profiles (F-09)")
        role_test(
            "anon",
            "00000000-0000-0000-0000-000000000000",
            "SELECT role FROM public.public_profiles LIMIT 1;",
            expected_error="column",
        )
        print("  PASS: public_profiles exposes no directory and no role column to anon (F-09)")
        for column in ("email", "phone"):
            role_test(
                "anon",
                "00000000-0000-0000-0000-000000000000",
                f"SELECT {column} FROM public.profiles LIMIT 1;",
                expected_error="permission denied",
            )
        print("  PASS: anon cannot query profile email or phone through the base table")
        anon_players = role_test(
            "anon",
            "00000000-0000-0000-0000-000000000000",
            "SELECT id, full_name, player_identifier FROM public.public_players "
            "ORDER BY player_identifier;",
        )
        assert_contains(anon_players, "f1111111-1111-1111-1111-111111111111|Player One|P-1",
                        "anon can read safe fields for public-tournament players")
        assert_not_contains(anon_players, "f2222222-2222-2222-2222-222222222222",
                            "anon cannot read players from private tournaments")
        for column in ("email", "phone", "date_of_birth"):
            role_test(
                "anon",
                "00000000-0000-0000-0000-000000000000",
                f"SELECT {column} FROM public.players LIMIT 1;",
                expected_error="permission denied",
            )
        role_test(
            "anon",
            "00000000-0000-0000-0000-000000000000",
            "SELECT email FROM public.public_players LIMIT 1;",
            expected_error="column",
        )
        print("  PASS: anon cannot access player contact or birth-date fields through base table or view")

        anon_public_counts = role_test(
            "anon",
            "00000000-0000-0000-0000-000000000000",
            """
            SELECT 'tournaments', count(*) FROM public.tournaments
            UNION ALL SELECT 'categories', count(*) FROM public.tournament_categories
            UNION ALL SELECT 'teams', count(*) FROM public.teams
            UNION ALL SELECT 'team_players', count(*) FROM public.team_players
            UNION ALL SELECT 'registrations', count(*) FROM public.tournament_registrations
            UNION ALL SELECT 'courts', count(*) FROM public.courts
            UNION ALL SELECT 'matches', count(*) FROM public.matches
            UNION ALL SELECT 'match_participants', count(*) FROM public.match_participants
            UNION ALL SELECT 'match_games', count(*) FROM public.match_games
            UNION ALL SELECT 'score_events', count(*) FROM public.score_events
            UNION ALL SELECT 'commentaries', count(*) FROM public.commentaries
            ORDER BY 1;
            """,
        )
        for expected_row in (
            "categories|1",
            "courts|2",
            "matches|1",
            "registrations|2",
            "team_players|1",
            "teams|2",
            "tournaments|1",
            "match_participants|1",
            "match_games|1",
            "score_events|1",
            "commentaries|1",
        ):
            assert_contains(anon_public_counts, expected_row,
                            "anon can read only explicitly published tournament records")
        anon_audit = role_test(
            "anon",
            "00000000-0000-0000-0000-000000000000",
            "SELECT count(*) FROM public.audit_logs "
            "WHERE id = '99999999-9999-9999-9999-999999999999';",
            expected_error="permission denied",
        )
        assert_contains(
            anon_audit,
            "permission denied",
            "anon has no audit_logs SELECT grant",
        )

        spectator_update = role_test(
            "authenticated",
            ACTORS["spectator"],
            "UPDATE public.profiles SET full_name = 'Changed' "
            "WHERE id = '55555555-5555-5555-5555-555555555555';",
        )
        assert_contains(spectator_update, "UPDATE 0", "spectator cannot update own profile")
        spectator_writes = role_test(
            "authenticated",
            ACTORS["spectator"],
            "INSERT INTO public.tournaments "
            "(name, slug, venue, city, organizer, start_date, end_date) "
            "VALUES ('Blocked', 'blocked-spectator', 'V', 'C', 'O', '2026-11-20', '2026-11-25');",
            expected_error="row-level security",
        )
        assert_contains(spectator_writes, "row-level security", "spectator cannot insert application data")
        spectator_delete = role_test(
            "authenticated",
            ACTORS["spectator"],
            "DELETE FROM public.tournaments WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';",
        )
        assert_contains(spectator_delete, "DELETE 0", "spectator cannot delete application data")
        spectator_audit = role_test(
            "authenticated",
            ACTORS["spectator"],
            "SELECT count(*) FROM public.audit_logs "
            "WHERE id = '99999999-9999-9999-9999-999999999999';",
        )
        assert_equal(spectator_audit.strip().splitlines()[-1], "0", "spectator cannot read known audit row")

        # F-02: authenticated spectators cannot read ANY private tournament data.
        spectator_private = role_test(
            "authenticated",
            ACTORS["spectator"],
            """
            SELECT 'tournaments', count(*) FROM public.tournaments
              WHERE NOT is_public
            UNION ALL SELECT 'categories', count(*) FROM public.tournament_categories
              WHERE tournament_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
            UNION ALL SELECT 'teams', count(*) FROM public.teams
              WHERE tournament_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
            UNION ALL SELECT 'registrations', count(*) FROM public.tournament_registrations
              WHERE tournament_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
            UNION ALL SELECT 'courts', count(*) FROM public.courts
              WHERE tournament_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
            UNION ALL SELECT 'matches', count(*) FROM public.matches
              WHERE tournament_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
            UNION ALL SELECT 'participants', count(*) FROM public.match_participants
              WHERE match_id = 'd2222222-2222-2222-2222-222222222222'
            UNION ALL SELECT 'games', count(*) FROM public.match_games
              WHERE match_id = 'd2222222-2222-2222-2222-222222222222'
            UNION ALL SELECT 'score_events', count(*) FROM public.score_events
              WHERE match_id = 'd2222222-2222-2222-2222-222222222222'
            UNION ALL SELECT 'commentaries', count(*) FROM public.commentaries
              WHERE match_id = 'd2222222-2222-2222-2222-222222222222'
            ORDER BY 1;
            """,
        )
        for zero_row in (
            "categories|0",
            "commentaries|0",
            "courts|0",
            "games|0",
            "matches|0",
            "participants|0",
            "registrations|0",
            "score_events|0",
            "teams|0",
            "tournaments|0",
        ):
            assert_contains(spectator_private, zero_row,
                            f"authenticated spectator cannot read private tournament data ({zero_row.split('|')[0]})")
        spectator_public_read = role_test(
            "authenticated",
            ACTORS["spectator"],
            "SELECT count(*) FROM public.matches "
            "WHERE tournament_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';",
        )
        assert_equal(spectator_public_read.strip().splitlines()[-1], "1",
                     "authenticated spectator still reads published tournament fixtures")
        spectator_own_profile_view = role_test(
            "authenticated",
            ACTORS["spectator"],
            "SELECT id, full_name FROM public.public_profiles;",
        )
        assert_contains(spectator_own_profile_view, "Fan Spectator",
                        "authenticated spectator sees only own row through public_profiles (F-09)")
        # F-01: spectators have zero players rows and no PII column grants.
        spectator_players_hidden = role_test(
            "authenticated",
            ACTORS["spectator"],
            "SELECT count(*) FROM public.players;",
        )
        assert_equal(spectator_players_hidden.strip().splitlines()[-1], "0",
                     "authenticated spectator has no players base-table rows (F-01)")
        spectator_pii = role_test(
            "authenticated",
            ACTORS["spectator"],
            "SELECT email FROM public.players LIMIT 1;",
            expected_error="permission denied",
        )
        spectator_is_public_flip = role_test(
            "authenticated",
            ACTORS["spectator"],
            "UPDATE public.tournaments SET is_public = true "
            "WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';",
        )
        assert_contains(spectator_is_public_flip, "UPDATE 0",
                        "spectator cannot publish a private tournament")
        spectator_ghost_insert = role_test(
            "authenticated",
            ACTORS["spectator"],
            "INSERT INTO public.profiles (id, full_name) "
            "VALUES ('66666666-6666-6666-6666-666666666666', 'Ghost');",
            expected_error="row-level security",
        )
        assert_contains(spectator_ghost_insert, "row-level security",
                        "spectator cannot insert profiles (signup is trigger-only)")

        scorer_match = role_test(
            "authenticated",
            ACTORS["scorer"],
            "UPDATE public.matches SET status = 'live', start_time = NOW(), "
            "end_time = NOW(), current_game = 2, winner_side = 'A' "
            "WHERE id = 'd1111111-1111-1111-1111-111111111111';",
        )
        assert_contains(scorer_match, "UPDATE 1",
                        "scorer can update only permitted scoring and match-state fields")
        # F-06: the SECURITY DEFINER court-sync trigger must set the pointer for a
        # scorer-driven transition (seeded court starts with current_match_id NULL).
        court_pointer = role_test(
            "authenticated",
            ACTORS["scorer"],
            "SELECT current_match_id::text FROM public.courts "
            "WHERE id = 'e1111111-1111-1111-1111-111111111111';",
        )
        assert_contains(court_pointer, "d1111111-1111-1111-1111-111111111111",
                        "scorer live-transition synchronizes courts.current_match_id (F-06)")
        scorer_profile = role_test(
            "authenticated",
            ACTORS["scorer"],
            "UPDATE public.profiles SET full_name = 'Official Scorer Updated' "
            "WHERE id = '44444444-4444-4444-4444-444444444444';",
        )
        assert_contains(scorer_profile, "UPDATE 1",
                        "scorer can update own profile (F-11: non-spectator self-service)")
        for mutation in (
            "id = 'd3333333-3333-3333-3333-333333333333'",
            "tournament_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'",
            "category_id = 'cbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'",
            "category = 'womens_singles'",
            "match_type = 'doubles'",
            "round_name = 'Changed Round'",
            "match_number = 2",
            "court_id = 'e2222222-2222-2222-2222-222222222222'",
            "scheduled_time = NOW() + INTERVAL '1 hour'",
            "scorer_id = NULL",
            "scorer_name = 'Reassigned Scorer'",
            "created_at = NOW() - INTERVAL '1 day'",
        ):
            blocked = role_test(
                "authenticated",
                ACTORS["scorer"],
                "UPDATE public.matches SET " + mutation
                + " WHERE id = 'd1111111-1111-1111-1111-111111111111';",
                expected_error="Scorers may update only match status, start/end time, current game, and winner",
            )
            assert_contains(blocked, "Scorers may update only match status",
                            f"scorer cannot mutate protected field {mutation.split(' = ')[0]}")

        unassigned_match = role_test(
            "authenticated",
            ACTORS["scorer"],
            "UPDATE public.matches SET status = 'live' "
            "WHERE id = 'd2222222-2222-2222-2222-222222222222';",
        )
        assert_contains(unassigned_match, "UPDATE 0", "scorer cannot update unassigned match")
        scorer_court = role_test(
            "authenticated",
            ACTORS["scorer"],
            "UPDATE public.courts SET is_available = false "
            "WHERE id = 'e1111111-1111-1111-1111-111111111111';",
        )
        assert_contains(scorer_court, "UPDATE 0", "scorer cannot directly update court assignment")

        score_insert = role_test(
            "authenticated",
            ACTORS["scorer"],
            """
            INSERT INTO public.score_events
              (match_id, event_number, game_number, type, side_a_score, side_b_score,
               server_side, server_court, description)
            VALUES ('d1111111-1111-1111-1111-111111111111', 2, 1, 'point_awarded',
                    1, 0, 'A', 'right', 'Authorized point');
            """,
        )
        assert_contains(score_insert, "INSERT 0 1", "scorer can record score event on assigned match")
        score_denied = role_test(
            "authenticated",
            ACTORS["scorer"],
            """
            INSERT INTO public.score_events
              (match_id, event_number, game_number, type, side_a_score, side_b_score,
               server_side, server_court, description)
            VALUES ('d2222222-2222-2222-2222-222222222222', 1, 1, 'point_awarded',
                    1, 0, 'A', 'right', 'Unauthorized point');
            """,
            expected_error="row-level security",
        )
        assert_contains(score_denied, "row-level security", "scorer cannot record event on unassigned match")

        commentary_insert = role_test(
            "authenticated",
            ACTORS["scorer"],
            """
            INSERT INTO public.commentaries
              (match_id, game_number, score_snapshot, text, type, created_by)
            VALUES ('d1111111-1111-1111-1111-111111111111', 1, '1-0',
                    'Authorized commentary', 'manual',
                    '44444444-4444-4444-4444-444444444444');
            """,
        )
        assert_contains(commentary_insert, "INSERT 0 1", "scorer can record commentary on assigned match")
        commentary_denied = role_test(
            "authenticated",
            ACTORS["scorer"],
            """
            INSERT INTO public.commentaries
              (match_id, game_number, score_snapshot, text, type, created_by)
            VALUES ('d2222222-2222-2222-2222-222222222222', 1, '0-0',
                    'Unauthorized commentary', 'manual',
                    '44444444-4444-4444-4444-444444444444');
            """,
            expected_error="row-level security",
        )
        assert_contains(commentary_denied, "row-level security",
                        "scorer cannot record commentary on unassigned match")
        scorer_audit = role_test(
            "authenticated",
            ACTORS["scorer"],
            "SELECT count(*) FROM public.audit_logs "
            "WHERE id = '99999999-9999-9999-9999-999999999999';",
        )
        assert_equal(scorer_audit.strip().splitlines()[-1], "0", "scorer cannot read known audit row")

        # F-01: scorers see only participants of assigned matches, and never PII.
        scorer_player_visible = role_test(
            "authenticated",
            ACTORS["scorer"],
            "SELECT full_name FROM public.players "
            "WHERE id = 'f1111111-1111-1111-1111-111111111111';",
        )
        assert_contains(scorer_player_visible, "Player One",
                        "scorer can read participants of assigned matches")
        scorer_player_foreign = role_test(
            "authenticated",
            ACTORS["scorer"],
            "SELECT count(*) FROM public.players "
            "WHERE id = 'f2222222-2222-2222-2222-222222222222';",
        )
        assert_equal(scorer_player_foreign.strip().splitlines()[-1], "0",
                     "scorer cannot read players outside assigned matches")
        scorer_pii = role_test(
            "authenticated",
            ACTORS["scorer"],
            "SELECT email FROM public.players "
            "WHERE id = 'f1111111-1111-1111-1111-111111111111';",
            expected_error="permission denied",
        )
        scorer_private_read = role_test(
            "authenticated",
            ACTORS["scorer"],
            "SELECT count(*) FROM public.matches "
            "WHERE tournament_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';",
        )
        assert_equal(scorer_private_read.strip().splitlines()[-1], "0",
                     "scorer cannot read matches of tournaments without assigned fixtures (F-02)")
        scorer_public_read = role_test(
            "authenticated",
            ACTORS["scorer"],
            "SELECT count(*) FROM public.matches "
            "WHERE tournament_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';",
        )
        assert_equal(scorer_public_read.strip().splitlines()[-1], "1",
                     "scorer reads fixtures of their assigned tournament")
        scorer_games_insert = role_test(
            "authenticated",
            ACTORS["scorer"],
            "INSERT INTO public.match_games (match_id, game_number) "
            "VALUES ('d1111111-1111-1111-1111-111111111111', 2);",
        )
        assert_contains(scorer_games_insert, "INSERT 0 1",
                        "scorer can create games for assigned match")
        scorer_games_delete = role_test(
            "authenticated",
            ACTORS["scorer"],
            "DELETE FROM public.match_games WHERE match_id = 'd1111111-1111-1111-1111-111111111111';",
        )
        assert_contains(scorer_games_delete, "DELETE 0",
                        "scorer cannot delete games (no DELETE policy)")
        scorer_score_update = role_test(
            "authenticated",
            ACTORS["scorer"],
            "UPDATE public.score_events SET description = 'Tampered' "
            "WHERE match_id = 'd1111111-1111-1111-1111-111111111111';",
            expected_error="permission denied",
        )
        assert_contains(scorer_score_update, "permission denied",
                        "scorer has no UPDATE grant on append-only score events")
        scorer_commentary_update = role_test(
            "authenticated",
            ACTORS["scorer"],
            "UPDATE public.commentaries SET text = 'Tampered' "
            "WHERE match_id = 'd1111111-1111-1111-1111-111111111111';",
        )
        assert_contains(scorer_commentary_update, "UPDATE 0",
                        "scorer cannot edit existing commentary (no UPDATE policy)")
        scorer_score_delete = role_test(
            "authenticated",
            ACTORS["scorer"],
            "DELETE FROM public.score_events WHERE match_id = 'd1111111-1111-1111-1111-111111111111';",
            expected_error="permission denied",
        )
        assert_contains(scorer_score_delete, "permission denied",
                        "scorer has no DELETE grant on append-only score events")
        # F-06 completion path: leaving live status must clear the court pointer.
        scorer_complete = role_test(
            "authenticated",
            ACTORS["scorer"],
            "UPDATE public.matches SET status = 'completed', end_time = NOW() "
            "WHERE id = 'd1111111-1111-1111-1111-111111111111';",
        )
        assert_contains(scorer_complete, "UPDATE 1", "scorer can complete assigned match")
        court_cleared = role_test(
            "authenticated",
            ACTORS["scorer"],
            "SELECT COALESCE(current_match_id::text, 'none') FROM public.courts "
            "WHERE id = 'e1111111-1111-1111-1111-111111111111';",
        )
        assert_equal(court_cleared.strip().splitlines()[-1], "none",
                     "scorer completion clears courts.current_match_id (F-06)")

        admin_tournament = role_test(
            "authenticated",
            ACTORS["admin1"],
            "UPDATE public.tournaments SET venue = 'Updated Stadium' "
            "WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';",
        )
        assert_contains(admin_tournament, "UPDATE 1", "administrator can update owned tournament")
        foreign_tournament = role_test(
            "authenticated",
            ACTORS["admin1"],
            "UPDATE public.tournaments SET venue = 'Hijacked' "
            "WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';",
        )
        assert_contains(foreign_tournament, "UPDATE 0", "administrator cannot update foreign tournament")

        team_allowed = role_test(
            "authenticated",
            ACTORS["admin1"],
            """
            INSERT INTO public.teams (name, tournament_id, category)
            VALUES ('Admin 1 Team', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'mens_doubles');
            """,
        )
        assert_contains(team_allowed, "INSERT 0 1", "administrator can create team in owned tournament")
        team_denied = role_test(
            "authenticated",
            ACTORS["admin1"],
            """
            INSERT INTO public.teams (name, tournament_id, category)
            VALUES ('Foreign Team', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'mens_doubles');
            """,
            expected_error="row-level security",
        )
        assert_contains(team_denied, "row-level security", "administrator cannot create team in foreign tournament")

        team_player_allowed = role_test(
            "authenticated",
            ACTORS["admin1"],
            "INSERT INTO public.team_players (team_id, player_id) VALUES "
            "('a1111111-1111-1111-1111-111111111111', "
            "'f4444444-4444-4444-4444-444444444444');",
        )
        assert_contains(team_player_allowed, "INSERT 0 1",
                        "administrator can add an unattached player to owned team")
        team_player_denied = role_test(
            "authenticated",
            ACTORS["admin1"],
            "INSERT INTO public.team_players (team_id, player_id) VALUES "
            "('a2222222-2222-2222-2222-222222222222', "
            "'f2222222-2222-2222-2222-222222222222');",
            expected_error="row-level security",
        )
        assert_contains(team_player_denied, "row-level security",
                        "administrator cannot bind a player actively registered in a foreign tournament (F-03)")

        # SECURITY HARDENING: has_foreign_active_registration is the only helper
        # resolving registration rows outside RLS; it must refuse every caller
        # that is not an authenticated tournament administrator acting with
        # p_organizer = auth.uid().
        helper_anon = role_test(
            "anon",
            "00000000-0000-0000-0000-000000000000",
            "SELECT public.has_foreign_active_registration(" 
            "'f2222222-2222-2222-2222-222222222222', " 
            "'00000000-0000-0000-0000-000000000000');",
            expected_error="permission denied",
        )
        helper_spectator = role_test(
            "authenticated",
            ACTORS["spectator"],
            "SELECT public.has_foreign_active_registration(" 
            "'f2222222-2222-2222-2222-222222222222', auth.uid());",
            expected_error="Unauthorized: has_foreign_active_registration",
        )
        helper_scoped = role_test(
            "authenticated",
            ACTORS["admin1"],
            "SELECT public.has_foreign_active_registration(" 
            "'f2222222-2222-2222-2222-222222222222', " 
            "'33333333-3333-3333-3333-333333333333');",
            expected_error="Unauthorized: has_foreign_active_registration",
        )
        helper_own_foreign = role_test(
            "authenticated",
            ACTORS["admin1"],
            "SELECT public.has_foreign_active_registration(" 
            "'f2222222-2222-2222-2222-222222222222', auth.uid());",
        )
        assert_equal(helper_own_foreign.strip().splitlines()[-1], "t",
                     "admin own-organizer check detects foreign-registered player")
        helper_own_local = role_test(
            "authenticated",
            ACTORS["admin1"],
            "SELECT public.has_foreign_active_registration(" 
            "'f1111111-1111-1111-1111-111111111111', auth.uid());",
        )
        assert_equal(helper_own_local.strip().splitlines()[-1], "f",
                     "admin own-organizer check clears own-tournament player")
        helper_privs = run_sql(
            """
            SELECT has_function_privilege('anon',
                     'public.has_foreign_active_registration(uuid,uuid)', 'EXECUTE')::text
            UNION ALL
            SELECT has_function_privilege('service_role',
                     'public.has_foreign_active_registration(uuid,uuid)', 'EXECUTE')::text
            UNION ALL
            SELECT has_function_privilege('authenticated',
                     'public.has_foreign_active_registration(uuid,uuid)', 'EXECUTE')::text;
            """
        ).strip()
        assert_equal(helper_privs, "false\nfalse\ntrue",
                     "EXECUTE on helper granted to authenticated only (revoked from PUBLIC/anon)")
        print("  PASS: helper function execution security (anon/spectator/foreign-organizer denials)")
        team_player_denied = role_test(
            "authenticated",
            ACTORS["admin1"],
            "INSERT INTO public.team_players (team_id, player_id) VALUES "
            "('b1111111-1111-1111-1111-111111111111', "
            "'f1111111-1111-1111-1111-111111111111');",
            expected_error="row-level security",
        )
        assert_contains(team_player_denied, "row-level security",
                        "administrator cannot add player to foreign team")

        player_allowed = role_test(
            "authenticated",
            ACTORS["admin1"],
            "UPDATE public.players SET city = 'Updated Pune' "
            "WHERE id = 'f1111111-1111-1111-1111-111111111111';",
        )
        assert_contains(player_allowed, "UPDATE 1", "administrator can update player used only in owned tournament")
        admin_player_insert = role_test(
            "authenticated",
            ACTORS["admin1"],
            "INSERT INTO public.players "
            "(id, full_name, gender, city, player_identifier) "
            "VALUES ('f6666666-6666-6666-6666-666666666666', "
            "'Admin Created', 'female', 'Pune', 'P-6');",
            expected_error="row-level security",
        )
        assert_contains(
            admin_player_insert,
            "row-level security",
            "existing players_insert_policy continues to restrict direct player creation to Super Admins",
        )
        for column, value in (
            ("email", "'new-player@example.test'"),
            ("phone", "'+15550000006'"),
            ("date_of_birth", "'2000-06-06'"),
        ):
            pii_insert = role_test(
                "authenticated",
                ACTORS["admin1"],
                "INSERT INTO public.players "
                f"(id, full_name, gender, city, player_identifier, {column}) "
                f"VALUES ('f6666666-6666-6666-6666-666666666666', "
                f"'Admin Created', 'female', 'Pune', 'P-6', {value});",
                expected_error="permission denied",
            )
            assert_contains(
                pii_insert,
                "permission denied",
                f"Tournament Admin cannot INSERT player {column}",
            )
            pii_update = role_test(
                "authenticated",
                ACTORS["admin1"],
                f"UPDATE public.players SET {column} = {value} "
                "WHERE id = 'f1111111-1111-1111-1111-111111111111';",
                expected_error="permission denied",
            )
            assert_contains(
                pii_update,
                "permission denied",
                f"Tournament Admin cannot UPDATE player {column}",
            )

        scorer_player_insert = role_test(
            "authenticated",
            ACTORS["scorer"],
            "INSERT INTO public.players "
            "(id, full_name, gender, city, player_identifier) "
            "VALUES ('f7777777-7777-7777-7777-777777777777', "
            "'Scorer Created', 'female', 'Pune', 'P-7');",
            expected_error="row-level security",
        )
        assert_contains(
            scorer_player_insert,
            "row-level security",
            "scorer cannot create players under the existing INSERT policy",
        )
        scorer_player_update = role_test(
            "authenticated",
            ACTORS["scorer"],
            "UPDATE public.players SET city = 'Scorer Changed' "
            "WHERE id = 'f1111111-1111-1111-1111-111111111111';",
        )
        assert_contains(
            scorer_player_update,
            "UPDATE 0",
            "scorer cannot modify players, including players in assigned matches",
        )
        scorer_player_delete = role_test(
            "authenticated",
            ACTORS["scorer"],
            "DELETE FROM public.players "
            "WHERE id = 'f1111111-1111-1111-1111-111111111111';",
        )
        assert_contains(
            scorer_player_delete,
            "DELETE 0",
            "scorer DELETE remains filtered by the existing player DELETE policy",
        )
        admin_player_delete = role_test(
            "authenticated",
            ACTORS["admin1"],
            "DELETE FROM public.players "
            "WHERE id = 'f2222222-2222-2222-2222-222222222222';",
        )
        assert_contains(
            admin_player_delete,
            "DELETE 0",
            "Tournament Admin DELETE remains scoped by the existing player DELETE policy",
        )
        player_denied = role_test(
            "authenticated",
            ACTORS["admin1"],
            "UPDATE public.players SET city = 'Hijacked' "
            "WHERE id = 'f2222222-2222-2222-2222-222222222222';",
        )
        assert_contains(player_denied, "UPDATE 0", "administrator cannot update player in foreign tournament")
        shared_player_denied = role_test(
            "authenticated",
            ACTORS["admin1"],
            "UPDATE public.players SET city = 'Cross-tournament change' "
            "WHERE id = 'f3333333-3333-3333-3333-333333333333';",
        )
        assert_contains(shared_player_denied, "UPDATE 0",
                        "administrator cannot modify player associated with a foreign tournament")

        admin_audit = role_test(
            "authenticated",
            ACTORS["admin1"],
            "SELECT count(*) FROM public.audit_logs "
            "WHERE id = '99999999-9999-9999-9999-999999999999';",
        )
        assert_equal(admin_audit.strip().splitlines()[-1], "0", "tournament admin cannot read known audit row")

        # F-01: admin PII access is via admin_player_contacts and scoped to owned
        # tournaments; the base table never exposes PII columns.
        admin_pii = role_test(
            "authenticated",
            ACTORS["admin1"],
            "SELECT email FROM public.admin_player_contacts "
            "WHERE id = 'f1111111-1111-1111-1111-111111111111';",
        )
        assert_contains(admin_pii, "player1@example.test",
                        "tournament admin can read PII of players in owned tournaments (F-01)")
        admin_pii_foreign = role_test(
            "authenticated",
            ACTORS["admin1"],
            "SELECT count(*) FROM public.admin_player_contacts "
            "WHERE id = 'f2222222-2222-2222-2222-222222222222';",
        )
        assert_equal(admin_pii_foreign.strip().splitlines()[-1], "0",
                     "tournament admin cannot read PII of players in foreign tournaments (F-01)")
        admin_pii_base = role_test(
            "authenticated",
            ACTORS["admin1"],
            "SELECT email FROM public.players "
            "WHERE id = 'f1111111-1111-1111-1111-111111111111';",
            expected_error="permission denied",
        )
        admin_shared_pii = role_test(
            "authenticated",
            ACTORS["admin1"],
            "SELECT count(*) FROM public.admin_player_contacts "
            "WHERE id = 'f3333333-3333-3333-3333-333333333333';",
        )
        assert_equal(admin_shared_pii.strip().splitlines()[-1], "1",
                     "tournament admin can read PII of a player shared with owned tournament")
        admin_foreign_read = role_test(
            "authenticated",
            ACTORS["admin1"],
            "SELECT count(*) FROM public.matches "
            "WHERE tournament_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';",
        )
        assert_equal(admin_foreign_read.strip().splitlines()[-1], "0",
                     "administrator cannot read foreign private tournament data (F-02)")
        admin_category_denied = role_test(
            "authenticated",
            ACTORS["admin1"],
            "INSERT INTO public.tournament_categories (tournament_id, category, name) "
            "VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'womens_doubles', 'Illegal Category');",
            expected_error="row-level security",
        )
        admin_match_denied = role_test(
            "authenticated",
            ACTORS["admin1"],
            "INSERT INTO public.matches (tournament_id, category_id, category, match_type, "
            "round_name, match_number, scheduled_time) "
            "VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'cbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', "
            "'mens_singles', 'singles', 'Round 1', 2, NOW());",
            expected_error="row-level security",
        )
        admin_registration_denied = role_test(
            "authenticated",
            ACTORS["admin1"],
            "INSERT INTO public.tournament_registrations (tournament_id, category_id, player_id, "
            "registration_type) VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', "
            "'cbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'f4444444-4444-4444-4444-444444444444', 'singles');",
            expected_error="row-level security",
        )
        admin_court_denied = role_test(
            "authenticated",
            ACTORS["admin1"],
            "INSERT INTO public.courts (tournament_id, name, court_number) "
            "VALUES ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Foreign Court', 1);",
            expected_error="row-level security",
        )
        admin_match_delete = role_test(
            "authenticated",
            ACTORS["admin1"],
            "DELETE FROM public.matches "
            "WHERE tournament_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';",
        )
        assert_contains(admin_match_delete, "DELETE 0",
                        "administrator cannot delete foreign tournament matches")
        admin_self_profile = role_test(
            "authenticated",
            ACTORS["admin1"],
            "UPDATE public.profiles SET full_name = 'Tournament Admin One Updated' "
            "WHERE id = '22222222-2222-2222-2222-222222222222';",
        )
        assert_contains(admin_self_profile, "UPDATE 1",
                        "tournament admin can update own profile")
        admin_elevation = role_test(
            "authenticated",
            ACTORS["admin1"],
            "UPDATE public.profiles SET role = 'super_admin' "
            "WHERE id = '22222222-2222-2222-2222-222222222222';",
            expected_error="Unauthorized: Role modification is restricted",
        )
        assert_contains(admin_elevation, "Unauthorized: Role modification is restricted",
                        "tournament admin cannot elevate own role (F-05)")
        admin_transfer = role_test(
            "authenticated",
            ACTORS["admin1"],
            "UPDATE public.tournaments SET organizer_id = '33333333-3333-3333-3333-333333333333' "
            "WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';",
            expected_error="row-level security",
        )
        assert_contains(admin_transfer, "row-level security",
                        "organizer cannot transfer tournament ownership")
        print("  PASS: administrator scoped-ownership and PII regression checks")

        super_audit = role_test(
            "authenticated",
            ACTORS["super_admin"],
            "SELECT count(*) FROM public.audit_logs "
            "WHERE id = '99999999-9999-9999-9999-999999999999';",
        )
        assert_equal(super_audit.strip().splitlines()[-1], "1", "Super Admin can read known audit row")
        super_tournament = role_test(
            "authenticated",
            ACTORS["super_admin"],
            "UPDATE public.tournaments SET status = 'completed' "
            "WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';",
        )
        assert_contains(super_tournament, "UPDATE 1", "Super Admin can update any tournament")

        # F-01: Super Admin has full player access including PII.
        super_player_insert = role_test(
            "authenticated",
            ACTORS["super_admin"],
            "INSERT INTO public.players (id, full_name, gender, city, player_identifier) "
            "VALUES ('f5555555-5555-5555-5555-555555555555', 'Super Created', 'female', 'Delhi', 'P-5');",
        )
        assert_contains(super_player_insert, "INSERT 0 1", "Super Admin can create players")
        super_player_update = role_test(
            "authenticated",
            ACTORS["super_admin"],
            "UPDATE public.players SET city = 'Updated Delhi' "
            "WHERE id = 'f5555555-5555-5555-5555-555555555555';",
        )
        assert_contains(super_player_update, "UPDATE 1", "Super Admin can update non-PII player fields")
        super_player_pii = role_test(
            "authenticated",
            ACTORS["super_admin"],
            "SELECT email FROM public.admin_player_contacts "
            "WHERE id = 'f2222222-2222-2222-2222-222222222222';",
        )
        assert_contains(super_player_pii, "player2@example.test",
                        "Super Admin can read PII of any player (F-01)")
        super_player_delete = role_test(
            "authenticated",
            ACTORS["super_admin"],
            "DELETE FROM public.players WHERE id = 'f5555555-5555-5555-5555-555555555555';",
        )
        assert_contains(super_player_delete, "DELETE 1", "Super Admin can delete players")

        # F-07: role changes performed by the Super Admin are audit logged.
        super_role_change = role_test(
            "authenticated",
            ACTORS["super_admin"],
            "UPDATE public.profiles SET role = 'scorer' "
            "WHERE id = '55555555-5555-5555-5555-555555555555';",
        )
        assert_contains(super_role_change, "UPDATE 1", "Super Admin can change application roles")
        super_role_revert = role_test(
            "authenticated",
            ACTORS["super_admin"],
            "UPDATE public.profiles SET role = 'spectator' "
            "WHERE id = '55555555-5555-5555-5555-555555555555';",
        )
        assert_contains(super_role_revert, "UPDATE 1", "Super Admin can revert application roles")
        super_role_audit = role_test(
            "authenticated",
            ACTORS["super_admin"],
            "SELECT count(*) FROM public.audit_logs "
            "WHERE table_name = 'profiles' AND record_id = '55555555-5555-5555-5555-555555555555';",
        )
        assert_equal(super_role_audit.strip().splitlines()[-1], "2",
                     "both role changes are audit logged (F-07)")
        super_action_audit = role_test(
            "authenticated",
            ACTORS["super_admin"],
            "SELECT count(*) FROM public.audit_logs "
            "WHERE table_name = 'tournaments' AND record_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';",
        )
        action_audit_count = int(super_action_audit.strip().splitlines()[-1])
        if action_audit_count < 1:
            fail("Authenticated organizer actions are not audit logged", super_action_audit)
        print(f"  PASS: RLS-gated organizer actions are audit logged ({action_audit_count} rows)")

        # F-12: service_role must behave like Supabase (BYPASSRLS).
        service_tournaments = run_sql(
            "SET ROLE service_role; SELECT count(*) FROM public.tournaments;"
        )
        assert_equal(service_tournaments.strip().splitlines()[-1], "2",
                     "service_role bypasses RLS and reads private tournaments (F-12)")
        service_audit = run_sql(
            "SET ROLE service_role; SELECT count(*) FROM public.audit_logs "
            "WHERE id = '99999999-9999-9999-9999-999999999999';"
        )
        assert_equal(service_audit.strip().splitlines()[-1], "1",
                     "service_role can read audit logs (BYPASSRLS, F-12)")

        print("  Testing access review and attributed commentary RPCs...")
        role_test(
            "anon", "00000000-0000-0000-0000-000000000000",
            "SELECT id FROM public.access_requests;",
            expected_error="permission denied",
        )
        spectator_request = role_test(
            "authenticated", ACTORS["spectator"],
            "INSERT INTO public.access_requests (id, user_id, requested_role, message) VALUES "
            "('fc000000-0000-0000-0000-000000000001', "
            "'55555555-5555-5555-5555-555555555555', 'tournament_admin', 'Manage the local event');",
        )
        assert_contains(spectator_request, "INSERT 0 1", "a user can submit their own access request")
        approved_request = role_test(
            "authenticated", ACTORS["super_admin"],
            "SELECT public.review_access_request(" 
            "'fc000000-0000-0000-0000-000000000001', 'approved', 'Approved by test') ->> 'status';",
        )
        assert_equal(approved_request.strip().splitlines()[-1], "approved",
                     "Super Admin approval atomically resolves a request")
        promoted_profile = run_sql(
            "SELECT role FROM public.profiles WHERE id = '55555555-5555-5555-5555-555555555555';"
        )
        assert_equal(promoted_profile.strip().splitlines()[-1], "tournament_admin",
                     "approval updates the requesting profile role")
        access_audit = run_sql(
            "SELECT count(*) FROM public.audit_logs WHERE table_name = 'access_requests' "
            "AND record_id = 'fc000000-0000-0000-0000-000000000001';"
        )
        assert_equal(access_audit.strip().splitlines()[-1], "1",
                     "request review is audit logged")

        role_test(
            "authenticated", ACTORS["admin2"],
            "INSERT INTO public.access_requests (id, user_id, requested_role) VALUES "
            "('fc000000-0000-0000-0000-000000000002', "
            "'33333333-3333-3333-3333-333333333333', 'scorer');",
        )
        rejected_request = role_test(
            "authenticated", ACTORS["super_admin"],
            "SELECT public.review_access_request(" 
            "'fc000000-0000-0000-0000-000000000002', 'rejected', NULL) ->> 'status';",
        )
        assert_equal(rejected_request.strip().splitlines()[-1], "rejected",
                     "Super Admin can reject a request without changing the user's role")
        review_self_id = "fc000000-0000-0000-0000-000000000003"
        run_sql(
            "INSERT INTO public.access_requests (id, user_id, requested_role) VALUES "
            f"('{review_self_id}', '{ACTORS['super_admin']}', 'scorer');"
        )
        role_test(
            "authenticated", ACTORS["super_admin"],
            "SELECT public.review_access_request(" 
            f"'{review_self_id}', 'approved', NULL);",
            expected_error="You cannot review your own access request.",
        )

        attributed_commentary = role_test(
            "authenticated", ACTORS["scorer"],
            "SELECT (public.create_match_commentary("
            f"'{match_id}'::uuid, 2, 'G2: 1-0', 'Scorer test message', 'manual')->>'author_name') "
            "|| '|' || (public.create_match_commentary("
            f"'{match_id}'::uuid, 2, 'G2: 1-0', 'Second scorer message', 'manual')->>'id');",
        )
        assert_contains(attributed_commentary, "Official Scorer|",
                        "commentary RPC returns the persisted profile author and unique IDs")

        print("\n" + "=" * 72)
        print("ALL DATABASE SECURITY AND OPERATIONS VALIDATIONS PASSED ON POSTGRESQL 16")
        print("=" * 72)
    finally:
        if container_started:
            inspect = subprocess.run(
                ["docker", "inspect", CONTAINER],
                capture_output=True,
                text=True,
            )
            if inspect.returncode == 0:
                run_process(["docker", "rm", "-f", CONTAINER])
            elif not any(
                marker in inspect.stderr.lower()
                for marker in ("no such object", "no such container")
            ):
                fail("Could not inspect the test container during cleanup", inspect.stdout + inspect.stderr)


if __name__ == "__main__":
    main()
