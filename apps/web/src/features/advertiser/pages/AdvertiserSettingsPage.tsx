import type { PublicUser } from "../../../lib/types";
import { shortenWalletAddress } from "../../../shared/lib/display";
import { Icon } from "../../../shared/ui/Icon";

type AdvertiserSettingsPageProps = {
  currentUser: PublicUser;
  busyAction: string | null;
  onWalletLink: () => void;
  onWalletUnlink: () => void;
  onLogout: () => void;
};

export function AdvertiserSettingsPage({
  currentUser,
  busyAction,
  onWalletLink,
  onWalletUnlink,
  onLogout
}: AdvertiserSettingsPageProps) {
  const walletConnected = Boolean(currentUser.walletAddress);

  return (
    <div className="advdash-page-stack">
      <section className="advdash-settings-grid">
        <article className="advdash-surface advdash-panel advdash-settings-panel">
          <div className="advdash-panel-header">
            <div>
              <p className="advdash-panel-label">Account</p>
              <h2>계정 정보</h2>
            </div>
          </div>

          <div className="advdash-settings-list">
            <div className="advdash-settings-item">
              <p className="advdash-account-wallet-label">회사명</p>
              <strong>{currentUser.companyName || currentUser.name}</strong>
              <p>광고주 워크스페이스에 연결된 기본 프로필입니다.</p>
            </div>
            <div className="advdash-settings-item">
              <p className="advdash-account-wallet-label">이메일</p>
              <strong>{currentUser.email}</strong>
              <p>알림과 운영 관련 공지 수신에 사용됩니다.</p>
            </div>
          </div>
        </article>

        <article className="advdash-surface advdash-panel advdash-settings-panel">
          <div className="advdash-panel-header">
            <div>
              <p className="advdash-panel-label">Wallet</p>
              <h2>지갑 연결</h2>
            </div>
          </div>

          <div className="advdash-settings-list">
            <div className="advdash-settings-item">
              <p className="advdash-account-wallet-label">지갑 주소</p>
              <strong>{walletConnected && currentUser.walletAddress ? shortenWalletAddress(currentUser.walletAddress) : "연결되지 않음"}</strong>
              <p>Escrow 예치와 정산 흐름에 사용하는 광고주 지갑입니다.</p>
            </div>

            <div className="advdash-inline-actions advdash-settings-actions">
              {!walletConnected ? (
                <button
                  className="provider-button provider-button-wallet advdash-settings-wallet-connect"
                  type="button"
                  onClick={onWalletLink}
                  disabled={busyAction === "wallet-link"}
                >
                  <span className="provider-copy-main">
                    <Icon name="wallet" />
                    <span className="provider-button-label">
                      {busyAction === "wallet-link" ? "연결 중..." : "지갑 연결"}
                    </span>
                  </span>
                </button>
              ) : (
                <button
                  className="advdash-secondary-button"
                  type="button"
                  onClick={onWalletUnlink}
                  disabled={busyAction === "wallet-unlink"}
                >
                  <Icon name="wallet" />
                  {busyAction === "wallet-unlink" ? "해제 중..." : "지갑 연결 해제"}
                </button>
              )}
            </div>
          </div>
        </article>

        <article className="advdash-surface advdash-panel advdash-settings-panel advdash-settings-panel-wide">
          <div className="advdash-panel-header">
            <div>
              <p className="advdash-panel-label">Tutorial</p>
              <h2>운영 가이드</h2>
            </div>
          </div>

          <div className="advdash-settings-list">
            <div className="advdash-settings-item">
              <strong>광고 시작 가이드</strong>
              <p>광고 생성, 예산 예치, 미션 검토까지 광고주가 반복해서 확인할 운영 순서를 담을 영역입니다.</p>
            </div>
          </div>
        </article>

        <article className="advdash-surface advdash-panel advdash-settings-panel advdash-settings-panel-wide">
          <div className="advdash-panel-header">
            <div>
              <p className="advdash-panel-label">Session</p>
              <h2>세션</h2>
            </div>
          </div>

          <div className="advdash-settings-item">
            <strong>현재 계정에서 로그아웃</strong>
            <p>이 기기에서 세션을 종료하고 로그인 화면으로 돌아갑니다.</p>
          </div>

          <div className="advdash-inline-actions advdash-settings-actions">
            <button className="logout-button advdash-logout-button" disabled={busyAction === "logout"} onClick={onLogout}>
              <Icon name="logout" />
              {busyAction === "logout" ? "로그아웃 중..." : "로그아웃"}
            </button>
          </div>
        </article>
      </section>
    </div>
  );
}
