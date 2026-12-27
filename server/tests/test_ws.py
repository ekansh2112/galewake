from fastapi.testclient import TestClient

from .conftest import guest


def test_two_clients_share_sea_snapshots(client: TestClient) -> None:
    a = guest(client, "mira")
    b = guest(client, "tala")
    with client.websocket_connect("/ws/sea/default") as left:
        left.send_json({"type": "hello", "token": a["token"], "handle": a["player"]["handle"]})
        first = left.receive_json()
        assert first["type"] == "snapshot"
        with client.websocket_connect("/ws/sea/default") as right:
            right.send_json({"type": "hello", "token": b["token"], "handle": b["player"]["handle"]})
            right.receive_json()
            left.send_json({"type": "state", "x": 120, "y": 80, "heading": 0.4, "gold": 50, "zone": 2, "wake": [{"x": 110, "y": 80}]})
            snap_left = left.receive_json()
            right.send_json({"type": "emote", "text": "Ahoy!"})
            event = left.receive_json()
            snap_right = right.receive_json()
            ids = {player["id"] for player in snap_right["players"]}
            assert a["player"]["id"] in ids
            assert b["player"]["id"] in ids
            mira = next(player for player in snap_left["players"] if player["id"] == a["player"]["id"])
            assert mira["x"] == 120
            assert snap_right["live"] >= 2
            assert event["type"] in {"emote", "snapshot"}


def test_private_room_does_not_overwrite_public_presence(client: TestClient) -> None:
    public = guest(client, "public")
    private = guest(client, "private")
    with client.websocket_connect("/ws/sea/default") as sea:
        sea.send_json({"type": "hello", "token": public["token"], "handle": public["player"]["handle"]})
        sea.receive_json()
        with client.websocket_connect("/ws/sea/WAKE") as room:
            room.send_json({"type": "hello", "token": private["token"], "handle": private["player"]["handle"]})
            room.receive_json()
            world = client.get("/api/world/current").json()
            assert world["live_sailors"] >= 2
            assert world["room_sailors"] >= 1
