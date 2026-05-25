import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";

const GOOGLE_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
const GOOGLE_READY_TIMEOUT_MS = 10000;
const GOOGLE_READY_POLL_MS = 50;
const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_NATIVE_CALLBACK_PATH = "/oauth2redirect";
const GOOGLE_NATIVE_LOGIN_TIMEOUT_MS = 120000;

let googleScriptPromise: Promise<void> | null = null;

const SHA256_INITIAL_HASH = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
];
const SHA256_ROUND_CONSTANTS = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
];

type GoogleAccessTokenRequest =
  | string
  | {
      webClientId?: string;
      iosClientId?: string;
      iosUrlScheme?: string;
    };

type GoogleTokenExchangeResponse = {
  access_token?: string;
  error?: string;
  error_description?: string;
};

type NativeUrlOpenEvent = {
  url: string;
};

function isGoogleOauthReady() {
  return Boolean(window.google?.accounts?.oauth2);
}

function getEnvValue(key: string) {
  return String((import.meta.env as Record<string, string | undefined>)[key] || "").trim();
}

function base64UrlEncode(bytes: Uint8Array) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function getBrowserCrypto() {
  return globalThis.crypto;
}

function createRandomBase64Url(byteLength: number) {
  const bytes = new Uint8Array(byteLength);
  const browserCrypto = getBrowserCrypto();

  if (!browserCrypto?.getRandomValues) {
    throw new Error("Google 로그인에 필요한 보안 난수 생성기를 사용할 수 없습니다.");
  }

  browserCrypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

function rotateRight(value: number, shift: number) {
  return (value >>> shift) | (value << (32 - shift));
}

function sha256Fallback(data: Uint8Array) {
  const bitLength = data.length * 8;
  const paddedLength = (((data.length + 9 + 63) >> 6) << 6);
  const padded = new Uint8Array(paddedLength);
  const hash = [...SHA256_INITIAL_HASH];
  const words = new Uint32Array(64);

  padded.set(data);
  padded[data.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(paddedLength - 4, bitLength >>> 0);

  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let index = 0; index < 16; index += 1) {
      words[index] = view.getUint32(offset + index * 4);
    }

    for (let index = 16; index < 64; index += 1) {
      const s0 = rotateRight(words[index - 15], 7) ^ rotateRight(words[index - 15], 18) ^ (words[index - 15] >>> 3);
      const s1 = rotateRight(words[index - 2], 17) ^ rotateRight(words[index - 2], 19) ^ (words[index - 2] >>> 10);
      words[index] = (words[index - 16] + s0 + words[index - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = hash;

    for (let index = 0; index < 64; index += 1) {
      const s1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choice = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + choice + SHA256_ROUND_CONSTANTS[index] + words[index]) >>> 0;
      const s0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + majority) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    hash[0] = (hash[0] + a) >>> 0;
    hash[1] = (hash[1] + b) >>> 0;
    hash[2] = (hash[2] + c) >>> 0;
    hash[3] = (hash[3] + d) >>> 0;
    hash[4] = (hash[4] + e) >>> 0;
    hash[5] = (hash[5] + f) >>> 0;
    hash[6] = (hash[6] + g) >>> 0;
    hash[7] = (hash[7] + h) >>> 0;
  }

  const digest = new Uint8Array(32);
  const digestView = new DataView(digest.buffer);

  hash.forEach((value, index) => {
    digestView.setUint32(index * 4, value);
  });

  return digest;
}

async function createCodeChallenge(codeVerifier: string) {
  const data = new TextEncoder().encode(codeVerifier);
  const subtleCrypto = getBrowserCrypto()?.subtle;
  const digest = subtleCrypto?.digest
    ? new Uint8Array(await subtleCrypto.digest("SHA-256", data))
    : sha256Fallback(data);

  return base64UrlEncode(digest);
}

export function isNativeGoogleAuthRuntime() {
  return Capacitor.getPlatform() === "ios" && Capacitor.isNativePlatform();
}

export function deriveGoogleIosUrlScheme(clientId: string) {
  const trimmedClientId = clientId.trim();
  const suffix = ".apps.googleusercontent.com";

  if (!trimmedClientId.endsWith(suffix)) {
    throw new Error("iOS Google Client ID 형식이 올바르지 않습니다.");
  }

  return `com.googleusercontent.apps.${trimmedClientId.slice(0, -suffix.length)}`;
}

function getNativeGoogleOptions(input: Exclude<GoogleAccessTokenRequest, string>) {
  const iosClientId = input.iosClientId || getEnvValue("VITE_GOOGLE_IOS_CLIENT_ID");
  const iosUrlScheme = input.iosUrlScheme || getEnvValue("VITE_GOOGLE_IOS_URL_SCHEME");

  return {
    iosClientId,
    iosUrlScheme: iosUrlScheme || (iosClientId ? deriveGoogleIosUrlScheme(iosClientId) : "")
  };
}

function getGoogleCallbackSearchParams(url: string, redirectUri: string) {
  if (url !== redirectUri && !url.startsWith(`${redirectUri}?`) && !url.startsWith(`${redirectUri}#`)) {
    return null;
  }

  const queryIndex = url.indexOf("?");
  const hashIndex = url.indexOf("#");

  if (queryIndex >= 0) {
    return new URLSearchParams(url.slice(queryIndex + 1, hashIndex >= 0 ? hashIndex : undefined));
  }

  if (hashIndex >= 0) {
    return new URLSearchParams(url.slice(hashIndex + 1));
  }

  return new URLSearchParams();
}

async function addNativeUrlOpenListener(callback: (event: NativeUrlOpenEvent) => void) {
  let appListener: PluginListenerHandle | null = null;

  const onKADUrlOpen = (event: Event) => {
    const customEvent = event as CustomEvent<NativeUrlOpenEvent>;

    if (customEvent.detail?.url) {
      callback(customEvent.detail);
    }
  };

  window.addEventListener("kadUrlOpen", onKADUrlOpen);

  if (Capacitor.isPluginAvailable("App")) {
    try {
      appListener = await App.addListener("appUrlOpen", callback);
    } catch {
      appListener = null;
    }
  }

  return () => {
    window.removeEventListener("kadUrlOpen", onKADUrlOpen);
    void appListener?.remove();
  };
}

async function openNativeGoogleAuthWindow(url: string) {
  if (Capacitor.isPluginAvailable("Browser")) {
    try {
      await Browser.open({
        url,
        presentationStyle: "fullscreen"
      });
      return;
    } catch {
      // Fall through to the system/browser fallback below.
    }
  }

  const openedWindow = window.open(url, "_blank", "noopener,noreferrer");

  if (!openedWindow) {
    window.location.href = url;
  }
}

async function exchangeGoogleAuthorizationCode(input: {
  clientId: string;
  code: string;
  codeVerifier: string;
  redirectUri: string;
}) {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      client_id: input.clientId,
      code: input.code,
      code_verifier: input.codeVerifier,
      grant_type: "authorization_code",
      redirect_uri: input.redirectUri
    })
  });

  const payload = (await response.json()) as GoogleTokenExchangeResponse;

  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || payload.error || "Google 토큰 교환에 실패했습니다.");
  }

  return payload.access_token;
}

