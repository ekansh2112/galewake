from fastapi.testclient import TestClient

from .conftest import guest


def auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    alias = client.get("/api/health")
    assert alias.status_code == 200
    assert alias.json()["status"] == "ok"


def test_guest_auth_and_me(client: TestClient) -> None:
    data = guest(client, "Mira")
    assert data["player"]["handle"].startswith("@sailor_")
    assert data["player"]["banked_gold"] == 800
    me = client.get("/api/me", headers=auth_header(data["token"]))
    assert me.status_code == 200
    assert me.json()["handle"] == data["player"]["handle"]
    assert me.json()["id"] == data["player"]["id"]


def test_guest_cannot_hijack_existing_handle(client: TestClient) -> None:
    first = guest(client, "ekansh")
    attacker = client.post("/api/auth/guest", json={"handle": first["player"]["handle"]})
    assert attacker.status_code == 200
    assert attacker.json()["player"]["id"] != first["player"]["id"]
    assert attacker.json()["player"]["handle"] != first["player"]["handle"]
    resumed = client.post("/api/auth/guest", json={"token": first["token"]})
    assert resumed.json()["player"]["id"] == first["player"]["id"]


def test_two_guests_never_collide(client: TestClient) -> None:
    a = guest(client)
    b = guest(client)
    assert a["player"]["id"] != b["player"]["id"]
    assert a["player"]["handle"] != b["player"]["handle"]
    assert a["player"]["handle"] != "@sailor"


def test_google_links_guest_without_losing_gold(client: TestClient) -> None:
    guest_data = guest(client, "kairo")
    linked = client.post(
        "/api/auth/google",
        json={"id_token": "test:google-kairo:kairo@example.com", "guest_token": guest_data["token"]},
    )
    assert linked.status_code == 200
    assert linked.json()["player"]["id"] == guest_data["player"]["id"]
    assert linked.json()["player"]["banked_gold"] == 800
    assert linked.json()["player"]["auth_provider"] == "google"


def test_world_current_and_beacon_claim(client: TestClient) -> None:
    world = client.get("/api/world/current")
    assert world.status_code == 200
    assert "seed" in world.json()
    assert world.json()["live_sailors"] == 0
    captain = guest(client, "ekansh")
    planted = client.post(
        "/api/beacons/plant",
        headers=auth_header(captain["token"]),
        json={"island_id": "brass_observatory:2:1", "island_name": "Sunspire Observatory"},
    )
    assert planted.status_code == 200
    bank = client.post(
        "/api/runs/bank",
        headers=auth_header(captain["token"]),
        json={
            "banked_gold": 277,
            "islands_charted": 1,
            "contracts_completed": 1,
            "discoveries": [{"island_id": "brass_observatory:2:1", "island_name": "Sunspire Observatory"}],
        },
    )
    assert bank.status_code == 200
    assert bank.json()["player"]["banked_gold"] == 1077


def test_bank_accepts_voyage_haul_over_200(client: TestClient) -> None:
    captain = guest(client, "mira")
    bank = client.post(
        "/api/runs/bank",
        headers=auth_header(captain["token"]),
        json={
            "banked_gold": 860,
            "contracts_completed": 1,
            "forts_conquered": 1,
            "relics_collected": 3,
            "night_multiplier": 1.5,
            "pvp_salvaged": 2,
        },
    )
    assert bank.status_code == 200
    assert bank.json()["player"]["banked_gold"] == 1660
    me = client.get("/api/me", headers=auth_header(captain["token"])).json()
    assert me["banked_gold"] == 1660


def test_waypoint_bonus_pays_original_charter(client: TestClient) -> None:
    first = guest(client, "nora")
    second = guest(client, "bryn")
    client.post(
        "/api/runs/bank",
        headers=auth_header(first["token"]),
        json={
            "banked_gold": 200,
            "islands_charted": 1,
            "discoveries": [{"island_id": "coral_atoll:1:0", "island_name": "Tideglass Atoll"}],
        },
    )
    passed = client.post(
        "/api/runs/bank",
        headers=auth_header(second["token"]),
        json={
            "banked_gold": 90,
            "islands_charted": 1,
            "waypoint_passes": ["coral_atoll:1:0"],
        },
    )
    assert passed.status_code == 200
    owner = client.get("/api/me", headers=auth_header(first["token"])).json()
    assert owner["banked_gold"] == 800 + 200 + 15


def test_sink_never_touches_banked_gold(client: TestClient) -> None:
    captain = guest(client, "tala")
    client.post(
        "/api/runs/bank",
        headers=auth_header(captain["token"]),
        json={"banked_gold": 250, "islands_charted": 1},
    )
    sunk = client.post(
        "/api/runs/sink",
        headers=auth_header(captain["token"]),
        json={"lost_gold": 180, "islands_charted": 1},
    )
    assert sunk.status_code == 200
    assert sunk.json()["banked_gold"] == 1050
    me = client.get("/api/me", headers=auth_header(captain["token"])).json()
    assert me["banked_gold"] == 1050
    assert me["upgrades"]["wing"] == 1


def test_upgrade_deducts_gold(client: TestClient) -> None:
    captain = guest(client, "solen")
    upgraded = client.post(
        "/api/shipyard/upgrade",
        headers=auth_header(captain["token"]),
        json={"module": "wing"},
    )
    assert upgraded.status_code == 200
    assert upgraded.json()["spent"] == 150
    assert upgraded.json()["player"]["banked_gold"] == 650
    assert upgraded.json()["player"]["upgrades"]["wing"] == 2


def test_implausible_haul_rejected(client: TestClient) -> None:
    captain = guest(client, "renji")
    response = client.post(
        "/api/runs/bank",
        headers=auth_header(captain["token"]),
        json={"banked_gold": 50000, "islands_charted": 1},
    )
    assert response.status_code == 400


def test_leaderboard_includes_banked_captain(client: TestClient) -> None:
    captain = guest(client, "veyra")
    client.post(
        "/api/runs/bank",
        headers=auth_header(captain["token"]),
        json={"banked_gold": 320, "islands_charted": 1, "contracts_completed": 1},
    )
    board = client.get("/api/leaderboard?tab=weekly")
    assert board.status_code == 200
    handles = [row["handle"] for row in board.json()["rows"]]
    assert captain["player"]["handle"] in handles
    voyage_handles = [row["handle"] for row in board.json()["voyages"]]
    assert captain["player"]["handle"] in voyage_handles
