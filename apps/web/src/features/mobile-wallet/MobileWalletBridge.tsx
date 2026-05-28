import { useMemo, useState } from "react";

import { encodePersonalSignMessage, getMetaMaskProvider } from "../../lib/wallet";

type BridgeStatus = "ready" | "connecting" | "signed" | "failed";

type NonceResponse = {
  success: boolean;
  data: {
    walletAddress: string;
    nonce: string;
    message: string;
    expiresAt: string;
  } | null;
  error: string | null;
};

function getBridgeConfig() {
  const params = new URLSearchParams(window.location.search);

  return {
    apiBaseUrl: (params.get("apiBaseUrl") || window.location.origin).replace(/\/+$/, ""),
    callbackUrl: params.get("callbackUrl") || "kad://wallet-auth",
    mode: params.get("mode") || "auth"
  };
}

function buildCallbackUrl(baseUrl: string, input: {
  walletAddress: string;
  nonce: string;
  signature: string;
  mode: string;
}) {
  const callbackUrl = new URL(baseUrl);

  callbackUrl.searchParams.set("walletAddress", input.walletAddress);
  callbackUrl.searchParams.set("nonce", input.nonce);
  callbackUrl.searchParams.set("signature", input.signature);
  callbackUrl.searchParams.set("mode", input.mode);

  return callbackUrl.toString();
}

async function requestBridgeNonce(apiBaseUrl: string, walletAddress: string) {
  const response = await fetch(`${apiBaseUrl}/api/auth/wallet/nonce`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ walletAddress })
  });
  const payload = (await response.json()) as NonceResponse;

  if (!response.ok || !payload.success || !payload.data) {
    throw new Error(payload.error || "nonce 발급에 실패했습니다.");
  }

  return payload.data;
}

export function MobileWalletBridge() {
  const config = useMemo(() => getBridgeConfig(), []);
  const [status, setStatus] = useState<BridgeStatus>("ready");
  const [message, setMessage] = useState("MetaMask 서명을 준비합니다.");
  const [returnUrl, setReturnUrl] = useState("");

  async function connectAndSign() {
    setStatus("connecting");
    setMessage("MetaMask 계정을 연결하고 있습니다.");

    try {
      const provider = await getMetaMaskProvider();

      if (!provider) {
        throw new Error("MetaMask 브라우저에서 이 페이지를 열어 주세요.");
      }

      const accounts = (await provider.request({
        method: "eth_requestAccounts"
      })) as string[];
      const walletAddress = accounts[0];

      if (!walletAddress) {
        throw new Error("연결된 MetaMask 계정을 찾지 못했습니다.");
      }

      setMessage("로그인 nonce를 발급받고 있습니다.");
      const nonce = await requestBridgeNonce(config.apiBaseUrl, walletAddress);

      setMessage("MetaMask 서명을 요청했습니다.");
      const signature = (await provider.request({
        method: "personal_sign",
        params: [encodePersonalSignMessage(nonce.message), walletAddress]
      })) as string;
      const callbackUrl = buildCallbackUrl(config.callbackUrl, {
        walletAddress: nonce.walletAddress,
        nonce: nonce.nonce,
        signature,
        mode: config.mode
      });

      setReturnUrl(callbackUrl);
      setStatus("signed");
      setMessage("서명이 완료되었습니다. 앱으로 돌아갑니다.");
      window.location.href = callbackUrl;
    } catch (error) {
      setStatus("failed");
      setMessage(error instanceof Error ? error.message : "MetaMask 연결에 실패했습니다.");
    }
  }

  return (
    <main className="wallet-bridge-shell">
      <section className="wallet-bridge-card">
        <p className="wallet-bridge-brand">K-AD</p>
        <h1>MetaMask 연결</h1>
        <p>{message}</p>
        <button
          className="wallet-bridge-primary"
          disabled={status === "connecting"}
          onClick={() => void connectAndSign()}
          type="button"
        >
          {status === "connecting" ? "연결 중..." : status === "signed" ? "앱으로 돌아가기" : "MetaMask 서명하기"}
        </button>
        {returnUrl ? (
          <a className="wallet-bridge-link" href={returnUrl}>
            앱이 자동으로 열리지 않으면 여기를 누르세요.
          </a>
        ) : null}
      </section>
    </main>
  );
}
