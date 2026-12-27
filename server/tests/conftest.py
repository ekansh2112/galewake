import os
import tempfile

import pytest
from fastapi.testclient import TestClient

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["SQLITE_PATH"] = _tmp.name
os.environ["GALWAKE_AUTH_TEST"] = "1"
os.environ["JWT_SECRET"] = "test-secret"
os.environ.pop("DATABASE_URL", None)
os.environ.pop("UPSTASH_REDIS_REST_URL", None)

from app import db  # noqa: E402
from app.main import app  # noqa: E402
from app.redis_store import REDIS, MemoryRedis  # noqa: E402
from app.presence import reset_presence_state  # noqa: E402
from app.shards import HUB  # noqa: E402


@pytest.fixture()
def client():
    db.configure_engine()
    db.Base.metadata.drop_all(db.ENGINE)
    db.init_db()
    if isinstance(REDIS, MemoryRedis):
        REDIS.kv.clear()
        REDIS.expiry.clear()
        REDIS.zsets.clear()
        REDIS.sets.clear()
        REDIS.hashes.clear()
    HUB.shards.clear()
    reset_presence_state()
    with TestClient(app) as test_client:
        yield test_client


def guest(client: TestClient, handle: str = "ekansh") -> dict:
    response = client.post("/api/auth/guest", json={"handle": handle})
    assert response.status_code == 200
    return response.json()
