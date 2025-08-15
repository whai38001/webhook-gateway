"""init schema

Revision ID: 9034709603b6
Revises: 
Create Date: 2025-08-15 11:33:00

"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = '9034709603b6'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Initial schema handled by SQLAlchemy create_all in app startup.
    # This revision marks the base version for Alembic.
    pass


def downgrade() -> None:
    pass
