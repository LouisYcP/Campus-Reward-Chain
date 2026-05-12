const crypto = require("crypto");
const { getAddress, verifyMessage } = require("ethers");

const { runtime } = require("./config/runtime");

function base64UrlEncode(input) {
  return Buffer.from(input).toString("base64url");
}

function base64UrlDecode(input) {
  return Buffer.from(input, "base64url").toString("utf8");
}

function normalizeWalletAddress(value) {
  return getAddress(String(value || "").trim());
}

function createNonceValue() {
  return crypto.randomBytes(16).toString("hex");
}

function buildWalletLoginMessage(nonce) {
  return `${runtime.appName} login nonce: ${nonce}`;
}

function createAuthToken(payload) {
  const header = {
    alg: "HS256",
    typ: "JWT"
  };

  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto
    .createHmac("sha256", runtime.authSecret)
    .update(signingInput)
    .digest("base64url");

  return `${signingInput}.${signature}`;
}

function verifyAuthToken(token) {
  const [encodedHeader, encodedPayload, signature] = String(token || "").split(".");

  if (!encodedHeader || !encodedPayload || !signature) {
    throw new Error("토큰 형식이 올바르지 않습니다.");
  }

  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const expectedSignature = crypto
    .createHmac("sha256", runtime.authSecret)
    .update(signingInput)
    .digest("base64url");

  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
    throw new Error("토큰 서명이 유효하지 않습니다.");
  }

  const payload = JSON.parse(base64UrlDecode(encodedPayload));

  if (payload.exp && Date.now() > payload.exp) {
    throw new Error("토큰이 만료되었습니다.");
  }

  return payload;
}

function issueUserToken(user) {
  return createAuthToken({
    sub: user.id,
    role: user.role,
    walletAddress: user.walletAddress,
    exp: Date.now() + runtime.authTokenTtlMs
  });
}

function recoverWalletAddress(message, signature) {
  return normalizeWalletAddress(verifyMessage(message, signature));
}

module.exports = {
  buildWalletLoginMessage,
  createNonceValue,
  issueUserToken,
  normalizeWalletAddress,
  recoverWalletAddress,
  verifyAuthToken
};
