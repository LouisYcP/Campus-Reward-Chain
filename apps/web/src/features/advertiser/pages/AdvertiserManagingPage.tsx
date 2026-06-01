import { useMemo, useState } from "react";

import { AdvertiserCampaignModal } from "../components/AdvertiserCampaignModal";
import type { AdvertiserSubmissionDto, AdvertiserSubmissionReviewPayload } from "../../../lib/types";
import type { AdvertiserCampaignItem } from "../model/dashboard";
import {
  filterCampaigns,
  filterSubmissions,
  getCampaignStatusActions,
  getCampaignStatusLabel,
  getMissionSubmissionTypeLabel,
  getSubmissionFilterLabel,
  getSubmissionStatusLabel,
  getSubmissionStatusTone,
  getStatusFilterLabel,
  statusFilters,
  submissionStatusFilters,
  type CampaignStatus,
  type CampaignModalMode,
  type SubmissionStatusFilter,
  type StatusFilter
} from "../model/campaign-management";
import { Icon } from "../../../shared/ui/Icon";

type AdvertiserManagingPageProps = {
  campaigns: AdvertiserCampaignItem[];
  isLoading: boolean;
  errorMessage: string;
  busyAction: "create" | "update" | "status" | null;
  busyCampaignId: string | null;
  busySubmissionId: string | null;
  searchQuery: string;
  submissions: AdvertiserSubmissionDto[];
  submissionsLoading: boolean;
  onCreateCampaign: (campaign: Omit<AdvertiserCampaignItem, "id">) => Promise<void>;
  onChangeCampaignStatus: (campaign: AdvertiserCampaignItem, status: CampaignStatus) => Promise<void>;
  onReviewSubmission: (id: string, payload: AdvertiserSubmissionReviewPayload) => Promise<void>;
  onUpdateCampaign: (id: string, campaign: Omit<AdvertiserCampaignItem, "id">) => Promise<void>;
  onRefreshCampaigns: () => Promise<void>;
  onRefreshSubmissions: () => Promise<void>;
};

