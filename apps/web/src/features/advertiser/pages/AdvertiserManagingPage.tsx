import { advertiserCampaigns } from "../model/dashboard";
import { Icon } from "../../../shared/ui/Icon";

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
            <h2 className="advdash-managing-panel-title">현황판</h2>
          </div>
          <div className="advdash-inline-actions">
            <button className="advdash-secondary-button" type="button">
              <Icon name="filter" />
              상태 필터
            </button>
            <button className="primary-button advdash-primary-inline-button" type="button">
              <Icon name="plus" />
              새 광고 만들기
            </button>
          </div>
        </div>

        <div className="advdash-managing-list">
          {advertiserCampaigns.map((campaign) => (
            <article key={campaign.id} className="advdash-managing-item">
              <div className="advdash-managing-header">
                <h3>{campaign.title}</h3>
                <span className={`advdash-status-tag advdash-status-tag-${campaign.status}`}>{getCampaignStatusLabel(campaign.status)}</span>
              </div>
              <div className="advdash-managing-body">
                <div className="advdash-managing-meta">
                  <span>예산 {campaign.budget}</span>
                  <span>집행 {campaign.spent}</span>
                  <span>제출 {campaign.submissions}건</span>
                  <span>승인율 {campaign.approvalRate}</span>
                </div>
                <div className="advdash-managing-actions">
                  <button className="advdash-secondary-button" type="button">
                    <Icon name="eye" />
                    상세 보기
                  </button>
                  <button className="advdash-secondary-button" type="button">
                    <Icon name="edit" />
                    수정
                  </button>
                  <button className="advdash-secondary-button" type="button">
                    <Icon name="pause" />
                    중단
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
