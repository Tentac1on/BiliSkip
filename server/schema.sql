CREATE TABLE IF NOT EXISTS votes (
 video TEXT NOT NULL,
 voter TEXT NOT NULL,
 segments TEXT NOT NULL CHECK(length(segments)<=4096),
 added INTEGER NOT NULL,
 PRIMARY KEY(video,voter)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS expiry ON votes(added);

-- Bound growth even if many different network sources submit unique IDs.
CREATE TABLE IF NOT EXISTS budgets(day INTEGER PRIMARY KEY, writes INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS cap BEFORE INSERT ON votes
WHEN (SELECT writes FROM budgets WHERE day=NEW.added/86400)>=3000
BEGIN SELECT RAISE(ABORT,'daily cap'); END;
CREATE TRIGGER IF NOT EXISTS meter AFTER INSERT ON votes
BEGIN
 INSERT INTO budgets(day,writes) VALUES(NEW.added/86400,1)
 ON CONFLICT(day) DO UPDATE SET writes=writes+1;
END;
CREATE TABLE IF NOT EXISTS server_secret(id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL);
INSERT OR IGNORE INTO server_secret VALUES(1,hex(randomblob(32)));
