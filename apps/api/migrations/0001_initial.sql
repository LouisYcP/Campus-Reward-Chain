PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('student', 'advertiser', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'banned', 'pending')),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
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
  FOREIGN KEY (banned_by_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS auth_identities (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'wallet', 'apple', 'kakao', 'line')),
  provider_subject TEXT,
  wallet_address TEXT,
  email TEXT,
  created_at TEXT NOT NULL,
  last_login_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE (provider, provider_subject),
  UNIQUE (wallet_address)
);

CREATE INDEX IF NOT EXISTS idx_auth_identities_user_id
  ON auth_identities(user_id);

CREATE TABLE IF NOT EXISTS admin_allowlist (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  provider TEXT NOT NULL DEFAULT 'google',
  provider_subject TEXT UNIQUE,
  note TEXT,
  created_at TEXT NOT NULL,
  created_by_user_id TEXT,
  FOREIGN KEY (created_by_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS wallet_login_nonces (
  id TEXT PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  nonce TEXT NOT NULL,
  message TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (wallet_address, nonce)
);

CREATE INDEX IF NOT EXISTS idx_wallet_login_nonces_wallet_address
  ON wallet_login_nonces(wallet_address);

CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  advertiser_user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  budget_amount TEXT NOT NULL,
  reserved_amount TEXT NOT NULL DEFAULT '0',
  spent_amount TEXT NOT NULL DEFAULT '0',
  status TEXT NOT NULL CHECK (status IN ('draft', 'active', 'paused', 'ended')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (advertiser_user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_campaigns_advertiser
  ON campaigns(advertiser_user_id);

CREATE TABLE IF NOT EXISTS missions (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  advertiser_user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  reward_amount TEXT NOT NULL,
  submission_type TEXT NOT NULL CHECK (submission_type IN ('image', 'text', 'mixed')),
  max_participants INTEGER NOT NULL,
  current_participants INTEGER NOT NULL DEFAULT 0,
  reserved_budget_amount TEXT NOT NULL DEFAULT '0',
  status TEXT NOT NULL CHECK (status IN ('draft', 'active', 'paused', 'ended')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (advertiser_user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_missions_campaign
  ON missions(campaign_id);

CREATE TABLE IF NOT EXISTS participations (
  id TEXT PRIMARY KEY,
  mission_id TEXT NOT NULL,
  student_user_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('joined', 'submitted', 'approved', 'rejected', 'rewarded')
  ),
  proof_text TEXT,
  proof_url TEXT,
  review_note TEXT,
  rejection_reason TEXT,
  joined_at TEXT NOT NULL,
  submitted_at TEXT,
  approved_at TEXT,
  rewarded_at TEXT,
  rejected_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (mission_id) REFERENCES missions(id) ON DELETE CASCADE,
  FOREIGN KEY (student_user_id) REFERENCES users(id),
  UNIQUE (mission_id, student_user_id)
);

CREATE INDEX IF NOT EXISTS idx_participations_student
  ON participations(student_user_id);

CREATE TABLE IF NOT EXISTS balances (
  user_id TEXT PRIMARY KEY,
  deposited_amount TEXT NOT NULL DEFAULT '0',
  available_amount TEXT NOT NULL DEFAULT '0',
  locked_amount TEXT NOT NULL DEFAULT '0',
  reward_amount TEXT NOT NULL DEFAULT '0',
  withdrawable_amount TEXT NOT NULL DEFAULT '0',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS withdrawals (
  id TEXT PRIMARY KEY,
  student_user_id TEXT NOT NULL,
  wallet_address TEXT NOT NULL,
  amount TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('processing', 'sent', 'failed')
  ),
  tx_hash TEXT,
  explorer_url TEXT,
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (student_user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_withdrawals_student
  ON withdrawals(student_user_id);

CREATE TABLE IF NOT EXISTS chain_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('deposit', 'reward', 'withdraw')),
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
  asset_symbol TEXT NOT NULL,
  amount TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'failed')),
  tx_hash TEXT,
  network TEXT NOT NULL,
  explorer_url TEXT,
  block_number INTEGER,
  related_entity_type TEXT,
  related_entity_id TEXT,
  note TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  confirmed_at TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_chain_transactions_user
  ON chain_transactions(user_id);

CREATE INDEX IF NOT EXISTS idx_chain_transactions_related
  ON chain_transactions(related_entity_type, related_entity_id);
