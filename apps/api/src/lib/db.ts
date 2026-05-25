export type UserRow = {
  id: string;
  role: "student" | "advertiser";
  status: "active" | "banned" | "pending";
  name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  company_name: string | null;
  school_name: string | null;
  year_label: string | null;
  ban_reason: string | null;
  banned_at: string | null;
  banned_by_user_id: string | null;
  linked_wallet_address: string | null;
  created_at: string;
  updated_at: string;
};

const USER_SELECT = `
  SELECT
    users.*,
    (
      SELECT auth_identities.wallet_address
      FROM auth_identities
      WHERE auth_identities.user_id = users.id
        AND auth_identities.provider = 'wallet'
      LIMIT 1
    ) AS linked_wallet_address
  FROM users
`;

export type WalletNonceRow = {
  id: string;
  wallet_address: string;
  nonce: string;
  message: string;
  expires_at: string;
  used_at: string | null;
  created_at: string;
};

export async function findUserById(db: D1Database, userId: string) {
  return db.prepare(`${USER_SELECT} WHERE users.id = ?`).bind(userId).first<UserRow>();
}

export async function findUserByEmail(db: D1Database, email: string) {
  return db
    .prepare(`${USER_SELECT} WHERE lower(users.email) = lower(?)`)
    .bind(email)
    .first<UserRow>();
}

export async function findUsersByEmail(db: D1Database, email: string) {
  const result = await db
    .prepare(`${USER_SELECT} WHERE lower(users.email) = lower(?)`)
    .bind(email)
    .all<UserRow>();

  return result.results || [];
}

export async function findUserByEmailAndRole(
  db: D1Database,
  email: string,
  role: "student" | "advertiser"
) {
  return db
    .prepare(`${USER_SELECT} WHERE lower(users.email) = lower(?) AND users.role = ?`)
    .bind(email, role)
    .first<UserRow>();
}

export async function findUserByProvider(
  db: D1Database,
  provider: string,
  providerSubject: string
) {
  return db
    .prepare(
      `
        SELECT
          users.*,
          (
            SELECT linked_wallet.wallet_address
            FROM auth_identities AS linked_wallet
            WHERE linked_wallet.user_id = users.id
              AND linked_wallet.provider = 'wallet'
            LIMIT 1
          ) AS linked_wallet_address
        FROM auth_identities
        JOIN users ON users.id = auth_identities.user_id
        WHERE auth_identities.provider = ?
          AND auth_identities.provider_subject = ?
      `
    )
    .bind(provider, providerSubject)
    .first<UserRow>();
}

export async function findUserByWalletAddress(db: D1Database, walletAddress: string) {
  return db
    .prepare(
      `
        SELECT
          users.*,
          (
            SELECT linked_wallet.wallet_address
            FROM auth_identities AS linked_wallet
            WHERE linked_wallet.user_id = users.id
              AND linked_wallet.provider = 'wallet'
            LIMIT 1
          ) AS linked_wallet_address
        FROM auth_identities
        JOIN users ON users.id = auth_identities.user_id
        WHERE auth_identities.wallet_address = ?
      `
    )
    .bind(walletAddress)
    .first<UserRow>();
}

export async function createWalletNonce(
  db: D1Database,
  entry: {
    id: string;
    walletAddress: string;
    nonce: string;
    message: string;
    expiresAt: string;
    createdAt: string;
  }
) {
  await db
    .prepare(
      `
        INSERT INTO wallet_login_nonces (
          id, wallet_address, nonce, message, expires_at, used_at, created_at
        ) VALUES (?, ?, ?, ?, ?, NULL, ?)
      `
    )
    .bind(
      entry.id,
      entry.walletAddress,
      entry.nonce,
      entry.message,
      entry.expiresAt,
      entry.createdAt
    )
    .run();
}

export async function findWalletNonce(
  db: D1Database,
  walletAddress: string,
  nonce: string
) {
  return db
    .prepare(
      `
        SELECT *
        FROM wallet_login_nonces
        WHERE wallet_address = ?
          AND nonce = ?
          AND used_at IS NULL
        ORDER BY created_at DESC
        LIMIT 1
      `
    )
    .bind(walletAddress, nonce)
    .first<WalletNonceRow>();
}