async function requestNativeGoogleAccessToken(input: Exclude<GoogleAccessTokenRequest, string>) {
  const { iosClientId, iosUrlScheme } = getNativeGoogleOptions(input);

  if (!iosClientId) {
    throw new Error("iPhone Google 로그인에는 GOOGLE_IOS_CLIENT_ID 또는 VITE_GOOGLE_IOS_CLIENT_ID가 필요합니다.");
  }

  if (!iosUrlScheme) {
    throw new Error("iPhone Google 로그인 URL scheme을 만들 수 없습니다.");
  }

  const redirectUri = `${iosUrlScheme}:${GOOGLE_NATIVE_CALLBACK_PATH}`;
  const state = createRandomBase64Url(32);
  const codeVerifier = createRandomBase64Url(64);
  const codeChallenge = await createCodeChallenge(codeVerifier);
  const authUrl = new URL(GOOGLE_AUTH_URL);

  authUrl.search = new URLSearchParams({
    client_id: iosClientId,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state
  }).toString();

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    let removeUrlListener: (() => void) | null = null;
    let browserListener: PluginListenerHandle | null = null;

    const timeoutId = window.setTimeout(() => {
      fail(new Error("Google 로그인 시간이 초과되었습니다."));
    }, GOOGLE_NATIVE_LOGIN_TIMEOUT_MS);

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      removeUrlListener?.();
      void browserListener?.remove();
    };

    const fail = (error: Error) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      void Browser.close().catch(() => undefined);
      reject(error);
    };

    const succeed = (accessToken: string) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      void Browser.close().catch(() => undefined);
      resolve(accessToken);
    };

    void (async () => {
      try {
        removeUrlListener = await addNativeUrlOpenListener((event) => {
          const params = getGoogleCallbackSearchParams(event.url, redirectUri);

          if (!params) {
            return;
          }

          const error = params.get("error");
          const code = params.get("code");
          const callbackState = params.get("state");

          if (error) {
            fail(new Error(params.get("error_description") || error));
            return;
          }

          if (!code) {
            fail(new Error("Google 로그인 인증 코드를 받지 못했습니다."));
            return;
          }

          if (callbackState !== state) {
            fail(new Error("Google 로그인 state 값이 일치하지 않습니다."));
            return;
          }

          void exchangeGoogleAuthorizationCode({
            clientId: iosClientId,
            code,
            codeVerifier,
            redirectUri
          })
            .then(succeed)
            .catch((exchangeError) => {
              fail(exchangeError instanceof Error ? exchangeError : new Error("Google 토큰 교환에 실패했습니다."));
            });
        });

        if (Capacitor.isPluginAvailable("Browser")) {
          try {
            browserListener = await Browser.addListener("browserFinished", () => {
              fail(new Error("Google 로그인 창이 닫혔습니다."));
            });
          } catch {
            browserListener = null;
          }
        }

        await openNativeGoogleAuthWindow(authUrl.toString());
      } catch (error) {
        fail(error instanceof Error ? error : new Error("Google 로그인 창을 열지 못했습니다."));
      }
    })();
  });
}

