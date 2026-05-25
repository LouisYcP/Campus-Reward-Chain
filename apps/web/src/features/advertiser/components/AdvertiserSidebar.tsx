import metamaskMark from "../../../assets/metamask.svg";
import type { PublicUser } from "../../../lib/types";
import { shortenWalletAddress } from "../../../shared/lib/display";
import type { AdvertiserNavKey } from "../model/dashboard";
import { advertiserMenuItems } from "../model/dashboard";

type AdvertiserSidebarProps = {
  currentUser: PublicUser;
  activeTab: AdvertiserNavKey;
  busyAction: string | null;
  onSelectTab: (nextTab: AdvertiserNavKey) => void;
  onWalletLink: () => void;
};

export function AdvertiserSidebar({
  currentUser,
  activeTab,
  busyAction,
  onSelectTab,
  onWalletLink
}: AdvertiserSidebarProps) {
  return (
    <aside className="advdash-sidebar">
      <div className="advdash-sidebar-top">
        <div className="advdash-account-card">
          <div className="advdash-account-field">
            <p className="advdash-account-eyebrow">Account</p>
            <strong className="advdash-account-title">{currentUser.companyName || currentUser.name}</strong>
          </div>
          <div className="advdash-account-field">
            <p className="advdash-account-wallet-label">Email Address</p>
            <strong>{currentUser.email}</strong>
          </div>

          {!currentUser.walletAddress ? (
            <div className="advdash-account-wallet-block">
              <button
                className="provider-button provider-button-wallet advdash-account-wallet-connect"
                type="button"
                onClick={onWalletLink}
                disabled={busyAction === "wallet-link"}
              >
                <span className="provider-copy-main">
                  <img src={metamaskMark} alt="" className="provider-icon provider-icon-wallet" />
                  <span className="provider-button-label">
                    {busyAction === "wallet-link" ? "Connecting..." : "Wallet Connect"}
                  </span>
                </span>
              </button>
            </div>
          ) : (
            <div className="advdash-account-field">
              <p className="advdash-account-wallet-label">Wallet Address</p>
              <strong>{shortenWalletAddress(currentUser.walletAddress)}</strong>
            </div>
          )}
        </div>

        <nav className="advdash-nav" aria-label="Advertiser navigation">
          {advertiserMenuItems.map((item) => (
            <button
              key={item.key}
              type="button"
              className={activeTab === item.key ? "advdash-nav-item advdash-nav-item-active" : "advdash-nav-item"}
              onClick={() => onSelectTab(item.key)}
            >
              <span>{item.label}</span>
              {item.premium ? <span className="advdash-nav-badge">PRO</span> : null}
            </button>
          ))}
        </nav>
      </div>
    </aside>
  );
}
