import type { AdvertiserSubmissionDto } from "../../../lib/types";
import type { AdvertiserCampaignItem } from "./dashboard";

export type CampaignStatus = AdvertiserCampaignItem["status"];
export type StatusFilter = CampaignStatus | "all";
export type SubmissionStatusFilter = AdvertiserSubmissionDto["status"] | "all";
export type CampaignModalMode = "create" | "edit" | "detail";

export type CampaignFormState = {
  title: string;
  description: string;
  status: CampaignStatus;
  budget: string;
  spent: string;
  submissions: string;
  approvalRate: string;
  startDate: string;
  endDate: string;
  missionTitle: string;
  missionDescription: string;
  missionConditionText: string;
  missionVerificationGuide: string;
  missionSteps: string;
  missionReward: string;
  missionSubmissionType: AdvertiserCampaignItem["mission"]["submissionType"];
  missionMaxParticipants: string;
};

export const statusFilters: Array<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "전체" },
  { value: "active", label: "진행중" },
  { value: "ended", label: "완료" },
  { value: "draft", label: "대기" },
  { value: "paused", label: "중단" }
];

export const submissionStatusFilters: Array<{ value: SubmissionStatusFilter; label: string }> = [
  { value: "all", label: "전체" },
  { value: "submitted", label: "검수 대기" },
  { value: "approved", label: "승인" },
  { value: "rejected", label: "반려" },
  { value: "rewarded", label: "지급 완료" }
];

export const emptyCampaignForm: CampaignFormState = {
  title: "",
  description: "",
  status: "draft",
  budget: "1,000 USDC",
  spent: "0 USDC",
  submissions: "0",
  approvalRate: "-",
  startDate: "",
  endDate: "",
  missionTitle: "",
  missionDescription: "",
  missionConditionText: "",
  missionVerificationGuide: "",
  missionSteps: "",
  missionReward: "5 USDC",
  missionSubmissionType: "mixed",
  missionMaxParticipants: "100"
};

