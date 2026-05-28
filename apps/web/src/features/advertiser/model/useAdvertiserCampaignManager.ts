import { useEffect, useState } from "react";

import {
  createAdvertiserCampaign,
  listAdvertiserCampaigns,
  listAdvertiserSubmissions,
  reviewAdvertiserSubmission,
  updateAdvertiserCampaign
} from "../../../lib/api";
import type {
  AdvertiserCampaignDto,
  AdvertiserCampaignPayload,
  AdvertiserSubmissionDto,
  AdvertiserSubmissionReviewPayload
} from "../../../lib/types";
import {
  advertiserCampaigns,
  advertiserRecentActivities,
  type AdvertiserCampaignItem
} from "./dashboard";
import { getCampaignStatusLabel, getNextCampaignStatus } from "./campaign-management";

type CampaignMutationPayload = Omit<AdvertiserCampaignItem, "id">;

function toCampaignItem(campaign: AdvertiserCampaignDto): AdvertiserCampaignItem {
  return {
    id: campaign.id,
    title: campaign.title,
    description: campaign.description,
    status: campaign.status,
    budget: campaign.budget,
    reserved: campaign.reserved,
    remainingBudget: campaign.remainingBudget,
    spent: campaign.spent,
    submissions: campaign.submissions,
    approvalRate: campaign.approvalRate,
    startDate: campaign.startDate,
    endDate: campaign.endDate,
    mission: campaign.mission
  };
}

function toCampaignPayload(campaign: CampaignMutationPayload): AdvertiserCampaignPayload {
  return {
    title: campaign.title,
    description: campaign.description,
    status: campaign.status,
    budget: campaign.budget,
    spent: campaign.spent,
    submissions: campaign.submissions,
    approvalRate: campaign.approvalRate,
    startDate: campaign.startDate,
    endDate: campaign.endDate,
    mission: campaign.mission
  };
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function useAdvertiserCampaignManager() {
  const [searchQuery, setSearchQuery] = useState("");
  const [managedCampaigns, setManagedCampaigns] = useState<AdvertiserCampaignItem[]>(advertiserCampaigns);
  const [activities, setActivities] = useState(advertiserRecentActivities);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [busyCampaignId, setBusyCampaignId] = useState<string | null>(null);
  const [busySubmissionId, setBusySubmissionId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"create" | "update" | "status" | null>(null);
  const [reviewSubmissions, setReviewSubmissions] = useState<AdvertiserSubmissionDto[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(true);

  async function loadCampaigns() {
    setIsLoading(true);
    setErrorMessage("");

    try {
      const result = await listAdvertiserCampaigns();

      setManagedCampaigns(result.campaigns.map(toCampaignItem));
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "광고 목록을 불러오지 못했습니다."));
    } finally {
      setIsLoading(false);
    }
  }

  async function loadReviewSubmissions() {
    setSubmissionsLoading(true);
    setErrorMessage("");

    try {
      const result = await listAdvertiserSubmissions();

      setReviewSubmissions(result.submissions);
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "검수 목록을 불러오지 못했습니다."));
    } finally {
      setSubmissionsLoading(false);
    }
  }

  function pushActivity(title: string, detail: string) {
    setActivities((current) => [
      {
        id: `activity_${Date.now()}`,
        title,
        detail,
        time: "방금 전"
      },
      ...current
    ]);
  }

  async function createCampaign(nextCampaign: CampaignMutationPayload) {
    setBusyAction("create");
    setErrorMessage("");

    try {
      const result = await createAdvertiserCampaign(toCampaignPayload(nextCampaign));
      const createdCampaign = toCampaignItem(result.campaign);

      setManagedCampaigns((current) => [createdCampaign, ...current.filter((campaign) => campaign.id !== createdCampaign.id)]);
      pushActivity("새 광고 생성", `${createdCampaign.title} 광고를 생성했습니다.`);
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "광고 생성에 실패했습니다."));
      throw error;
    } finally {
      setBusyAction(null);
    }
  }

  async function updateCampaign(id: string, nextCampaign: CampaignMutationPayload) {
    setBusyAction("update");
    setBusyCampaignId(id);
    setErrorMessage("");

    try {
      const result = await updateAdvertiserCampaign(id, toCampaignPayload(nextCampaign));
      const updatedCampaign = toCampaignItem(result.campaign);

      setManagedCampaigns((current) => current.map((campaign) => (campaign.id === id ? updatedCampaign : campaign)));
      pushActivity("광고 수정", `${updatedCampaign.title} 광고 정보를 수정했습니다.`);
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "광고 수정에 실패했습니다."));
      throw error;
    } finally {
      setBusyAction(null);
      setBusyCampaignId(null);
    }
  }

  async function toggleCampaignStatus(targetCampaign: AdvertiserCampaignItem) {
    const nextStatus = getNextCampaignStatus(targetCampaign.status);
    setBusyAction("status");
    setBusyCampaignId(targetCampaign.id);
    setErrorMessage("");

    try {
      const result = await updateAdvertiserCampaign(targetCampaign.id, { status: nextStatus });
      const updatedCampaign = toCampaignItem(result.campaign);

      setManagedCampaigns((current) =>
        current.map((campaign) => (campaign.id === targetCampaign.id ? updatedCampaign : campaign))
      );
      pushActivity(
        nextStatus === "active" ? "광고 재개" : "광고 중단",
        `${targetCampaign.title} 광고가 ${getCampaignStatusLabel(nextStatus)} 상태로 전환되었습니다.`
      );
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "광고 상태 변경에 실패했습니다."));
    } finally {
      setBusyAction(null);
      setBusyCampaignId(null);
    }
  }

  async function reviewSubmission(id: string, payload: AdvertiserSubmissionReviewPayload) {
    setBusySubmissionId(id);
    setErrorMessage("");

    try {
      const result = await reviewAdvertiserSubmission(id, payload);

      setReviewSubmissions((current) =>
        current.map((submission) => (submission.id === id ? result.submission : submission))
      );
      pushActivity(
        payload.status === "approved" ? "미션 인증 승인" : "미션 인증 반려",
        `${result.submission.student.name}님의 ${result.submission.mission.title} 제출을 ${
          payload.status === "approved" ? "승인" : "반려"
        }했습니다.`
      );
      await loadCampaigns();
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "검수 처리에 실패했습니다."));
      throw error;
    } finally {
      setBusySubmissionId(null);
    }
  }

  useEffect(() => {
    void loadCampaigns();
    void loadReviewSubmissions();
  }, []);

  return {
    activities,
    busyAction,
    busyCampaignId,
    busySubmissionId,
    campaigns: managedCampaigns,
    errorMessage,
    isLoading,
    reviewSubmissions,
    searchQuery,
    setSearchQuery,
    submissionsLoading,
    createCampaign,
    loadCampaigns,
    loadReviewSubmissions,
    reviewSubmission,
    updateCampaign,
    toggleCampaignStatus
  };
}
