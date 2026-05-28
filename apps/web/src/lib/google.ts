const GOOGLE_SCRIPT_SRC = "https://accounts.google.com/gsi/client";
const GOOGLE_READY_TIMEOUT_MS = 10000;
const GOOGLE_READY_POLL_MS = 50;

let googleScriptPromise: Promise<void> | null = null;

function isGoogleOauthReady() {
  return Boolean(window.google?.accounts?.oauth2);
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

export async function requestGoogleAccessToken(clientId: string) {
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
