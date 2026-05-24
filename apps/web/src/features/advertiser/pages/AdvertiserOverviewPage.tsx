import {
  advertiserOverviewMetrics,
  advertiserPopularCampaigns,
  advertiserRecentActivities,
  advertiserStatusBreakdown,
  advertiserTrendBars
} from "../model/dashboard";

export function AdvertiserOverviewPage() {
  const totalStatusCount = advertiserStatusBreakdown.reduce((total, item) => total + item.value, 0);

  return (
    <div className="advdash-page-stack">
      <section className="advdash-metrics-grid">
        {advertiserOverviewMetrics.map((metric) => (
          <article
            key={metric.label}
            className={metric.tone === "accent" ? "advdash-surface advdash-metric-card advdash-metric-card-accent" : "advdash-surface advdash-metric-card"}
          >
            <p>{metric.label}</p>
            <strong>{metric.value}</strong>
            <span>{metric.delta}</span>
          </article>
        ))}
      </section>

      <section className="advdash-main-grid">
        <article className="advdash-surface advdash-panel">
          <div className="advdash-panel-header">
            <div>
              <p className="advdash-panel-label">Campaign status</p>
              <h2>광고 상태 분포</h2>
            </div>
            <span className="advdash-pill">Today</span>
          </div>

          <div className="advdash-status-list">
            {advertiserStatusBreakdown.map((item) => (
              <div key={item.label} className="advdash-status-row">
                <div className="advdash-status-copy">
                  <div className="advdash-status-label">
                    <span className="advdash-status-dot" style={{ background: item.color }} />
                    <strong>{item.label}</strong>
                  </div>
                  <div className="advdash-status-track" aria-hidden="true">
                    <span style={{ width: `${Math.max(8, (item.value / totalStatusCount) * 100)}%`, background: item.color }} />
                  </div>
                </div>
                <span>{item.value}건</span>
              </div>
            ))}
          </div>
        </article>

        <article className="advdash-surface advdash-panel">
          <div className="advdash-panel-header">
            <div>
              <p className="advdash-panel-label">Top campaigns</p>
              <h2>가장 인기 있던 광고</h2>
            </div>
            <span className="advdash-pill">Top 3</span>
          </div>

          <div className="advdash-ranking-list">
            {advertiserPopularCampaigns.map((item, index) => (
              <div key={item.title} className="advdash-ranking-item">
                <span className="advdash-ranking-index">{index + 1}</span>
                <div className="advdash-ranking-copy">
                  <strong className="advdash-ranking-title">{item.title}</strong>
                  <p className="advdash-ranking-payout">지급 {item.payouts}</p>
                </div>
                <span className="advdash-ranking-participants">참여 {item.participants}명</span>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="advdash-main-grid advdash-main-grid-secondary">
        <article className="advdash-surface advdash-panel">
          <div className="advdash-panel-header">
            <div>
              <p className="advdash-panel-label">Participation trend</p>
              <h2>광고 참여 인원 수 추이</h2>
            </div>
            <span className="advdash-pill">Last 7 days</span>
          </div>

          <div className="advdash-trend-chart">
            {advertiserTrendBars.map((item) => (
              <div key={item.label} className="advdash-trend-group">
                <small className="advdash-trend-value">{item.participants}명</small>
                <div className="advdash-trend-bars">
                  <span className="advdash-trend-bar advdash-trend-bar-participants" style={{ height: `${item.participants * 1.9}px` }} />
                </div>
                <small>{item.label}</small>
              </div>
            ))}
          </div>
        </article>

        <article className="advdash-surface advdash-panel">
          <div className="advdash-panel-header">
            <div>
              <p className="advdash-panel-label">Activities</p>
              <h2>최근 활동</h2>
            </div>
          </div>

          <div className="advdash-activity-list">
            {advertiserRecentActivities.map((item) => (
              <div key={item.id} className="advdash-activity-item">
                <div className="advdash-activity-dot" />
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.detail}</p>
                </div>
                <small>{item.time}</small>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
