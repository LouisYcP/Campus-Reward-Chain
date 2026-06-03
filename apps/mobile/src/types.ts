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

export type PublicConfig = {
  appName: string;
  appBaseUrl: string;
  auth: {
    googleEnabled: boolean;
    googleClientId: string;
    googleIosClientId: string;
    appleEnabled: boolean;
    kakaoEnabled: boolean;
    lineEnabled: boolean;
    walletEnabled: boolean;
  };
  chain: {
    name: string;
    id: number;
    mode: string;
    tokenSymbol: string;
  };
  setup: {
    databaseReady: boolean;
    sessionSecretReady: boolean;
    googleClientReady: boolean;
  };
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
      profile: PendingRegistration["profile"];
    };

export type RegisterPayload = {
  ticket: string;
  role: "student";
  name: string;
  email?: string;
  phone: string;
  companyName?: string;
};

export type MissionCategory = "방문" | "SNS" | "설문";
export type MissionStatus = "available" | "active" | "submitted" | "approved" | "rejected";
export type MissionSubmissionType = "image" | "text" | "mixed";

export type MobileMission = {
  id: string;
  campaignId: string;
  category: MissionCategory;
  title: string;
  brand: string;
  location: string;
  reward: number;
  deadline: string;
  duration: string;
  capacity: number;
  participants: number;
  proof: string;
  description: string;
  conditionText: string;
  submissionType: MissionSubmissionType;
  status: MissionStatus;
  steps: string[];
  participation: {
    id: string;
    status: string | null;
    proofText: string;
    proofUrl: string;
    reviewNote: string;
    joinedAt: string | null;
    submittedAt: string | null;
    approvedAt: string | null;
    rewardedAt: string | null;
    rejectedAt: string | null;
  } | null;
  updatedAt: string;
  createdAt: string;
};

export type MobileRewards = {
  summary: {
    totalEarned: number;
    approved: number;
    pending: number;
    withdrawn: number;
    withdrawable: number;
  };
  walletAddress: string;
  rewards: Array<{
    id: string;
    title: string;
    brand: string;
    amount: number;
    status: MissionStatus;
    updatedAt: string;
  }>;
  withdrawals: Array<{
    id: string;
    walletAddress: string;
    amount: number;
    status: "processing" | "sent" | "failed";
    txHash: string;
    explorerUrl: string;
    note: string;
    createdAt: string;
    updatedAt: string;
  }>;
  transactions: MobileTransaction[];
};

export type MobileTransaction = {
  id: string;
  type: "deposit" | "reward" | "withdraw";
  direction: "in" | "out";
  assetSymbol: string;
  amount: number;
  status: "pending" | "confirmed" | "failed";
  txHash: string;
  network: string;
  explorerUrl: string;
  blockNumber: number | null;
  relatedEntityType: string;
  relatedEntityId: string;
  note: string;
  errorMessage: string;
  createdAt: string;
  updatedAt: string;
  confirmedAt: string | null;
};
