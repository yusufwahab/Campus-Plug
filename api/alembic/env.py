import sqlalchemy as sa
from sqlalchemy import engine_from_config, pool

import app.models  # noqa: F401  (register tables)
from alembic import context
from app.config import get_settings
from app.db import Base
from app.rls import enable_statements, ensure_roles_statements

config = context.config
config.set_main_option("sqlalchemy.url", get_settings().database_url.replace("%", "%%"))
target_metadata = Base.metadata


def run_migrations_online() -> None:
    connectable = engine_from_config(config.get_section(config.config_ini_section, {}), prefix="sqlalchemy.", poolclass=pool.NullPool)
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata, render_as_batch=connection.dialect.name == "sqlite")
        with context.begin_transaction():
            context.run_migrations()
            if connection.dialect.name == "postgresql":
                # Every table, including ones a later migration adds, gets RLS on and no grants for Supabase's public roles.
                tables = sa.inspect(connection).get_table_names(schema="public")
                for statement in ensure_roles_statements() + enable_statements(tables):
                    connection.execute(sa.text(statement))


run_migrations_online()
