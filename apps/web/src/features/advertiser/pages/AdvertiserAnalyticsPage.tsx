import { advertiserAnalyticsPreviewCards } from "../model/dashboard";
import { Icon } from "../../../shared/ui/Icon";

type AdvertiserAnalyticsPageProps = {
  previewMode: boolean;
  onAcknowledgePreview: () => void;
};

export function AdvertiserAnalyticsPage({ previewMode, onAcknowledgePreview }: AdvertiserAnalyticsPageProps) {
  return (
    <div className="advdash-page-stack">
      {previewMode ? (
        <section className="advdash-surface advdash-panel advdash-preview-banner">
          <div className="advdash-preview-icon" aria-hidden="true">
            <Icon name="lock" />
          </div>
          <div>
            <p className="advdash-panel-label">Preview</p>
            <h2>Analytics는 프리뷰 모드입니다</h2>
            <p>고급 성과 분석은 추후 유료 기능으로 확장할 수 있도록 잠금 톤만 먼저 잡아둔 화면입니다.</p>
          </div>
          <button className="primary-button advdash-primary-inline-button" type="button" onClick={onAcknowledgePreview}>
            <Icon name="check" />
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
            <div className="advdash-analytics-meta">
              <span>참여율</span>
              <span>승인율</span>
              <span>지급 효율</span>
            </div>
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
