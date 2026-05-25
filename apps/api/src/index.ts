import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { Hono, type Context } from "hono";
import { cors } from "hono/cors";

import {
  countUserIdentities,
  createUserWithIdentity,
  createWalletNonce,
  deleteWalletIdentityByAddress,
  deleteUserTestData,
  ensureGoogleIdentity,
  ensureWalletIdentity,
  findUserByEmail,
  findUserByEmailAndRole,
  findUserById,
  findUserByProvider,
  findUsersByEmail,
  findUserByWalletAddress,
  findWalletNonce,
  markWalletNonceUsed,
  touchIdentityLogin,
  type UserRow
} from "./lib/db";
import { hasSessionSecret, readPublicConfig, type Env } from "./lib/env";
import { verifyGoogleAccessToken, verifyGoogleIdToken } from "./lib/google";
import { signToken, verifyToken, type RegistrationPayload, type SessionPayload } from "./lib/token";
import { createWalletLoginMessage, normalizeWalletAddress, recoverWalletAddress } from "./lib/wallet";

const SESSION_COOKIE_NAME = "crc_session";
type AppContext = Context<{ Bindings: Env }>;
type UserRole = "student" | "advertiser";
type AuthSurfaceOptions = {
  requiredRole?: UserRole;
  registrationRole?: UserRole;
};
type RegisterBody = {
  ticket?: string;
  role?: string;
  name?: string;
  email?: string;
  phone?: string;
  companyName?: string;
};

const app = new Hono<{ Bindings: Env }>();

app.use(
  "/api/*",
  cors({
    origin: (origin, c) => {
      if (!origin) {
        return c.env.APP_BASE_URL || "*";
      }

      return origin;
    },
    credentials: true
  })
);

function success<T>(data: T) {
  return {
    success: true as const,
    data,
    error: null
  };
}

function failure(message: string) {
  return {
    success: false as const,
    data: null,
    error: message
  };
}

function requireText(value: unknown, label: string) {
  const text = String(value || "").trim();

  if (!text) {
    throw new Error(`${label}은(는) 필수입니다.`);
  }

  return text;
}

function getSessionSecret(env: Env) {
  return env.SESSION_SECRET || "change-this-before-production";
}

function requireDatabaseBinding(env: Env) {
  const database = (env as Partial<Env>).DB;

  if (!database) {
    throw new Error("Cloudflare D1 binding이 설정되지 않았습니다. wrangler.toml의 [[d1_databases]]를 확인해 주세요.");
  }

  return database;
}

function requireSessionSecret(env: Env) {
  if (!hasSessionSecret(env)) {
    throw new Error("SESSION_SECRET이 설정되지 않았습니다. apps/api/.dev.vars를 확인해 주세요.");
  }

  return getSessionSecret(env);
}

function isSecureRequest(c: AppContext) {
  return new URL(c.req.url).protocol === "https:";
}

function isLocalOrPrivateHost(hostname: string) {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
  );
}

function isLocalDevelopmentRequest(c: AppContext) {
  const requestHost = new URL(c.req.url).hostname;
  const appBaseHost = (() => {
    try {
      return new URL(c.env.APP_BASE_URL || "").hostname;
    } catch {
      return "";
    }
  })();

  return isLocalOrPrivateHost(requestHost) || isLocalOrPrivateHost(appBaseHost);
}

function toPublicUser(user: UserRow) {
  return {
    id: user.id,
    role: user.role,
    status: user.status,
    name: user.name,
    email: user.email,
    phone: user.phone || "",
    avatarUrl: user.avatar_url || "",
    companyName: user.company_name || "",
    banReason: user.ban_reason || "",
    bannedAt: user.banned_at || null,
    walletAddress: user.linked_wallet_address || "",
    updatedAt: user.updated_at,
    createdAt: user.created_at
  };
}

async function setSessionCookie(c: AppContext, user: UserRow) {
  const token = await signToken(requireSessionSecret(c.env), {
    type: "session",
    sub: user.id,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7
  });

  setCookie(c, SESSION_COOKIE_NAME, token, {
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
    secure: isSecureRequest(c),
    maxAge: 60 * 60 * 24 * 7
  });
}

