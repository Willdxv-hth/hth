ALTER TABLE support_tickets ADD COLUMN email_copy INTEGER NOT NULL DEFAULT 0 CHECK (email_copy IN (0, 1));
