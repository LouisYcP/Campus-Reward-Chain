import { AdvertiserDashboard } from "../../advertiser/components/AdvertiserDashboard";
import { StudentMobileView } from "../../student/components/StudentMobileView";
import type { PublicConfig, PublicUser } from "../../../lib/types";
import { getInitials, getRoleLabel, shortenWalletAddress } from "../../../shared/lib/display";

type WorkspaceViewProps = {
  currentUser: PublicUser;
  appDisplayName: string;
  config: PublicConfig;
  isAdminRoute: boolean;
  busyAction: string | null;
  onWalletLink: () => void;
  onWalletUnlink: () => void;
  onLogout: () => void;
};

function DefaultWorkspace({
  currentUser,
  appDisplayName,
  config,
  deniedAdminAccess
}: {
  currentUser: PublicUser;
  appDisplayName: string;
  config: PublicConfig;
  deniedAdminAccess: boolean;
}) {
  const organizationTitle =
    currentUser.role === "advertiser"
      ? currentUser.companyName || "광고주 프로필"
      : "일반 사용자";
  const organizationDescription =
    currentUser.role === "advertiser"
      ? "광고주 계정으로 가입되었습니다."
      : "일반 사용자 계정입니다.";

  return (
    <section className="workspace-layout">
      <div className="workspace-card workspace-hero">
        <div className="workspace-avatar" aria-hidden="true">
          {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="" /> : <span>{getInitials(currentUser.name)}</span>}
        </div>
        <div className="workspace-copy">
          <div className="workspace-kicker-row">
            <span className="status-pill">{getRoleLabel(currentUser.role)}</span>
            <span className="status-pill status-pill-soft">{currentUser.status}</span>
          </div>
          <h1>{currentUser.name}</h1>
          <p>
            {deniedAdminAccess
              ? "이 계정은 공개 사용자 세션으로 로그인되었습니다. 관리자 패널은 allowlist된 관리자만 접근할 수 있습니다."
              : `${appDisplayName}에 로그인되었습니다. 다음 단계로 사용자 전용 미션/보상 화면을 이어서 붙이면 됩니다.`}
          </p>
        </div>
      </div>

      <div className="workspace-grid">
        <article className="workspace-card">
          <p className="card-label">Contact</p>
          <h2>{currentUser.email}</h2>
          <p>{currentUser.phone || "전화번호는 아직 등록되지 않았습니다."}</p>
        </article>
        <article className="workspace-card">
          <p className="card-label">Network</p>
          <h2>{config.chain.name}</h2>
          <p>
            {config.chain.tokenSymbol} · {config.chain.mode}
          </p>
        </article>
        <article className="workspace-card">
          <p className="card-label">Organization</p>
          <h2>{organizationTitle}</h2>
          <p>{organizationDescription}</p>
        </article>
      </div>
    </section>
  );
}

export function WorkspaceView({
  currentUser,
  appDisplayName,
  config,
  isAdminRoute,
  busyAction,
  onWalletLink,
  onWalletUnlink,
  onLogout
}: WorkspaceViewProps) {
  const deniedAdminAccess = isAdminRoute && currentUser.role !== "admin";

  if (currentUser.role === "advertiser" && !deniedAdminAccess) {
    return (
      <main className="workspace-shell advertiser-workspace-shell">
        <AdvertiserDashboard
          currentUser={currentUser}
          config={config}
          busyAction={busyAction}
          onWalletLink={onWalletLink}
          onWalletUnlink={onWalletUnlink}
          onLogout={onLogout}
        />
      </main>
    );
  }

  if (currentUser.role === "student" && !deniedAdminAccess) {
    return (
      <main className="workspace-shell student-workspace-shell">
        <StudentMobileView
          currentUser={currentUser}
          config={config}
          busyAction={busyAction}
          onWalletLink={onWalletLink}
          onLogout={onLogout}
        />
      </main>
    );
  }

  return (
    <main className="workspace-shell">
      <header className="brand-bar">
        <div className="brand-side">
          <div className="brand-lockup">
            <span className="brand-mark">{getInitials(appDisplayName)}</span>
            <div>
              <strong>{appDisplayName}</strong>
            </div>
          </div>

          {currentUser.role !== "admin" ? (
            <button
              className={currentUser.walletAddress ? "wallet-connect-chip wallet-connect-chip-linked" : "wallet-connect-chip"}
              type="button"
              onClick={onWalletLink}
              disabled={Boolean(currentUser.walletAddress) || busyAction === "wallet-link"}
            >
              <span className="wallet-connect-label">Wallet Connect</span>
              <strong>
                {busyAction === "wallet-link"
                  ? "Connecting..."
                  : currentUser.walletAddress
                    ? shortenWalletAddress(currentUser.walletAddress)
                    : "Connect MetaMask"}
              </strong>
            </button>
          ) : null}
        </div>
        <button className="logout-button" disabled={busyAction === "logout"} onClick={onLogout}>
          {busyAction === "logout" ? "Signing out..." : "Sign out"}
        </button>
      </header>

      <DefaultWorkspace
        currentUser={currentUser}
        appDisplayName={appDisplayName}
        config={config}
        deniedAdminAccess={deniedAdminAccess}
      />
    </main>
  );
}