async function requireSessionUser(c: AppContext) {
  const token = getCookie(c, SESSION_COOKIE_NAME);

  if (!token) {
    throw new Error("로그인이 필요합니다.");
  }

  const payload = await verifyToken<SessionPayload>(requireSessionSecret(c.env), token);

  if (payload.type !== "session") {
    throw new Error("세션 토큰 형식이 올바르지 않습니다.");
  }

  const user = await findUserById(requireDatabaseBinding(c.env), payload.sub);

  if (!user) {
    throw new Error("사용자를 찾을 수 없습니다.");
  }

  if (user.status === "banned") {
    throw new Error(user.ban_reason || "이 계정은 현재 이용이 제한되어 있습니다.");
  }

  return user;
}

async function issueRegistrationTicket(env: Env, payload: Omit<RegistrationPayload, "type" | "exp">) {
  return signToken(requireSessionSecret(env), {
    ...payload,
    type: "register",
    exp: Math.floor(Date.now() / 1000) + 60 * 10
  });
}

function getRoleAccessMessage(role: UserRole) {
  return role === "student"
    ? "모바일 앱은 일반 사용자 계정으로만 이용할 수 있습니다."
    : "광고주 워크스페이스는 광고주 계정으로만 이용할 수 있습니다.";
}

function getGoogleIdentitySubject(role: UserRole, googleSub: string) {
  return `${role}:${googleSub}`;
}

async function completeGoogleSignIn(c: AppContext, profile: {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  avatarUrl: string;
}, options: AuthSurfaceOptions = {}) {
  if (!profile.emailVerified) {
    return c.json(failure("Google 계정의 이메일 검증이 필요합니다."), 403);
  }

  const database = requireDatabaseBinding(c.env);
  const role = options.registrationRole || options.requiredRole || "advertiser";
  const googleSubject = getGoogleIdentitySubject(role, profile.sub);
  let user = await findUserByProvider(database, "google", googleSubject);

  if (!user) {
    const matchedByEmail = await findUserByEmailAndRole(database, profile.email, role);

    if (matchedByEmail) {
      if (options.requiredRole && matchedByEmail.role !== options.requiredRole) {
        return c.json(failure(getRoleAccessMessage(options.requiredRole)), 403);
      }

      await ensureGoogleIdentity(
        database,
        matchedByEmail.id,
        googleSubject,
        profile.email,
        new Date().toISOString()
      );
      user = matchedByEmail;
    }
  }

  if (!user) {
    const ticket = await issueRegistrationTicket(c.env, {
      authMethod: "google",
      requiredRole: options.registrationRole,
      googleSub: profile.sub,
      email: profile.email,
      name: profile.name,
      avatarUrl: profile.avatarUrl
    });

    return c.json(
      success({
        registrationRequired: true,
        ticket,
        profile
      })
    );
  }

  if (user.status === "banned") {
    return c.json(failure(user.ban_reason || "이 계정은 현재 이용이 제한되어 있습니다."), 403);
  }

  if (options.requiredRole && user.role !== options.requiredRole) {
    return c.json(failure(getRoleAccessMessage(options.requiredRole)), 403);
  }

  await touchIdentityLogin(database, "google", googleSubject, new Date().toISOString());
  await setSessionCookie(c, user);

  return c.json(
    success({
      registrationRequired: false,
      user: toPublicUser(user)
    })
  );
}

async function completeWalletSignIn(c: AppContext, input: {
  walletAddress: string;
  nonce: string;
  signature: string;
}, options: AuthSurfaceOptions = {}) {
  const { walletAddress, nonce, signature } = input;
  const database = requireDatabaseBinding(c.env);
  const nonceRow = await findWalletNonce(database, walletAddress, nonce);

  if (!nonceRow) {
    return c.json(failure("유효한 nonce를 찾지 못했습니다."), 401);
  }

  if (new Date(nonceRow.expires_at).getTime() <= Date.now()) {
    return c.json(failure("nonce가 만료되었습니다."), 401);
  }

  const recovered = recoverWalletAddress(nonceRow.message, signature);

  if (recovered !== walletAddress) {
    return c.json(failure("서명한 지갑 주소가 요청한 주소와 다릅니다."), 401);
  }

  await markWalletNonceUsed(database, nonceRow.id, new Date().toISOString());
  const user = await findUserByWalletAddress(database, walletAddress);

  if (!user) {
    const ticket = await issueRegistrationTicket(c.env, {
      authMethod: "wallet",
      requiredRole: options.registrationRole,
      walletAddress
    });

    return c.json(
      success({
        registrationRequired: true,
        ticket,
        profile: {
          walletAddress
        }
      })
    );
  }

  if (user.status === "banned") {
    return c.json(failure(user.ban_reason || "이 계정은 현재 이용이 제한되어 있습니다."), 403);
  }

  if (options.requiredRole && user.role !== options.requiredRole) {
    return c.json(failure(getRoleAccessMessage(options.requiredRole)), 403);
  }

  await touchIdentityLogin(database, "wallet", walletAddress, new Date().toISOString());
  await setSessionCookie(c, user);

  return c.json(
    success({
      registrationRequired: false,
      user: toPublicUser(user)
    })
  );
}

