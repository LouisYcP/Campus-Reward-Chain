import type { PublicConfig, PublicUser } from "../../../lib/types";
import { shortenWalletAddress } from "../../../shared/lib/display";
import { Icon } from "../../../shared/ui/Icon";
import { advertiserDepositHistory } from "../model/dashboard";

type AdvertiserDepositPageProps = {
  currentUser: PublicUser;
  config: PublicConfig;
  busyAction: string | null;
  onWalletLink: () => void;
};

function getDepositStatusLabel(status: (typeof advertiserDepositHistory)[number]["status"]) {
  if (status === "confirmed") {
    return "확정";
  }

  if (status === "failed") {
    return "실패";
  }

  return "대기";
}

export function AdvertiserDepositPage({
  currentUser,
  config,
  busyAction,
  onWalletLink
}: AdvertiserDepositPageProps) {
  const walletConnected = Boolean(currentUser.walletAddress);

  return (
    <div className="advdash-page-stack">
      <section className="advdash-main-grid">
        <article className="advdash-surface advdash-panel">
          <div className="advdash-panel-header">
            <div>
              <p className="advdash-panel-label">Deposit</p>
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
              <strong>{walletConnected ? shortenWalletAddress(currentUser.walletAddress) : "MetaMask 연결 필요"}</strong>
              <p>광고주가 직접 예치 트랜잭션을 서명하는 지갑입니다.</p>
            </div>
            <div className="advdash-deposit-card">
              <span>Escrow</span>
              <strong>0xEscrow...Preview</strong>
              <p>실제 단계에서는 광고주 지갑에서 이 컨트랙트로 직접 예치합니다.</p>
            </div>
            <div className="advdash-deposit-card">
              <span>토큰</span>
              <strong>{config.chain.tokenSymbol}</strong>
              <p>{config.chain.name} 테스트넷 기준 자산 흐름을 사용합니다.</p>
            </div>
          </div>

          <div className="advdash-inline-actions">
            <button className="primary-button advdash-primary-inline-button" type="button" disabled={!walletConnected}>
              <Icon name="wallet" />
              MetaMask로 예치하기
            </button>
            <button className="advdash-secondary-button" type="button">
              <Icon name="copy" />
              Escrow 주소 복사
            </button>
          </div>
        </article>

        <article className="advdash-surface advdash-panel">
          <div className="advdash-panel-header">
            <div>
              <p className="advdash-panel-label">History</p>
              <h2>예치 내역</h2>
            </div>
          </div>

          <div className="advdash-history-list">
            {advertiserDepositHistory.map((item) => (
              <div key={item.id} className="advdash-history-item">
                <div>
                  <strong>{item.amount}</strong>
                  <p>{item.wallet}</p>
                </div>
                <div className="advdash-history-meta">
                  <span className={`advdash-status-tag advdash-status-tag-${item.status}`}>{getDepositStatusLabel(item.status)}</span>
                  <small>{item.time}</small>
                </div>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
