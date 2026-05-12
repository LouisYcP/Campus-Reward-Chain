import type { AdvertiserNavKey } from "../model/dashboard";

type AdvertiserTopbarProps = {
  activeTab: AdvertiserNavKey;
};

const pageTitles: Record<AdvertiserNavKey, { title: string; description: string }> = {
  overview: {
    title: "Overview",
    description: "광고 현황, 집행 성과, 최근 활동을 한 번에 보는 요약 화면"
  },
  managing: {
    title: "Managing",
    description: "광고 생성, 수정, 중단, 상세 확인을 운영하는 공간"
  },
  analytics: {
    title: "Analytics",
    description: "심화 성과 분석을 미리보기 형태로 확인하는 화면"
  },
  deposit: {
    title: "Deposit",
    description: "광고 예치금과 Escrow 흐름을 관리하는 공간"
  },
  settings: {
    title: "Settings",
    description: "계정 정보, 지갑 연결 상태, 튜토리얼과 로그아웃을 관리하는 공간"
  }
};

export function AdvertiserTopbar({ activeTab }: AdvertiserTopbarProps) {
  const page = pageTitles[activeTab];

  return (
    <header className="advdash-topbar">
      <div>
        <p className="advdash-topbar-eyebrow">Advertiser Workspace</p>
        <h1>{page.title}</h1>
        <p>{page.description}</p>
      </div>

      <div className="advdash-topbar-actions">
        <div className="advdash-search-shell">
          <span>Search</span>
          <input type="text" placeholder="Search campaigns, deposits, activities" readOnly />
        </div>
        <button className="advdash-icon-button" type="button" aria-label="Notifications">
          Alerts
        </button>
      </div>
    </header>
  );
}