async function completeRegistration(c: AppContext, body: RegisterBody, options: { forceRole?: UserRole } = {}) {
  const role = options.forceRole || requireText(body.role, "역할");

  if (!["student", "advertiser"].includes(role)) {
    return c.json(failure("공개 가입은 일반 사용자 또는 광고주만 가능합니다."), 403);
  }

  const typedRole = role as UserRole;
  const ticket = requireText(body.ticket, "가입 티켓");
  const payload = await verifyToken<RegistrationPayload>(requireSessionSecret(c.env), ticket);

  if (payload.type !== "register") {
    return c.json(failure("가입 티켓 형식이 올바르지 않습니다."), 400);
  }

  if (payload.requiredRole && role !== payload.requiredRole) {
    return c.json(failure(getRoleAccessMessage(payload.requiredRole)), 403);
  }

  const name = requireText(body.name || payload.name, "이름");
  const phone = requireText(body.phone, "전화번호");
  const email =
    payload.authMethod === "google"
      ? requireText(payload.email, "Google 이메일")
      : requireText(body.email, "이메일").toLowerCase();
  const database = requireDatabaseBinding(c.env);
  const existing = await findUserByEmailAndRole(database, email, typedRole);

  if (existing) {
    return c.json(failure("이미 사용 중인 이메일입니다."), 409);
  }

  const userId = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  await createUserWithIdentity(database, {
    id: userId,
    role: typedRole,
    name,
    email,
    phone,
    avatarUrl: payload.avatarUrl || "",
    companyName: role === "advertiser" ? requireText(body.companyName, "회사명") : "",
    googleSub:
      payload.authMethod === "google"
        ? getGoogleIdentitySubject(typedRole, requireText(payload.googleSub, "Google 계정"))
        : undefined,
    walletAddress:
      payload.authMethod === "wallet"
        ? normalizeWalletAddress(requireText(payload.walletAddress, "지갑 주소"))
        : undefined,
    createdAt
  });

  const user = await findUserById(database, userId);

  if (!user) {
    return c.json(failure("가입 후 사용자를 불러오지 못했습니다."), 500);
  }

  await setSessionCookie(c, user);

  return c.json(success({ user: toPublicUser(user) }));
}

app.get("/api/health", (c) => {
  return c.json(
    success({
      status: "ok",
      timestamp: new Date().toISOString()
    })
  );
});

app.get("/api/config", (c) => {
  return c.json(success(readPublicConfig(c.env)));
});

app.get("/api/auth/me", async (c) => {
  try {
    const user = await requireSessionUser(c);
    return c.json(success({ user: toPublicUser(user) }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "세션 확인에 실패했습니다."), 401);
  }
});

app.get("/api/mobile/auth/me", async (c) => {
  try {
    const user = await requireSessionUser(c);

    if (user.role !== "student") {
      return c.json(failure(getRoleAccessMessage("student")), 403);
    }

    return c.json(success({ user: toPublicUser(user) }));
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "세션 확인에 실패했습니다."), 401);
  }
});

app.post("/api/auth/logout", async (c) => {
  deleteCookie(c, SESSION_COOKIE_NAME, {
    path: "/"
  });

  return c.json(success({ ok: true }));
});

app.post("/api/mobile/auth/logout", async (c) => {
  deleteCookie(c, SESSION_COOKIE_NAME, {
    path: "/"
  });

  return c.json(success({ ok: true }));
});

