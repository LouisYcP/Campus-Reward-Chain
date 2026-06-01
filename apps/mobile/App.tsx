import { useEffect, useState } from "react";
import * as Google from "expo-auth-session/providers/google";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import {
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View
} from "react-native";

import {
  devLoginStudent,
  getApiBaseUrl,
  getCurrentStudent,
  getStudentMission,
  getStudentRewards,
  getWebBaseUrl,
  getPublicConfig,
  joinStudentMission,
  linkWalletIdentity,
  listStudentMissions,
  logoutStudent,
  registerStudent,
  resetMobileStudentTestData,
  requestStudentWithdrawal,
  submitStudentMission,
  toPendingRegistration,
  verifyGoogleAccessToken,
  verifyMobileWalletSignature
} from "./src/api";
import { activities, missions } from "./src/sampleData";
import type { MissionCategory, MissionStatus, MobileMission, MobileRewards, PendingRegistration, PublicConfig, PublicUser } from "./src/types";

WebBrowser.maybeCompleteAuthSession();

const loginHeroImage = require("./assets/login-hero.png") as number;

const defaultGoogleIosClientId =
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ||
  "46652883251-mdvlitinjnhb0jbc0kmjt5294h9q8375.apps.googleusercontent.com";

function getGoogleIosRedirectScheme(clientId: string) {
  const clientIdPrefix = clientId.replace(/\.apps\.googleusercontent\.com$/, "");

  return clientIdPrefix ? `com.googleusercontent.apps.${clientIdPrefix}` : "";
}

function getGoogleIosRedirectUri(clientId: string) {
  const scheme = getGoogleIosRedirectScheme(clientId);

  return scheme ? `${scheme}:/oauthredirect` : undefined;
}

const fallbackConfig: PublicConfig = {
  appName: "K-AD",
  appBaseUrl: "",
  auth: {
    googleEnabled: true,
    googleClientId: "",
    googleIosClientId: defaultGoogleIosClientId,
    appleEnabled: false,
    kakaoEnabled: false,
    lineEnabled: false,
    walletEnabled: true
  },
  chain: {
    name: "Sepolia",
    id: 11155111,
    mode: "testnet",
    tokenSymbol: "USDC",
    tokenDecimals: 6,
    escrowAddress: "",
    tokenAddress: ""
  },
  setup: {
    databaseReady: true,
    sessionSecretReady: true,
    googleClientReady: true
  }
};

type RegisterForm = {
  name: string;
  email: string;
  phone: string;
};

type AppTab = "home" | "missions" | "rewards" | "profile";
type MissionFilter = "전체" | MissionCategory;
type MissionRecord = MobileMission;
type WalletCallbackPayload = {
  walletAddress: string;
  nonce: string;
  signature: string;
  mode: string;
};

function createRegisterForm(registration: PendingRegistration): RegisterForm {
  return {
    name: registration.profile.name || "",
    email: registration.profile.email || "",
    phone: ""
  };
}

function getGreetingName(user: PublicUser | null) {
  return user?.name?.trim() || "Farrell Park";
}

function buildMetaMaskBridgeUrl(mode: "auth" | "link") {
  const bridgeUrl = new URL(`${getWebBaseUrl()}/mobile-wallet-bridge`);

  bridgeUrl.searchParams.set("apiBaseUrl", getApiBaseUrl());
  bridgeUrl.searchParams.set("callbackUrl", "kad://wallet-auth");
  bridgeUrl.searchParams.set("mode", mode);

  return bridgeUrl.toString();
}

function buildMetaMaskDeepLink(bridgeUrl: string) {
  return `metamask://dapp/${encodeURIComponent(bridgeUrl)}`;
}

function parseWalletCallback(url: string): WalletCallbackPayload | null {
  let parsedUrl: URL;

  try {
    parsedUrl = new URL(url);
  } catch {
    return null;
  }

  if (parsedUrl.protocol !== "kad:" || parsedUrl.hostname !== "wallet-auth") {
    return null;
  }

  const walletAddress = parsedUrl.searchParams.get("walletAddress") || "";
  const nonce = parsedUrl.searchParams.get("nonce") || "";
  const signature = parsedUrl.searchParams.get("signature") || "";
  const mode = parsedUrl.searchParams.get("mode") || "auth";

  if (!walletAddress || !nonce || !signature) {
    return null;
  }

  return {
    walletAddress,
    nonce,
    signature,
    mode
  };
}

function Flash({ message, onClose }: { message: string | null; onClose: () => void }) {
  if (!message) {
    return null;
  }

  return (
    <View style={styles.flashWrap}>
      <View style={styles.flash}>
        <Text style={styles.flashText}>{message}</Text>
        <Pressable onPress={onClose} style={styles.flashButton}>
          <Text style={styles.flashButtonText}>확인</Text>
        </Pressable>
      </View>
    </View>
  );
}

function BrandHero({ compact = false, register = false }: { compact?: boolean; register?: boolean }) {
  return (
    <View style={register ? styles.brandHeroRegister : compact ? styles.brandHeroCompact : styles.brandHero}>
      <Text style={[styles.brand, register && styles.brandRegister]}>K-AD</Text>
      <Text style={register ? styles.sloganRegister : compact ? styles.sloganCompact : styles.slogan}>
        광고,{"\n"}플랫폼에서{"\n"}해방되다
      </Text>
    </View>
  );
}

function LoadingScreen() {
  return (
    <LinearGradient colors={["#f0ecff", "#f8fbff", "#eef8f5"]} style={styles.fullscreen}>
      <SafeAreaView style={styles.centerScreen}>
        <Text style={styles.brand}>K-AD</Text>
        <Text style={styles.loadingText}>앱을 준비하고 있습니다.</Text>
      </SafeAreaView>
    </LinearGradient>
  );
}

function MissionArtwork({ compact = false }: { compact?: boolean }) {
  return (
    <Image
      source={loginHeroImage}
      resizeMode="contain"
      style={[styles.artworkImage, compact && styles.artworkImageCompact]}
    />
  );
}

