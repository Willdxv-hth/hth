CREATE TABLE support_tickets (
    reference TEXT PRIMARY KEY,
    request_id TEXT UNIQUE NOT NULL,
    created_at INTEGER NOT NULL,
    message TEXT NOT NULL,
    reply_email TEXT,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
    delivery_status TEXT NOT NULL CHECK (delivery_status IN ('queued', 'retry', 'sent', 'failed', 'disabled')),
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at INTEGER NOT NULL,
    lease_token TEXT
);
CREATE INDEX support_tickets_created ON support_tickets(created_at, reference);
CREATE INDEX support_tickets_due ON support_tickets(next_attempt_at)
    WHERE delivery_status IN ('queued', 'retry');
