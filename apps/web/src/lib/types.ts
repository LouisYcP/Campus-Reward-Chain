export type AuthConfig = {
  googleEnabled: boolean;
  googleClientId: string;
  googleIosClientId: string;
  appleEnabled: boolean;
  kakaoEnabled: boolean;
  lineEnabled: boolean;
  walletEnabled: boolean;
};

export type PublicConfig = {
  appName: string;
  appBaseUrl: string;
  auth: AuthConfig;
  chain: {
    name: string;
    id: number;
    mode: string;
    blockExplorerUrl: string;
    tokenSymbol: string;
    tokenDecimals: number;
    escrowAddress: string;
    tokenAddress: string;
  };
  setup: {
    databaseReady: boolean;
    sessionSecretReady: boolean;
    googleClientReady: boolean;
  };
};

export type PublicUser = {
  id: string;
  role: "student" | "advertiser";
  status: "active" | "banned" | "pending";
  name: string;
  email: string;
  phone: string;
  avatarUrl: string;
  companyName: string;
  banReason: string;
  bannedAt: string | null;
  walletAddress: string;
  updatedAt: string;
  createdAt: string;
};

export type PendingRegistration = {
  ticket: string;
  authMethod: "google" | "wallet";
  profile: {
    email?: string;
    name?: string;
    avatarUrl?: string;
    walletAddress?: string;
  };
};

export type AuthResult =
  | {
      registrationRequired: false;
      user: PublicUser;
    }
  | {
      registrationRequired: true;
      ticket: string;
      profile: {
        email?: string;
        name?: string;
        avatarUrl?: string;
        walletAddress?: string;
      };
    };

export type RegisterPayload = {
  ticket: string;
  role: "student" | "advertiser";
  name: string;
  email?: string;
  phone: string;
  companyName?: string;
};

export type AdvertiserCampaignStatus = "active" | "draft" | "ended" | "paused";
export type AdvertiserMissionSubmissionType = "image" | "text" | "mixed";
export type AdvertiserSubmissionStatus = "joined" | "submitted" | "approved" | "rejected" | "rewarded";

export type AdvertiserCampaignMission = {
  title: string;
  description: string;
  conditionText: string;
  verificationGuide: string;
  steps: string[];
  reward: string;
  submissionType: AdvertiserMissionSubmissionType;
  maxParticipants: number;
};

export type AdvertiserCampaignDto = {
  id: string;
  title: string;
  description: string;
  status: AdvertiserCampaignStatus;
  budget: string;
  reserved: string;
  remainingBudget: string;
  spent: string;
  submissions: number;
  approvalRate: string;
  mission: AdvertiserCampaignMission;
  startDate: string;
  endDate: string;
  createdAt: string;
  updatedAt: string;
};

export type AdvertiserCampaignPayload = {
  title: string;
  description?: string;
  status: AdvertiserCampaignStatus;
  budget: string;
  spent: string;
  submissions: number;
  approvalRate?: string;
  mission: AdvertiserCampaignMission;
  startDate?: string;
  endDate?: string;
};

export type AdvertiserSubmissionDto = {
  id: string;
  status: AdvertiserSubmissionStatus;
  proofText: string;
  proofUrl: string;
  reviewNote: string;
  rejectionReason: string;
  joinedAt: string;
  submittedAt: string | null;
  approvedAt: string | null;
  rejectedAt: string | null;
  updatedAt: string;
  mission: {
    id: string;
    title: string;
    reward: string;
    submissionType: AdvertiserMissionSubmissionType;
  };
  campaign: {
    id: string;
    title: string;
  };
  student: {
    id: string;
    name: string;
    email: string;
    phone: string;
  };
};

export type AdvertiserSubmissionReviewPayload = {
  status: Extract<AdvertiserSubmissionStatus, "approved" | "rejected">;
  reviewNote?: string;
};

export type AdvertiserDepositDto = {
  id: string;
  amount: string;
  rawAmount: number;
  status: "pending" | "confirmed" | "failed";
  walletAddress: string;
  txHash: string;
  network: string;
  explorerUrl: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  confirmedAt: string | null;
};

export type AdvertiserDepositData = {
  summary: {
    deposited: number;
    available: number;
    locked: number;
    depositedDisplay: string;
    availableDisplay: string;
    lockedDisplay: string;
  };
  walletAddress: string;
  escrowAddress: string;
  deposits: AdvertiserDepositDto[];
};

export type DevWithdrawalStatus = "processing" | "sent" | "failed";

export type DevWithdrawalDto = {
  id: string;
  student: {
    id: string;
    name: string;
    email: string;
    phone: string;
  };
  walletAddress: string;
  amount: number;
  status: DevWithdrawalStatus;
  txHash: string;
  explorerUrl: string;
  note: string;
  createdAt: string;
  updatedAt: string;
};

export type DevWithdrawalSettlementPayload = {
  status: Extract<DevWithdrawalStatus, "sent" | "failed">;
  txHash?: string;
  explorerUrl?: string;
  note?: string;
  errorMessage?: string;
};
