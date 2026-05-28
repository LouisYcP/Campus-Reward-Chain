import { useEffect, useState } from "react";

import { createAdvertiserDeposit, getAdvertiserDeposits } from "../../../lib/api";
import type { AdvertiserDepositData, AdvertiserDepositDto, PublicConfig, PublicUser } from "../../../lib/types";
import { shortenWalletAddress } from "../../../shared/lib/display";
import { Icon } from "../../../shared/ui/Icon";

type AdvertiserDepositPageProps = {
  currentUser: PublicUser;
  config: PublicConfig;
  busyAction: string | null;
  onWalletLink: () => void;
};

function getDepositStatusLabel(status: AdvertiserDepositDto["status"]) {
  if (status === "confirmed") {
    return "확정";
  }

  if (status === "failed") {
    return "실패";
  }

  return "대기";
}

function formatDepositTime(value: string) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("ko-KR", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

export function AdvertiserDepositPage({
  currentUser,
  config,
  busyAction,
  onWalletLink
}: AdvertiserDepositPageProps) {
  const walletConnected = Boolean(currentUser.walletAddress);
  const [depositData, setDepositData] = useState<AdvertiserDepositData | null>(null);
  const [depositAmount, setDepositAmount] = useState("100");
  const [isLoading, setIsLoading] = useState(true);
  const [isDepositing, setIsDepositing] = useState(false);
  const [message, setMessage] = useState("");

  async function loadDeposits() {
    setIsLoading(true);
    setMessage("");

    try {
      const result = await getAdvertiserDeposits();

      setDepositData(result);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "예치 정보를 불러오지 못했습니다.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleDeposit() {
    setIsDepositing(true);
    setMessage("");

    try {
      const result = await createAdvertiserDeposit(depositAmount);

      setDepositData(result);
      setMessage(`${result.deposit?.amount || depositAmount} 예치가 반영되었습니다.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "예치 처리에 실패했습니다.");
    } finally {
      setIsDepositing(false);
    }
  }

  async function handleCopyEscrowAddress() {
    const escrowAddress = depositData?.escrowAddress || "Escrow-Preview";

    try {
      await navigator.clipboard?.writeText(escrowAddress);
      setMessage("Escrow 주소를 복사했습니다.");
    } catch {
      setMessage("브라우저에서 복사를 허용하지 않았습니다.");
    }
  }

  useEffect(() => {
    void loadDeposits();
  }, []);

  const escrowAddress = depositData?.escrowAddress || "Escrow-Preview";
  const deposits = depositData?.deposits || [];

  return (
    <div className="advdash-page-stack">
      <section className="advdash-main-grid">
        <article className="advdash-surface advdash-panel">
          <div className="advdash-panel-header">
            <div>
              <h2>Escrow 예치</h2>
            </div>
            {!walletConnected ? (
              <button className="primary-button advdash-primary-inline-button" type="button" onClick={onWalletLink} disabled={busyAction === "wallet-link"}>
                <Icon name="wallet" />
                {busyAction === "wallet-link" ? "연결 중..." : "지갑 연결"}
              </button>
            ) : null}
          </div>

          <div className="advdash-deposit-grid">
            <div className="advdash-deposit-card">
              <span>연결 지갑</span>
              <strong>{walletConnected ? shortenWalletAddress(depositData?.walletAddress || currentUser.walletAddress) : "연결 필요"}</strong>
            </div>
            <div className="advdash-deposit-card">
              <span>Escrow</span>
              <strong>{escrowAddress}</strong>
            </div>
            <div className="advdash-deposit-card">
              <span>토큰</span>
              <strong>{config.chain.tokenSymbol}</strong>
            </div>
            <div className="advdash-deposit-card">
              <span>사용 가능</span>
              <strong>{depositData?.summary.availableDisplay || `0 ${config.chain.tokenSymbol}`}</strong>
            </div>
          </div>

          <label className="advdash-deposit-amount-field">
            <span>예치 금액</span>
            <input
              type="text"
              inputMode="decimal"
              value={depositAmount}
              onChange={(event) => setDepositAmount(event.target.value)}
              disabled={!walletConnected || isDepositing}
            />
          </label>

          <div className="advdash-inline-actions advdash-deposit-actions">
            <button
              className="primary-button advdash-primary-inline-button advdash-deposit-action-button"
              type="button"
              onClick={() => void handleDeposit()}
              disabled={!walletConnected || isDepositing}
            >
              <Icon name="wallet" />
              {isDepositing ? "예치 중..." : "MetaMask로 예치하기"}
            </button>
            <button className="advdash-secondary-button advdash-deposit-action-button" type="button" onClick={() => void handleCopyEscrowAddress()}>
              <Icon name="copy" />
              Escrow 주소 복사
            </button>
          </div>

          {message ? <p className="advdash-inline-alert advdash-deposit-message">{message}</p> : null}
        </article>

        <article className="advdash-surface advdash-panel">
          <div className="advdash-panel-header">
            <div>
              <h2>예치 내역</h2>
            </div>
          </div>

          <div className="advdash-history-list">
            {isLoading ? (
              <div className="advdash-empty-state">
                <strong>예치 내역을 불러오는 중입니다.</strong>
                <span>잠시만 기다려 주세요.</span>
              </div>
            ) : null}
            {!isLoading && deposits.map((item) => (
              <div key={item.id} className="advdash-history-item">
                <div>
                  <strong>{item.amount}</strong>
                  <p>{item.walletAddress ? shortenWalletAddress(item.walletAddress) : item.txHash}</p>
                </div>
                <div className="advdash-history-meta">
                  <span className={`advdash-status-tag advdash-status-tag-${item.status}`}>{getDepositStatusLabel(item.status)}</span>
                  <small>{formatDepositTime(item.createdAt)}</small>
                </div>
              </div>
            ))}
            {!isLoading && deposits.length === 0 ? (
              <div className="advdash-empty-state">
                <strong>아직 예치 내역이 없습니다.</strong>
                <span>지갑을 연결한 뒤 광고 예산을 예치해 주세요.</span>
              </div>
            ) : null}
          </div>
        </article>
      </section>
    </div>
  );
}
