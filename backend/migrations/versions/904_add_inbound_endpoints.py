"""add inbound_endpoints table

Revision ID: 000000904
Revises: 9034709603b6_init_schema
Create Date: 2025-08-15
"""

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '000000904'
down_revision = '9034709603b6_init_schema'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'inbound_endpoints',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('tenant_id', sa.Integer(), nullable=False),
        sa.Column('code', sa.String(length=64), nullable=False),
        sa.Column('token', sa.String(length=64), nullable=False),
        sa.Column('description', sa.String(length=255), nullable=True),
        sa.Column('enabled', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_at', sa.DateTime(), nullable=False, server_default=sa.text('CURRENT_TIMESTAMP')),
    )
    op.create_index('ix_inbound_endpoints_tenant', 'inbound_endpoints', ['tenant_id'])
    op.create_index('ix_inbound_endpoints_code', 'inbound_endpoints', ['code'])


def downgrade() -> None:
    op.drop_index('ix_inbound_endpoints_code', table_name='inbound_endpoints')
    op.drop_index('ix_inbound_endpoints_tenant', table_name='inbound_endpoints')
    op.drop_table('inbound_endpoints')