function waitForGoogleOauthReady(timeoutMs = GOOGLE_READY_TIMEOUT_MS) {
  return new Promise<void>((resolve, reject) => {
    const startedAt = Date.now();

    const poll = () => {
      if (isGoogleOauthReady()) {
        resolve();
        return;
      }

      if (Date.now() - startedAt >= timeoutMs) {
        reject(new Error("Google 로그인 스크립트가 아직 준비되지 않았습니다."));
        return;
      }

      window.setTimeout(poll, GOOGLE_READY_POLL_MS);
    };

    poll();
  });
}

export async function loadGoogleIdentityScript() {
  if (isGoogleOauthReady()) {
    return;
  }

  if (!googleScriptPromise) {
    googleScriptPromise = new Promise((resolve, reject) => {
      const finalize = () => {
        void waitForGoogleOauthReady()
          .then(resolve)
          .catch(reject);
      };

      const existing = document.querySelector<HTMLScriptElement>(`script[src="${GOOGLE_SCRIPT_SRC}"]`);

      if (existing) {
        finalize();
        return;
      }

      const script = document.createElement("script");
      script.src = GOOGLE_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = finalize;
      script.onerror = () => reject(new Error("Google 스크립트 로드에 실패했습니다."));
      document.head.appendChild(script);
    });
  }

  try {
    await googleScriptPromise;
  } catch (error) {
    googleScriptPromise = null;
    throw error;
  }
}

async function requestWebGoogleAccessToken(clientId: string) {
  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID가 설정되지 않았습니다.");
  }

  await loadGoogleIdentityScript();

  if (!window.google?.accounts?.oauth2) {
    throw new Error("Google OAuth 클라이언트를 사용할 수 없습니다.");
  }

  const oauthClient = window.google.accounts.oauth2;

  return new Promise<string>((resolve, reject) => {
    const tokenClient = oauthClient.initTokenClient({
      client_id: clientId,
      scope: "openid email profile",
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description || response.error || "Google 로그인에 실패했습니다."));
          return;
        }

        resolve(response.access_token);
      },
      error_callback: (error) => {
        reject(new Error(error.type || "Google 팝업을 열지 못했습니다."));
      }
    });

    tokenClient.requestAccessToken({
      prompt: "select_account"
    });
  });
}

export async function requestGoogleAccessToken(input: GoogleAccessTokenRequest) {
  const requestInput = typeof input === "string" ? { webClientId: input } : input;

  if (isNativeGoogleAuthRuntime()) {
    return requestNativeGoogleAccessToken(requestInput);
  }

  return requestWebGoogleAccessToken(requestInput.webClientId || "");
}
