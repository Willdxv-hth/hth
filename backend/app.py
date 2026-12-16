import asyncio
import sqlite3
import time
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import auth, metrics, support, telemetry
from .config import Settings
from .db import connect, migrate
from .guard import Guard
from .maintenance import periodic, prune


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()

    @asynccontextmanager
    async def lifespan(app):
        await asyncio.to_thread(migrate, settings)
        await asyncio.to_thread(prune, settings, app.state.clock())
        stop = asyncio.Event()
        tasks = [
            asyncio.create_task(periodic(stop, 900, prune, app)),
            asyncio.create_task(periodic(stop, 30, support.process_notifications, app)),
        ]
        try:
            yield
        finally:
            stop.set()
            await asyncio.gather(*tasks)

    app = FastAPI(title="Santa's 25 Days", version="1", lifespan=lifespan)
    app.state.settings = settings
    app.state.clock = lambda: int(time.time())
    app.include_router(telemetry.router)
    app.include_router(auth.router)
    app.include_router(support.router)
    app.add_middleware(Guard, settings=settings)
    app.add_middleware(CORSMiddleware, allow_origins=list(settings.allowed_origins),
                       allow_methods=["POST", "GET", "PATCH"], allow_headers=["Authorization", "Content-Type"],
                       allow_credentials=False)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_request, _exc):
        return JSONResponse({"detail": "Invalid request fields"}, status_code=422)

    @app.exception_handler(sqlite3.OperationalError)
    async def unavailable_database(_request, _exc):
        return JSONResponse({"detail": "Database unavailable"}, status_code=503)

    @app.get("/health")
    def health():
        with connect(settings) as db:
            if db.execute("SELECT 1 FROM maintenance WHERE key='retention'").fetchone() is None:
                raise HTTPException(503, "Database unavailable")
        return {"status": "ok"}

    @app.get("/v1/admin/snapshot", dependencies=[Depends(auth.require_admin)])
    def dashboard(request: Request) -> metrics.DashboardSnapshot:
        with connect(settings) as db:
            db.execute("BEGIN")
            return metrics.snapshot(db, request.app.state.clock())

    return app


app = create_app()
