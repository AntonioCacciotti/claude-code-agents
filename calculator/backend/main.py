"""Stateless calculator backend API.

Single-file FastAPI service exposing POST /api/calculate. No database, no
auth, no persistence -- every request is evaluated independently from the
JSON body it carries.

Response contract (fixed, must not change without coordinating with the
frontend):
  - 200 {"result": <number>}                 on success
  - 400 {"error": "<descriptive message>"}    for any client-input problem
  - 500 {"error": "Internal server error"}    for anything unexpected

Request bodies are parsed and validated by hand (rather than via a Pydantic
request model) so that error messages can match the required contract
exactly -- e.g. "Missing required field: operand2" and "Operand1 must be a
number" -- instead of FastAPI's default 422 validation payload shape.
FastAPI/Pydantic are still used for the app framework, response modeling,
and as a safety net (RequestValidationError / generic Exception handlers)
in case validation errors ever originate elsewhere in the stack.
"""
import json
import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("calculator")

app = FastAPI(title="Calculator API")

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
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

SUPPORTED_OPERATORS = {"+", "-", "*", "/"}
REQUIRED_FIELDS = ("operand1", "operand2", "operator")


class CalculationError(Exception):
    """Any problem with client-supplied input. Always mapped to HTTP 400."""

    def __init__(self, message: str) -> None:
        self.message = message
        super().__init__(message)


def _error_response(status_code: int, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"error": message})


def _is_number(value: Any) -> bool:
    # bool is a subclass of int in Python, so isinstance(True, int) is True.
    # The contract requires booleans to be rejected as operands (not
    # silently treated as 1/0), so they're excluded explicitly here.
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _validate_payload(payload: Any) -> tuple[Any, Any, str]:
    """Validate a parsed JSON body and return (operand1, operand2, operator).

    Raises CalculationError (-> HTTP 400) describing the first problem found.
    Operand values are returned with their original int/float type so that,
    e.g., 2 + 3 yields the integer 5 rather than the float 5.0.
    """
    if not isinstance(payload, dict):
        raise CalculationError("Request body must be a JSON object")

    missing = [field for field in REQUIRED_FIELDS if field not in payload]
    if missing:
        if len(missing) == 1:
            raise CalculationError(f"Missing required field: {missing[0]}")
        raise CalculationError(f"Missing required fields: {', '.join(missing)}")

    operand1 = payload["operand1"]
    operand2 = payload["operand2"]
    operator = payload["operator"]

    if not _is_number(operand1):
        raise CalculationError("Operand1 must be a number")
    if not _is_number(operand2):
        raise CalculationError("Operand2 must be a number")

    if not isinstance(operator, str):
        raise CalculationError("Operator must be a string")
    if operator not in SUPPORTED_OPERATORS:
        raise CalculationError(
            f"Unsupported operator: '{operator}'. Supported operators are +, -, *, /"
        )

    if operator == "/" and operand2 == 0:
        raise CalculationError("Cannot divide by zero")

    return operand1, operand2, operator


def _compute(operand1: Any, operand2: Any, operator: str) -> Any:
    if operator == "+":
        return operand1 + operand2
    if operator == "-":
        return operand1 - operand2
    if operator == "*":
        return operand1 * operand2
    # operator == "/"; division by zero has already been rejected above.
    return operand1 / operand2


@app.exception_handler(CalculationError)
async def calculation_error_handler(request: Request, exc: CalculationError) -> JSONResponse:
    return _error_response(400, exc.message)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    # Defense in depth: if FastAPI's own request validation ever fires
    # (e.g. on query/path params), normalize its default 422 payload shape
    # into our {"error": "..."} contract at 400 instead of leaking it.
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


@app.post("/api/calculate")
async def calculate(request: Request) -> JSONResponse:
    raw_body = await request.body()
    try:
        payload = json.loads(raw_body) if raw_body else None
    except json.JSONDecodeError:
        raise CalculationError("Malformed JSON in request body")

    operand1, operand2, operator = _validate_payload(payload)
    result = _compute(operand1, operand2, operator)
    return JSONResponse(status_code=200, content={"result": result})