app.post("/api/dev/login", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("개발용 로그인은 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const body: { role?: string } = await c.req.json<{ role?: string }>().catch(() => ({}));
    const role = body.role === "advertiser" ? "advertiser" : "student";
    const database = requireDatabaseBinding(c.env);
    const createdAt = new Date().toISOString();
    const profile =
      role === "advertiser"
        ? {
            googleSub: "dev-google-advertiser",
            name: "광운대학교",
            email: "dev.advertiser@campus-reward-chain.local",
            phone: "010-0000-0002",
            companyName: "광운대학교"
          }
        : {
            googleSub: "dev-google-student",
            name: "테스트 학생",
            email: "dev.student@campus-reward-chain.local",
            phone: "010-0000-0001",
            companyName: ""
          };

    let user = await findUserByProvider(database, "google", profile.googleSub);

    if (!user) {
      const matchedByEmail = await findUserByEmail(database, profile.email);

      if (matchedByEmail) {
        await ensureGoogleIdentity(database, matchedByEmail.id, profile.googleSub, profile.email, createdAt);
        user = matchedByEmail;
      }
    }

    if (!user) {
      const userId = crypto.randomUUID();

      await createUserWithIdentity(database, {
        id: userId,
        role,
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        avatarUrl: "",
        companyName: profile.companyName,
        googleSub: profile.googleSub,
        createdAt
      });

      user = await findUserById(database, userId);
    }

    if (!user) {
      return c.json(failure("개발용 사용자를 불러오지 못했습니다."), 500);
    }

    await touchIdentityLogin(database, "google", profile.googleSub, createdAt);
    await setSessionCookie(c, user);

    return c.json(success({ user: toPublicUser(user) }));
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "개발용 로그인 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/auth/google/verify", async (c) => {
  try {
    const body = await c.req.json<{ credential?: string }>();
    const credential = requireText(body.credential, "Google credential");
    const profile = await verifyGoogleIdToken(c.env.GOOGLE_CLIENT_ID || "", credential);
    return completeGoogleSignIn(c, profile, {
      requiredRole: "advertiser",
      registrationRole: "advertiser"
    });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "Google 로그인 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/auth/google/oauth/verify", async (c) => {
  try {
    const body = await c.req.json<{ accessToken?: string }>();
    const accessToken = requireText(body.accessToken, "Google access token");
    const profile = await verifyGoogleAccessToken(accessToken);
    return completeGoogleSignIn(c, profile, {
      requiredRole: "advertiser",
      registrationRole: "advertiser"
    });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "Google 로그인 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/mobile/auth/google/oauth/verify", async (c) => {
  try {
    const body = await c.req.json<{ accessToken?: string }>();
    const accessToken = requireText(body.accessToken, "Google access token");
    const profile = await verifyGoogleAccessToken(accessToken);

    return completeGoogleSignIn(c, profile, {
      requiredRole: "student",
      registrationRole: "student"
    });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "Google 로그인 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/dev/google/reset", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("이 초기화 기능은 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const body = await c.req.json<{ accessToken?: string }>();
    const accessToken = requireText(body.accessToken, "Google access token");
    const profile = await verifyGoogleAccessToken(accessToken);
    const database = requireDatabaseBinding(c.env);

    let user = await findUserByProvider(database, "google", profile.sub);

    if (!user) {
      user = await findUserByEmail(database, profile.email);
    }

    if (!user) {
      deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
      return c.json(
        success({
          removed: false,
          email: profile.email
        })
      );
    }

    await deleteUserTestData(database, user.id);
    deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });

    return c.json(
      success({
        removed: true,
        email: profile.email
      })
    );
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "Google 테스트 계정 초기화에 실패했습니다."),
      400
    );
  }
});

app.post("/api/dev/registration/reset", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("이 초기화 기능은 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const body = await c.req.json<{
      email?: string;
      walletAddress?: string;
    }>();
    const email = String(body.email || "").trim().toLowerCase();
    const walletAddressInput = String(body.walletAddress || "").trim();

    if (!email && !walletAddressInput) {
      return c.json(failure("초기화할 이메일 또는 지갑 주소를 입력해 주세요."), 400);
    }

    const database = requireDatabaseBinding(c.env);
    const matchedUsers = new Map<string, UserRow>();
    let normalizedWalletAddress = "";

    if (email) {
      const users = await findUsersByEmail(database, email);

      for (const user of users) {
        matchedUsers.set(user.id, user);
      }
    }

    if (walletAddressInput) {
      normalizedWalletAddress = normalizeWalletAddress(walletAddressInput);
      const user = await findUserByWalletAddress(database, normalizedWalletAddress);

      if (user) {
        matchedUsers.set(user.id, user);
      }
    }

    for (const user of matchedUsers.values()) {
      await deleteUserTestData(database, user.id);
    }

    deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });

    return c.json(
      success({
        removed: matchedUsers.size,
        email,
        walletAddress: normalizedWalletAddress
      })
    );
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "가입 테스트 데이터 초기화에 실패했습니다."),
      400
    );
  }
});