export function AdvertiserManagingPage({
  campaigns,
  isLoading,
  errorMessage,
  busyAction,
  busyCampaignId,
  busySubmissionId,
  searchQuery,
  submissions,
  submissionsLoading,
  onCreateCampaign,
  onChangeCampaignStatus,
  onReviewSubmission,
  onUpdateCampaign,
  onRefreshCampaigns,
  onRefreshSubmissions
}: AdvertiserManagingPageProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [submissionFilter, setSubmissionFilter] = useState<SubmissionStatusFilter>("all");
  const [submissionFilterOpen, setSubmissionFilterOpen] = useState(false);
  const [modalMode, setModalMode] = useState<CampaignModalMode | null>(null);
  const [selectedCampaign, setSelectedCampaign] = useState<AdvertiserCampaignItem | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdvertiserSubmissionDto | null>(null);
  const [rejectNote, setRejectNote] = useState("");

  const filteredCampaigns = useMemo(
    () => filterCampaigns(campaigns, searchQuery, statusFilter),
    [campaigns, searchQuery, statusFilter]
  );
  const filteredSubmissions = useMemo(
    () => filterSubmissions(submissions, searchQuery, submissionFilter),
    [searchQuery, submissionFilter, submissions]
  );

  function openCampaignModal(mode: CampaignModalMode, campaign: AdvertiserCampaignItem | null = null) {
    setSelectedCampaign(campaign);
    setModalMode(mode);
  }

  function closeCampaignModal() {
    setSelectedCampaign(null);
    setModalMode(null);
  }

  function getSubmittedLabel(submission: AdvertiserSubmissionDto) {
    const timestamp = submission.submittedAt || submission.updatedAt;

    if (!timestamp) {
      return "-";
    }

    return new Intl.DateTimeFormat("ko-KR", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(timestamp));
  }

  function canReviewSubmission(submission: AdvertiserSubmissionDto) {
    return submission.status === "submitted" || submission.status === "rejected";
  }

  async function handleApproveSubmission(submission: AdvertiserSubmissionDto) {
    await onReviewSubmission(submission.id, {
      status: "approved",
      reviewNote: "승인되었습니다."
    });
  }

  async function handleRejectSubmission(submission: AdvertiserSubmissionDto) {
    setRejectTarget(submission);
    setRejectNote(submission.reviewNote || submission.rejectionReason || "");
  }

  function closeRejectModal() {
    setRejectTarget(null);
    setRejectNote("");
  }

  async function submitRejectReason() {
    if (!rejectTarget) {
      return;
    }

    await onReviewSubmission(rejectTarget.id, {
      status: "rejected",
      reviewNote: rejectNote.trim() || "미션 조건을 다시 확인해 주세요."
    });
    closeRejectModal();
  }

  return (
    <div className="advdash-page-stack">
      <section className="advdash-surface advdash-panel">
        <div className="advdash-panel-header">
          <div>
            <h2 className="advdash-managing-panel-title">현황판</h2>
          </div>
          <div className="advdash-inline-actions">
            <button className="advdash-secondary-button" type="button" onClick={() => void onRefreshCampaigns()} disabled={isLoading}>
              <Icon name="refresh" />
              새로고침
            </button>
            <div className="advdash-filter-shell">
              <button className="advdash-secondary-button" type="button" onClick={() => setFilterOpen((open) => !open)}>
                <Icon name="filter" />
                {getStatusFilterLabel(statusFilter)}
              </button>
              {filterOpen ? (
                <div className="advdash-filter-menu" role="menu" aria-label="광고 상태 필터">
                  {statusFilters.map((filter) => (
                    <button
                      key={filter.value}
                      className={filter.value === statusFilter ? "advdash-filter-option advdash-filter-option-active" : "advdash-filter-option"}
                      type="button"
                      onClick={() => {
                        setStatusFilter(filter.value);
                        setFilterOpen(false);
                      }}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <button
              className="primary-button advdash-primary-inline-button"
              type="button"
              onClick={() => openCampaignModal("create")}
              disabled={busyAction === "create"}
            >
              <Icon name="plus" />
              {busyAction === "create" ? "생성 중..." : "새 광고 만들기"}
            </button>
          </div>
        </div>

        {errorMessage ? <p className="advdash-inline-alert">{errorMessage}</p> : null}

        <div className="advdash-managing-list">
          {isLoading ? (
            <div className="advdash-empty-state">
              <strong>광고 목록을 불러오는 중입니다.</strong>
              <span>잠시만 기다려 주세요.</span>
            </div>
          ) : null}
          {!isLoading && filteredCampaigns.map((campaign) => (
            <article key={campaign.id} className="advdash-managing-item">
              <div className="advdash-managing-header">
                <div className="advdash-managing-title-block">
                  <h3>{campaign.title}</h3>
                  <p>{campaign.description}</p>
                </div>
                <span className={`advdash-status-tag advdash-status-tag-${campaign.status}`}>{getCampaignStatusLabel(campaign.status)}</span>
              </div>
              <div className="advdash-managing-mission">
                <div>
                  <span>모바일 미션</span>
                  <strong>{campaign.mission.title}</strong>
                </div>
                <em>{campaign.mission.reward}</em>
                <em>{getMissionSubmissionTypeLabel(campaign.mission.submissionType)}</em>
                <em>정원 {campaign.mission.maxParticipants}명</em>
              </div>
              <div className="advdash-managing-body">
                <div className="advdash-managing-meta">
                  <span>예산 {campaign.budget}</span>
                  <span>예약 {campaign.reserved || "0 USDC"}</span>
                  <span>집행 {campaign.spent}</span>
                  <span>제출 {campaign.submissions}건</span>
                  <span>승인율 {campaign.approvalRate}</span>
                  <span>{campaign.startDate || "-"} - {campaign.endDate || "-"}</span>
                </div>
                <div className="advdash-managing-actions">
                  <button className="advdash-secondary-button" type="button" onClick={() => openCampaignModal("detail", campaign)}>
                    <Icon name="eye" />
                    상세 보기
                  </button>
                  <button className="advdash-secondary-button" type="button" onClick={() => openCampaignModal("edit", campaign)}>
                    <Icon name="edit" />
                    수정
                  </button>
                  {getCampaignStatusActions(campaign.status).map((action) => (
                    <button
                      key={action.status}
                      className={
                        action.tone === "danger"
                          ? "advdash-secondary-button advdash-danger-button"
                          : "advdash-secondary-button"
                      }
                      type="button"
                      onClick={() => void onChangeCampaignStatus(campaign, action.status)}
                      disabled={busyCampaignId === campaign.id}
                    >
                      <Icon name={action.icon} />
                      {busyCampaignId === campaign.id && busyAction === "status" ? "처리 중..." : action.label}
                    </button>
                  ))}
                </div>
              </div>
            </article>
          ))}
          {!isLoading && filteredCampaigns.length === 0 ? (
            <div className="advdash-empty-state">
              <strong>조건에 맞는 광고가 없습니다.</strong>
              <span>검색어 또는 상태 필터를 바꿔 다시 확인해 주세요.</span>
            </div>
          ) : null}
        </div>
      </section>

      <section className="advdash-surface advdash-panel">
        <div className="advdash-panel-header">
          <div className="advdash-review-title-block">
            <h2 className="advdash-managing-panel-title">검수함</h2>
            <span>{filteredSubmissions.length}건</span>
          </div>
          <div className="advdash-inline-actions">
            <div className="advdash-filter-shell">
              <button className="advdash-secondary-button" type="button" onClick={() => setSubmissionFilterOpen((open) => !open)}>
                <Icon name="filter" />
                {getSubmissionFilterLabel(submissionFilter)}
              </button>
              {submissionFilterOpen ? (
                <div className="advdash-filter-menu" role="menu" aria-label="검수 상태 필터">
                  {submissionStatusFilters.map((filter) => (
                    <button
                      key={filter.value}
                      className={
                        filter.value === submissionFilter ? "advdash-filter-option advdash-filter-option-active" : "advdash-filter-option"
                      }
                      type="button"
                      onClick={() => {
                        setSubmissionFilter(filter.value);
                        setSubmissionFilterOpen(false);
                      }}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <button
              className="advdash-secondary-button"
              type="button"
              onClick={() => void onRefreshSubmissions()}
              disabled={submissionsLoading}
            >
              <Icon name="refresh" />
              새로고침
            </button>
          </div>
        </div>

        <div className="advdash-review-list">
          {submissionsLoading ? (
            <div className="advdash-empty-state">
              <strong>제출 검수 목록을 불러오는 중입니다.</strong>
              <span>잠시만 기다려 주세요.</span>
            </div>
          ) : null}
          {!submissionsLoading && filteredSubmissions.map((submission) => (
            <article key={submission.id} className="advdash-review-item">
              <div className="advdash-review-main">
                <div className="advdash-review-heading">
                  <span className={`advdash-status-tag advdash-status-tag-${getSubmissionStatusTone(submission.status)}`}>
                    {getSubmissionStatusLabel(submission.status)}
                  </span>
                  <strong>{submission.campaign.title}</strong>
                </div>
                <h3>{submission.mission.title}</h3>
                <div className="advdash-review-meta">
                  <span>{submission.student.name}</span>
                  <span>{submission.student.email}</span>
                  <span>{submission.mission.reward}</span>
                  <span>{getMissionSubmissionTypeLabel(submission.mission.submissionType)}</span>
                  <span>{getSubmittedLabel(submission)}</span>
                </div>
                <div className="advdash-review-proof">
                  <strong>제출 내용</strong>
                  <p>{submission.proofText || "텍스트 제출 내용 없음"}</p>
                  {submission.proofUrl ? (
                    <a href={submission.proofUrl} target="_blank" rel="noreferrer">
                      {submission.proofUrl}
                    </a>
                  ) : null}
                </div>
                {submission.reviewNote ? <p className="advdash-review-note">검수 메모: {submission.reviewNote}</p> : null}
              </div>
              <div className="advdash-review-actions">
                <button
                  className="advdash-secondary-button"
                  type="button"
                  onClick={() => void handleRejectSubmission(submission)}
                  disabled={!canReviewSubmission(submission) || busySubmissionId === submission.id}
                >
                  반려
                </button>
                <button
                  className="primary-button advdash-primary-inline-button"
                  type="button"
                  onClick={() => void handleApproveSubmission(submission)}
                  disabled={!canReviewSubmission(submission) || busySubmissionId === submission.id}
                >
                  {busySubmissionId === submission.id ? "처리 중..." : "승인"}
                </button>
              </div>
            </article>
          ))}
          {!submissionsLoading && filteredSubmissions.length === 0 ? (
            <div className="advdash-empty-state">
              <strong>검수할 제출 건이 없습니다.</strong>
              <span>사용자가 미션을 제출하면 이곳에 표시됩니다.</span>
            </div>
          ) : null}
        </div>
      </section>

      {modalMode ? (
        <AdvertiserCampaignModal
          mode={modalMode}
          campaign={selectedCampaign}
          submissions={submissions}
          onClose={closeCampaignModal}
          onCreateCampaign={onCreateCampaign}
          onUpdateCampaign={onUpdateCampaign}
        />
      ) : null}
      {rejectTarget ? (
        <div className="advdash-modal-backdrop" role="presentation" onClick={closeRejectModal}>
          <section className="advdash-modal advdash-confirm-modal" role="dialog" aria-modal="true" aria-label="반려 사유 입력" onClick={(event) => event.stopPropagation()}>
            <div className="advdash-modal-header">
              <div>
                <span className="advdash-panel-label">REVIEW</span>
                <h2>반려 사유</h2>
              </div>
              <button className="advdash-secondary-button" type="button" onClick={closeRejectModal}>
                닫기
              </button>
            </div>
            <div className="advdash-reject-summary">
              <strong>{rejectTarget.mission.title}</strong>
              <span>{rejectTarget.student.name} · {rejectTarget.student.email}</span>
            </div>
            <label className="advdash-form-field advdash-form-field-full">
              <span>학생에게 표시될 사유</span>
              <textarea
                value={rejectNote}
                placeholder="예: 제출 사진에서 구매 영수증이 확인되지 않습니다."
                onChange={(event) => setRejectNote(event.target.value)}
              />
            </label>
            <div className="advdash-modal-actions">
              <button className="advdash-secondary-button" type="button" onClick={closeRejectModal}>
                취소
              </button>
              <button
                className="primary-button advdash-primary-inline-button"
                type="button"
                onClick={() => void submitRejectReason()}
                disabled={busySubmissionId === rejectTarget.id}
              >
                {busySubmissionId === rejectTarget.id ? "처리 중..." : "반려 저장"}
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
