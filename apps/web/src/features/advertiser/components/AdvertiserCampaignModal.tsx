import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";

import type { AdvertiserSubmissionDto } from "../../../lib/types";
import type { AdvertiserCampaignItem } from "../model/dashboard";
import {
  createFormFromCampaign,
  emptyCampaignForm,
  getCampaignStatusLabel,
  getMissionSubmissionTypeLabel,
  getSubmissionStatusLabel,
  getSubmissionStatusTone,
  missionConditionTemplates,
  toCampaignPayload,
  type CampaignFormState,
  type CampaignModalMode,
  type MissionTemplateKey
} from "../model/campaign-management";

type AdvertiserCampaignModalProps = {
  mode: CampaignModalMode;
  campaign: AdvertiserCampaignItem | null;
  submissions?: AdvertiserSubmissionDto[];
  onClose: () => void;
  onCreateCampaign: (campaign: Omit<AdvertiserCampaignItem, "id">) => Promise<void>;
  onUpdateCampaign: (id: string, campaign: Omit<AdvertiserCampaignItem, "id">) => Promise<void>;
};

function parseCurrency(value: string) {
  const parsed = Number(value.replace(/,/g, "").replace(/[^\d.]/g, ""));

  return Number.isFinite(parsed) ? parsed : 0;
}

function formatCurrency(value: number) {
  return `${value.toLocaleString("en-US", { maximumFractionDigits: 6 })} USDC`;
}

function formatDate(value: string) {
  return value || "-";
}

