from fastapi.testclient import TestClient

from .conftest import guest


def test_two_clients_share_sea_snapshots(client: TestClient) -> None:
    a = guest(client, "mira")
    b = guest(client, "tala")
    with client.websocket_connect("/ws/sea/default") as left:
        left.send_json({"type": "hello", "token": a["token"], "handle": "@mira"})
        first = left.receive_json()
        assert first["type"] == "snapshot"
        with client.websocket_connect("/ws/sea/default") as right:
            right.send_json({"type": "hello", "token": b["token"], "handle": "@tala"})
            right.receive_json()
            left.send_json({"type": "state", "x": 120, "y": 80, "heading": 0.4, "gold": 50, "zone": 2, "wake": [{"x": 110, "y": 80}]})
            snap_left = left.receive_json()
            right.send_json({"type": "emote", "text": "Ahoy!"})
            snap_right = right.receive_json()
            handles = {player["handle"] for player in snap_right["players"]}
            assert "@mira" in handles
            assert "@tala" in handles
            mira = next(player for player in snap_left["players"] if player["handle"] == "@mira")
            assert mira["x"] == 120
            assert snap_right["live"] >= 2