function LoginScreen({
  googleDisabled,
  busy,
  onGoogle,
  onMetaMask,
  onDevLogin,
  onResetData
}: {
  googleDisabled: boolean;
  busy: string | null;
  onGoogle: () => void;
  onMetaMask: () => void;
  onDevLogin: () => void;
  onResetData: () => void;
}) {
  const { height } = useWindowDimensions();
  const compact = height < 860;

  return (
    <LinearGradient colors={["#f0ecff", "#f8fbff", "#eef8f5"]} style={styles.fullscreen}>
      <SafeAreaView style={styles.screen}>
        <ScrollView
          contentContainerStyle={[
            styles.authScroll,
            { minHeight: compact ? height - 126 : height - 112 },
            compact && styles.authScrollCompact
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.loginHeroSlot, compact && styles.loginHeroSlotCompact]}>
            <BrandHero compact={compact} />
            <MissionArtwork compact={compact} />
          </View>

          <View style={styles.authCard}>
            <Text style={styles.authTitle}>로그인</Text>
            <Text style={styles.authCopy}>Google 또는 MetaMask로 안전하게 시작하세요.</Text>

            <Pressable
              disabled={googleDisabled || busy === "google"}
              onPress={onGoogle}
              style={({ pressed }) => [
                styles.providerButton,
                styles.providerButtonLight,
                (pressed || busy === "google") && styles.pressed,
                googleDisabled && styles.disabled
              ]}
            >
              <Text style={styles.googleMark}>G</Text>
              <Text style={styles.providerButtonText}>{busy === "google" ? "연결 중..." : "Google로 계속하기"}</Text>
            </Pressable>

            <Pressable
              disabled={busy === "wallet"}
              onPress={onMetaMask}
              style={({ pressed }) => [
                styles.providerButton,
                styles.providerButtonPrimary,
                (pressed || busy === "wallet") && styles.pressed
              ]}
            >
              <Text style={styles.fox}>🦊</Text>
              <Text style={styles.providerButtonPrimaryText}>
                {busy === "wallet" ? "연결 중..." : "MetaMask로 계속하기"}
              </Text>
            </Pressable>

            <Pressable
              disabled={googleDisabled || busy === "reset"}
              onPress={onResetData}
              style={({ pressed }) => [
                styles.dataResetButton,
                (pressed || busy === "reset") && styles.pressed,
                googleDisabled && styles.disabled
              ]}
            >
              <Text style={styles.dataResetButtonText}>{busy === "reset" ? "초기화 중..." : "데이터 초기화"}</Text>
            </Pressable>

            {__DEV__ ? (
              <Pressable onPress={onDevLogin} style={styles.devButton}>
                <Text style={styles.devButtonText}>개발용 학생 로그인</Text>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

function RegisterScreen({
  form,
  busy,
  registration,
  onChange,
  onSubmit,
  onBack,
  onResetData
}: {
  form: RegisterForm;
  busy: string | null;
  registration: PendingRegistration;
  onChange: (field: keyof RegisterForm, value: string) => void;
  onSubmit: () => void;
  onBack: () => void;
  onResetData: () => void;
}) {
  const { height } = useWindowDimensions();

  return (
    <LinearGradient colors={["#f0ecff", "#f8fbff", "#eef8f5"]} style={styles.fullscreen}>
      <SafeAreaView style={styles.screen}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.keyboard}>
          <ScrollView
            contentContainerStyle={[styles.registerScroll, { minHeight: height }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.registerHeroSlot}>
              <BrandHero compact register />
            </View>

            <View style={styles.registerCard}>
              <Text style={styles.authTitle}>회원가입</Text>

              {registration.authMethod === "google" ? (
                <View style={styles.connectedIdentity}>
                  <Text style={styles.googleMark}>G</Text>
                  <View>
                    <Text style={styles.connectedLabel}>GOOGLE로 연결됨</Text>
                    <Text style={styles.connectedValue}>{registration.profile.email || form.email}</Text>
                  </View>
                </View>
              ) : (
                <View style={styles.connectedIdentity}>
                  <Text style={styles.fox}>🦊</Text>
                  <View>
                    <Text style={styles.connectedLabel}>METAMASK로 연결됨</Text>
                    <Text style={styles.connectedValue}>{registration.profile.walletAddress}</Text>
                  </View>
                </View>
              )}

              <Text style={styles.inputLabel}>이름</Text>
              <TextInput
                value={form.name}
                onChangeText={(value) => onChange("name", value)}
                placeholder="이름"
                placeholderTextColor="#c2bfd4"
                style={styles.input}
              />

              <Text style={styles.inputLabel}>이메일</Text>
              <TextInput
                value={form.email}
                onChangeText={(value) => onChange("email", value)}
                editable={!registration.profile.email}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="email@example.com"
                placeholderTextColor="#c2bfd4"
                style={[styles.input, registration.profile.email && styles.inputDisabled]}
              />

              <Text style={styles.inputLabel}>전화번호</Text>
              <TextInput
                value={form.phone}
                onChangeText={(value) => onChange("phone", value)}
                keyboardType="phone-pad"
                placeholder="010"
                placeholderTextColor="#c2bfd4"
                style={styles.input}
              />

              <Pressable
                disabled={busy === "register"}
                onPress={onSubmit}
                style={({ pressed }) => [styles.submitButton, (pressed || busy === "register") && styles.pressed]}
              >
                <Text style={styles.submitButtonText}>{busy === "register" ? "처리 중..." : "가입 완료하기"}</Text>
              </Pressable>

              <Pressable
                disabled={busy === "reset"}
                onPress={onResetData}
                style={({ pressed }) => [styles.dataResetButton, (pressed || busy === "reset") && styles.pressed]}
              >
                <Text style={styles.dataResetButtonText}>{busy === "reset" ? "초기화 중..." : "데이터 초기화"}</Text>
              </Pressable>

              <Pressable onPress={onBack} style={styles.backButton}>
                <Text style={styles.backButtonText}>로그인으로 돌아가기</Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const missionFilters: MissionFilter[] = ["전체", "방문", "SNS", "설문"];
const appTabs: Array<{ key: AppTab; label: string; icon: string }> = [
  { key: "home", label: "홈", icon: "⌂" },
  { key: "missions", label: "미션", icon: "◎" },
  { key: "rewards", label: "보상", icon: "◈" },
  { key: "profile", label: "MY", icon: "◌" }
];

const statusMeta: Record<MissionStatus, { label: string; tone: "open" | "active" | "pending" | "done" | "rejected" }> = {
  available: { label: "참여 가능", tone: "open" },
  active: { label: "진행중", tone: "active" },
  submitted: { label: "검수중", tone: "pending" },
  approved: { label: "지급 완료", tone: "done" },
  rejected: { label: "반려", tone: "rejected" }
};

function formatReward(amount: number, tokenSymbol: string) {
  return `${amount} ${tokenSymbol}`;
}

function formatAmountInput(amount: number) {
  if (!Number.isFinite(amount)) {
    return "";
  }

  return Number.isInteger(amount) ? String(amount) : amount.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
}

function sanitizeAmountInput(value: string) {
  const normalized = value.replace(/,/g, "").replace(/[^\d.]/g, "");
  const [wholePart, ...fractionParts] = normalized.split(".");

  return fractionParts.length ? `${wholePart}.${fractionParts.join("")}` : wholePart;
}

function completionRatio(mission: MissionRecord) {
  if (!mission.capacity) {
    return 0;
  }

  return Math.min(100, Math.round((mission.participants / mission.capacity) * 100));
}

function formatDeadline(value: string) {
  return value ? value.replace(/-/g, ".") : "미정";
}

function getCapacityLabel(mission: MissionRecord) {
  return `${mission.participants}/${mission.capacity}명`;
}

function getMissionActionLabel(mission: MissionRecord, busy: string | null) {
  if (busy === `detail:${mission.id}`) {
    return "미션 확인중";
  }

  if (busy === `join:${mission.id}`) {
    return "참여 처리중";
  }

  if (busy === `submit:${mission.id}`) {
    return "제출 중";
  }

  if (mission.status === "available") {
    return "미션 참여하기";
  }

  if (mission.status === "active") {
    return "인증 제출하기";
  }

  if (mission.status === "submitted") {
    return "검수 대기중";
  }

  if (mission.status === "rejected") {
    return "다시 제출하기";
  }

  return "보상 지급 완료";
}

function shortenAddress(address: string) {
  return address ? `${address.slice(0, 6)}...${address.slice(-4)}` : "지갑 미연결";
}

function getTransactionTitle(transaction: MobileRewards["transactions"][number]) {
  if (transaction.type === "reward") {
    return "보상 적립";
  }

  if (transaction.type === "withdraw") {
    return "출금 요청";
  }

  return "예치";
}

function getTransactionStatusLabel(status: MobileRewards["transactions"][number]["status"]) {
  if (status === "confirmed") {
    return "확정";
  }

  if (status === "failed") {
    return "실패";
  }

  return "처리중";
}

function getWithdrawalStatusLabel(status: MobileRewards["withdrawals"][number]["status"]) {
  if (status === "sent") {
    return "전송 완료";
  }

  if (status === "failed") {
    return "실패";
  }

  return "처리중";
}

function formatDateTime(value: string) {
  if (!value) {
    return "시간 미정";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "시간 미정";
  }

  return `${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function StatusChip({ status }: { status: MissionStatus }) {
  const meta = statusMeta[status];
  const chipStyle =
    meta.tone === "open"
      ? styles.statusChip_open
      : meta.tone === "active"
        ? styles.statusChip_active
        : meta.tone === "pending"
          ? styles.statusChip_pending
          : meta.tone === "rejected"
            ? styles.statusChip_rejected
            : styles.statusChip_done;
  const chipTextStyle =
    meta.tone === "open"
      ? styles.statusChipText_open
      : meta.tone === "active"
        ? styles.statusChipText_active
        : meta.tone === "pending"
          ? styles.statusChipText_pending
          : meta.tone === "rejected"
            ? styles.statusChipText_rejected
            : styles.statusChipText_done;

  return (
    <View style={[styles.statusChip, chipStyle]}>
      <Text style={[styles.statusChipText, chipTextStyle]}>{meta.label}</Text>
    </View>
  );
}

function getFallbackApprovedReward(missionRecords: MissionRecord[]) {
  return missionRecords
    .filter((mission) => mission.status === "approved")
    .reduce((sum, mission) => sum + mission.reward, 0);
}

function getFallbackPendingReward(missionRecords: MissionRecord[]) {
  return missionRecords
    .filter((mission) => mission.status === "submitted")
    .reduce((sum, mission) => sum + mission.reward, 0);
}

function getFallbackTotalReward(missionRecords: MissionRecord[]) {
  return missionRecords
    .filter((mission) => mission.status !== "available")
    .reduce((sum, mission) => sum + mission.reward, 0);
}

function MetricStrip({
  missions: missionRecords,
  rewardData,
  tokenSymbol
}: {
  missions: MissionRecord[];
  rewardData: MobileRewards | null;
  tokenSymbol: string;
}) {
  const approvedReward = rewardData?.summary.approved ?? getFallbackApprovedReward(missionRecords);
  const pendingReward = rewardData?.summary.pending ?? getFallbackPendingReward(missionRecords);
  const completedReward = rewardData?.summary.totalEarned ?? getFallbackTotalReward(missionRecords);
  const activeCount = missionRecords.filter((mission) => mission.status === "active" || mission.status === "submitted").length;
  const availableCount = missionRecords.filter((mission) => mission.status === "available").length;
  const metrics = [
    { label: "참여 가능", value: `${availableCount}` },
    { label: "진행", value: `${activeCount}` },
    { label: "검수중", value: formatReward(pendingReward, tokenSymbol) },
    { label: "완료", value: formatReward(completedReward || approvedReward, tokenSymbol) }
  ];

  return (
    <View style={styles.metricStrip}>
      {metrics.map((metric) => (
        <View key={metric.label} style={styles.metricCard}>
          <Text style={styles.metricValue} numberOfLines={1}>{metric.value}</Text>
          <Text style={styles.metricLabel} numberOfLines={1}>{metric.label}</Text>
        </View>
      ))}
    </View>
  );
}

function MissionCard({
  mission,
  tokenSymbol,
  onOpen
}: {
  mission: MissionRecord;
  tokenSymbol: string;
  onOpen: (missionId: string) => void;
}) {
  const ratio = completionRatio(mission);

  return (
    <Pressable onPress={() => onOpen(mission.id)} style={({ pressed }) => [styles.missionCard, pressed && styles.pressed]}>
      <View style={styles.missionCardTop}>
        <StatusChip status={mission.status} />
        <Text style={styles.missionReward}>{formatReward(mission.reward, tokenSymbol)}</Text>
      </View>
      <Text style={styles.missionBrand}>{mission.brand}</Text>
      <Text style={styles.missionTitle}>{mission.title}</Text>
      <Text style={styles.missionDescription} numberOfLines={2}>{mission.description}</Text>
      <View style={styles.missionMetaRow}>
        <Text style={styles.missionMeta}>마감 {formatDeadline(mission.deadline)}</Text>
        <Text style={styles.missionMeta}>{getCapacityLabel(mission)}</Text>
      </View>
      <View style={styles.missionPillRow}>
        <Text style={styles.missionPill}>{mission.category}</Text>
        <Text style={styles.missionPill}>{mission.proof}</Text>
        <Text style={styles.missionPill}>{mission.duration}</Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressBar, { width: `${ratio}%` }]} />
      </View>
    </Pressable>
  );
}

function HomeScreen({
  user,
  missions: missionRecords,
  rewardData,
  tokenSymbol,
  walletConnected,
  busy,
  onWalletLink,
  onOpenMission,
  onOpenTab
}: {
  user: PublicUser;
  missions: MissionRecord[];
  rewardData: MobileRewards | null;
  tokenSymbol: string;
  walletConnected: boolean;
  busy: string | null;
  onWalletLink: () => void;
  onOpenMission: (missionId: string) => void;
  onOpenTab: (tab: AppTab) => void;
}) {
  const approvedReward = rewardData?.summary.approved ?? getFallbackApprovedReward(missionRecords);
  const pendingReward = rewardData?.summary.pending ?? getFallbackPendingReward(missionRecords);
  const totalReward = rewardData?.summary.totalEarned ?? getFallbackTotalReward(missionRecords);
  const activeCount = missionRecords.filter((mission) => mission.status === "active" || mission.status === "submitted").length;
  const recommendedMission = missionRecords.find((mission) => mission.status === "available") || missionRecords[0];

  return (
    <>
      <View style={styles.heroCard}>
        <View style={styles.heroCopyWrap}>
          <Text style={styles.heroLabel}>오늘의 보상</Text>
          <Text style={styles.heroReward}>{formatReward(totalReward || approvedReward, tokenSymbol)}</Text>
          <Text style={styles.heroSub}>검수중 {formatReward(pendingReward, tokenSymbol)}</Text>
        </View>
        <View style={styles.heroMeter}>
          <Text style={styles.heroMeterValue}>{activeCount}</Text>
          <Text style={styles.heroMeterLabel}>진행중</Text>
        </View>
      </View>

      <View style={styles.quickGrid}>
        <Pressable style={styles.quickButton} onPress={() => onOpenTab("missions")}>
          <Text style={styles.quickIcon}>◎</Text>
          <Text style={styles.quickLabel}>미션 찾기</Text>
        </Pressable>
        <Pressable style={styles.quickButton} onPress={() => onOpenTab("rewards")}>
          <Text style={styles.quickIcon}>◈</Text>
          <Text style={styles.quickLabel}>보상 내역</Text>
        </Pressable>
        <Pressable style={styles.quickButton} disabled={walletConnected || busy === "wallet"} onPress={onWalletLink}>
          <Text style={styles.quickIcon}>◇</Text>
          <Text style={styles.quickLabel}>{walletConnected ? "연결됨" : "지갑 연결"}</Text>
        </Pressable>
      </View>

      <View style={styles.sectionPanel}>
        <View style={styles.panelHeading}>
          <View>
            <Text style={styles.panelEyebrow}>추천</Text>
            <Text style={styles.panelTitle}>지금 할 수 있는 미션</Text>
          </View>
          <Pressable onPress={() => onOpenTab("missions")} style={styles.smallPillButton}>
            <Text style={styles.smallPillButtonText}>전체</Text>
          </Pressable>
        </View>
        {recommendedMission ? (
          <MissionCard mission={recommendedMission} tokenSymbol={tokenSymbol} onOpen={onOpenMission} />
        ) : (
          <Text style={styles.emptyText}>지금 참여 가능한 미션이 없습니다.</Text>
        )}
      </View>

      <View style={styles.sectionPanel}>
        <View style={styles.panelHeading}>
          <View>
            <Text style={styles.panelEyebrow}>진행</Text>
            <Text style={styles.panelTitle}>내 미션 상태</Text>
          </View>
        </View>
        {missionRecords
          .filter((mission) => mission.status !== "available")
          .slice(0, 3)
          .map((mission) => (
            <Pressable key={mission.id} onPress={() => onOpenMission(mission.id)} style={styles.statusRow}>
              <View style={styles.statusRowBody}>
                <Text style={styles.statusRowTitle} numberOfLines={1}>{mission.title}</Text>
                <Text style={styles.statusRowSub} numberOfLines={1}>{mission.brand}</Text>
              </View>
              <StatusChip status={mission.status} />
            </Pressable>
          ))}
      </View>

      <View style={styles.sectionPanel}>
        <View style={styles.panelHeading}>
          <View>
            <Text style={styles.panelEyebrow}>최근</Text>
            <Text style={styles.panelTitle}>활동 알림</Text>
          </View>
        </View>
        {activities.map((activity) => (
          <View key={activity.id} style={styles.activityRow}>
            <View style={styles.activityDot} />
            <View style={styles.activityBody}>
              <Text style={styles.activityTitle}>{activity.title}</Text>
              <Text style={styles.activityDescription}>{activity.description}</Text>
            </View>
            <Text style={styles.activityTime}>{activity.time}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

function MissionListScreen({
  missions: missionRecords,
  tokenSymbol,
  activeCategory,
  query,
  onCategoryChange,
  onQueryChange,
  onOpenMission
}: {
  missions: MissionRecord[];
  tokenSymbol: string;
  activeCategory: MissionFilter;
  query: string;
  onCategoryChange: (category: MissionFilter) => void;
  onQueryChange: (query: string) => void;
  onOpenMission: (missionId: string) => void;
}) {
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = missionRecords.filter((mission) => {
    const matchesCategory = activeCategory === "전체" || mission.category === activeCategory;
    const matchesQuery =
      !normalizedQuery ||
      `${mission.title} ${mission.brand} ${mission.location} ${mission.description} ${mission.proof}`.toLowerCase().includes(normalizedQuery);

    return matchesCategory && matchesQuery;
  });

  return (
    <>
      <View style={styles.searchPanel}>
        <View style={styles.searchField}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            value={query}
            onChangeText={onQueryChange}
            placeholder="미션, 장소, 브랜드 검색"
            placeholderTextColor="#9aa0b4"
            style={styles.searchInput}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {missionFilters.map((category) => (
            <Pressable
              key={category}
              onPress={() => onCategoryChange(category)}
              style={[styles.filterChip, activeCategory === category && styles.filterChipActive]}
            >
              <Text style={[styles.filterChipText, activeCategory === category && styles.filterChipTextActive]}>
                {category}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <View style={styles.sectionPanel}>
        <View style={styles.panelHeading}>
          <View>
            <Text style={styles.panelEyebrow}>총 {filtered.length}개</Text>
            <Text style={styles.panelTitle}>미션 목록</Text>
          </View>
        </View>
        {filtered.map((mission) => (
          <MissionCard key={mission.id} mission={mission} tokenSymbol={tokenSymbol} onOpen={onOpenMission} />
        ))}
      </View>
    </>
  );
}

function MissionDetailScreen({
  mission,
  tokenSymbol,
  proofText,
  proofUrl,
  busy,
  onBack,
  onJoin,
  onProofTextChange,
  onProofUrlChange,
  onSubmitProof
}: {
  mission: MissionRecord;
  tokenSymbol: string;
  proofText: string;
  proofUrl: string;
  busy: string | null;
  onBack: () => void;
  onJoin: (missionId: string) => void;
  onProofTextChange: (value: string) => void;
  onProofUrlChange: (value: string) => void;
  onSubmitProof: (missionId: string) => void;
}) {
  const ratio = completionRatio(mission);
  const participation = mission.participation;
  const isJoining = busy === `join:${mission.id}`;
  const isSubmitting = busy === `submit:${mission.id}`;
  const isRefreshing = busy === `detail:${mission.id}`;
  const canShowProofBox = mission.status === "active" || mission.status === "rejected";
  const hasProofContent = proofText.trim().length >= 4 || proofUrl.trim().length >= 8;
  const canSubmit = canShowProofBox && hasProofContent && !isSubmitting && !isRefreshing;
  const canJoin = mission.status === "available" && !isJoining && !isRefreshing;

  return (
    <>
      <View style={styles.detailBar}>
        <Pressable onPress={onBack} style={styles.detailBackButton}>
          <Text style={styles.detailBackText}>‹</Text>
        </Pressable>
        <Text style={styles.detailBarTitle}>미션 상세</Text>
        <View style={styles.detailBackButton} />
      </View>

      <View style={styles.detailCard}>
        <View style={styles.detailCardTop}>
          <StatusChip status={mission.status} />
          <Text style={styles.detailReward}>{formatReward(mission.reward, tokenSymbol)}</Text>
        </View>
        <Text style={styles.detailTitle}>{mission.title}</Text>
        <Text style={styles.detailDescription}>{mission.description}</Text>
        <View style={styles.detailPillRow}>
          <Text style={styles.detailPill}>{mission.category}</Text>
          <Text style={styles.detailPill}>{mission.duration}</Text>
          <Text style={styles.detailPill}>{getCapacityLabel(mission)}</Text>
        </View>
        {isRefreshing ? <Text style={styles.detailSyncText}>최신 미션 조건을 확인하고 있습니다.</Text> : null}
        <View style={styles.progressTrack}>
          <View style={[styles.progressBar, { width: `${ratio}%` }]} />
        </View>
      </View>

      <View style={styles.infoGrid}>
        {[
          ["브랜드", mission.brand],
          ["위치", mission.location],
          ["마감", formatDeadline(mission.deadline)],
          ["인증", mission.proof]
        ].map(([label, value]) => (
          <View key={label} style={styles.infoCell}>
            <Text style={styles.infoLabel}>{label}</Text>
            <Text style={styles.infoValue} numberOfLines={1}>{value}</Text>
          </View>
        ))}
      </View>

      <View style={styles.sectionPanel}>
        <View style={styles.panelHeading}>
          <View>
            <Text style={styles.panelEyebrow}>조건</Text>
            <Text style={styles.panelTitle}>수행 조건</Text>
          </View>
        </View>
        <Text style={styles.conditionText}>{mission.description}</Text>
        <View style={styles.conditionGrid}>
          <View style={styles.conditionCell}>
            <Text style={styles.conditionLabel}>필수 인증</Text>
            <Text style={styles.conditionValue}>{mission.proof}</Text>
          </View>
          <View style={styles.conditionCell}>
            <Text style={styles.conditionLabel}>참여 정원</Text>
            <Text style={styles.conditionValue}>{getCapacityLabel(mission)}</Text>
          </View>
        </View>
      </View>

      {participation ? (
        <View style={styles.sectionPanel}>
          <View style={styles.panelHeading}>
            <View>
              <Text style={styles.panelEyebrow}>내 제출</Text>
              <Text style={styles.panelTitle}>참여 기록</Text>
            </View>
            <StatusChip status={mission.status} />
          </View>
          <View style={styles.submissionSummaryGrid}>
            <View style={styles.submissionSummaryCell}>
              <Text style={styles.conditionLabel}>참여</Text>
              <Text style={styles.conditionValue}>{participation.joinedAt ? formatDeadline(participation.joinedAt.slice(0, 10)) : "-"}</Text>
            </View>
            <View style={styles.submissionSummaryCell}>
              <Text style={styles.conditionLabel}>제출</Text>
              <Text style={styles.conditionValue}>{participation.submittedAt ? formatDeadline(participation.submittedAt.slice(0, 10)) : "-"}</Text>
            </View>
          </View>
          {participation.proofText ? <Text style={styles.submittedProofText}>{participation.proofText}</Text> : null}
          {participation.proofUrl ? (
            <Pressable onPress={() => void Linking.openURL(participation.proofUrl)} style={styles.proofLinkButton}>
              <Text style={styles.proofLinkButtonText} numberOfLines={1}>{participation.proofUrl}</Text>
            </Pressable>
          ) : null}
          {participation.reviewNote ? <Text style={styles.reviewNote}>검수 메모: {participation.reviewNote}</Text> : null}
        </View>
      ) : null}

      <View style={styles.sectionPanel}>
        <View style={styles.panelHeading}>
          <View>
            <Text style={styles.panelEyebrow}>순서</Text>
            <Text style={styles.panelTitle}>진행 방법</Text>
          </View>
        </View>
        {mission.steps.map((step, index) => (
          <View key={step} style={styles.stepRow}>
            <View style={styles.stepIndex}>
              <Text style={styles.stepIndexText}>{index + 1}</Text>
            </View>
            <Text style={styles.stepText}>{step}</Text>
          </View>
        ))}
      </View>

      {canShowProofBox ? (
        <View style={styles.sectionPanel}>
          <View style={styles.panelHeading}>
            <View>
              <Text style={styles.panelEyebrow}>인증</Text>
              <Text style={styles.panelTitle}>제출 내용</Text>
            </View>
          </View>
          <TextInput
            value={proofText}
            onChangeText={onProofTextChange}
            placeholder={`${mission.proof} 내용을 입력하세요.`}
            placeholderTextColor="#9aa0b4"
            multiline
            style={styles.proofInput}
          />
          <TextInput
            value={proofUrl}
            onChangeText={onProofUrlChange}
            placeholder="인증 링크가 있으면 붙여넣기"
            placeholderTextColor="#9aa0b4"
            autoCapitalize="none"
            keyboardType="url"
            style={styles.proofUrlInput}
          />
          <Pressable
            disabled={!canSubmit}
            onPress={() => onSubmitProof(mission.id)}
            style={[styles.primaryAction, !canSubmit && styles.disabled]}
          >
            <Text style={styles.primaryActionText}>{getMissionActionLabel(mission, busy)}</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          disabled={!canJoin}
          onPress={() => onJoin(mission.id)}
          style={[styles.primaryAction, !canJoin && styles.disabled]}
        >
          <Text style={styles.primaryActionText}>{getMissionActionLabel(mission, busy)}</Text>
        </Pressable>
      )}
    </>
  );
}

function RewardScreen({
  missions: missionRecords,
  rewardData,
  tokenSymbol,
  walletAddress,
  busy,
  withdrawRequested,
  onWalletLink,
  onWithdraw
}: {
  missions: MissionRecord[];
  rewardData: MobileRewards | null;
  tokenSymbol: string;
  walletAddress: string;
  busy: string | null;
  withdrawRequested: boolean;
  onWalletLink: () => void;
  onWithdraw: (amount?: number) => void;
}) {
  const [withdrawAmountText, setWithdrawAmountText] = useState("");
  const fallbackApprovedReward = getFallbackApprovedReward(missionRecords);
  const fallbackPendingReward = getFallbackPendingReward(missionRecords);
  const fallbackTotalReward = getFallbackTotalReward(missionRecords);
  const approvedReward = rewardData?.summary.approved ?? fallbackApprovedReward;
  const pendingReward = rewardData?.summary.pending ?? fallbackPendingReward;
  const totalReward = rewardData?.summary.totalEarned ?? fallbackTotalReward;
  const withdrawableReward = rewardData?.summary.withdrawable ?? approvedReward;
  const rewardRows =
    rewardData?.rewards.map((reward) => ({
      id: reward.id,
      title: reward.title,
      status: reward.status,
      amount: reward.amount
    })) ??
    missionRecords
      .filter((mission) => mission.status !== "available")
      .map((mission) => ({
        id: mission.id,
        title: mission.title,
        status: mission.status,
        amount: mission.reward
      }));
  const withdrawals = rewardData?.withdrawals ?? [];
  const transactions = rewardData?.transactions ?? [];
  const connectedWalletAddress = rewardData?.walletAddress || walletAddress;
  const walletConnected = Boolean(connectedWalletAddress);
  const isWithdrawing = busy === "withdraw";
  const hasProcessingWithdrawal = withdrawals.some((withdrawal) => withdrawal.status === "processing");
  const hasManualWithdrawAmount = withdrawAmountText.trim().length > 0;
  const manualWithdrawAmount = Number(withdrawAmountText);
  const requestedWithdrawAmount = hasManualWithdrawAmount ? manualWithdrawAmount : withdrawableReward;
  const withdrawAmountInvalid =
    hasManualWithdrawAmount && (!Number.isFinite(manualWithdrawAmount) || manualWithdrawAmount <= 0 || manualWithdrawAmount > withdrawableReward);
  const withdrawDisabled =
    !walletConnected || withdrawRequested || hasProcessingWithdrawal || isWithdrawing || withdrawableReward <= 0 || withdrawAmountInvalid;

  useEffect(() => {
    if (withdrawRequested) {
      setWithdrawAmountText("");
    }
  }, [withdrawRequested]);

  return (
    <>
      <View style={[styles.heroCard, styles.rewardHeroCard]}>
        <View>
          <Text style={styles.heroLabel}>출금 가능</Text>
          <Text style={styles.heroReward}>{formatReward(withdrawableReward, tokenSymbol)}</Text>
          <Text style={styles.heroSub}>검수중 {formatReward(pendingReward, tokenSymbol)}</Text>
        </View>
        <Text style={styles.rewardHeroIcon}>◈</Text>
      </View>

      <View style={styles.rewardSummaryGrid}>
        {[
          ["누적", formatReward(totalReward, tokenSymbol)],
          ["승인", formatReward(approvedReward, tokenSymbol)],
          ["대기", formatReward(pendingReward, tokenSymbol)]
        ].map(([label, value]) => (
          <View key={label} style={styles.rewardSummaryCard}>
            <Text style={styles.rewardSummaryValue} numberOfLines={1}>{value}</Text>
            <Text style={styles.rewardSummaryLabel}>{label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.sectionPanel}>
        <View style={styles.panelHeading}>
          <View>
            <Text style={styles.panelEyebrow}>Wallet</Text>
            <Text style={styles.panelTitle}>연결 지갑</Text>
          </View>
        </View>
        <View style={styles.walletRow}>
          <Text style={styles.walletAddress} numberOfLines={1}>{shortenAddress(connectedWalletAddress)}</Text>
          <Pressable disabled={walletConnected || busy === "wallet"} onPress={onWalletLink} style={styles.smallPillButton}>
            <Text style={styles.smallPillButtonText}>{walletConnected ? "연결됨" : "연결"}</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.sectionPanel}>
        <View style={styles.panelHeading}>
          <View>
            <Text style={styles.panelEyebrow}>Withdraw</Text>
            <Text style={styles.panelTitle}>출금 요청</Text>
          </View>
        </View>
        <View style={styles.withdrawControlCard}>
          <View style={styles.withdrawControlHeader}>
            <Text style={styles.rewardRowSub}>요청 금액</Text>
            <Text style={styles.rewardRowAmount}>{formatReward(withdrawableReward, tokenSymbol)} 가능</Text>
          </View>
          <View style={styles.withdrawAmountInputRow}>
            <TextInput
              value={withdrawAmountText}
              onChangeText={(value) => setWithdrawAmountText(sanitizeAmountInput(value))}
              placeholder={formatAmountInput(withdrawableReward)}
              placeholderTextColor="#a6a0bc"
              keyboardType="decimal-pad"
              editable={!isWithdrawing && !hasProcessingWithdrawal && withdrawableReward > 0}
              style={[styles.withdrawAmountInput, withdrawAmountInvalid && styles.withdrawAmountInputError]}
            />
            <Pressable
              disabled={withdrawableReward <= 0 || isWithdrawing || hasProcessingWithdrawal}
              onPress={() => setWithdrawAmountText(formatAmountInput(withdrawableReward))}
              style={[styles.maxWithdrawButton, (withdrawableReward <= 0 || isWithdrawing || hasProcessingWithdrawal) && styles.disabledSoft]}
            >
              <Text style={styles.maxWithdrawButtonText}>전액</Text>
            </Pressable>
          </View>
          <Text style={[styles.withdrawHint, withdrawAmountInvalid && styles.withdrawError]}>
            {withdrawAmountInvalid
              ? "출금 가능 금액 이하로 입력해 주세요."
              : hasProcessingWithdrawal
                ? "처리중인 출금 요청이 완료된 뒤 다시 요청할 수 있습니다."
                : "입력하지 않으면 출금 가능 금액 전체를 요청합니다."}
          </Text>
        </View>
      </View>

      <View style={styles.sectionPanel}>
        <View style={styles.panelHeading}>
          <View>
            <Text style={styles.panelEyebrow}>History</Text>
            <Text style={styles.panelTitle}>보상 내역</Text>
          </View>
        </View>
        {rewardRows.length ? (
          rewardRows.map((reward) => (
            <View key={reward.id} style={styles.rewardRow}>
              <View style={styles.rewardRowBody}>
                <Text style={styles.rewardRowTitle} numberOfLines={1}>{reward.title}</Text>
                <Text style={styles.rewardRowSub}>{statusMeta[reward.status].label}</Text>
              </View>
              <Text style={styles.rewardRowAmount}>{formatReward(reward.amount, tokenSymbol)}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.emptyText}>아직 보상 내역이 없습니다.</Text>
        )}
      </View>

      {transactions.length ? (
        <View style={styles.sectionPanel}>
          <View style={styles.panelHeading}>
            <View>
              <Text style={styles.panelEyebrow}>Ledger</Text>
              <Text style={styles.panelTitle}>거래 내역</Text>
            </View>
          </View>
          {transactions.map((transaction) => (
            <View key={transaction.id} style={styles.rewardRow}>
              <View style={styles.rewardRowBody}>
                <Text style={styles.rewardRowTitle}>{getTransactionTitle(transaction)}</Text>
                <Text style={styles.rewardRowSub} numberOfLines={1}>
                  {transaction.note || getTransactionStatusLabel(transaction.status)}
                </Text>
              </View>
              <Text style={styles.rewardRowAmount}>
                {transaction.direction === "out" ? "-" : "+"}
                {formatReward(transaction.amount, transaction.assetSymbol || tokenSymbol)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {withdrawals.length ? (
        <View style={styles.sectionPanel}>
          <View style={styles.panelHeading}>
            <View>
              <Text style={styles.panelEyebrow}>Withdraw</Text>
              <Text style={styles.panelTitle}>출금 요청</Text>
            </View>
          </View>
          {withdrawals.map((withdrawal) => (
            <View key={withdrawal.id} style={styles.withdrawalHistoryCard}>
              <View style={styles.withdrawalHistoryTop}>
                <View style={styles.rewardRowBody}>
                  <Text style={styles.rewardRowTitle}>{getWithdrawalStatusLabel(withdrawal.status)}</Text>
                  <Text style={styles.rewardRowSub} numberOfLines={1}>
                    {formatDateTime(withdrawal.updatedAt)} · {shortenAddress(withdrawal.walletAddress)}
                  </Text>
                </View>
                <Text style={styles.rewardRowAmount}>{formatReward(withdrawal.amount, tokenSymbol)}</Text>
              </View>
              {withdrawal.note ? <Text style={styles.withdrawalNote}>{withdrawal.note}</Text> : null}
              <Pressable
                disabled={!withdrawal.explorerUrl}
                onPress={() => withdrawal.explorerUrl ? void Linking.openURL(withdrawal.explorerUrl) : undefined}
                style={[styles.withdrawTxButton, !withdrawal.explorerUrl && styles.disabledSoft]}
              >
                <Text style={styles.withdrawTxButtonText} numberOfLines={1}>
                  {withdrawal.txHash ? `${shortenAddress(withdrawal.txHash)}${withdrawal.explorerUrl ? " · Explorer" : ""}` : "트랜잭션 해시 대기"}
                </Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      <Pressable
        disabled={withdrawDisabled}
        onPress={() => onWithdraw(hasManualWithdrawAmount ? requestedWithdrawAmount : undefined)}
        style={[styles.primaryAction, withdrawDisabled && styles.disabled]}
      >
        <Text style={styles.primaryActionText}>
          {isWithdrawing
            ? "출금 요청 중"
            : withdrawRequested
              ? "출금 요청 완료"
              : hasProcessingWithdrawal
                ? "처리중인 출금 있음"
              : !walletConnected
                ? "지갑 연결 후 출금"
                : withdrawAmountInvalid
                  ? "금액 확인 필요"
                : withdrawableReward <= 0
                  ? "출금 가능 보상 없음"
                  : "출금 요청하기"}
        </Text>
      </Pressable>
    </>
  );
}

function ProfileScreen({
  user,
  config,
  busy,
  onWalletLink,
  onLogout
}: {
  user: PublicUser;
  config: PublicConfig;
  busy: string | null;
  onWalletLink: () => void;
  onLogout: () => void;
}) {
  const walletConnected = Boolean(user.walletAddress);
  const statusLabel = user.status === "active" ? "활성" : user.status === "pending" ? "대기" : "제한";

  return (
    <>
      <View style={styles.profileCard}>
        <View style={styles.profileAvatar}>
          <Text style={styles.profileAvatarText}>{getGreetingName(user).slice(0, 1)}</Text>
        </View>
        <View style={styles.profileCardBody}>
          <Text style={styles.panelEyebrow}>Profile</Text>
          <Text style={styles.profileName} numberOfLines={1}>{getGreetingName(user)}</Text>
          <Text style={styles.profileEmail} numberOfLines={1}>{user.email}</Text>
        </View>
      </View>

      <View style={styles.sectionPanel}>
        {[
          ["네트워크", config.chain.name],
          ["토큰", config.chain.tokenSymbol],
          ["계정 상태", statusLabel],
          ["가입일", new Date(user.createdAt).toLocaleDateString("ko-KR")]
        ].map(([label, value]) => (
          <View key={label} style={styles.settingRow}>
            <Text style={styles.settingLabel}>{label}</Text>
            <Text style={styles.settingValue} numberOfLines={1}>{value}</Text>
          </View>
        ))}
        <View style={styles.settingRow}>
          <Text style={styles.settingLabel}>지갑</Text>
          <Pressable disabled={walletConnected || busy === "wallet"} onPress={onWalletLink} style={styles.settingButton}>
            <Text style={styles.settingButtonText}>{walletConnected ? shortenAddress(user.walletAddress) : "연결하기"}</Text>
          </Pressable>
        </View>
      </View>

      <Pressable disabled={busy === "logout"} onPress={onLogout} style={styles.logoutAction}>
        <Text style={styles.logoutActionText}>{busy === "logout" ? "로그아웃 중" : "로그아웃"}</Text>
      </Pressable>
    </>
  );
}

function StudentHome({
  user,
  config,
  activeTab,
  busy,
  onChangeTab,
  onWalletLink,
  onLogout,
  onFlash
}: {
  user: PublicUser;
  config: PublicConfig;
  activeTab: AppTab;
  busy: string | null;
  onChangeTab: (tab: AppTab) => void;
  onWalletLink: () => void;
  onLogout: () => void;
  onFlash: (message: string) => void;
}) {
  const [activeCategory, setActiveCategory] = useState<MissionFilter>("전체");
  const [query, setQuery] = useState("");
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);
  const [missionRecords, setMissionRecords] = useState<MissionRecord[]>(missions);
  const [rewardData, setRewardData] = useState<MobileRewards | null>(null);
  const [proofText, setProofText] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [localBusy, setLocalBusy] = useState<string | null>(null);
  const [withdrawRequested, setWithdrawRequested] = useState(false);
  const tokenSymbol = config.chain.tokenSymbol;
  const walletConnected = Boolean(user.walletAddress);
  const selectedMission = missionRecords.find((mission) => mission.id === selectedMissionId) || null;
  const title = activeTab === "missions" ? "미션" : activeTab === "rewards" ? "보상" : activeTab === "profile" ? "MY" : "홈";

  async function refreshMissions() {
    setLocalBusy("missions");

    try {
      const result = await listStudentMissions();
      setMissionRecords(result.missions.length ? result.missions : missions);
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "미션 데이터를 불러오지 못했습니다.");
      setMissionRecords(missions);
    } finally {
      setLocalBusy(null);
    }
  }

  async function refreshRewards(showBusy = false) {
    if (showBusy) {
      setLocalBusy("rewards");
    }

    try {
      const result = await getStudentRewards();
      setRewardData(result);
    } catch (error) {
      if (showBusy) {
        onFlash(error instanceof Error ? error.message : "보상 데이터를 불러오지 못했습니다.");
      }
    } finally {
      if (showBusy) {
        setLocalBusy(null);
      }
    }
  }

  useEffect(() => {
    void refreshMissions();
    void refreshRewards();
  }, [user.id]);

  useEffect(() => {
    if (activeTab === "rewards") {
      void refreshRewards(true);
    }
  }, [activeTab, user.id]);

  function openTab(tab: AppTab) {
    onChangeTab(tab);
    setSelectedMissionId(null);
    setProofText("");
    setProofUrl("");
  }

  async function openMission(missionId: string) {
    onChangeTab("missions");
    setSelectedMissionId(missionId);
    const currentMission = missionRecords.find((mission) => mission.id === missionId);

    setProofText(currentMission?.participation?.proofText || "");
    setProofUrl(currentMission?.participation?.proofUrl || "");
    setLocalBusy(`detail:${missionId}`);

    try {
      const result = await getStudentMission(missionId);
      replaceMission(result.mission);
      setProofText(result.mission.participation?.proofText || "");
      setProofUrl(result.mission.participation?.proofUrl || "");
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "미션 상세를 불러오지 못했습니다.");
    } finally {
      setLocalBusy(null);
    }
  }

  function replaceMission(nextMission: MissionRecord) {
    setMissionRecords((current) => {
      const exists = current.some((mission) => mission.id === nextMission.id);

      if (!exists) {
        return [nextMission, ...current];
      }

      return current.map((mission) => (mission.id === nextMission.id ? nextMission : mission));
    });
  }

  async function handleJoinMission(missionId: string) {
    setLocalBusy(`join:${missionId}`);

    try {
      const result = await joinStudentMission(missionId);
      replaceMission(result.mission);
      onFlash("미션 참여가 시작되었습니다.");
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "미션 참여에 실패했습니다.");
    } finally {
      setLocalBusy(null);
    }
  }

  async function handleSubmitProof(missionId: string) {
    setLocalBusy(`submit:${missionId}`);

    try {
      const result = await submitStudentMission({
        missionId,
        proofText: proofText.trim(),
        proofUrl: proofUrl.trim()
      });
      replaceMission(result.mission);
      setProofText("");
      setProofUrl("");
      void refreshRewards();
      onFlash("인증 제출이 완료되었습니다.");
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "인증 제출에 실패했습니다.");
    } finally {
      setLocalBusy(null);
    }
  }

  async function handleWithdraw(amount?: number) {
    setLocalBusy("withdraw");

    try {
      await requestStudentWithdrawal(amount);
      setWithdrawRequested(true);
      void refreshRewards();
      onFlash("출금 요청이 접수되었습니다.");
    } catch (error) {
      onFlash(error instanceof Error ? error.message : "출금 요청에 실패했습니다.");
    } finally {
      setLocalBusy(null);
    }
  }

  let content = (
    <HomeScreen
      user={user}
      missions={missionRecords}
      rewardData={rewardData}
      tokenSymbol={tokenSymbol}
      walletConnected={walletConnected}
      busy={busy || localBusy}
      onWalletLink={onWalletLink}
      onOpenMission={openMission}
      onOpenTab={openTab}
    />
  );

  if (activeTab === "missions") {
    content = selectedMission ? (
      <MissionDetailScreen
        mission={selectedMission}
        tokenSymbol={tokenSymbol}
        proofText={proofText}
        proofUrl={proofUrl}
        busy={localBusy}
        onBack={() => setSelectedMissionId(null)}
        onJoin={handleJoinMission}
        onProofTextChange={setProofText}
        onProofUrlChange={setProofUrl}
        onSubmitProof={handleSubmitProof}
      />
    ) : (
      <MissionListScreen
        missions={missionRecords}
        tokenSymbol={tokenSymbol}
        activeCategory={activeCategory}
        query={query}
        onCategoryChange={setActiveCategory}
        onQueryChange={setQuery}
        onOpenMission={openMission}
      />
    );
  }

  if (activeTab === "rewards") {
    content = (
      <RewardScreen
        missions={missionRecords}
        rewardData={rewardData}
        tokenSymbol={tokenSymbol}
        walletAddress={user.walletAddress}
        busy={busy || localBusy}
        withdrawRequested={withdrawRequested}
        onWalletLink={onWalletLink}
        onWithdraw={handleWithdraw}
      />
    );
  }

  if (activeTab === "profile") {
    content = <ProfileScreen user={user} config={config} busy={busy || localBusy} onWalletLink={onWalletLink} onLogout={onLogout} />;
  }

  return (
    <LinearGradient colors={["#f1edff", "#f9fbff", "#eef8f5"]} style={styles.fullscreen}>
      <SafeAreaView style={styles.appScreen}>
        <View style={styles.appHeader}>
          <View style={styles.appAvatar}>
            <Text style={styles.appAvatarText}>K</Text>
          </View>
          <View style={styles.appHeaderCopy}>
            <Text style={styles.headerBrand}>K-AD</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
          </View>
          <Pressable disabled={walletConnected || busy === "wallet"} onPress={onWalletLink} style={styles.walletButton}>
            <Text style={styles.walletButtonText}>{walletConnected ? "연결됨" : "지갑"}</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.appContent} showsVerticalScrollIndicator={false}>
          {localBusy === "missions" ? <Text style={styles.syncText}>미션 데이터를 동기화하고 있습니다.</Text> : null}
          {localBusy === "rewards" ? <Text style={styles.syncText}>보상 데이터를 동기화하고 있습니다.</Text> : null}
          <MetricStrip missions={missionRecords} rewardData={rewardData} tokenSymbol={tokenSymbol} />
          {content}
        </ScrollView>

        <View style={styles.tabBar}>
          {appTabs.map((tab) => (
            <Pressable
              key={tab.key}
              onPress={() => openTab(tab.key)}
              style={[styles.tabItem, activeTab === tab.key && styles.tabItemActive]}
            >
              <Text style={[styles.tabIcon, activeTab === tab.key && styles.tabTextActive]}>{tab.icon}</Text>
              <Text style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}>{tab.label}</Text>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </LinearGradient>
  );
}

export default function App() {
  const [config, setConfig] = useState<PublicConfig>(fallbackConfig);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [pendingRegistration, setPendingRegistration] = useState<PendingRegistration | null>(null);
  const [registerForm, setRegisterForm] = useState<RegisterForm>({ name: "", email: "", phone: "" });
  const [activeTab, setActiveTab] = useState<AppTab>("home");

  const iosClientId = config.auth.googleIosClientId || defaultGoogleIosClientId;
  const webClientId = config.auth.googleClientId || process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  const googleRedirectUri = Platform.OS === "ios" ? getGoogleIosRedirectUri(iosClientId) : undefined;
  const [googleRequest, googleResponse, promptGoogleAuth] = Google.useAuthRequest({
    iosClientId,
    webClientId,
    redirectUri: googleRedirectUri,
    selectAccount: true,
    scopes: ["openid", "profile", "email"]
  });

  async function hydrate() {
    setLoading(true);

    try {
      const [nextConfig, user] = await Promise.all([getPublicConfig(), getCurrentStudent()]);
      setConfig(nextConfig);
      setCurrentUser(user);
    } catch {
      setConfig(fallbackConfig);
      setCurrentUser(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void hydrate();
  }, []);

  useEffect(() => {
    if (googleResponse?.type !== "success") {
      return;
    }

    const accessToken = googleResponse.authentication?.accessToken;

    if (!accessToken) {
      setFlash("Google access token을 받지 못했습니다.");
      return;
    }

    setBusy("google");
    verifyGoogleAccessToken(accessToken)
      .then((result) => {
        if (result.registrationRequired === true) {
          const nextRegistration = toPendingRegistration(result);
          setPendingRegistration(nextRegistration);
          setRegisterForm(createRegisterForm(nextRegistration));
          return;
        }

        setCurrentUser(result.user);
        setPendingRegistration(null);
      })
      .catch((error) => {
        setFlash(error instanceof Error ? error.message : "Google 로그인에 실패했습니다.");
      })
      .finally(() => {
        setBusy(null);
      });
  }, [googleResponse]);

  async function handleWalletCallback(payload: WalletCallbackPayload) {
    setBusy("wallet");
    setFlash(null);

    try {
      if (currentUser) {
        const result = await linkWalletIdentity({
          walletAddress: payload.walletAddress,
          nonce: payload.nonce,
          signature: payload.signature
        });

        setCurrentUser(result.user);
        setFlash("MetaMask 지갑이 연결되었습니다.");
        return;
      }

      const result = await verifyMobileWalletSignature({
        walletAddress: payload.walletAddress,
        nonce: payload.nonce,
        signature: payload.signature
      });

      if (result.registrationRequired === true) {
        const nextRegistration = toPendingRegistration(result);
        setPendingRegistration(nextRegistration);
        setRegisterForm(createRegisterForm(nextRegistration));
        setFlash("MetaMask 연결이 확인되었습니다. 가입 정보를 입력해 주세요.");
        return;
      }

      setCurrentUser(result.user);
      setPendingRegistration(null);
      setFlash("MetaMask로 로그인했습니다.");
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "MetaMask 로그인 처리에 실패했습니다.");
    } finally {
      setBusy(null);
    }
  }

  useEffect(() => {
    async function handleUrl(url: string | null) {
      if (!url) {
        return;
      }

      const payload = parseWalletCallback(url);

      if (payload) {
        await handleWalletCallback(payload);
      }
    }

    const subscription = Linking.addEventListener("url", (event) => {
      void handleUrl(event.url);
    });

    void Linking.getInitialURL().then(handleUrl);

    return () => {
      subscription.remove();
    };
  }, [currentUser]);

  async function handleGoogleAuth() {
    if (!googleRequest) {
      setFlash("iOS Google Client ID 설정을 확인해 주세요.");
      return;
    }

    setFlash(null);
    setBusy("google");

    try {
      await promptGoogleAuth();
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "Google 로그인 창을 열지 못했습니다.");
    } finally {
      setBusy(null);
    }
  }

  async function handleMetaMaskAuth() {
    setBusy("wallet");
    setFlash(null);

    try {
      const bridgeUrl = buildMetaMaskBridgeUrl(currentUser ? "link" : "auth");
      const deepLink = buildMetaMaskDeepLink(bridgeUrl);
      const canOpenMetaMask = await Linking.canOpenURL("metamask://");

      if (!canOpenMetaMask) {
        throw new Error("iPhone에 MetaMask가 설치되어 있는지 확인해 주세요.");
      }

      await Linking.openURL(deepLink);
      setFlash("MetaMask에서 서명하면 앱으로 자동 복귀합니다.");
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "MetaMask 앱을 열지 못했습니다. iPhone에 MetaMask가 설치되어 있는지 확인해 주세요.");
    } finally {
      setBusy(null);
    }
  }

  async function handleDevLogin() {
    setBusy("dev-login");
    setFlash(null);

    try {
      const result = await devLoginStudent();
      setCurrentUser(result.user);
      setPendingRegistration(null);
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "개발용 로그인에 실패했습니다.");
    } finally {
      setBusy(null);
    }
  }

  async function handleRegisterSubmit() {
    if (!pendingRegistration) {
      return;
    }

    if (!registerForm.name.trim() || !registerForm.phone.trim()) {
      setFlash("이름과 전화번호를 입력해 주세요.");
      return;
    }

    setBusy("register");
    setFlash(null);

    try {
      const result = await registerStudent({
        ticket: pendingRegistration.ticket,
        role: "student",
        name: registerForm.name.trim(),
        email: registerForm.email.trim() || undefined,
        phone: registerForm.phone.trim(),
        companyName: ""
      });

      setCurrentUser(result.user);
      setPendingRegistration(null);
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "회원가입 처리에 실패했습니다.");
    } finally {
      setBusy(null);
    }
  }

  async function handleResetData() {
    setBusy("reset");
    setFlash(null);

    try {
      const result = await resetMobileStudentTestData();
      setCurrentUser(null);
      setPendingRegistration(null);
      setRegisterForm({ name: "", email: "", phone: "" });
      setActiveTab("home");
      setFlash(
        result.removed > 0
          ? `시연 데이터 ${result.removed}개를 초기화했습니다.`
          : "시연 데이터를 새로 준비했습니다."
      );
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "데이터 초기화에 실패했습니다.");
    } finally {
      setBusy(null);
    }
  }

  async function handleLogout() {
    setBusy("logout");

    try {
      await logoutStudent();
      setCurrentUser(null);
      setPendingRegistration(null);
      setActiveTab("home");
    } catch (error) {
      setFlash(error instanceof Error ? error.message : "로그아웃에 실패했습니다.");
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <>
      <StatusBar style="dark" />
      {currentUser ? (
        <StudentHome
          user={currentUser}
          config={config}
          activeTab={activeTab}
          busy={busy}
          onChangeTab={setActiveTab}
          onWalletLink={handleMetaMaskAuth}
          onLogout={handleLogout}
          onFlash={setFlash}
        />
      ) : pendingRegistration ? (
        <RegisterScreen
          form={registerForm}
          busy={busy}
          registration={pendingRegistration}
          onChange={(field, value) => setRegisterForm((current) => ({ ...current, [field]: value }))}
          onSubmit={handleRegisterSubmit}
          onBack={() => setPendingRegistration(null)}
          onResetData={handleResetData}
        />
      ) : (
        <LoginScreen
          googleDisabled={!googleRequest}
          busy={busy}
          onGoogle={handleGoogleAuth}
          onMetaMask={handleMetaMaskAuth}
          onDevLogin={handleDevLogin}
          onResetData={handleResetData}
        />
      )}
      <Flash message={flash} onClose={() => setFlash(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  fullscreen: {
    flex: 1
  },
  screen: {
    flex: 1
  },
  appScreen: {
    flex: 1
  },
  keyboard: {
    flex: 1
  },
  centerScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center"
  },
  loadingText: {
    marginTop: 10,
    color: "#77718f",
    fontSize: 16,
    fontWeight: "700"
  },
  authScroll: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 22,
    justifyContent: "flex-start"
  },
  authScrollCompact: {
    paddingTop: 18,
    paddingBottom: 16
  },
  registerScroll: {
    paddingHorizontal: 20,
    paddingTop: 34,
    paddingBottom: 28,
    justifyContent: "flex-end"
  },
  loginHeroSlot: {
    height: 390,
    justifyContent: "space-between"
  },
  loginHeroSlotCompact: {
    height: 344
  },
  registerHeroSlot: {
    flex: 1,
    minHeight: 286,
    justifyContent: "flex-start"
  },
  brandHero: {
    paddingTop: 2,
    paddingBottom: 0
  },
  brandHeroCompact: {
    paddingTop: 0,
    paddingBottom: 0
  },
  brandHeroRegister: {
    paddingTop: 4,
    paddingBottom: 0
  },
  brand: {
    color: "#5e55d9",
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 0.5
  },
  brandRegister: {
    fontSize: 25
  },
  slogan: {
    marginTop: 2,
    color: "#171329",
    fontSize: 33,
    lineHeight: 40,
    fontWeight: "900"
  },
  sloganCompact: {
    marginTop: 2,
    color: "#171329",
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "900"
  },
  sloganRegister: {
    marginTop: 14,
    color: "#171329",
    fontSize: 52,
    lineHeight: 60,
    fontWeight: "900"
  },
  artworkImage: {
    width: 214,
    height: 143,
    marginTop: 0,
    marginBottom: 0,
    alignSelf: "center"
  },
  artworkImageCompact: {
    width: 178,
    height: 119,
    marginTop: 0,
    marginBottom: 0
  },
  authCard: {
    marginHorizontal: -4,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 24,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    backgroundColor: "#ffffff"
  },
  registerCard: {
    padding: 24,
    borderRadius: 30,
    backgroundColor: "#ffffff"
  },
  authTitle: {
    color: "#171329",
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "900"
  },
  authCopy: {
    marginTop: 14,
    marginBottom: 28,
    color: "#817c9b",
    fontSize: 18,
    lineHeight: 28,
    fontWeight: "600"
  },
  providerButton: {
    minHeight: 62,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 14,
    marginTop: 14
  },
  providerButtonLight: {
    borderWidth: 1.5,
    borderColor: "#e5e1f7",
    backgroundColor: "#ffffff"
  },
  providerButtonPrimary: {
    backgroundColor: "#5b4ee6"
  },
  providerButtonText: {
    color: "#171329",
    fontSize: 19,
    fontWeight: "900"
  },
  providerButtonPrimaryText: {
    color: "#ffffff",
    fontSize: 19,
    fontWeight: "900"
  },
  dataResetButton: {
    minHeight: 26,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 4
  },
  dataResetButtonText: {
    color: "#5e55d9",
    fontSize: 14,
    fontWeight: "900"
  },
  googleMark: {
    color: "#4285f4",
    fontSize: 28,
    fontWeight: "900"
  },
  fox: {
    fontSize: 26
  },
  devButton: {
    marginTop: 20,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: "#eeeaf8"
  },
  devButtonText: {
    color: "#706a8c",
    fontSize: 16,
    fontWeight: "800"
  },
  connectedIdentity: {
    marginTop: 22,
    marginBottom: 24,
    padding: 18,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: "#e5e1f7",
    flexDirection: "row",
    alignItems: "center",
    gap: 14
  },
  connectedLabel: {
    color: "#5e55d9",
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 2
  },
  connectedValue: {
    marginTop: 4,
    color: "#171329",
    fontSize: 18,
    fontWeight: "900"
  },
  inputLabel: {
    marginTop: 16,
    marginBottom: 8,
    color: "#817c9b",
    fontSize: 18,
    fontWeight: "900"
  },
  input: {
    minHeight: 58,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: "#e4dffa",
    backgroundColor: "#f8f6ff",
    color: "#171329",
    fontSize: 18,
    fontWeight: "700"
  },
  inputDisabled: {
    color: "#b8b4c8",
    backgroundColor: "#fbfaff"
  },
  submitButton: {
    marginTop: 26,
    minHeight: 62,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#5b4ee6"
  },
  submitButtonText: {
    color: "#ffffff",
    fontSize: 19,
    fontWeight: "900"
  },
  backButton: {
    marginTop: 18
  },
  backButtonText: {
    color: "#5b4ee6",
    fontSize: 18,
    fontWeight: "900"
  },
  appHeader: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  appAvatar: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#171329"
  },
  appAvatarText: {
    color: "#ffffff",
    fontSize: 18,
    fontWeight: "900"
  },
  appHeaderCopy: {
    flex: 1,
    minWidth: 0
  },
  headerBrand: {
    color: "#5e55d9",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.4
  },
  headerTitle: {
    marginTop: 3,
    color: "#171329",
    fontSize: 25,
    lineHeight: 30,
    fontWeight: "900"
  },
  walletButton: {
    minWidth: 76,
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff"
  },
  walletButtonText: {
    color: "#5b4ee6",
    fontSize: 13,
    fontWeight: "900"
  },
  appContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 104,
    gap: 12
  },
  syncText: {
    color: "#747992",
    fontSize: 12,
    fontWeight: "900",
    textAlign: "center"
  },
  emptyText: {
    paddingVertical: 12,
    color: "#747992",
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "800"
  },
  metricStrip: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 2
  },
  metricCard: {
    flex: 1,
    minHeight: 68,
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff",
    shadowColor: "#473b88",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.06,
    shadowRadius: 20
  },
  metricValue: {
    color: "#171329",
    fontSize: 15,
    lineHeight: 18,
    fontWeight: "900"
  },
  metricLabel: {
    marginTop: 5,
    color: "#747992",
    fontSize: 10,
    fontWeight: "900"
  },
  heroCard: {
    minHeight: 132,
    padding: 20,
    borderRadius: 24,
    backgroundColor: "#17203d",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  heroCopyWrap: {
    flex: 1,
    minWidth: 0
  },
  heroLabel: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 12,
    letterSpacing: 1.2,
    fontWeight: "800"
  },
  heroReward: {
    marginTop: 10,
    color: "#ffffff",
    fontSize: 31,
    lineHeight: 36,
    fontWeight: "900"
  },
  heroSub: {
    marginTop: 8,
    color: "rgba(255,255,255,0.74)",
    fontSize: 14,
    fontWeight: "900"
  },
  heroMeter: {
    width: 76,
    height: 76,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.92)"
  },
  heroMeterValue: {
    color: "#17203d",
    fontSize: 28,
    lineHeight: 31,
    fontWeight: "900"
  },
  heroMeterLabel: {
    marginTop: 2,
    color: "#697287",
    fontSize: 11,
    fontWeight: "900"
  },
  quickGrid: {
    flexDirection: "row",
    gap: 9
  },
  quickButton: {
    flex: 1,
    minHeight: 76,
    paddingHorizontal: 6,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff"
  },
  quickIcon: {
    color: "#5b4ee6",
    fontSize: 21,
    fontWeight: "900"
  },
  quickLabel: {
    marginTop: 8,
    color: "#171329",
    fontSize: 13,
    fontWeight: "900"
  },
  sectionPanel: {
    padding: 16,
    borderRadius: 22,
    backgroundColor: "#ffffff",
    shadowColor: "#473b88",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.06,
    shadowRadius: 24
  },
  panelHeading: {
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  panelEyebrow: {
    color: "#747992",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.2,
    textTransform: "uppercase"
  },
  panelTitle: {
    marginTop: 3,
    color: "#171329",
    fontSize: 18,
    lineHeight: 23,
    fontWeight: "900"
  },
  smallPillButton: {
    minHeight: 34,
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#eef4ff"
  },
  smallPillButtonText: {
    color: "#2f63d8",
    fontSize: 13,
    fontWeight: "900"
  },
  missionCard: {
    marginBottom: 10,
    padding: 15,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#e4e8f2",
    backgroundColor: "#ffffff"
  },
  missionCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  missionTitle: {
    marginTop: 4,
    color: "#171329",
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "900"
  },
  missionBrand: {
    marginTop: 12,
    color: "#747992",
    fontSize: 13,
    fontWeight: "900"
  },
  missionLocation: {
    marginTop: 5,
    color: "#697287",
    fontSize: 14,
    fontWeight: "700"
  },
  missionDescription: {
    marginTop: 6,
    color: "#5e6679",
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "700"
  },
  missionReward: {
    color: "#2f63d8",
    fontSize: 16,
    fontWeight: "900"
  },
  missionMetaRow: {
    marginTop: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12
  },
  missionMeta: {
    color: "#697287",
    fontSize: 12,
    fontWeight: "900"
  },
  missionPillRow: {
    marginTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7
  },
  missionPill: {
    maxWidth: "100%",
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    overflow: "hidden",
    color: "#535b72",
    backgroundColor: "#f1f4fb",
    fontSize: 11,
    fontWeight: "900"
  },
  progressTrack: {
    marginTop: 12,
    height: 7,
    borderRadius: 999,
    backgroundColor: "#edf0f5",
    overflow: "hidden"
  },
  progressBar: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: "#2f63d8"
  },
  statusChip: {
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center"
  },
  statusChip_open: {
    backgroundColor: "#eef4ff"
  },
  statusChip_active: {
    backgroundColor: "#eaf8f2"
  },
  statusChip_pending: {
    backgroundColor: "#fff5db"
  },
  statusChip_done: {
    backgroundColor: "#eef1f5"
  },
  statusChip_rejected: {
    backgroundColor: "#fff0ef"
  },
  statusChipText: {
    fontSize: 12,
    fontWeight: "900"
  },
  statusChipText_open: {
    color: "#2f63d8"
  },
  statusChipText_active: {
    color: "#0f8f68"
  },
  statusChipText_pending: {
    color: "#b97800"
  },
  statusChipText_done: {
    color: "#49566e"
  },
  statusChipText_rejected: {
    color: "#c2413b"
  },
  statusRow: {
    minHeight: 58,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#e4e8f2",
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  statusRowBody: {
    flex: 1,
    minWidth: 0
  },
  statusRowTitle: {
    color: "#171329",
    fontSize: 14,
    fontWeight: "900"
  },
  statusRowSub: {
    marginTop: 5,
    color: "#747992",
    fontSize: 12,
    fontWeight: "800"
  },
  activityRow: {
    minHeight: 58,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#e4e8f2",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10
  },
  activityDot: {
    width: 9,
    height: 9,
    marginTop: 7,
    borderRadius: 999,
    backgroundColor: "#5b4ee6"
  },
  activityBody: {
    flex: 1
  },
  activityTitle: {
    color: "#171329",
    fontSize: 14,
    fontWeight: "900"
  },
  activityDescription: {
    marginTop: 3,
    color: "#706a8c",
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "700"
  },
  activityTime: {
    color: "#817c9b",
    fontSize: 12,
    fontWeight: "800"
  },
  searchPanel: {
    padding: 14,
    borderRadius: 22,
    backgroundColor: "#ffffff"
  },
  searchField: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e4e8f2",
    backgroundColor: "#f5f7fb",
    flexDirection: "row",
    alignItems: "center",
    gap: 9
  },
  searchIcon: {
    color: "#747992",
    fontSize: 18,
    fontWeight: "900"
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: "#171329",
    fontSize: 15,
    fontWeight: "900"
  },
  filterRow: {
    gap: 8,
    paddingTop: 12
  },
  filterChip: {
    minHeight: 36,
    paddingHorizontal: 15,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#e4e8f2",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff"
  },
  filterChipActive: {
    borderColor: "#171329",
    backgroundColor: "#171329"
  },
  filterChipText: {
    color: "#5e6679",
    fontSize: 13,
    fontWeight: "900"
  },
  filterChipTextActive: {
    color: "#ffffff"
  },
  detailBar: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  detailBackButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff"
  },
  detailBackText: {
    color: "#171329",
    fontSize: 34,
    lineHeight: 36,
    fontWeight: "800"
  },
  detailBarTitle: {
    color: "#171329",
    fontSize: 17,
    fontWeight: "900"
  },
  detailCard: {
    padding: 20,
    borderRadius: 22,
    backgroundColor: "#ffffff"
  },
  detailCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  detailReward: {
    color: "#2f63d8",
    fontSize: 20,
    fontWeight: "900"
  },
  detailTitle: {
    marginTop: 14,
    color: "#171329",
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "900"
  },
  detailDescription: {
    marginTop: 10,
    color: "#697287",
    fontSize: 15,
    lineHeight: 23,
    fontWeight: "700"
  },
  detailSyncText: {
    marginTop: 12,
    color: "#5b4ee6",
    fontSize: 13,
    fontWeight: "900"
  },
  detailPillRow: {
    marginTop: 14,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  detailPill: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    overflow: "hidden",
    color: "#535b72",
    backgroundColor: "#f1f4fb",
    fontSize: 12,
    fontWeight: "900"
  },
  infoGrid: {
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e4e8f2",
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: "#e4e8f2"
  },
  infoCell: {
    width: "50%",
    padding: 14,
    backgroundColor: "#ffffff"
  },
  infoLabel: {
    color: "#747992",
    fontSize: 11,
    fontWeight: "900"
  },
  infoValue: {
    marginTop: 7,
    color: "#171329",
    fontSize: 14,
    fontWeight: "900"
  },
  conditionText: {
    color: "#5e6679",
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "800"
  },
  conditionGrid: {
    marginTop: 12,
    flexDirection: "row",
    gap: 8
  },
  conditionCell: {
    flex: 1,
    minHeight: 70,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "#f5f7fb"
  },
  conditionLabel: {
    color: "#747992",
    fontSize: 11,
    fontWeight: "900"
  },
  conditionValue: {
    marginTop: 7,
    color: "#171329",
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "900"
  },
  submissionSummaryGrid: {
    flexDirection: "row",
    gap: 8
  },
  submissionSummaryCell: {
    flex: 1,
    minHeight: 66,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "#f5f7fb"
  },
  submittedProofText: {
    marginTop: 12,
    padding: 12,
    borderRadius: 16,
    color: "#171329",
    backgroundColor: "#f8f9fd",
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "800"
  },
  proofLinkButton: {
    marginTop: 10,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 14,
    justifyContent: "center",
    backgroundColor: "#eef4ff"
  },
  proofLinkButtonText: {
    color: "#2f63d8",
    fontSize: 13,
    fontWeight: "900"
  },
  stepRow: {
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#e4e8f2",
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  stepIndex: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2f63d8"
  },
  stepIndexText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900"
  },
  stepText: {
    flex: 1,
    color: "#171329",
    fontSize: 15,
    fontWeight: "900"
  },
  proofInput: {
    minHeight: 108,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e4e8f2",
    color: "#171329",
    backgroundColor: "#f5f7fb",
    fontSize: 15,
    lineHeight: 22,
    fontWeight: "800",
    textAlignVertical: "top"
  },
  proofUrlInput: {
    minHeight: 50,
    marginTop: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e4e8f2",
    color: "#171329",
    backgroundColor: "#f5f7fb",
    fontSize: 14,
    fontWeight: "800"
  },
  reviewNote: {
    marginTop: 10,
    color: "#c2413b",
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "800"
  },
  primaryAction: {
    minHeight: 52,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2f63d8"
  },
  primaryActionText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900"
  },
  rewardHeroCard: {
    backgroundColor: "#1c2642"
  },
  rewardHeroIcon: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 50,
    fontWeight: "900"
  },
  rewardSummaryGrid: {
    flexDirection: "row",
    gap: 8
  },
  rewardSummaryCard: {
    flex: 1,
    minHeight: 76,
    padding: 10,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff"
  },
  rewardSummaryValue: {
    color: "#171329",
    fontSize: 14,
    fontWeight: "900"
  },
  rewardSummaryLabel: {
    marginTop: 6,
    color: "#747992",
    fontSize: 11,
    fontWeight: "900"
  },
  walletRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  walletAddress: {
    flex: 1,
    color: "#171329",
    fontSize: 15,
    fontWeight: "900"
  },
  withdrawControlCard: {
    gap: 10,
    padding: 12,
    borderRadius: 18,
    backgroundColor: "#f8f6ff",
    borderWidth: 1,
    borderColor: "#e4dffa"
  },
  withdrawControlHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  withdrawAmountInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  withdrawAmountInput: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#e4dffa",
    backgroundColor: "#ffffff",
    color: "#171329",
    fontSize: 17,
    fontWeight: "900"
  },
  withdrawAmountInputError: {
    borderColor: "#e4566f",
    backgroundColor: "#fff7f9"
  },
  maxWithdrawButton: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#5a48e8"
  },
  maxWithdrawButtonText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900"
  },
  withdrawHint: {
    color: "#747992",
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "800"
  },
  withdrawError: {
    color: "#d94b64"
  },
  withdrawalHistoryCard: {
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#e4e8f2",
    gap: 8
  },
  withdrawalHistoryTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  withdrawalNote: {
    color: "#747992",
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "800"
  },
  withdrawTxButton: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 12,
    justifyContent: "center",
    backgroundColor: "#eef4ff"
  },
  withdrawTxButtonText: {
    color: "#2f63d8",
    fontSize: 12,
    fontWeight: "900"
  },
  rewardRow: {
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#e4e8f2",
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  rewardRowBody: {
    flex: 1,
    minWidth: 0
  },
  rewardRowTitle: {
    color: "#171329",
    fontSize: 14,
    fontWeight: "900"
  },
  rewardRowSub: {
    marginTop: 5,
    color: "#747992",
    fontSize: 12,
    fontWeight: "800"
  },
  rewardRowAmount: {
    color: "#2f63d8",
    fontSize: 14,
    fontWeight: "900"
  },
  profileCard: {
    padding: 18,
    borderRadius: 22,
    backgroundColor: "#ffffff",
    flexDirection: "row",
    alignItems: "center",
    gap: 14
  },
  profileAvatar: {
    width: 64,
    height: 64,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#17203d"
  },
  profileAvatarText: {
    color: "#ffffff",
    fontSize: 24,
    fontWeight: "900"
  },
  profileCardBody: {
    flex: 1,
    minWidth: 0
  },
  profileName: {
    marginTop: 3,
    color: "#171329",
    fontSize: 20,
    fontWeight: "900"
  },
  profileEmail: {
    marginTop: 5,
    color: "#747992",
    fontSize: 13,
    fontWeight: "800"
  },
  settingRow: {
    minHeight: 52,
    borderTopWidth: 1,
    borderTopColor: "#e4e8f2",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  settingLabel: {
    color: "#747992",
    fontSize: 13,
    fontWeight: "900"
  },
  settingValue: {
    flex: 1,
    color: "#171329",
    textAlign: "right",
    fontSize: 14,
    fontWeight: "900"
  },
  settingButton: {
    minHeight: 36,
    maxWidth: "58%",
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#eef4ff"
  },
  settingButtonText: {
    color: "#2f63d8",
    fontSize: 13,
    fontWeight: "900"
  },
  logoutAction: {
    minHeight: 52,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#f4cfcc",
    backgroundColor: "#fff0ef"
  },
  logoutActionText: {
    color: "#c2413b",
    fontSize: 16,
    fontWeight: "900"
  },
  tabBar: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 18,
    padding: 8,
    borderRadius: 26,
    backgroundColor: "#ffffff",
    flexDirection: "row",
    shadowColor: "#473b88",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 24
  },
  tabItem: {
    flex: 1,
    minHeight: 52,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center"
  },
  tabItemActive: {
    backgroundColor: "#5b4ee6"
  },
  tabText: {
    color: "#817c9b",
    fontSize: 12,
    fontWeight: "900"
  },
  tabIcon: {
    color: "#817c9b",
    fontSize: 18,
    lineHeight: 20,
    fontWeight: "900"
  },
  tabTextActive: {
    color: "#ffffff"
  },
  pressed: {
    opacity: 0.72
  },
  disabled: {
    opacity: 0.45
  },
  disabledSoft: {
    opacity: 0.6
  },
  flashWrap: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "rgba(23, 19, 41, 0.28)"
  },
  flash: {
    width: "100%",
    padding: 22,
    borderRadius: 28,
    backgroundColor: "#ffffff"
  },
  flashText: {
    color: "#171329",
    fontSize: 17,
    lineHeight: 25,
    textAlign: "center",
    fontWeight: "800"
  },
  flashButton: {
    marginTop: 18,
    minHeight: 52,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#5b4ee6"
  },
  flashButtonText: {
    color: "#ffffff",
    fontSize: 17,
    fontWeight: "900"
  }
});
