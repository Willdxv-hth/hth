CREATE TABLE sessions (
    session_id TEXT PRIMARY KEY,
    write_token_hash BLOB NOT NULL,
    created_at INTEGER NOT NULL,
    last_seen INTEGER NOT NULL,
    disconnected_at INTEGER,
    device TEXT NOT NULL,
    day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 25),
    mode TEXT NOT NULL,
    delivered INTEGER NOT NULL,
    rate REAL NOT NULL,
    completed_regions INTEGER NOT NULL,
    hubs INTEGER NOT NULL,
    activity TEXT NOT NULL,
    language TEXT NOT NULL
);
CREATE INDEX sessions_last_seen ON sessions(last_seen);
CREATE INDEX sessions_created ON sessions(created_at);
CREATE TABLE events (
    session_id TEXT NOT NULL REFERENCES sessions ON DELETE CASCADE,
    event_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    day INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (session_id,event_id)
);
CREATE INDEX events_created ON events(created_at);
CREATE TABLE playtime (
    session_id TEXT NOT NULL REFERENCES sessions ON DELETE CASCADE,
    hour_start INTEGER NOT NULL,
    play_seconds INTEGER NOT NULL,
    PRIMARY KEY (session_id,hour_start)
);
CREATE INDEX playtime_hours ON playtime(hour_start);
CREATE TABLE admins (
    username TEXT PRIMARY KEY,
    salt BLOB NOT NULL,
    password_hash BLOB NOT NULL
);
CREATE TABLE admin_sessions (
    token_hash BLOB PRIMARY KEY,
    username TEXT NOT NULL REFERENCES admins ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
);
CREATE INDEX admin_expiry ON admin_sessions(expires_at);
CREATE TABLE maintenance (key TEXT PRIMARY KEY, updated_at INTEGER NOT NULL);
