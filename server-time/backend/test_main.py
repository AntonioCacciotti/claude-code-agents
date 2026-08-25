"""Tests for the server time API.

`test_get_time_returns_expected_shape`, `test_unknown_route_returns_error_shape`
and `test_wrong_method_returns_error_shape` are the original happy-path /
basic-error sanity tests. Everything below `# --- Adversarial / edge-case
tests ---` was added separately to probe response-shape strictness,
consistency between the two time fields, non-determinism (not hardcoded),
CORS allow/deny/credentials behavior, additional wrong-method and
unknown-route variants, robustness to unexpected input, and light
concurrency -- gaps not covered by the original three tests.
"""
import concurrent.futures
import time
from datetime import datetime

import pytest
from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_get_time_returns_expected_shape() -> None:
    response = client.get("/api/time")
    assert response.status_code == 200

    body = response.json()
    assert set(body.keys()) == {"current_time", "unix_timestamp"}

    # current_time must be a timezone-aware ISO 8601 UTC timestamp.
    parsed = datetime.fromisoformat(body["current_time"])
    assert parsed.utcoffset() is not None and parsed.utcoffset().total_seconds() == 0

    # unix_timestamp must be a float close to current_time.
    assert isinstance(body["unix_timestamp"], float)
    assert abs(parsed.timestamp() - body["unix_timestamp"]) < 1.0


def test_unknown_route_returns_error_shape() -> None:
    response = client.get("/api/does-not-exist")
    assert response.status_code == 404
    assert set(response.json().keys()) == {"error"}


def test_wrong_method_returns_error_shape() -> None:
    response = client.post("/api/time")
    assert response.status_code == 405
    assert set(response.json().keys()) == {"error"}


# --- Adversarial / edge-case tests ---


def test_response_content_type_is_json() -> None:
    response = client.get("/api/time")
    assert response.headers["content-type"] == "application/json"


def test_current_time_matches_unix_timestamp_tightly() -> None:
    # Tighter consistency check than the original (1s) tolerance: both
    # fields come from two separate now-ish calls in the handler, so they
    # should agree to well within a second even under test overhead.
    response = client.get("/api/time")
    body = response.json()
    parsed = datetime.fromisoformat(body["current_time"])
    assert abs(parsed.timestamp() - body["unix_timestamp"]) < 0.25


def test_consecutive_calls_are_not_hardcoded_and_move_forward() -> None:
    first = client.get("/api/time").json()
    time.sleep(0.01)
    second = client.get("/api/time").json()

    assert second["unix_timestamp"] >= first["unix_timestamp"]
    assert second["unix_timestamp"] > first["unix_timestamp"]
    assert second["current_time"] != first["current_time"]

    t1 = datetime.fromisoformat(first["current_time"])
    t2 = datetime.fromisoformat(second["current_time"])
    assert t2 >= t1


@pytest.mark.parametrize("method", ["put", "delete", "patch"])
def test_additional_wrong_methods_return_error_shape(method: str) -> None:
    response = getattr(client, method)("/api/time")
    assert response.status_code == 405
    assert set(response.json().keys()) == {"error"}


def test_head_returns_405_like_other_unsupported_methods() -> None:
    # HEAD isn't in the declared allow_methods (["GET", "OPTIONS"]) and
    # there's no explicit HEAD handler, so it should be rejected the same
    # way as POST/PUT/DELETE rather than silently succeeding.
    response = client.head("/api/time")
    assert response.status_code == 405


def test_plain_options_without_preflight_headers_returns_error_shape() -> None:
    # A bare OPTIONS request (no Origin / Access-Control-Request-Method) is
    # not a CORS preflight, so CORSMiddleware lets it fall through to normal
    # routing where OPTIONS is not a registered method for /api/time.
    response = client.options("/api/time")
    assert response.status_code == 405
    assert set(response.json().keys()) == {"error"}


def test_unknown_route_variants_return_404_error_shape() -> None:
    for path in ["/", "/api", "/api/", "/api/time/extra", "/API/TIME"]:
        response = client.get(path)
        assert response.status_code == 404, path
        assert set(response.json().keys()) == {"error"}, path


def test_query_params_and_body_are_harmlessly_ignored() -> None:
    # The contract says no request body/query params are accepted; the
    # endpoint should still succeed normally rather than 500/422 when a
    # client sends unexpected extras.
    response = client.request(
        "GET",
        "/api/time?foo=bar&current_time=hacked&unix_timestamp=0",
        content=b'{"unexpected": "body"}',
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 200
    body = response.json()
    assert set(body.keys()) == {"current_time", "unix_timestamp"}
    assert body["current_time"] != "hacked"
    assert body["unix_timestamp"] != 0


def test_cors_allowed_origin_is_echoed_back() -> None:
    response = client.get("/api/time", headers={"Origin": "http://localhost:5173"})
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


@pytest.mark.parametrize(
    "origin",
    [
        "http://evil.com",
        "http://localhost:5173.evil.com",
        "https://localhost:5173",  # right host/port, wrong scheme
        "http://localhost:9999",  # right host, wrong port
    ],
)
def test_cors_disallowed_origin_gets_no_access_control_header(origin: str) -> None:
    # The server still answers the request (CORS is enforced by the
    # browser, not the server), but it must not grant the disallowed
    # origin's page read access via the CORS header.
    response = client.get("/api/time", headers={"Origin": origin})
    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers


def test_cors_allow_credentials_is_not_granted() -> None:
    response = client.get("/api/time", headers={"Origin": "http://localhost:5173"})
    assert "access-control-allow-credentials" not in response.headers


def test_cors_preflight_allowed_origin() -> None:
    response = client.options(
        "/api/time",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"
    allowed_methods = {
        m.strip() for m in response.headers.get("access-control-allow-methods", "").split(",")
    }
    assert allowed_methods == {"GET", "OPTIONS"}
    assert "access-control-allow-credentials" not in response.headers


def test_cors_preflight_disallowed_origin_is_rejected() -> None:
    response = client.options(
        "/api/time",
        headers={
            "Origin": "http://evil.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers


def test_concurrent_requests_all_succeed_independently() -> None:
    # Stateless handler, but confirm there's no shared-state hazard (e.g.
    # a module-level cache) that breaks under concurrent access.
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
        responses = list(pool.map(lambda _: client.get("/api/time"), range(20)))

    assert all(r.status_code == 200 for r in responses)
    bodies = [r.json() for r in responses]
    assert all(set(b.keys()) == {"current_time", "unix_timestamp"} for b in bodies)
    # Timestamps should be sane (close to "now"), not garbled by interleaving.
    now = time.time()
    assert all(abs(b["unix_timestamp"] - now) < 5.0 for b in bodies)
