const crypto = require("crypto");

const { runtime } = require("../config/runtime");

let jwkCache = {
  expiresAt: 0,
  keysById: new Map()
};

function decodeBase64Url(value) {
  return Buffer.from(String(value || ""), "base64url");
}

function parseJwt(token) {
  const [encodedHeader, encodedPayload, encodedSignature] = String(token || "").split(".");

  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    throw new Error("Google credential 형식이 올바르지 않습니다.");
  }

  return {
    header: JSON.parse(decodeBase64Url(encodedHeader).toString("utf8")),
    payload: JSON.parse(decodeBase64Url(encodedPayload).toString("utf8")),
    signature: decodeBase64Url(encodedSignature),
    signingInput: `${encodedHeader}.${encodedPayload}`
  };
}

async function fetchGoogleJwks() {
  if (Date.now() < jwkCache.expiresAt && jwkCache.keysById.size) {
    return jwkCache.keysById;
  }

  const response = await fetch("https://www.googleapis.com/oauth2/v3/certs");

  if (!response.ok) {
    throw new Error("Google 공개 키를 가져오지 못했습니다.");
  }

  const payload = await response.json();
  const cacheHeader = response.headers.get("cache-control") || "";
  const maxAgeMatch = cacheHeader.match(/max-age=(\d+)/);
  const maxAgeMs = Number(maxAgeMatch?.[1] || "300") * 1000;
  const keysById = new Map();

  for (const key of payload.keys || []) {
    if (key.kid) {
      keysById.set(key.kid, key);
    }
  }

  jwkCache = {
    expiresAt: Date.now() + maxAgeMs,
    keysById
  };

  return keysById;
}

async function verifyGoogleIdToken(credential) {
  if (!runtime.auth.googleClientId) {
    throw new Error("GOOGLE_CLIENT_ID가 설정되지 않았습니다.");
  }

  const { header, payload, signature, signingInput } = parseJwt(credential);

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("지원하지 않는 Google 토큰 형식입니다.");
  }

  const jwks = await fetchGoogleJwks();
  const jwk = jwks.get(header.kid);

  if (!jwk) {
    throw new Error("Google 공개 키를 찾지 못했습니다.");
  }

  const key = crypto.createPublicKey({
    key: jwk,
    format: "jwk"
  });
  const verified = crypto.verify(
    "RSA-SHA256",
    Buffer.from(signingInput),
    key,
    signature
  );

  if (!verified) {
    throw new Error("Google 토큰 서명 검증에 실패했습니다.");
  }

  if (!["https://accounts.google.com", "accounts.google.com"].includes(payload.iss)) {
    throw new Error("Google 토큰 발급자가 올바르지 않습니다.");
  }

  if (payload.aud !== runtime.auth.googleClientId) {
    throw new Error("Google 토큰 audience가 일치하지 않습니다.");
  }

  if (!payload.exp || Date.now() >= Number(payload.exp) * 1000) {
    throw new Error("Google 토큰이 만료되었습니다.");
  }

  return {
    sub: String(payload.sub || "").trim(),
    email: String(payload.email || "").trim().toLowerCase(),
    name: String(payload.name || "").trim(),
    picture: String(payload.picture || "").trim(),
    emailVerified: Boolean(payload.email_verified)
  };
}

module.exports = {
  verifyGoogleIdToken
};
