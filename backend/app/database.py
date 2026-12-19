import os
from contextlib import contextmanager
from typing import Iterator

import psycopg
from psycopg.rows import dict_row


def database_url() -> str:
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        raise RuntimeError("DATABASE_URL is not set. Add it to your .env file.")
    return url

@contextmanager
def get_connection() -> Iterator[psycopg.Connection]:
    """Open a PostgreSQL connection for one unit of work.

    Commits when the block finishes normally, rolls back if it raises,
    and always closes the connection. Rows come back as dicts.
    """
    with psycopg.connect(
        database_url(), row_factory=dict_row, connect_timeout=10
    ) as connection:
        yield connection