function formatDateTime(value: string | null) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("ko-KR", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

export function AdvertiserCampaignModal({
  mode,
  campaign,
  submissions = [],
  onClose,
  onCreateCampaign,
  onUpdateCampaign
}: AdvertiserCampaignModalProps) {
  const [form, setForm] = useState<CampaignFormState>(() => (campaign ? createFormFromCampaign(campaign) : emptyCampaignForm));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState<MissionTemplateKey | "">("");
  const estimatedReserve = parseCurrency(form.missionReward) * (Number.parseInt(form.missionMaxParticipants, 10) || 0);
  const budgetAmount = parseCurrency(form.budget);
  const rewardAmount = parseCurrency(form.missionReward);
  const maxParticipants = Number.parseInt(form.missionMaxParticipants, 10) || 0;
  const reserveWarning = budgetAmount > 0 && estimatedReserve > budgetAmount;
  const dateRangeInvalid = Boolean(form.startDate && form.endDate && form.startDate > form.endDate);
  const rewardInvalid = rewardAmount <= 0;
  const maxParticipantsInvalid = maxParticipants <= 0;
  const validationMessage = dateRangeInvalid
    ? "종료일은 시작일보다 빠를 수 없습니다."
    : rewardInvalid
      ? "1인 보상은 0보다 커야 합니다."
      : maxParticipantsInvalid
        ? "참여 정원은 1명 이상이어야 합니다."
        : reserveWarning
          ? "최대 지급 예정 금액이 광고 예산을 초과합니다."
          : "";
  const campaignSubmissions = campaign
    ? submissions.filter((submission) => submission.campaign.id === campaign.id)
    : [];
  const pendingSubmissions = campaignSubmissions.filter((submission) => submission.status === "submitted").length;
  const approvedSubmissions = campaignSubmissions.filter(
    (submission) => submission.status === "approved" || submission.status === "rewarded"
  ).length;
  const rejectedSubmissions = campaignSubmissions.filter((submission) => submission.status === "rejected").length;
  const campaignBudgetAmount = campaign ? parseCurrency(campaign.budget) : 0;
  const campaignSpentAmount = campaign ? parseCurrency(campaign.spent) : 0;
  const campaignReservedAmount = campaign ? parseCurrency(campaign.reserved || "0") : 0;
  const campaignRemainingAmount = campaign
    ? parseCurrency(campaign.remainingBudget || formatCurrency(Math.max(0, campaignBudgetAmount - campaignSpentAmount)))
    : 0;
  const budgetUsageRows = campaignSubmissions
    .filter((submission) => submission.status === "approved" || submission.status === "rewarded")
    .map((submission) => ({
      id: submission.id,
      studentName: submission.student.name,
      reward: submission.mission.reward,
      rewardAmount: parseCurrency(submission.mission.reward),
      status: getSubmissionStatusLabel(submission.status),
      timestamp: submission.approvedAt || submission.updatedAt
    }))
    .sort((left, right) => new Date(right.timestamp).getTime() - new Date(left.timestamp).getTime());
  const totalApprovedReward = budgetUsageRows.reduce((total, row) => total + row.rewardAmount, 0);
  const spentPercent = campaignBudgetAmount > 0 ? Math.min(100, Math.round((campaignSpentAmount / campaignBudgetAmount) * 100)) : 0;
  const reservedPercent = campaignBudgetAmount > 0 ? Math.min(100, Math.round((campaignReservedAmount / campaignBudgetAmount) * 100)) : 0;

  useEffect(() => {
    setForm(campaign ? createFormFromCampaign(campaign) : emptyCampaignForm);
    setSubmitError("");
    setSelectedTemplate("");
  }, [campaign, mode]);

  function handleFormChange(event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  }

  function handleTemplateChange(event: ChangeEvent<HTMLSelectElement>) {
    const key = event.target.value as MissionTemplateKey | "";
    const template = missionConditionTemplates.find((item) => item.key === key);

    setSelectedTemplate(key);

    if (!template) {
      return;
    }

    setForm((current) => ({
      ...current,
      budget:
        parseCurrency(current.budget) >= parseCurrency(template.reward) * template.maxParticipants
          ? current.budget
          : formatCurrency(parseCurrency(template.reward) * template.maxParticipants),
      missionTitle: current.missionTitle.trim() || template.title,
      missionDescription: template.description,
      missionConditionText: template.conditionText,
      missionVerificationGuide: template.verificationGuide,
      missionSteps: template.steps.join("\n"),
      missionReward: template.reward,
      missionSubmissionType: template.submissionType,
      missionMaxParticipants: String(template.maxParticipants)
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (validationMessage) {
      setSubmitError(validationMessage);
      return;
    }

    const payload = toCampaignPayload(form);

    setIsSubmitting(true);
    setSubmitError("");

    try {
      if (mode === "edit" && campaign) {
        await onUpdateCampaign(campaign.id, payload);
      } else {
        await onCreateCampaign(payload);
      }

      onClose();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "광고 정보를 저장하지 못했습니다.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="advdash-modal-backdrop" role="presentation" onClick={onClose}>
      <section className="advdash-modal" role="dialog" aria-modal="true" aria-label="광고 관리" onClick={(event) => event.stopPropagation()}>
        <div className="advdash-modal-header">
          <div>
            <span className="advdash-panel-label">CAMPAIGN</span>
            <h2>{mode === "create" ? "새 광고 만들기" : mode === "edit" ? "광고 수정" : "광고 상세"}</h2>
          </div>
          <button className="advdash-secondary-button" type="button" onClick={onClose}>
            닫기
          </button>
        </div>

        {mode === "detail" && campaign ? (
          <div className="advdash-detail-stack">
            <div className="advdash-detail-grid">
              <div>
                <span>광고명</span>
                <strong>{campaign.title}</strong>
              </div>
              <div>
                <span>상태</span>
                <strong>{getCampaignStatusLabel(campaign.status)}</strong>
              </div>
              <div>
                <span>예산</span>
                <strong>{campaign.budget}</strong>
              </div>
              <div>
                <span>예약 예산</span>
                <strong>{campaign.reserved || "0 USDC"}</strong>
              </div>
              <div>
                <span>집행</span>
                <strong>{campaign.spent}</strong>
              </div>
              <div>
                <span>남은 예산</span>
                <strong>{campaign.remainingBudget || campaign.reserved || "0 USDC"}</strong>
              </div>
              <div>
                <span>제출</span>
                <strong>{campaign.submissions}건</strong>
              </div>
              <div>
                <span>승인율</span>
                <strong>{campaign.approvalRate}</strong>
              </div>
              <div>
                <span>운영 기간</span>
                <strong>{formatDate(campaign.startDate)} - {formatDate(campaign.endDate)}</strong>
              </div>
            </div>
            <div className="advdash-detail-section">
              <span>사용자 앱 미션</span>
              <strong>{campaign.mission.title}</strong>
              <p>{campaign.mission.description}</p>
              <div className="advdash-detail-mini-grid">
                <em>보상 {campaign.mission.reward}</em>
                <em>인증 {getMissionSubmissionTypeLabel(campaign.mission.submissionType)}</em>
                <em>정원 {campaign.mission.maxParticipants}명</em>
              </div>
            </div>
            <div className="advdash-detail-section advdash-budget-detail-section">
              <span>예산 사용 내역</span>
              <div className="advdash-budget-status-grid">
                <div>
                  <span>총 예산</span>
                  <strong>{campaign.budget}</strong>
                </div>
                <div>
                  <span>집행 완료</span>
                  <strong>{campaign.spent}</strong>
                </div>
                <div>
                  <span>예약 중</span>
                  <strong>{campaign.reserved || "0 USDC"}</strong>
                </div>
                <div>
                  <span>남은 예산</span>
                  <strong>{formatCurrency(campaignRemainingAmount)}</strong>
                </div>
              </div>
              <div className="advdash-budget-progress-shell" aria-label="예산 집행률">
                <div className="advdash-budget-progress-track">
                  <span className="advdash-budget-progress-spent" style={{ width: `${spentPercent}%` }} />
                  <span className="advdash-budget-progress-reserved" style={{ width: `${reservedPercent}%` }} />
                </div>
                <div className="advdash-budget-progress-labels">
                  <span>집행 {spentPercent}%</span>
                  <span>예약 {reservedPercent}%</span>
                  <span>승인 보상 합계 {formatCurrency(totalApprovedReward)}</span>
                </div>
              </div>
              <div className="advdash-budget-usage-list">
                {budgetUsageRows.slice(0, 6).map((row) => (
                  <article key={row.id} className="advdash-budget-usage-item">
                    <div>
                      <strong>{row.studentName}</strong>
                      <p>{row.status} / {formatDateTime(row.timestamp)}</p>
                    </div>
                    <em>{row.reward}</em>
                  </article>
                ))}
                {budgetUsageRows.length === 0 ? (
                  <p className="advdash-detail-empty">아직 승인되어 지급된 보상이 없습니다.</p>
                ) : null}
              </div>
            </div>
            <div className="advdash-detail-section">
              <span>수행 조건</span>
              <p>{campaign.mission.conditionText || campaign.mission.description}</p>
              <div className="advdash-condition-preview">
                <div>
                  <span>필수 인증</span>
                  <strong>{campaign.mission.verificationGuide}</strong>
                </div>
                <div>
                  <span>진행 단계</span>
                  <ol>
                    {campaign.mission.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>
            <div className="advdash-detail-section">
              <span>제출 검수 현황</span>
              <div className="advdash-detail-mini-grid advdash-detail-review-grid">
                <em>전체 {campaignSubmissions.length}건</em>
                <em>대기 {pendingSubmissions}건</em>
                <em>승인 {approvedSubmissions}건</em>
                <em>반려 {rejectedSubmissions}건</em>
              </div>
              <div className="advdash-detail-submission-list">
                {campaignSubmissions.slice(0, 4).map((submission) => (
                  <article key={submission.id} className="advdash-detail-submission">
                    <span className={`advdash-status-tag advdash-status-tag-${getSubmissionStatusTone(submission.status)}`}>
                      {getSubmissionStatusLabel(submission.status)}
                    </span>
                    <div>
                      <strong>{submission.student.name}</strong>
                      <p>{submission.proofText || submission.proofUrl || "제출 내용 없음"}</p>
                    </div>
                  </article>
                ))}
                {campaignSubmissions.length === 0 ? <p className="advdash-detail-empty">아직 제출된 인증이 없습니다.</p> : null}
              </div>
            </div>
          </div>
        ) : (
          <form className="advdash-campaign-form" onSubmit={handleSubmit}>
            {submitError ? <p className="advdash-inline-alert advdash-inline-alert-form">{submitError}</p> : null}
            <div className="advdash-form-section-title advdash-form-section-title-first">
              <strong>광고 운영 정보</strong>
              <span>관리 화면 표시 정보</span>
            </div>
            <label className="advdash-form-field advdash-form-field-full">
              <span>광고명</span>
              <input
                name="title"
                type="text"
                value={form.title}
                placeholder="광고명을 입력하세요"
                onChange={handleFormChange}
                disabled={isSubmitting}
                required
              />
            </label>
            <label className="advdash-form-field advdash-form-field-full">
              <span>광고 설명</span>
              <textarea
                name="description"
                value={form.description}
                placeholder="광고주 현황판과 캠페인 관리에 표시될 설명"
                onChange={handleFormChange}
                disabled={isSubmitting}
              />
            </label>
            <label className="advdash-form-field">
              <span>시작일</span>
              <input name="startDate" type="date" value={form.startDate} onChange={handleFormChange} disabled={isSubmitting} />
            </label>
            <label className="advdash-form-field">
              <span>종료일</span>
              <input name="endDate" type="date" value={form.endDate} onChange={handleFormChange} disabled={isSubmitting} />
            </label>
            <label className="advdash-form-field">
              <span>상태</span>
              <select name="status" value={form.status} onChange={handleFormChange} disabled={isSubmitting}>
                <option value="active">진행중</option>
                <option value="ended">완료</option>
                <option value="draft">대기</option>
                <option value="paused">중단</option>
              </select>
            </label>
            <label className="advdash-form-field">
              <span>예산</span>
              <input name="budget" type="text" value={form.budget} onChange={handleFormChange} disabled={isSubmitting} />
            </label>
            <label className="advdash-form-field">
              <span>집행</span>
              <input name="spent" type="text" value={form.spent} onChange={handleFormChange} disabled={isSubmitting} />
            </label>
            <label className="advdash-form-field">
              <span>제출</span>
              <input name="submissions" type="number" min="0" value={form.submissions} onChange={handleFormChange} disabled={isSubmitting} />
            </label>
            <label className="advdash-form-field">
              <span>승인율</span>
              <input name="approvalRate" type="text" value={form.approvalRate} onChange={handleFormChange} disabled={isSubmitting} />
            </label>
            <div className="advdash-form-section-title">
              <strong>사용자 앱 미션 조건</strong>
              <span>모바일 노출 정보</span>
            </div>
            <label className="advdash-form-field advdash-form-field-full">
              <span>미션 조건 템플릿</span>
              <select value={selectedTemplate} onChange={handleTemplateChange} disabled={isSubmitting}>
                <option value="">직접 입력</option>
                {missionConditionTemplates.map((template) => (
                  <option key={template.key} value={template.key}>
                    {template.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="advdash-form-field advdash-form-field-full">
              <span>미션명</span>
              <input
                name="missionTitle"
                type="text"
                value={form.missionTitle}
                placeholder="예: 로컬 카페 방문 인증 미션"
                onChange={handleFormChange}
                disabled={isSubmitting}
              />
            </label>
            <label className="advdash-form-field advdash-form-field-full">
              <span>미션 설명</span>
              <textarea
                name="missionDescription"
                value={form.missionDescription}
                placeholder="사용자 앱 목록과 상세 상단에 보일 미션 소개"
                onChange={handleFormChange}
                disabled={isSubmitting}
                required
              />
            </label>
            <label className="advdash-form-field advdash-form-field-full">
              <span>조건 요약</span>
              <textarea
                name="missionConditionText"
                value={form.missionConditionText}
                placeholder="방문 장소, 구매 조건, 필수 촬영/링크, 승인 기준을 구체적으로 입력하세요."
                onChange={handleFormChange}
                disabled={isSubmitting}
              />
            </label>
            <label className="advdash-form-field">
              <span>필수 인증</span>
              <input
                name="missionVerificationGuide"
                type="text"
                value={form.missionVerificationGuide}
                placeholder="예: 영수증 또는 매장 사진"
                onChange={handleFormChange}
                disabled={isSubmitting}
              />
            </label>
            <label className="advdash-form-field">
              <span>1인 보상</span>
              <input name="missionReward" type="text" value={form.missionReward} onChange={handleFormChange} disabled={isSubmitting} />
            </label>
            <label className="advdash-form-field">
              <span>인증 방식</span>
              <select name="missionSubmissionType" value={form.missionSubmissionType} onChange={handleFormChange} disabled={isSubmitting}>
                <option value="image">사진/영수증</option>
                <option value="text">설문/텍스트</option>
                <option value="mixed">SNS 링크/복합</option>
              </select>
            </label>
            <label className="advdash-form-field">
              <span>참여 정원</span>
              <input
                name="missionMaxParticipants"
                type="number"
                min="1"
                value={form.missionMaxParticipants}
                onChange={handleFormChange}
                disabled={isSubmitting}
              />
            </label>
            <label className="advdash-form-field advdash-form-field-full">
              <span>진행 단계</span>
              <textarea
                name="missionSteps"
                value={form.missionSteps}
                placeholder={"한 줄에 하나씩 입력하세요.\n예: 매장 방문\n지정 메뉴 주문\n영수증 또는 사진 제출"}
                onChange={handleFormChange}
                disabled={isSubmitting}
              />
            </label>
            <div className={reserveWarning ? "advdash-mission-summary advdash-mission-summary-warning" : "advdash-mission-summary"}>
              <div>
                <span>최대 지급 예정</span>
                <strong>{estimatedReserve.toLocaleString("en-US")} USDC</strong>
              </div>
              <div>
                <span>모바일 인증</span>
                <strong>{getMissionSubmissionTypeLabel(form.missionSubmissionType)}</strong>
              </div>
              <div>
                <span>앱 표시 기간</span>
                <strong>{formatDate(form.startDate)} - {formatDate(form.endDate)}</strong>
              </div>
            </div>
            {validationMessage ? <p className="advdash-inline-alert advdash-inline-alert-form">{validationMessage}</p> : null}
            <div className="advdash-modal-actions">
              <button className="advdash-secondary-button" type="button" onClick={onClose} disabled={isSubmitting}>
                취소
              </button>
              <button className="primary-button advdash-primary-inline-button" type="submit" disabled={isSubmitting || Boolean(validationMessage)}>
                {isSubmitting ? "저장 중..." : mode === "create" ? "광고 생성" : "수정 저장"}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
