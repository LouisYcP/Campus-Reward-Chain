import { advertiserCampaigns } from "../model/dashboard";

function getCampaignStatusLabel(status: (typeof advertiserCampaigns)[number]["status"]) {
  if (status === "active") {
    return "진행중";
  }

  if (status === "ended") {
    return "완료";
  }

  if (status === "paused") {
    return "중단";
  }

  return "대기";
}

export function AdvertiserManagingPage() {
  return (
    <div className="advdash-page-stack">
      <section className="advdash-surface advdash-panel">
        <div className="advdash-panel-header">
          <div>
            <p className="advdash-panel-label">Managing</p>
            <h2>광고 운영</h2>
          </div>
          <div className="advdash-inline-actions">
            <button className="advdash-secondary-button" type="button">
              상태 필터
            </button>
            <button className="primary-button advdash-primary-inline-button" type="button">
              새 광고 만들기
            </button>
          </div>
        </div>

        <div className="advdash-managing-list">
          {advertiserCampaigns.map((campaign) => (
            <article key={campaign.id} className="advdash-managing-item">
              <div className="advdash-managing-main">
                <div className="advdash-managing-title-row">
                  <h3>{campaign.title}</h3>
                  <span className={`advdash-status-tag advdash-status-tag-${campaign.status}`}>{getCampaignStatusLabel(campaign.status)}</span>
                </div>
                <p>
                  예산 {campaign.budget} · 집행 {campaign.spent} · 제출 {campaign.submissions}건 · 승인율 {campaign.approvalRate}
                </p>
              </div>
              <div className="advdash-inline-actions">
                <button className="advdash-secondary-button" type="button">
                  상세 보기
                </button>
                <button className="advdash-secondary-button" type="button">
                  수정
                </button>
                <button className="advdash-secondary-button" type="button">
                  중단
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
