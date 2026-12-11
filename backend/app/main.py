from collections import defaultdict, deque
import logging
import time
from uuid import uuid4
from fastapi import FastAPI, Request, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.api.routes import router

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("basketiq.api")
app = FastAPI(
    title="BasketIQ API",
    version="1.0.0",
    description="Local-first PostgreSQL retail warehouse and real WEKA association mining. Authentication is required before public deployment.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins.split(","),
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "X-Request-ID"],
)
app.include_router(router)
requests = defaultdict(deque)


@app.middleware("http")
async def request_logging(request: Request, call_next):
    started = time.monotonic()
    request_id = str(uuid4())
    # Per-process local rate limit. The documented deployment uses one API process.
    key = request.client.host if request.client else "unknown"
    window = requests[key]
    while window and window[0] < started - 60:
        window.popleft()
    if len(window) >= 600:
        return JSONResponse(
            status_code=429,
            content={
                "error": {
                    "code": "rate_limit",
                    "message": "Request limit reached; retry in one minute",
                    "request_id": request_id,
                }
            },
            headers={"Retry-After": "60"},
        )
    window.append(started)
    try:
        response = await call_next(request)
    except Exception:
        logger.exception("request_failed %s", request_id)
        response = JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "internal_error",
                    "message": "An unexpected error occurred. See server logs.",
                    "request_id": request_id,
                }
            },
        )
    response.headers["X-Request-ID"] = request_id
    logger.info(
        '{"event":"request","id":"%s","method":"%s","path":"%s","status":%s,"duration_ms":%.2f}',
        request_id,
        request.method,
        request.url.path,
        response.status_code,
        (time.monotonic() - started) * 1000,
    )
    return response


@app.exception_handler(HTTPException)
async def http_error(request, exc):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": str(exc.status_code), "message": exc.detail}},
    )


@app.exception_handler(ValueError)
async def value_error(request, exc):
    return JSONResponse(
        status_code=422,
        content={"error": {"code": "validation_error", "message": str(exc)}},
    )


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "validation_error",
                "message": "; ".join(
                    f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}"
                    for e in exc.errors()
                ),
            }
        },
    )
