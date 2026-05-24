import type { AdvertiserNavKey } from "../model/dashboard";
import { Icon } from "../../../shared/ui/Icon";

type AdvertiserTopbarProps = {
  activeTab: AdvertiserNavKey;
};

const pageTitles: Record<AdvertiserNavKey, string> = {
  overview: "Overview",
  managing: "Managing",
  analytics: "Analytics",
  deposit: "Deposit",
  settings: "Settings"
};

export function AdvertiserTopbar({ activeTab }: AdvertiserTopbarProps) {
  return (
    <header className="advdash-topbar">
      <div>
        <h1>{pageTitles[activeTab]}</h1>
      </div>

      <div className="advdash-topbar-actions">
        <div className="advdash-search-shell">
          <Icon name="search" />
          <input type="text" placeholder="캠페인, 예치, 활동 검색" readOnly />
        </div>
        <button className="advdash-icon-button" type="button" aria-label="알림">
          <Icon name="bell" />
        </button>
      </div>
    </header>
  );
}
