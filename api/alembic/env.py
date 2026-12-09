import time

import sqlalchemy as sa
from sqlalchemy import engine_from_config, pool

import app.models  # noqa: F401  (register tables)
from alembic import context
from app.config import get_settings
from app.db import Base
from app.rls import ensure_roles_statements

config = context.config
config.set_main_option("sqlalchemy.url", get_settings().database_url.replace("%", "%%"))
target_metadata = Base.metadata

# Tables in the public schema that do not have row-level security on yet.
_NO_RLS = """
SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity ORDER BY c.relname
"""
# Tables the public Supabase roles can still read or write.
_OPEN_GRANTS = """
SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
  AND (has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE'))
ORDER BY c.relname
"""


def lock_down_public_tables(connectable) -> None:
    """Row-level security on, and no grants for Supabase's public roles, on every table (so a table added later is covered too).

    Runs AFTER the migrations have committed, one short statement at a time. Doing it inside the migration transaction
    deadlocked with the old API instance still serving requests: the migration held exclusive locks while this waited for more.
    Only tables that still need it are touched, so a restart with nothing to do takes no locks. A statement that cannot get its
    lock within 10 seconds is retried, then reported without stopping the start; the next start finishes the job.
    """
    with connectable.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
        conn.execute(sa.text("SET lock_timeout = '10s'"))
        for statement in ensure_roles_statements():
            conn.execute(sa.text(statement))
        statements = [f'ALTER TABLE "{t}" ENABLE ROW LEVEL SECURITY' for (t,) in conn.execute(sa.text(_NO_RLS))]
        statements += [f'REVOKE ALL ON "{t}" FROM anon, authenticated' for (t,) in conn.execute(sa.text(_OPEN_GRANTS))]
        for statement in statements:
            for attempt in range(3):
                try:
                    conn.execute(sa.text(statement))
                    break
                except sa.exc.OperationalError:
                    if attempt < 2:
                        time.sleep(2)
                    else:
                        print(f"WARNING: could not run {statement!r} (table busy). It will be retried on the next start.")


def run_migrations_online() -> None:
    connectable = engine_from_config(config.get_section(config.config_ini_section, {}), prefix="sqlalchemy.", poolclass=pool.NullPool)
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata, render_as_batch=connection.dialect.name == "sqlite")
        with context.begin_transaction():
            context.run_migrations()
        is_postgres = connection.dialect.name == "postgresql"
    if is_postgres:
        lock_down_public_tables(connectable)


run_migrations_online()
