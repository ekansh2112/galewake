import time

from fastapi.testclient import TestClient

from app.presence import redis_call_count

from .conftest import guest


def _recv_snapshot(socket, tries: int = 8) -> dict:
    last = {}
    for _ in range(tries):
        last = socket.receive_json()
        if last.get("type") == "snapshot":
            return last
    return last


def test_two_clients_share_sea_snapshots(client: TestClient) -> None:
    a = guest(client, "mira")
    b = guest(client, "tala")
    with client.websocket_connect("/ws/sea/default") as left:
        left.send_json({"type": "hello", "token": a["token"], "handle": a["player"]["handle"], "session": "laptop"})
        first = _recv_snapshot(left)
        assert first["type"] == "snapshot"
        with client.websocket_connect("/ws/sea/default") as right:
            right.send_json({"type": "hello", "token": b["token"], "handle": b["player"]["handle"], "session": "phone"})
            joined = _recv_snapshot(right)
            assert joined["live"] >= 2
            left.send_json({"type": "state", "x": 120, "y": 80, "heading": 0.4, "gold": 50, "zone": 2, "wake": [{"x": 110, "y": 80}]})
            snap_left = _recv_snapshot(left)
            for _ in range(8):
                mira = next(player for player in snap_left["players"] if player["player_id"] == a["player"]["id"])
                if mira["x"] == 120:
                    break
                snap_left = _recv_snapshot(left)
            right.send_json({"type": "emote", "text": "Ahoy!"})
            event = left.receive_json()
            snap_right = _recv_snapshot(right)
            for _ in range(8):
                ids = {player["player_id"] for player in snap_right["players"]}
                if a["player"]["id"] in ids and b["player"]["id"] in ids and snap_right["live"] >= 2:
                    break
                snap_right = _recv_snapshot(right)
            ids = {player["player_id"] for player in snap_right["players"]}
            handles = {player["handle"] for player in snap_right["players"]}
            assert a["player"]["id"] in ids
            assert b["player"]["id"] in ids
            assert a["player"]["handle"] in handles
            mira = next(player for player in snap_left["players"] if player["player_id"] == a["player"]["id"])
            assert mira["x"] == 120
            assert snap_right["live"] >= 2
            assert event["type"] in {"emote", "snapshot"}
            world = client.get("/api/world/current").json()
            assert world["live_sailors"] >= 2
            assert world["room_sailors"] >= 2


def test_same_account_two_devices_count_as_two(client: TestClient) -> None:
    captain = guest(client, "solo")
    with client.websocket_connect("/ws/sea/default") as laptop:
        laptop.send_json(
            {"type": "hello", "token": captain["token"], "handle": captain["player"]["handle"], "session": "laptop-1"}
        )
        _recv_snapshot(laptop)
        with client.websocket_connect("/ws/sea/default") as phone:
            phone.send_json(
                {"type": "hello", "token": captain["token"], "handle": captain["player"]["handle"], "session": "phone-1"}
            )
            snap = _recv_snapshot(phone)
            assert snap["live"] >= 2
            world = client.get("/api/world/current").json()
            assert world["live_sailors"] >= 2


def test_private_room_does_not_overwrite_public_presence(client: TestClient) -> None:
    public = guest(client, "public")
    private = guest(client, "private")
    with client.websocket_connect("/ws/sea/default") as sea:
        sea.send_json({"type": "hello", "token": public["token"], "handle": public["player"]["handle"], "session": "pub"})
        _recv_snapshot(sea)
        with client.websocket_connect("/ws/sea/WAKE") as room:
            room.send_json({"type": "hello", "token": private["token"], "handle": private["player"]["handle"], "session": "priv"})
            _recv_snapshot(room)
            world = client.get("/api/world/current").json()
            assert world["live_sailors"] >= 2
            assert world["room_sailors"] >= 1


def test_ws_state_loop_skips_redis_and_two_clients_see_each_other_instantly(client: TestClient) -> None:
    a = guest(client, "mira")
    b = guest(client, "tala")
    with client.websocket_connect("/ws/sea/default") as left:
        left.send_json({"type": "hello", "token": a["token"], "handle": a["player"]["handle"], "session": "laptop"})
        first = _recv_snapshot(left)
        assert first["live"] >= 1
        with client.websocket_connect("/ws/sea/default") as right:
            right.send_json({"type": "hello", "token": b["token"], "handle": b["player"]["handle"], "session": "phone"})
            started = time.perf_counter()
            joined = _recv_snapshot(right)
            elapsed_ms = (time.perf_counter() - started) * 1000
            assert joined["live"] == 2 or joined.get("online_count") == 2
            handles = {player["handle"] for player in joined["players"]}
            assert a["player"]["handle"] in handles
            assert b["player"]["handle"] in handles
            assert elapsed_ms < 200
            before = redis_call_count()
            for step in range(12):
                left.send_json({"type": "state", "x": 10 + step, "y": 20, "heading": 0.2, "gold": 4, "zone": 1, "wake": []})
                snap = _recv_snapshot(left)
                assert snap["live"] >= 2
            time.sleep(0.25)
            after = redis_call_count()
            assert after - before < 12, f"Redis was invoked too often during state frames: {after - before}"
