import { advertiserAnalyticsPreviewCards } from "../model/dashboard";

type AdvertiserAnalyticsPageProps = {
  previewMode: boolean;
  onAcknowledgePreview: () => void;
};

export function AdvertiserAnalyticsPage({ previewMode, onAcknowledgePreview }: AdvertiserAnalyticsPageProps) {
  return (
    <div className="advdash-page-stack">
      {previewMode ? (
        <section className="advdash-surface advdash-panel advdash-preview-banner">
          <div>
            <p className="advdash-panel-label">Preview Access</p>
            <h2>Analytics는 프리뷰 모드입니다</h2>
            <p>지금은 유료 잠금처럼 보이지만, 확인을 누르면 바로 더미 화면으로 진입할 수 있게 열어둔 상태입니다.</p>
          </div>
          <button className="primary-button advdash-primary-inline-button" type="button" onClick={onAcknowledgePreview}>
            확인하고 보기
          </button>
        </section>
      ) : null}

      <section className="advdash-main-grid">
        {advertiserAnalyticsPreviewCards.map((card) => (
          <article
            key={card.title}
            className={previewMode ? "advdash-surface advdash-panel advdash-panel-locked" : "advdash-surface advdash-panel"}
          >
            <div className="advdash-panel-header">
              <div>
                <p className="advdash-panel-label">Analytics</p>
                <h2>{card.title}</h2>
              </div>
              <span className="advdash-nav-badge">PRO</span>
            </div>
            <p>{card.description}</p>
            <div className="advdash-analytics-placeholder">
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
