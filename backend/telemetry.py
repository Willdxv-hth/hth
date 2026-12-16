import hmac
import secrets
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from .auth import bearer, digest
from .db import connect

router = APIRouter(prefix="/v1/sessions")
Day = Annotated[int, Field(strict=True, ge=1, le=25)]
Count = Annotated[int, Field(strict=True, ge=0, le=25)]
EXPIRY_SECONDS = 75
HEARTBEAT_SECONDS = 15


class Activity(BaseModel):
    model_config = ConfigDict(extra="forbid")
    device: Literal["mobile", "tablet", "desktop"]
    day: Day
    mode: Literal["authentic", "demo"]
    delivered: int = Field(strict=True, ge=0, le=1_000_000_000_000)
    rate: float = Field(strict=True, ge=0, le=1_000_000_000, allow_inf_nan=False)
    completed_regions: Count
    hubs: Count
    activity: Literal["playing", "paused", "menu"]
    language: Literal["en", "uk", "hi", "ru", "fr"]


class Capability(BaseModel):
    session_id: UUID
    write_token: str


class GameEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event_id: UUID
    kind: Literal["delivery", "map_complete", "error"]
    day: Day
    quantity: int = Field(default=1, strict=True, ge=1, le=1_000_000_000)


def owned_session(db, session_id: UUID, request: Request):
    key = bearer(request, 403)
    db.execute("BEGIN IMMEDIATE")
    row = db.execute("SELECT * FROM sessions WHERE session_id=?", (str(session_id),)).fetchone()
    if row is None or not hmac.compare_digest(row["write_token_hash"], key):
        raise HTTPException(403, "Invalid session capability")
    return row


def require_live(row, now: int):
    if row["disconnected_at"] is not None or row["last_seen"] <= now - EXPIRY_SECONDS:
        raise HTTPException(410, "Session ended")


@router.post("", status_code=201)
def create_session(body: Activity, request: Request) -> Capability:
    session_id, token = uuid4(), secrets.token_urlsafe(32)
    now = request.app.state.clock()
    with connect(request.app.state.settings) as db:
        db.execute("""INSERT INTO sessions(session_id,write_token_hash,created_at,last_seen,device,day,mode,
                      delivered,rate,completed_regions,hubs,activity,language)
                      VALUES(:session_id,:token,:now,:now,:device,:day,:mode,:delivered,:rate,
                             :completed_regions,:hubs,:activity,:language)""",
                   dict(body.model_dump(), session_id=str(session_id), token=digest(token), now=now))
    return Capability(session_id=session_id, write_token=token)


def credit_playtime(db, session_id: str, previous: int, now: int):
    start = max(previous, now - HEARTBEAT_SECONDS)
    while start < now:
        hour = start - start % 3600
        end = min(now, hour + 3600)
        db.execute("""INSERT INTO playtime(session_id,hour_start,play_seconds) VALUES(?,?,?)
                      ON CONFLICT(session_id,hour_start) DO UPDATE SET play_seconds=play_seconds+excluded.play_seconds""",
                   (session_id, hour, end - start))
        start = end


@router.post("/{session_id}/heartbeat", status_code=204)
def heartbeat(session_id: UUID, body: Activity, request: Request):
    with connect(request.app.state.settings) as db:
        row = owned_session(db, session_id, request)
        now = request.app.state.clock()
        require_live(row, now)
        if row["activity"] == body.activity == "playing":
            credit_playtime(db, str(session_id), row["last_seen"], now)
        db.execute("""UPDATE sessions SET last_seen=:now,device=:device,day=:day,mode=:mode,
                      delivered=:delivered,rate=:rate,completed_regions=:completed_regions,
                      hubs=:hubs,activity=:activity,language=:language WHERE session_id=:session_id""",
                   dict(body.model_dump(), now=max(now, row["last_seen"]), session_id=str(session_id)))
    return Response(status_code=204)


@router.post("/{session_id}/disconnect", status_code=204)
def disconnect(session_id: UUID, request: Request):
    with connect(request.app.state.settings) as db:
        owned_session(db, session_id, request)
        db.execute("UPDATE sessions SET disconnected_at=COALESCE(disconnected_at, ?) WHERE session_id=?",
                   (request.app.state.clock(), str(session_id)))
    return Response(status_code=204)


@router.post("/{session_id}/events", status_code=204)
def record_event(session_id: UUID, body: GameEvent, request: Request):
    with connect(request.app.state.settings) as db:
        row = owned_session(db, session_id, request)
        now = request.app.state.clock()
        require_live(row, now)
        key = (str(session_id), str(body.event_id))
        values = (body.kind, body.day, body.quantity)
        inserted = db.execute("""INSERT INTO events(session_id,event_id,kind,day,quantity,created_at)
                                 VALUES(?,?,?,?,?,?) ON CONFLICT(session_id,event_id) DO NOTHING""",
                              (*key, *values, now))
        if inserted.rowcount == 0:
            saved = db.execute("SELECT kind,day,quantity FROM events WHERE session_id=? AND event_id=?", key).fetchone()
            if tuple(saved) != values:
                raise HTTPException(409, "Event ID already used")
    return Response(status_code=204)
