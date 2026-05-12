export type AdvertiserNavKey = "overview" | "managing" | "analytics" | "deposit" | "settings";

export type AdvertiserMetric = {
  label: string;
  value: string;
  delta: string;
  tone?: "default" | "accent";
};

export type AdvertiserCampaignItem = {
  id: string;
  title: string;
  status: "active" | "draft" | "ended" | "paused";
  budget: string;
  spent: string;
  submissions: number;
  approvalRate: string;
};

export type AdvertiserActivityItem = {
  id: string;
  title: string;
  detail: string;
  time: string;
};

export type AdvertiserDepositHistoryItem = {
  id: string;
  amount: string;
  status: "confirmed" | "pending" | "failed";
  wallet: string;
  time: string;
};

export const advertiserMenuItems: Array<{
  key: AdvertiserNavKey;
  label: string;
  premium?: boolean;
}> = [
  { key: "overview", label: "Overview" },
  { key: "managing", label: "Managing" },
  { key: "analytics", label: "Analytics", premium: true },
  { key: "deposit", label: "Deposit" },
  { key: "settings", label: "Settings" }
];

export const advertiserOverviewMetrics: AdvertiserMetric[] = [
  { label: "예치금", value: "12,500 USDC", delta: "+2.3%", tone: "accent" },
  { label: "총 지급 금액", value: "4,860 USDC", delta: "+12.8%" },
  { label: "진행중인 광고", value: "6", delta: "+2" },
  { label: "완료된 광고", value: "18", delta: "+4" },
  { label: "대기중인 광고", value: "3", delta: "-1" }
];

export const advertiserStatusBreakdown = [
  { label: "진행중", value: 6, color: "var(--accent)" },
  { label: "완료", value: 18, color: "#8579f9" },
  { label: "대기", value: 3, color: "#b8b1f8" },
  { label: "중단", value: 2, color: "#ddd9ff" }
];

export const advertiserTrendBars = [
  { label: "Mon", participants: 42 },
  { label: "Tue", participants: 67 },
  { label: "Wed", participants: 54 },
  { label: "Thu", participants: 78 },
  { label: "Fri", participants: 61 },
  { label: "Sat", participants: 91 },
  { label: "Sun", participants: 74 }
];

export const advertiserPopularCampaigns = [
  { title: "봄 시즌 로컬 카페 체험 광고", participants: 248, payouts: "920 USDC" },
  { title: "캠퍼스 푸드 프로모션", participants: 191, payouts: "680 USDC" },
  { title: "브랜드 SNS 미션형 광고", participants: 143, payouts: "540 USDC" }
];

export const advertiserRecentActivities: AdvertiserActivityItem[] = [
  { id: "act_1", title: "새 광고 생성", detail: "봄 시즌 로컬 카페 체험 광고를 생성했습니다.", time: "방금 전" },
  { id: "act_2", title: "광고 예산 예치 확인", detail: "3,000 USDC 예치가 confirmed 상태로 반영되었습니다.", time: "12분 전" },
  { id: "act_3", title: "광고 검수 승인", detail: "캠퍼스 푸드 프로모션 제출 12건을 승인했습니다.", time: "37분 전" },
  { id: "act_4", title: "광고 종료", detail: "브랜드 SNS 미션형 광고가 완료 상태로 전환되었습니다.", time: "어제" }
];

export const advertiserCampaigns: AdvertiserCampaignItem[] = [
  {
    id: "camp_1",
    title: "봄 시즌 로컬 카페 체험 광고",
    status: "active",
    budget: "3,000 USDC",
    spent: "1,240 USDC",
    submissions: 84,
    approvalRate: "78%"
  },
  {
    id: "camp_2",
    title: "캠퍼스 푸드 프로모션",
    status: "active",
    budget: "2,200 USDC",
    spent: "980 USDC",
    submissions: 59,
    approvalRate: "81%"
  },
  {
    id: "camp_3",
    title: "브랜드 SNS 미션형 광고",
    status: "ended",
    budget: "1,800 USDC",
    spent: "1,720 USDC",
    submissions: 131,
    approvalRate: "88%"
  },
  {
    id: "camp_4",
    title: "신규 제품 바이럴 광고",
    status: "draft",
    budget: "4,500 USDC",
    spent: "0 USDC",
    submissions: 0,
    approvalRate: "-"
  }
];

export const advertiserDepositHistory: AdvertiserDepositHistoryItem[] = [
  {
    id: "dep_1",
    amount: "3,000 USDC",
    status: "confirmed",
    wallet: "0x4b92...8e22d1",
    time: "오늘 14:20"
  },
  {
    id: "dep_2",
    amount: "1,500 USDC",
    status: "pending",
    wallet: "0x4b92...8e22d1",
    time: "오늘 10:12"
  },
  {
    id: "dep_3",
    amount: "800 USDC",
    status: "failed",
    wallet: "0x4b92...8e22d1",
    time: "어제 18:04"
  }
];

export const advertiserAnalyticsPreviewCards = [
  {
    title: "광고별 참여율",
    description: "캠페인별 참여율과 제출 전환율을 비교해 상위 광고를 파악합니다."
  },
  {
    title: "기간별 집행 효율",
    description: "예치금 대비 실제 지급 금액과 승인 건수를 기간별로 비교합니다."
  },
  {
    title: "광고 성과 랭킹",
    description: "도달, 참여, 승인, 지급 지표를 종합한 캠페인 랭킹을 보여줍니다."
  }
];