app.post("/api/dev/wallet/reset", async (c) => {
  try {
    if (!isLocalDevelopmentRequest(c)) {
      return c.json(failure("이 초기화 기능은 로컬 개발 환경에서만 사용할 수 있습니다."), 403);
    }

    const body = await c.req.json<{
      walletAddress?: string;
      nonce?: string;
      signature?: string;
    }>();
    const walletAddress = normalizeWalletAddress(requireText(body.walletAddress, "지갑 주소"));
    const nonce = requireText(body.nonce, "nonce");
    const signature = requireText(body.signature, "서명");
    const database = requireDatabaseBinding(c.env);
    const nonceRow = await findWalletNonce(database, walletAddress, nonce);

    if (!nonceRow) {
      return c.json(failure("유효한 nonce를 찾지 못했습니다."), 401);
    }

    if (new Date(nonceRow.expires_at).getTime() <= Date.now()) {
      return c.json(failure("nonce가 만료되었습니다."), 401);
    }

    const recovered = recoverWalletAddress(nonceRow.message, signature);

    if (recovered !== walletAddress) {
      return c.json(failure("서명한 지갑 주소가 요청한 주소와 다릅니다."), 401);
    }

    await markWalletNonceUsed(database, nonceRow.id, new Date().toISOString());
    const user = await findUserByWalletAddress(database, walletAddress);

    if (!user) {
      deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
      return c.json(
        success({
          removed: false,
          walletAddress,
          mode: "none"
        })
      );
    }

    const identityCount = await countUserIdentities(database, user.id);

    if (identityCount > 1) {
      await deleteWalletIdentityByAddress(database, walletAddress);
      deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
      return c.json(
        success({
          removed: true,
          walletAddress,
          mode: "unlinked"
        })
      );
    }

    await deleteUserTestData(database, user.id);
    deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });

    return c.json(
      success({
        removed: true,
        walletAddress,
        mode: "deleted"
      })
    );
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "MetaMask 테스트 데이터 초기화에 실패했습니다."),
      400
    );
  }
});

app.post("/api/auth/wallet/nonce", async (c) => {
  try {
    const body = await c.req.json<{ walletAddress?: string }>();
    const walletAddress = normalizeWalletAddress(requireText(body.walletAddress, "지갑 주소"));
    const nonce = crypto.randomUUID().replace(/-/g, "").slice(0, 24);
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 5).toISOString();
    const message = createWalletLoginMessage(c.env.APP_NAME || "Campus Rewardy", nonce);
    const database = requireDatabaseBinding(c.env);

    await createWalletNonce(database, {
      id: crypto.randomUUID(),
      walletAddress,
      nonce,
      message,
      expiresAt,
      createdAt
    });

    return c.json(
      success({
        walletAddress,
        nonce,
        message,
        expiresAt
      })
    );
  } catch (error) {
    return c.json(failure(error instanceof Error ? error.message : "nonce 발급에 실패했습니다."), 400);
  }
});

