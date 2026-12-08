"""Row-level security for the Postgres database (Supabase or any other Postgres).

The API is the only path to the data: it connects with an owner role that bypasses RLS. Turning RLS on for every table
with no policy, and revoking grants from Supabase's `anon` and `authenticated` roles, means nothing can be read or
written through Supabase's own auto-generated REST API even if its public key leaks.

alembic/env.py applies this to every table in the public schema after each `alembic upgrade`, so a table added by a later
migration is locked down the same way without anyone remembering to do it (tables from 0009 and 0010 were once missed).
"""


def enable_statements(tables: list[str]) -> list[str]:
    out: list[str] = []
    for table in sorted(tables):
        out.append(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY')
        out.append(f'REVOKE ALL ON "{table}" FROM anon, authenticated')
    return out


def disable_statements(tables: list[str]) -> list[str]:
    return [f'ALTER TABLE "{t}" DISABLE ROW LEVEL SECURITY' for t in sorted(tables)]


def ensure_roles_statements() -> list[str]:
    """Plain Postgres has no Supabase roles; create them (no login) so the REVOKE statements work everywhere."""
    return [
        f"DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{role}') THEN CREATE ROLE {role} NOLOGIN; END IF; END $$"  # noqa: S608 (fixed role names)
        for role in ("anon", "authenticated")
    ]
