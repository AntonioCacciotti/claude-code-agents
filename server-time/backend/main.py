"""Server time backend API.

Single-file FastAPI service exposing GET /api/time. No database, no auth, no
persistence, no request body/query params -- every request simply returns
the server's current time.

Response contract (fixed, must not change without coordinating with the
frontend):
  - 200 {"current_time": "<ISO 8601 UTC timestamp>", "unix_timestamp": <float>}
        on success
  - 500 {"error": "Internal server error"}    for anything unexpected

`current_time` is `datetime.now(timezone.utc).isoformat()` (timezone-aware,
microsecond precision, "+00:00" offset). `unix_timestamp` is `time.time()`
(seconds since the Unix epoch, UTC).
"""
import logging
import time
from datetime import datetime, timezone

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("server_time")

app = FastAPI(title="Server Time API")

# Vite's default dev port is 5173; it falls back to 5174 if 5173 is taken.
# Both localhost and 127.0.0.1 variants are allowed defensively.
ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "OPTIONS"],
    allow_headers=["*"],
)


def _error_response(status_code: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"error": message})


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    # Defense in depth: this endpoint takes no input, but if FastAPI's own
    # request validation ever fires, normalize its default 422 payload shape
    # into our {"error": "..."} contract instead of leaking it.
    errors = exc.errors()
    if errors:
        first = errors[0]
        loc = ".".join(str(part) for part in first.get("loc", []) if part != "body")
        message = first.get("msg", "Invalid request")
        detail = f"{loc}: {message}" if loc else message
    else:
        detail = "Invalid request"
    return _error_response(400, detail)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(
    request: Request, exc: StarletteHTTPException
) -> JSONResponse:
    # Normalize any HTTPException (e.g. 404 on unknown routes, 405 on wrong
    # method) into our {"error": "..."} shape instead of FastAPI's default
    # {"detail": "..."}.
    return _error_response(exc.status_code, str(exc.detail))


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    # Last-resort safety net: nothing unexpected should ever leak a raw
    # Python traceback to the client.
    logger.exception("Unhandled exception while processing request")
    return _error_response(500, "Internal server error")


@app.get("/api/time")
async def get_time() -> JSONResponse:
    now = datetime.now(timezone.utc)
    return JSONResponse(
        status_code=200,
        content={
            "current_time": now.isoformat(),
            "unix_timestamp": time.time(),
        },
    )