app.post("/api/auth/wallet/verify", async (c) => {
  try {
    const body = await c.req.json<{
      walletAddress?: string;
      nonce?: string;
      signature?: string;
    }>();
    const walletAddress = normalizeWalletAddress(requireText(body.walletAddress, "지갑 주소"));
    const nonce = requireText(body.nonce, "nonce");
    const signature = requireText(body.signature, "서명");
    return completeWalletSignIn(c, { walletAddress, nonce, signature });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "지갑 로그인 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/mobile/auth/wallet/verify", async (c) => {
  try {
    const body = await c.req.json<{
      walletAddress?: string;
      nonce?: string;
      signature?: string;
    }>();
    const walletAddress = normalizeWalletAddress(requireText(body.walletAddress, "지갑 주소"));
    const nonce = requireText(body.nonce, "nonce");
    const signature = requireText(body.signature, "서명");

    return completeWalletSignIn(c, { walletAddress, nonce, signature }, {
      requiredRole: "student",
      registrationRole: "student"
    });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "지갑 로그인 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/account/wallet/link", async (c) => {
  try {
    const sessionUser = await requireSessionUser(c);
    const body = await c.req.json<{
      walletAddress?: string;
      nonce?: string;
      signature?: string;
    }>();
    const walletAddress = normalizeWalletAddress(requireText(body.walletAddress, "지갑 주소"));
    const nonce = requireText(body.nonce, "nonce");
    const signature = requireText(body.signature, "서명");
    const database = requireDatabaseBinding(c.env);
    const nonceRow = await findWalletNonce(database, walletAddress, nonce);

    if (!nonceRow) {
      return c.json(failure("유효한 nonce를 찾지 못했습니다."), 401);
    }

    if (new Date(nonceRow.expires_at).getTime() <= Date.now()) {
      return c.json(failure("nonce가 만료되었습니다."), 401);
    }

    const recovered = recoverWalletAddress(nonceRow.message, signature);

    if (recovered !== walletAddress) {
      return c.json(failure("서명한 지갑 주소가 요청한 주소와 다릅니다."), 401);
    }

    await markWalletNonceUsed(database, nonceRow.id, new Date().toISOString());

    if (sessionUser.linked_wallet_address && sessionUser.linked_wallet_address !== walletAddress) {
      return c.json(failure("이 계정에는 이미 다른 지갑이 연결되어 있습니다."), 409);
    }

    const walletOwner = await findUserByWalletAddress(database, walletAddress);

    if (walletOwner && walletOwner.id !== sessionUser.id) {
      return c.json(failure("이 지갑은 다른 계정에 이미 연결되어 있습니다."), 409);
    }

    await ensureWalletIdentity(database, sessionUser.id, walletAddress, new Date().toISOString());
    await touchIdentityLogin(database, "wallet", walletAddress, new Date().toISOString());

    const refreshedUser = await findUserById(database, sessionUser.id);

    if (!refreshedUser) {
      return c.json(failure("지갑 연결 후 사용자 정보를 불러오지 못했습니다."), 500);
    }

    return c.json(
      success({
        user: toPublicUser(refreshedUser)
      })
    );
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "지갑 연결에 실패했습니다."),
      400
    );
  }
});

app.post("/api/account/wallet/unlink", async (c) => {
  try {
    const sessionUser = await requireSessionUser(c);
    const database = requireDatabaseBinding(c.env);

    if (!sessionUser.linked_wallet_address) {
      return c.json(failure("현재 연결된 지갑이 없습니다."), 409);
    }

    const identityCount = await countUserIdentities(database, sessionUser.id);

    if (identityCount <= 1) {
      return c.json(failure("이 계정의 마지막 로그인 수단은 해제할 수 없습니다."), 409);
    }

    await deleteWalletIdentityByAddress(database, sessionUser.linked_wallet_address);

    const refreshedUser = await findUserById(database, sessionUser.id);

    if (!refreshedUser) {
      return c.json(failure("지갑 해제 후 사용자 정보를 불러오지 못했습니다."), 500);
    }

    return c.json(
      success({
        user: toPublicUser(refreshedUser)
      })
    );
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "지갑 연결 해제에 실패했습니다."),
      400
    );
  }
});

app.post("/api/auth/register", async (c) => {
  try {
    const body = await c.req.json<RegisterBody>();
    return completeRegistration(c, body, { forceRole: "advertiser" });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "회원가입 처리에 실패했습니다."),
      400
    );
  }
});

app.post("/api/mobile/auth/register", async (c) => {
  try {
    const body = await c.req.json<RegisterBody>();
    return completeRegistration(c, body, { forceRole: "student" });
  } catch (error) {
    return c.json(
      failure(error instanceof Error ? error.message : "회원가입 처리에 실패했습니다."),
      400
    );
  }
});

app.notFound((c) => {
  return c.json(failure("API route not found."), 404);
});

export default app;
