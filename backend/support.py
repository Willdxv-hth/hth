"""Support records and a persistent SMTP notification queue."""
import argparse
import base64
import re
import secrets
import smtplib
import sqlite3
import ssl
from datetime import datetime, timezone
from email.headerregistry import Address
from email.message import EmailMessage
from email.errors import MessageError
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator

from .auth import require_admin
from .config import Settings
from .db import connect

router = APIRouter()
TicketStatus = Literal["open", "resolved"]
DeliveryStatus = Literal["queued", "retry", "sent", "failed", "disabled"]
REFERENCE_FORMAT = r"^HTH-(?:[A-Z2-7]{4}-){3}[A-Z2-7]{4}$"
RETRY_DELAYS = (60, 300, 1800, 7200)
PAGE_SIZE = 20


class TicketFields(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class TicketSubmission(TicketFields):
    request_id: UUID
    message: str = Field(min_length=5, max_length=2000)
    reply_email: str | None = Field(default=None, min_length=3, max_length=254)

    @field_validator("message")
    @classmethod
    def readable_text(cls, value: str) -> str:
        if any(ord(char) < 32 and char not in "\r\n\t" for char in value):
            raise ValueError("Invalid control character")
        return value

    @field_validator("reply_email", mode="before")
    @classmethod
    def valid_address(cls, value: str | None) -> str | None:
        if value is None:
            return None
        # Accept one plain mailbox. The submitted address is never an SMTP recipient.
        if not isinstance(value, str) or not value.isascii() or re.search(r'[\s<>,;:\\"\[\]()]', value):
            raise ValueError("Invalid reply email")
        try:
            address = Address(addr_spec=value)
        except (ValueError, MessageError, IndexError):
            raise ValueError("Invalid reply email") from None
        labels = address.domain.split(".")
        if (not address.username or len(address.username) > 64 or len(labels) < 2
                or not all(re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?", label) for label in labels)):
            raise ValueError("Invalid reply email")
        return value


class TicketReference(TicketFields):
    reference: str = Field(pattern=REFERENCE_FORMAT)


class TicketUpdate(TicketFields):
    status: TicketStatus


class Receipt(TicketReference):
    status: TicketStatus


class Ticket(Receipt):
    created_at: datetime
    message: str
    reply_email: str | None
    delivery_status: DeliveryStatus
    attempts: int


class TicketPage(BaseModel):
    tickets: list[Ticket]
    has_more: bool


def ticket_readout(row: sqlite3.Row) -> Ticket:
    return Ticket(reference=row["reference"], status=row["status"],
                  created_at=datetime.fromtimestamp(row["created_at"], timezone.utc), message=row["message"],
                  reply_email=row["reply_email"], delivery_status=row["delivery_status"], attempts=row["attempts"])


def new_reference() -> str:
    code = base64.b32encode(secrets.token_bytes(10)).decode("ascii")
    return "HTH-" + "-".join(code[i:i+4] for i in range(0, len(code), 4))


def mail_enabled(settings: Settings) -> bool:
    return bool(settings.smtp_host and settings.smtp_from_address and settings.smtp_to_address)


@router.post("/v1/support/tickets", status_code=201)
def create_ticket(submission: TicketSubmission, request: Request, email_copy: bool = False) -> Receipt:
    settings = request.app.state.settings
    now = request.app.state.clock()
    request_id = str(submission.request_id)
    with connect(settings) as db:
        db.execute("""INSERT INTO support_tickets
            (reference, request_id, created_at, message, reply_email, delivery_status, next_attempt_at, email_copy)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(request_id) DO NOTHING""",
            (new_reference(), request_id, now, submission.message, submission.reply_email,
             "queued" if mail_enabled(settings) else "disabled", now, email_copy))
        row = db.execute("SELECT * FROM support_tickets WHERE request_id = ?", (request_id,)).fetchone()
        if row["message"] != submission.message or row["reply_email"] != submission.reply_email:
            raise HTTPException(409, "Request ID already used")
        return Receipt(reference=row["reference"], status=row["status"])


@router.post("/v1/support/status")
def ticket_status(lookup: TicketReference, request: Request) -> Receipt:
    with connect(request.app.state.settings) as db:
        row = db.execute("SELECT reference, status FROM support_tickets WHERE reference = ?",
                         (lookup.reference,)).fetchone()
        if not row:
            raise HTTPException(404, "Unknown reference")
        return Receipt(**dict(row))


@router.get("/v1/admin/tickets", dependencies=[Depends(require_admin)])
def list_tickets(request: Request, offset: int = Query(0, ge=0, le=1_000_000)) -> TicketPage:
    with connect(request.app.state.settings) as db:
        rows = db.execute("""SELECT * FROM support_tickets ORDER BY created_at DESC, reference
            LIMIT ? OFFSET ?""", (PAGE_SIZE + 1, offset)).fetchall()
    return TicketPage(tickets=[ticket_readout(row) for row in rows[:PAGE_SIZE]], has_more=len(rows) > PAGE_SIZE)


@router.patch("/v1/admin/tickets/{reference}", dependencies=[Depends(require_admin)])
def update_ticket(reference: str, update: TicketUpdate, request: Request) -> Ticket:
    with connect(request.app.state.settings) as db:
        row = db.execute("UPDATE support_tickets SET status = ? WHERE reference = ? RETURNING *",
                         (update.status, reference)).fetchone()
        if not row:
            raise HTTPException(404, "Unknown reference")
        return ticket_readout(row)


def prune_support(db: sqlite3.Connection, now: int, retention_days: int) -> None:
    db.execute("DELETE FROM support_tickets WHERE created_at <= ?", (now - retention_days * 86400,))


def send_notification(settings: Settings, reference: str, body: str | None = None,
                      reply_email: str | None = None) -> None:
    message = EmailMessage()
    message["From"] = settings.smtp_from_address
    message["To"] = settings.smtp_to_address
    message["Subject"] = f"Santadventure support - {reference}"
    if body is None:
        # Older forms promised that the message would stay in the dashboard.
        message.set_content(f"Open the owner dashboard to read support request {reference}.")
    else:
        if reply_email:
            message["Reply-To"] = reply_email
        message.set_content(f"Ticket {reference} | https://santadventure.org/dashboard/\n"
                            f"Unverified reply address: {reply_email or 'None supplied'}\n\n"
                            f"Player message:\n{body}")
    context = ssl.create_default_context()
    if settings.smtp_security == "ssl":
        smtp = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=10, context=context)
    else:
        smtp = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10)
    with smtp:
        if settings.smtp_security == "starttls":
            smtp.starttls(context=context)
        if settings.smtp_username:
            smtp.login(settings.smtp_username, settings.smtp_password)
        smtp.send_message(message)


def process_notifications(settings: Settings, now: int) -> None:
    """Lease before sending. A crashed worker's lease can be reclaimed in five minutes."""
    if not mail_enabled(settings):
        return
    for _ in range(5):
        lease = secrets.token_hex(16)
        with connect(settings) as db:
            row = db.execute("""UPDATE support_tickets
                SET lease_token = ?, next_attempt_at = ?, attempts = attempts + 1
                WHERE reference = (SELECT reference FROM support_tickets
                    WHERE delivery_status IN ('queued', 'retry') AND next_attempt_at <= ?
                    ORDER BY next_attempt_at LIMIT 1)
                RETURNING reference, attempts, email_copy, message, reply_email""", (lease, now + 300, now)).fetchone()
        if row is None:
            return
        status, next_attempt = "sent", now
        try:
            if row["email_copy"]:
                send_notification(settings, row["reference"], row["message"], row["reply_email"])
            else:
                send_notification(settings, row["reference"])
        except (OSError, ValueError, MessageError, RuntimeError):
            # SMTPException derives from OSError. Do not store provider errors or credentials.
            attempt = row["attempts"]
            status = "failed"
            if attempt <= len(RETRY_DELAYS):
                status, next_attempt = "retry", now + RETRY_DELAYS[attempt - 1]
        with connect(settings) as db:
            db.execute("""UPDATE support_tickets SET delivery_status = ?, next_attempt_at = ?, lease_token = NULL
                WHERE reference = ? AND lease_token = ?""", (status, next_attempt, row["reference"], lease))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Requeue failed/disabled support notifications after fixing SMTP.")
    parser.add_argument("action", choices=["retry-mail"])
    parser.parse_args()
    settings = Settings.from_env()
    if not mail_enabled(settings):
        parser.error("Configure the SMTP host, sender and destination first.")
    with connect(settings) as db:
        count = db.execute("""UPDATE support_tickets SET delivery_status='queued', attempts=0, next_attempt_at=0
            WHERE delivery_status IN ('disabled','failed')""").rowcount
    print(f"Requeued {count} notifications.")
