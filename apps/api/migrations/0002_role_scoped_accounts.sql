PRAGMA foreign_keys = OFF;

CREATE TABLE users_next (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('student', 'advertiser')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'banned', 'pending')),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  company_name TEXT,
  school_name TEXT,
  year_label TEXT,
  ban_reason TEXT,
  banned_at TEXT,
  banned_by_user_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (banned_by_user_id) REFERENCES users_next(id),
  UNIQUE (role, email)
);

INSERT INTO users_next (
  id, role, status, name, email, phone, avatar_url,
  company_name, school_name, year_label,
  ban_reason, banned_at, banned_by_user_id,
  created_at, updated_at
)
SELECT
  id, role, status, name, email, phone, avatar_url,
  company_name, school_name, year_label,
  ban_reason, banned_at, banned_by_user_id,
  created_at, updated_at
FROM users;

DROP TABLE users;
ALTER TABLE users_next RENAME TO users;

PRAGMA foreign_keys = ON;