export function getCampaignStatusLabel(status: CampaignStatus) {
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

export function getStatusFilterLabel(statusFilter: StatusFilter) {
  return statusFilter === "all" ? "상태 필터" : getCampaignStatusLabel(statusFilter);
}

export function getStatusControlLabel(status: CampaignStatus) {
  if (status === "active") {
    return "중단";
  }

  if (status === "paused") {
    return "재개";
  }

  if (status === "ended") {
    return "재진행";
  }

  return "시작";
}

export function getNextCampaignStatus(status: CampaignStatus): CampaignStatus {
  return status === "active" ? "paused" : "active";
}

export function getMissionSubmissionTypeLabel(type: AdvertiserCampaignItem["mission"]["submissionType"]) {
  if (type === "image") {
    return "사진/영수증";
  }

  if (type === "text") {
    return "설문/텍스트";
  }

  return "SNS 링크/복합";
}

export function getSubmissionStatusLabel(status: AdvertiserSubmissionDto["status"]) {
  if (status === "submitted") {
    return "검수 대기";
  }

  if (status === "approved") {
    return "승인";
  }

  if (status === "rejected") {
    return "반려";
  }

  if (status === "rewarded") {
    return "지급 완료";
  }

  return "참여중";
}

export function getSubmissionStatusTone(status: AdvertiserSubmissionDto["status"]) {
  if (status === "submitted") {
    return "pending";
  }

  if (status === "approved" || status === "rewarded") {
    return "active";
  }

  if (status === "rejected") {
    return "failed";
  }

  return "draft";
}

export function getSubmissionFilterLabel(statusFilter: SubmissionStatusFilter) {
  return statusFilter === "all" ? "검수 상태" : getSubmissionStatusLabel(statusFilter);
}

export function filterSubmissions(
  submissions: AdvertiserSubmissionDto[],
  searchQuery: string,
  statusFilter: SubmissionStatusFilter
) {
  const query = normalizeText(searchQuery);

  return submissions.filter((submission) =>
    (statusFilter === "all" || submission.status === statusFilter) &&
    (!query ||
      normalizeText(
        [
          submission.campaign.title,
          submission.mission.title,
          submission.mission.reward,
          submission.student.name,
          submission.student.email,
          submission.student.phone,
          submission.proofText,
          submission.proofUrl,
          getSubmissionStatusLabel(submission.status)
        ].join(" ")
      ).includes(query))
  );
}

export function createFormFromCampaign(campaign: AdvertiserCampaignItem): CampaignFormState {
  return {
    title: campaign.title,
    description: campaign.description,
    status: campaign.status,
    budget: campaign.budget,
    spent: campaign.spent,
    submissions: String(campaign.submissions),
    approvalRate: campaign.approvalRate,
    startDate: campaign.startDate,
    endDate: campaign.endDate,
    missionTitle: campaign.mission.title,
    missionDescription: campaign.mission.description,
    missionConditionText: campaign.mission.conditionText || campaign.mission.description,
    missionVerificationGuide: campaign.mission.verificationGuide || getMissionSubmissionTypeLabel(campaign.mission.submissionType),
    missionSteps: campaign.mission.steps.join("\n"),
    missionReward: campaign.mission.reward,
    missionSubmissionType: campaign.mission.submissionType,
    missionMaxParticipants: String(campaign.mission.maxParticipants)
  };
}

export function toCampaignPayload(form: CampaignFormState): Omit<AdvertiserCampaignItem, "id"> {
  const title = form.title.trim() || "새 광고";
  const missionDescription = form.missionDescription.trim() || `${title} 참여 조건을 확인하고 인증을 제출해 주세요.`;
  const missionSteps = form.missionSteps
    .split(/\r?\n/)
    .map((step) => step.trim())
    .filter(Boolean);

  return {
    title,
    description: form.description.trim() || `${title} 캠페인`,
    status: form.status,
    budget: form.budget.trim() || "0 USDC",
    spent: form.spent.trim() || "0 USDC",
    submissions: Number.parseInt(form.submissions, 10) || 0,
    approvalRate: form.approvalRate.trim() || "-",
    startDate: form.startDate,
    endDate: form.endDate,
    mission: {
      title: form.missionTitle.trim() || title,
      description: missionDescription,
      conditionText: form.missionConditionText.trim() || missionDescription,
      verificationGuide: form.missionVerificationGuide.trim() || getMissionSubmissionTypeLabel(form.missionSubmissionType),
      steps: missionSteps.length ? missionSteps : ["미션 내용 확인", "조건에 맞게 수행", "인증 자료 제출"],
      reward: form.missionReward.trim() || "0 USDC",
      submissionType: form.missionSubmissionType,
      maxParticipants: Number.parseInt(form.missionMaxParticipants, 10) || 100
    }
  };
}

export function filterCampaigns(campaigns: AdvertiserCampaignItem[], searchQuery: string, statusFilter: StatusFilter) {
  const query = normalizeText(searchQuery);

  return campaigns.filter((campaign) => {
    const matchesStatus = statusFilter === "all" || campaign.status === statusFilter;
    const matchesQuery =
      !query ||
      normalizeText(
        [
          campaign.title,
          campaign.description,
          campaign.mission.title,
          campaign.mission.description,
          campaign.mission.conditionText,
          campaign.mission.verificationGuide,
          campaign.mission.steps.join(" "),
          campaign.mission.reward,
          campaign.mission.submissionType,
          campaign.startDate,
          campaign.endDate,
          getCampaignStatusLabel(campaign.status),
          campaign.budget,
          campaign.reserved,
          campaign.remainingBudget,
          campaign.spent,
          `${campaign.submissions}건`,
          campaign.approvalRate
        ].join(" ")
      ).includes(query);

    return matchesStatus && matchesQuery;
  });
}

function normalizeText(value: string) {
  return value.trim().toLowerCase();
}
