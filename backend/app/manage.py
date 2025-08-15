from __future__ import annotations

import os
import subprocess
import sys

BASE = os.path.dirname(os.path.dirname(__file__))
ALEMBIC_INI = os.path.join(BASE, 'alembic.ini')


def run(*args: str) -> int:
    return subprocess.call(list(args), cwd=BASE)


def upgrade(revision: str = 'head') -> int:
    env = os.environ.copy()
    return run('alembic', '-c', ALEMBIC_INI, 'upgrade', revision)


def revision_autogen(message: str = 'auto') -> int:
    return run('alembic', '-c', ALEMBIC_INI, 'revision', '--autogenerate', '-m', message)


if __name__ == '__main__':
    cmd = sys.argv[1:] or ['upgrade']
    if cmd[0] == 'upgrade':
        sys.exit(upgrade(*(cmd[1:])))
    if cmd[0] == 'revision':
        sys.exit(revision_autogen(*(cmd[1:])))
    print('Usage: python -m app.manage [upgrade|revision]')
    sys.exit(1)
