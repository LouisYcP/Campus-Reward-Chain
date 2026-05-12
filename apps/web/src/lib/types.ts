export type AuthConfig = {
  googleEnabled: boolean;
  googleClientId: string;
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
    tokenSymbol: string;
  };
  admin: {
    allowlistEnabled: boolean;
  };
  setup: {
    databaseReady: boolean;
    sessionSecretReady: boolean;
    googleClientReady: boolean;
    adminAllowlistReady: boolean;
  };
};

export type PublicUser = {
  id: string;
  role: "student" | "advertiser" | "admin";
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
