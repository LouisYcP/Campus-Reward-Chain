const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeBase64Url(value: Uint8Array | string) {
  const bytes = typeof value === "string" ? encoder.encode(value) : value;
  let binary = "";

  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4 || 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

async function importHmacKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export type SessionPayload = {
  type: "session";
  sub: string;
  role: string;
  exp: number;
};

export type RegistrationPayload = {
  type: "register";
  authMethod: "google" | "wallet";
  requiredRole?: "student" | "advertiser";
  email?: string;
  name?: string;
  avatarUrl?: string;
  googleSub?: string;
  walletAddress?: string;
  exp: number;
};

type SignedPayload = SessionPayload | RegistrationPayload;

export async function signToken(secret: string, payload: SignedPayload) {
  const header = {
    alg: "HS256",
    typ: "JWT"
  };
  const encodedHeader = encodeBase64Url(JSON.stringify(header));
  const encodedPayload = encodeBase64Url(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(signingInput));

  return `${signingInput}.${encodeBase64Url(new Uint8Array(signature))}`;
}

export async function verifyToken<T extends SignedPayload>(secret: string, token: string) {
  const [encodedHeader, encodedPayload, encodedSignature] = String(token || "").split(".");

  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    throw new Error("토큰 형식이 올바르지 않습니다.");
  }

  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = decodeBase64Url(encodedSignature);
  const key = await importHmacKey(secret);
  const verified = await crypto.subtle.verify(
    "HMAC",
    key,
    signature,
    encoder.encode(signingInput)
  );

  if (!verified) {
    throw new Error("토큰 서명이 유효하지 않습니다.");
  }

  const payload = JSON.parse(decoder.decode(decodeBase64Url(encodedPayload))) as T;

  if (payload.exp * 1000 <= Date.now()) {
    throw new Error("토큰이 만료되었습니다.");
  }

  return payload;
}