export async function markWalletNonceUsed(db: D1Database, id: string, usedAt: string) {
  await db
    .prepare("UPDATE wallet_login_nonces SET used_at = ? WHERE id = ?")
    .bind(usedAt, id)
    .run();
}

export async function ensureGoogleIdentity(
  db: D1Database,
  userId: string,
  googleSub: string,
  email: string,
  createdAt: string
) {
  await db
    .prepare(
      `
        INSERT OR IGNORE INTO auth_identities (
          id, user_id, provider, provider_subject, wallet_address, email, created_at, last_login_at
        ) VALUES (?, ?, 'google', ?, NULL, ?, ?, NULL)
      `
    )
    .bind(crypto.randomUUID(), userId, googleSub, email, createdAt)
    .run();
}

export async function ensureWalletIdentity(
  db: D1Database,
  userId: string,
  walletAddress: string,
  createdAt: string
) {
  await db
    .prepare(
      `
        INSERT OR IGNORE INTO auth_identities (
          id, user_id, provider, provider_subject, wallet_address, email, created_at, last_login_at
        ) VALUES (?, ?, 'wallet', ?, ?, NULL, ?, NULL)
      `
    )
    .bind(crypto.randomUUID(), userId, walletAddress, walletAddress, createdAt)
    .run();
}

export async function touchIdentityLogin(
  db: D1Database,
  provider: string,
  subject: string,
  lastLoginAt: string
) {
  await db
    .prepare(
      `
        UPDATE auth_identities
        SET last_login_at = ?
        WHERE provider = ?
          AND provider_subject = ?
      `
    )
    .bind(lastLoginAt, provider, subject)
    .run();
}

export async function createUserWithIdentity(
  db: D1Database,
  input: {
    id: string;
    role: "student" | "advertiser";
    name: string;
    email: string;
    phone: string;
    avatarUrl: string;
    companyName?: string;
    googleSub?: string;
    walletAddress?: string;
    createdAt: string;
  }
) {
  await db.batch([
    db
      .prepare(
        `
          INSERT INTO users (
            id, role, status, name, email, phone, avatar_url,
            company_name, school_name, year_label,
            ban_reason, banned_at, banned_by_user_id,
            created_at, updated_at
          ) VALUES (?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, '', NULL, NULL, ?, ?)
        `
      )
      .bind(
        input.id,
        input.role,
        input.name,
        input.email,
        input.phone,
        input.avatarUrl || null,
        input.companyName || null,
        null,
        null,
        input.createdAt,
        input.createdAt
      ),
    db
      .prepare(
        `
          INSERT INTO balances (
            user_id, deposited_amount, available_amount, locked_amount,
            reward_amount, withdrawable_amount, updated_at
          ) VALUES (?, '0', '0', '0', '0', '0', ?)
        `
      )
      .bind(input.id, input.createdAt)
  ]);

  if (input.googleSub) {
    await ensureGoogleIdentity(db, input.id, input.googleSub, input.email, input.createdAt);
  }

  if (input.walletAddress) {
    await ensureWalletIdentity(db, input.id, input.walletAddress, input.createdAt);
  }
}

export async function deleteUserTestData(db: D1Database, userId: string) {
  await db.batch([
    db.prepare("UPDATE users SET banned_by_user_id = NULL WHERE banned_by_user_id = ?").bind(userId),
    db.prepare("DELETE FROM chain_transactions WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM withdrawals WHERE student_user_id = ?").bind(userId),
    db.prepare("DELETE FROM participations WHERE student_user_id = ?").bind(userId),
    db.prepare("DELETE FROM campaigns WHERE advertiser_user_id = ?").bind(userId),
    db.prepare("DELETE FROM users WHERE id = ?").bind(userId)
  ]);
}

export async function countUserIdentities(db: D1Database, userId: string) {
  const row = await db
    .prepare(
      `
        SELECT COUNT(*) AS count
        FROM auth_identities
        WHERE user_id = ?
      `
    )
    .bind(userId)
    .first<{ count: number | string }>();

  return Number(row?.count || 0);
}

export async function deleteWalletIdentityByAddress(db: D1Database, walletAddress: string) {
  await db
    .prepare(
      `
        DELETE FROM auth_identities
        WHERE provider = 'wallet'
          AND wallet_address = ?
      `
    )
    .bind(walletAddress)
    .run();
}
