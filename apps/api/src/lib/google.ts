const googleJwkCache = {
  expiresAt: 0,
  keys: new Map<string, GoogleJwk>()
};

const googleOpenIdConfigCache = {
  expiresAt: 0,
  userInfoEndpoint: ""
};

const textEncoder = new TextEncoder();

type GoogleJwk = JsonWebKey & {
  kid?: string;
};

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

function parseJwt(token: string) {
  const [encodedHeader, encodedPayload, encodedSignature] = String(token || "").split(".");

  if (!encodedHeader || !encodedPayload || !encodedSignature) {
    throw new Error("Google credential 형식이 올바르지 않습니다.");
  }

  return {
    header: JSON.parse(new TextDecoder().decode(decodeBase64Url(encodedHeader))) as {
      alg: string;
      kid: string;
    },
    payload: JSON.parse(new TextDecoder().decode(decodeBase64Url(encodedPayload))) as {
      aud: string | string[];
      email?: string;
      email_verified?: boolean;
      exp: number;
      iss: string;
      name?: string;
      picture?: string;
      sub: string;
    },
    signature: decodeBase64Url(encodedSignature),
    signingInput: `${encodedHeader}.${encodedPayload}`
  };
}

async function getGoogleJwk(kid: string) {
  if (Date.now() >= googleJwkCache.expiresAt || !googleJwkCache.keys.size) {
    const response = await fetch("https://www.googleapis.com/oauth2/v3/certs");

    if (!response.ok) {
      throw new Error("Google 공개 키를 불러오지 못했습니다.");
    }

    const payload = (await response.json()) as { keys: GoogleJwk[] };
    const cacheControl = response.headers.get("cache-control") || "";
    const maxAge = Number(cacheControl.match(/max-age=(\d+)/)?.[1] || "300");

    googleJwkCache.keys.clear();
    payload.keys.forEach((key) => {
      if (key.kid) {
        googleJwkCache.keys.set(key.kid, key);
      }
    });
    googleJwkCache.expiresAt = Date.now() + maxAge * 1000;
  }

  return googleJwkCache.keys.get(kid);
}

export async function verifyGoogleIdToken(clientId: string, credential: string) {
  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID가 설정되지 않았습니다.");
  }

  const { header, payload, signature, signingInput } = parseJwt(credential);

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Google 토큰 헤더가 올바르지 않습니다.");
  }

  const jwk = await getGoogleJwk(header.kid);

  if (!jwk) {
    throw new Error("Google 공개 키를 찾지 못했습니다.");
  }

  const key = await crypto.subtle.importKey(
    "jwk",
    jwk,
    {
      name: "RSASSA-PKCS1-v1_5",
      hash: "SHA-256"
    },
    false,
    ["verify"]
  );
  const verified = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    signature,
    textEncoder.encode(signingInput)
  );

  if (!verified) {
    throw new Error("Google 토큰 서명 검증에 실패했습니다.");
  }

  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];

  if (!audiences.includes(clientId)) {
    throw new Error("Google 토큰 audience가 일치하지 않습니다.");
  }

  if (!["https://accounts.google.com", "accounts.google.com"].includes(payload.iss)) {
    throw new Error("Google 토큰 issuer가 올바르지 않습니다.");
  }

  if (payload.exp * 1000 <= Date.now()) {
    throw new Error("Google 토큰이 만료되었습니다.");
  }

  return {
    sub: payload.sub,
    email: String(payload.email || "").toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
    name: payload.name || "",
    avatarUrl: payload.picture || ""
  };
}

async function getGoogleUserInfoEndpoint() {
  if (Date.now() < googleOpenIdConfigCache.expiresAt && googleOpenIdConfigCache.userInfoEndpoint) {
    return googleOpenIdConfigCache.userInfoEndpoint;
  }

  const response = await fetch("https://accounts.google.com/.well-known/openid-configuration");

  if (!response.ok) {
    throw new Error("Google OpenID 설정을 불러오지 못했습니다.");
  }

  const payload = (await response.json()) as {
    userinfo_endpoint?: string;
  };

  const endpoint = String(payload.userinfo_endpoint || "").trim();

  if (!endpoint) {
    throw new Error("Google userinfo endpoint를 찾지 못했습니다.");
  }

  googleOpenIdConfigCache.userInfoEndpoint = endpoint;
  googleOpenIdConfigCache.expiresAt = Date.now() + 1000 * 60 * 60;

  return endpoint;
}

export async function verifyGoogleAccessToken(accessToken: string) {
  const token = String(accessToken || "").trim();

  if (!token) {
    throw new Error("Google access token이 비어 있습니다.");
  }

  const userInfoEndpoint = await getGoogleUserInfoEndpoint();
  const response = await fetch(userInfoEndpoint, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    throw new Error("Google access token 검증에 실패했습니다.");
  }

  const payload = (await response.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  if (!payload.sub || !payload.email) {
    throw new Error("Google 사용자 정보를 불러오지 못했습니다.");
  }

  return {
    sub: payload.sub,
    email: String(payload.email || "").toLowerCase(),
    emailVerified: Boolean(payload.email_verified),
    name: payload.name || "",
    avatarUrl: payload.picture || ""
  };
}
