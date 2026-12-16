"""bulk email: campaigns, their recipients and the do-not-email list

Revision ID: 0016
Revises: 0015
"""

import sqlalchemy as sa

from alembic import op

revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "email_campaigns",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("subject", sa.String(200), nullable=False),
        sa.Column("heading", sa.String(200), nullable=False, server_default=""),
        sa.Column("body", sa.Text(), nullable=False, server_default=""),
        sa.Column("cta_label", sa.String(60), nullable=False, server_default=""),
        sa.Column("cta_url", sa.String(500), nullable=False, server_default=""),
        sa.Column("template_key", sa.String(40), nullable=False, server_default=""),
        sa.Column("audience", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(12), nullable=False, server_default="sending"),
        sa.Column("reason", sa.String(300), nullable=False, server_default=""),
        sa.Column("created_by_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True)),
    )
    op.create_index("ix_email_campaigns_status", "email_campaigns", ["status"])
    op.create_index("ix_email_campaigns_created_at", "email_campaigns", ["created_at"])
    op.create_table(
        "email_recipients",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("campaign_id", sa.Integer(), sa.ForeignKey("email_campaigns.id"), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("name", sa.String(120), nullable=False, server_default=""),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id")),
        sa.Column("status", sa.String(10), nullable=False, server_default="queued"),
        sa.Column("error", sa.String(200), nullable=False, server_default=""),
        sa.Column("sent_at", sa.DateTime(timezone=True)),
    )
    op.create_index("ix_email_recipients_campaign_id", "email_recipients", ["campaign_id"])
    op.create_index("ix_email_recipients_status", "email_recipients", ["status"])
    op.create_index("ix_email_recipients_sent_at", "email_recipients", ["sent_at"])
    op.create_table(
        "email_suppressions",
        sa.Column("email", sa.String(255), primary_key=True),
        sa.Column("reason", sa.String(20), nullable=False, server_default="unsubscribed"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("email_suppressions")
    op.drop_table("email_recipients")
    op.drop_table("email_campaigns")
