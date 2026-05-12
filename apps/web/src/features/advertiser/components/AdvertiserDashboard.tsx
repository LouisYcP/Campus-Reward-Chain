import { useState } from "react";

import type { PublicConfig, PublicUser } from "../../../lib/types";
import { AdvertiserSidebar } from "./AdvertiserSidebar";
import { AdvertiserTopbar } from "./AdvertiserTopbar";
import { AdvertiserAnalyticsPage } from "../pages/AdvertiserAnalyticsPage";
import { AdvertiserDepositPage } from "../pages/AdvertiserDepositPage";
import { AdvertiserManagingPage } from "../pages/AdvertiserManagingPage";
import { AdvertiserOverviewPage } from "../pages/AdvertiserOverviewPage";
import { AdvertiserSettingsPage } from "../pages/AdvertiserSettingsPage";
import type { AdvertiserNavKey } from "../model/dashboard";

type AdvertiserDashboardProps = {
  currentUser: PublicUser;
  config: PublicConfig;
  busyAction: string | null;
  onWalletLink: () => void;
  onWalletUnlink: () => void;
  onLogout: () => void;
};

export function AdvertiserDashboard({
  currentUser,
  config,
  busyAction,
  onWalletLink,
  onWalletUnlink,
  onLogout
}: AdvertiserDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdvertiserNavKey>("overview");
  const [analyticsPreviewAcknowledged, setAnalyticsPreviewAcknowledged] = useState(false);

  function handleSelectTab(nextTab: AdvertiserNavKey) {
    if (nextTab === "analytics" && !analyticsPreviewAcknowledged) {
      const confirmed = window.confirm("Analytics는 추후 유료화 예정 기능입니다.");

      if (!confirmed) {
        return;
      }

      setAnalyticsPreviewAcknowledged(true);
    }

    setActiveTab(nextTab);
  }

  let page = <AdvertiserOverviewPage />;

  if (activeTab === "managing") {
    page = <AdvertiserManagingPage />;
  } else if (activeTab === "analytics") {
    page = (
      <AdvertiserAnalyticsPage
        previewMode={!analyticsPreviewAcknowledged}
        onAcknowledgePreview={() => setAnalyticsPreviewAcknowledged(true)}
      />
    );
  } else if (activeTab === "deposit") {
    page = <AdvertiserDepositPage currentUser={currentUser} config={config} busyAction={busyAction} onWalletLink={onWalletLink} />;
  } else if (activeTab === "settings") {
    page = (
      <AdvertiserSettingsPage
        currentUser={currentUser}
        busyAction={busyAction}
        onWalletLink={onWalletLink}
        onWalletUnlink={onWalletUnlink}
        onLogout={onLogout}
      />
    );
  }

  return (
    <div className="advdash-shell">
      <AdvertiserSidebar
        currentUser={currentUser}
        activeTab={activeTab}
        busyAction={busyAction}
        onSelectTab={handleSelectTab}
        onWalletLink={onWalletLink}
      />

      <section className="advdash-content">
        <AdvertiserTopbar activeTab={activeTab} />
        {page}
      </section>
    </div>
  );
}
