import { useEffect, useMemo, useRef, useState } from "react";

import type { PublicConfig, PublicUser } from "../../../lib/types";
import { getInitials, shortenWalletAddress } from "../../../shared/lib/display";
import { Icon } from "../../../shared/ui/Icon";

type StudentTabKey = "home" | "missions" | "rewards" | "my";
type MissionCategory = "전체" | "방문" | "SNS" | "설문";
type MissionStatus = "available" | "active" | "submitted" | "approved";

type StudentMission = {
  id: string;
  category: Exclude<MissionCategory, "전체">;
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
  status: MissionStatus;
  steps: string[];
};

type StudentMobileViewProps = {
  currentUser: PublicUser;
  config: PublicConfig;
  busyAction: string | null;
  onWalletLink: () => void;
  onLogout: () => void;
};

const tabs: Array<{ key: StudentTabKey; label: string; icon: "home" | "target" | "reward" | "user" }> = [
  { key: "home", label: "홈", icon: "home" },
  { key: "missions", label: "미션", icon: "target" },
  { key: "rewards", label: "보상", icon: "reward" },
  { key: "my", label: "마이", icon: "user" }
];

const categories: MissionCategory[] = ["전체", "방문", "SNS", "설문"];

const initialMissions: StudentMission[] = [
  {
    id: "local-cafe",
    category: "방문",
    title: "봄 시즌 로컬 카페 체험",
    brand: "캠퍼스 로컬 카페",
    location: "광운대 정문 4분",
    reward: 8,
    deadline: "오늘 20:00",
    duration: "12분",
    capacity: 180,
    participants: 128,
    proof: "영수증 또는 매장 사진",
    description: "매장 방문 후 지정 메뉴를 체험하고 간단한 인증을 제출하는 미션입니다.",
    status: "available",
    steps: ["매장 방문", "지정 메뉴 주문", "사진 또는 영수증 제출"]
  },
  {
    id: "sns-review",
    category: "SNS",
    title: "신제품 SNS 리뷰 남기기",
    brand: "브랜드 캠페인",
    location: "온라인 참여",
    reward: 12,
    deadline: "3일 남음",
    duration: "8분",
    capacity: 120,
    participants: 74,
    proof: "게시물 링크",
    description: "브랜드 콘텐츠를 확인하고 개인 SNS에 짧은 리뷰를 남기는 미션입니다.",
    status: "active",
    steps: ["콘텐츠 확인", "SNS 리뷰 작성", "게시물 링크 제출"]
  },
  {
    id: "food-survey",
    category: "설문",
    title: "캠퍼스 푸드 프로모션 설문",
    brand: "캠퍼스 푸드",
    location: "학생회관",
    reward: 5,
    deadline: "상시 참여",
    duration: "5분",
    capacity: 500,
    participants: 312,
    proof: "설문 완료 화면",
    description: "프로모션 선호도를 응답하고 완료 화면을 제출하는 미션입니다.",
    status: "submitted",
    steps: ["프로모션 확인", "설문 응답", "완료 화면 제출"]
  },
  {
    id: "club-event",
    category: "설문",
    title: "동아리 행사 만족도 조사",
    brand: "총동아리연합회",
    location: "온라인 참여",
    reward: 4,
    deadline: "완료",
    duration: "3분",
    capacity: 300,
    participants: 300,
    proof: "자동 승인",
    description: "동아리 행사 참여 경험을 기반으로 만족도 설문을 제출한 미션입니다.",
    status: "approved",
    steps: ["설문 열기", "만족도 응답", "제출 완료"]
  },
  {
    id: "popup-booth",
    category: "방문",
    title: "신규 제품 팝업 방문 인증",
    brand: "바이럴 팝업",
    location: "도서관 앞 부스",
    reward: 10,
    deadline: "내일 마감",
    duration: "10분",
    capacity: 90,
    participants: 42,
    proof: "부스 QR 인증",
    description: "캠퍼스 팝업 부스에서 QR 체크인을 완료하고 짧은 후기를 남기는 미션입니다.",
    status: "available",
    steps: ["부스 방문", "QR 체크인", "짧은 후기 작성"]
  }
];

const statusMeta: Record<MissionStatus, { label: string; tone: string }> = {
  available: { label: "참여 가능", tone: "open" },
  active: { label: "진행중", tone: "active" },
  submitted: { label: "검수중", tone: "pending" },
  approved: { label: "지급 완료", tone: "done" }
};

function formatReward(amount: number, tokenSymbol: string) {
  return `${amount} ${tokenSymbol}`;
}

function completionRatio(mission: StudentMission) {
  return Math.min(100, Math.round((mission.participants / mission.capacity) * 100));
}

function createMissionState() {
  return initialMissions.reduce<Record<string, MissionStatus>>((result, mission) => {
    result[mission.id] = mission.status;
    return result;
  }, {});
}

function Header({
  currentUser,
  walletConnected,
  busyAction,
  onWalletLink
}: {
  currentUser: PublicUser;
  walletConnected: boolean;
  busyAction: string | null;
  onWalletLink: () => void;
}) {
  return (
    <header className="student-app-header">
      <div className="student-app-avatar" aria-hidden="true">
        {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="" /> : <span>{getInitials(currentUser.name)}</span>}
      </div>
      <div className="student-app-header-copy">
        <p>Campus Reward</p>
        <h1>{currentUser.name}님</h1>
      </div>
      <button
        className={walletConnected ? "student-app-wallet is-linked" : "student-app-wallet"}
        type="button"
        onClick={onWalletLink}
        disabled={walletConnected || busyAction === "wallet-link"}
      >
        <Icon name="wallet" />
        <span>{walletConnected ? "연결됨" : busyAction === "wallet-link" ? "연결 중" : "지갑"}</span>
      </button>
    </header>
  );
}

function MissionCard({
  mission,
  tokenSymbol,
  onOpen
}: {
  mission: StudentMission;
  tokenSymbol: string;
  onOpen: (missionId: string) => void;
}) {
  const meta = statusMeta[mission.status];

  return (
    <button className="student-mission-tile" type="button" onClick={() => onOpen(mission.id)}>
      <div className="student-mission-tile-top">
        <span className={`student-status-chip is-${meta.tone}`}>{meta.label}</span>
        <strong>{formatReward(mission.reward, tokenSymbol)}</strong>
      </div>
      <div className="student-mission-main">
        <span>{mission.brand}</span>
        <h3>{mission.title}</h3>
        <p>{mission.location}</p>
      </div>
      <div className="student-mission-foot">
        <span>
          <Icon name="calendar" />
          {mission.deadline}
        </span>
        <span>{mission.duration}</span>
      </div>
      <div className="student-progress-track" aria-label={`참여율 ${completionRatio(mission)}%`}>
        <i style={{ width: `${completionRatio(mission)}%` }} />
      </div>
    </button>
  );
}

function HomeScreen({
  currentUser,
  missions,
  tokenSymbol,
  walletConnected,
  busyAction,
  onWalletLink,
  onOpenMission,
  onOpenTab
}: {
  currentUser: PublicUser;
  missions: StudentMission[];
  tokenSymbol: string;
  walletConnected: boolean;
  busyAction: string | null;
  onWalletLink: () => void;
  onOpenMission: (missionId: string) => void;
  onOpenTab: (tab: StudentTabKey) => void;
}) {
  const approvedReward = missions.filter((mission) => mission.status === "approved").reduce((sum, mission) => sum + mission.reward, 0);
  const pendingReward = missions.filter((mission) => mission.status === "submitted").reduce((sum, mission) => sum + mission.reward, 0);
  const activeCount = missions.filter((mission) => mission.status === "active" || mission.status === "submitted").length;
  const nextMission = missions.find((mission) => mission.status === "available") || missions[0];

  return (
    <div className="student-screen-stack">
      <section className="student-hero-card">
        <div>
          <span>오늘의 보상</span>
          <strong>{formatReward(approvedReward + 16, tokenSymbol)}</strong>
          <p>검수중 {formatReward(pendingReward, tokenSymbol)}</p>
        </div>
        <div className="student-hero-meter">
          <b>{activeCount}</b>
          <span>진행중</span>
        </div>
      </section>

      <section className="student-quick-grid" aria-label="빠른 실행">
        <button type="button" onClick={() => onOpenTab("missions")}>
          <Icon name="target" />
          <span>미션 찾기</span>
        </button>
        <button type="button" onClick={() => onOpenTab("rewards")}>
          <Icon name="reward" />
          <span>보상 내역</span>
        </button>
        <button type="button" onClick={onWalletLink} disabled={walletConnected || busyAction === "wallet-link"}>
          <Icon name="wallet" />
          <span>{walletConnected ? "지갑 연결됨" : "지갑 연결"}</span>
        </button>
      </section>

      <section className="student-panel">
        <div className="student-panel-heading">
          <div>
            <span>추천</span>
            <h2>지금 할 수 있는 미션</h2>
          </div>
          <button type="button" onClick={() => onOpenTab("missions")}>전체</button>
        </div>
        <MissionCard mission={nextMission} tokenSymbol={tokenSymbol} onOpen={onOpenMission} />
      </section>

      <section className="student-panel">
        <div className="student-panel-heading">
          <div>
            <span>진행</span>
            <h2>내 미션 상태</h2>
          </div>
        </div>
        <div className="student-status-list">
          {missions
            .filter((mission) => mission.status !== "available")
            .slice(0, 3)
            .map((mission) => (
              <button key={mission.id} className="student-status-item" type="button" onClick={() => onOpenMission(mission.id)}>
                <div>
                  <strong>{mission.title}</strong>
                  <span>{mission.brand}</span>
                </div>
                <em className={`is-${statusMeta[mission.status].tone}`}>{statusMeta[mission.status].label}</em>
              </button>
            ))}
        </div>
      </section>

      <section className="student-panel student-profile-mini">
        <span>{currentUser.email}</span>
        <strong>{currentUser.phone || "전화번호 미등록"}</strong>
      </section>
    </div>
  );
}

function MissionListScreen({
  missions,
  tokenSymbol,
  activeCategory,
  query,
  onCategoryChange,
  onQueryChange,
  onOpenMission
}: {
  missions: StudentMission[];
  tokenSymbol: string;
  activeCategory: MissionCategory;
  query: string;
  onCategoryChange: (category: MissionCategory) => void;
  onQueryChange: (query: string) => void;
  onOpenMission: (missionId: string) => void;
}) {
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = missions.filter((mission) => {
    const matchesCategory = activeCategory === "전체" || mission.category === activeCategory;
    const matchesQuery =
      !normalizedQuery ||
      `${mission.title} ${mission.brand} ${mission.location}`.toLowerCase().includes(normalizedQuery);

    return matchesCategory && matchesQuery;
  });

  return (
    <div className="student-screen-stack">
      <section className="student-panel student-search-panel">
        <div className="student-search-field">
          <Icon name="search" />
          <input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="미션, 장소, 브랜드 검색"
          />
        </div>
        <div className="student-chip-row" aria-label="미션 카테고리">
          {categories.map((category) => (
            <button
              key={category}
              className={activeCategory === category ? "is-active" : ""}
              type="button"
              onClick={() => onCategoryChange(category)}
            >
              {category}
            </button>
          ))}
        </div>
      </section>

      <section className="student-panel">
        <div className="student-panel-heading">
          <div>
            <span>총 {filtered.length}개</span>
            <h2>미션 목록</h2>
          </div>
        </div>
        <div className="student-mission-feed">
          {filtered.map((mission) => (
            <MissionCard key={mission.id} mission={mission} tokenSymbol={tokenSymbol} onOpen={onOpenMission} />
          ))}
        </div>
      </section>
    </div>
  );
}

function MissionDetailScreen({
  mission,
  tokenSymbol,
  proofText,
  onBack,
  onJoin,
  onProofTextChange,
  onSubmitProof
}: {
  mission: StudentMission;
  tokenSymbol: string;
  proofText: string;
  onBack: () => void;
  onJoin: (missionId: string) => void;
  onProofTextChange: (value: string) => void;
  onSubmitProof: (missionId: string) => void;
}) {
  const meta = statusMeta[mission.status];

  return (
    <div className="student-detail-page">
      <div className="student-detail-bar">
        <button type="button" onClick={onBack} aria-label="뒤로">
          <Icon name="chevronLeft" />
        </button>
        <strong>미션 상세</strong>
      </div>

      <section className="student-detail-card">
        <span className={`student-status-chip is-${meta.tone}`}>{meta.label}</span>
        <h2>{mission.title}</h2>
        <p>{mission.description}</p>
        <strong>{formatReward(mission.reward, tokenSymbol)}</strong>
      </section>

      <section className="student-info-grid">
        <div>
          <span>브랜드</span>
          <strong>{mission.brand}</strong>
        </div>
        <div>
          <span>위치</span>
          <strong>{mission.location}</strong>
        </div>
        <div>
          <span>마감</span>
          <strong>{mission.deadline}</strong>
        </div>
        <div>
          <span>인증</span>
          <strong>{mission.proof}</strong>
        </div>
      </section>

      <section className="student-panel">
        <div className="student-panel-heading">
          <div>
            <span>순서</span>
            <h2>진행 방법</h2>
          </div>
        </div>
        <ol className="student-step-list">
          {mission.steps.map((step, index) => (
            <li key={step}>
              <span>{index + 1}</span>
              <strong>{step}</strong>
            </li>
          ))}
        </ol>
      </section>

      {mission.status === "active" ? (
        <section className="student-panel student-proof-box">
          <div className="student-panel-heading">
            <div>
              <span>인증</span>
              <h2>제출 내용</h2>
            </div>
          </div>
          <textarea
            value={proofText}
            onChange={(event) => onProofTextChange(event.target.value)}
            placeholder="사진 설명, 게시물 링크, 설문 완료 내용을 입력하세요."
          />
          <button type="button" disabled={proofText.trim().length < 4} onClick={() => onSubmitProof(mission.id)}>
            <Icon name="camera" />
            인증 제출하기
          </button>
        </section>
      ) : null}

      {mission.status !== "active" ? (
        <div className="student-sticky-action">
          {mission.status === "available" ? (
          <button type="button" onClick={() => onJoin(mission.id)}>미션 참여하기</button>
          ) : mission.status === "submitted" ? (
            <button type="button" disabled>검수 대기중</button>
          ) : (
            <button type="button" disabled>보상 지급 완료</button>
          )}
        </div>
      ) : null}
    </div>
  );
}

function RewardScreen({
  missions,
  tokenSymbol,
  walletAddress,
  busyAction,
  withdrawRequested,
  onWalletLink,
  onWithdraw
}: {
  missions: StudentMission[];
  tokenSymbol: string;
  walletAddress: string;
  busyAction: string | null;
  withdrawRequested: boolean;
  onWalletLink: () => void;
  onWithdraw: () => void;
}) {
  const approvedReward = missions.filter((mission) => mission.status === "approved").reduce((sum, mission) => sum + mission.reward, 0) + 16;
  const pendingReward = missions.filter((mission) => mission.status === "submitted").reduce((sum, mission) => sum + mission.reward, 0);
  const walletConnected = Boolean(walletAddress);

  return (
    <div className="student-screen-stack">
      <section className="student-hero-card student-reward-hero">
        <div>
          <span>출금 가능</span>
          <strong>{formatReward(approvedReward, tokenSymbol)}</strong>
          <p>검수중 {formatReward(pendingReward, tokenSymbol)}</p>
        </div>
        <Icon name="reward" />
      </section>

      <section className="student-panel">
        <div className="student-panel-heading">
          <div>
            <span>Wallet</span>
            <h2>연결 지갑</h2>
          </div>
        </div>
        <div className="student-wallet-card">
          <strong>{walletConnected ? shortenWalletAddress(walletAddress) : "지갑 미연결"}</strong>
          <button type="button" onClick={onWalletLink} disabled={walletConnected || busyAction === "wallet-link"}>
            {walletConnected ? "연결됨" : "연결"}
          </button>
        </div>
      </section>

      <section className="student-panel">
        <div className="student-panel-heading">
          <div>
            <span>History</span>
            <h2>보상 내역</h2>
          </div>
        </div>
        <div className="student-reward-list">
          {missions
            .filter((mission) => mission.status !== "available")
            .map((mission) => (
              <article key={mission.id} className="student-reward-row">
                <div>
                  <strong>{mission.title}</strong>
                  <span>{statusMeta[mission.status].label}</span>
                </div>
                <p>{formatReward(mission.reward, tokenSymbol)}</p>
              </article>
            ))}
        </div>
      </section>

      <button className="student-withdraw-cta" type="button" disabled={!walletConnected || withdrawRequested} onClick={onWithdraw}>
        {withdrawRequested ? "출금 요청 완료" : walletConnected ? "출금 요청하기" : "지갑 연결 후 출금"}
      </button>
    </div>
  );
}

function MyScreen({
  currentUser,
  walletAddress,
  busyAction,
  onWalletLink,
  onLogout
}: {
  currentUser: PublicUser;
  walletAddress: string;
  busyAction: string | null;
  onWalletLink: () => void;
  onLogout: () => void;
}) {
  const walletConnected = Boolean(walletAddress);
  const statusLabel =
    currentUser.status === "active" ? "활성" : currentUser.status === "pending" ? "대기" : "제한";

  return (
    <div className="student-screen-stack">
      <section className="student-profile-card">
        <div className="student-app-avatar is-large" aria-hidden="true">
          {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="" /> : <span>{getInitials(currentUser.name)}</span>}
        </div>
        <div>
          <span>Profile</span>
          <h2>{currentUser.name}</h2>
          <p>{currentUser.email}</p>
        </div>
      </section>

      <section className="student-panel">
        <div className="student-setting-list">
          <div>
            <span>전화번호</span>
            <strong>{currentUser.phone || "미등록"}</strong>
          </div>
          <div>
            <span>지갑</span>
            <button type="button" onClick={onWalletLink} disabled={walletConnected || busyAction === "wallet-link"}>
              {walletConnected ? shortenWalletAddress(walletAddress) : "연결하기"}
            </button>
          </div>
          <div>
            <span>계정 상태</span>
            <strong>{statusLabel}</strong>
          </div>
          <div>
            <span>가입일</span>
            <strong>{new Date(currentUser.createdAt).toLocaleDateString("ko-KR")}</strong>
          </div>
        </div>
      </section>

      <button className="student-logout-cta" type="button" onClick={onLogout} disabled={busyAction === "logout"}>
        <Icon name="logout" />
        {busyAction === "logout" ? "로그아웃 중" : "로그아웃"}
      </button>
    </div>
  );
}

export function StudentMobileView({
  currentUser,
  config,
  busyAction,
  onWalletLink,
  onLogout
}: StudentMobileViewProps) {
  const [activeTab, setActiveTab] = useState<StudentTabKey>("home");
  const [activeCategory, setActiveCategory] = useState<MissionCategory>("전체");
  const [query, setQuery] = useState("");
  const [selectedMissionId, setSelectedMissionId] = useState<string | null>(null);
  const [missionState, setMissionState] = useState(createMissionState);
  const [proofText, setProofText] = useState("");
  const [withdrawRequested, setWithdrawRequested] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const tokenSymbol = config.chain.tokenSymbol;
  const walletConnected = Boolean(currentUser.walletAddress);
  const missionRecords = useMemo(
    () => initialMissions.map((mission) => ({ ...mission, status: missionState[mission.id] || mission.status })),
    [missionState]
  );
  const selectedMission = missionRecords.find((mission) => mission.id === selectedMissionId) || null;

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0, left: 0 });
  }, [activeTab, selectedMissionId]);

  function openTab(tab: StudentTabKey) {
    setActiveTab(tab);
    setSelectedMissionId(null);
    setProofText("");
  }

  function openMission(missionId: string) {
    setActiveTab("missions");
    setSelectedMissionId(missionId);
    setProofText("");
  }

  function updateMissionStatus(missionId: string, status: MissionStatus) {
    setMissionState((current) => ({ ...current, [missionId]: status }));
  }

  function joinMission(missionId: string) {
    updateMissionStatus(missionId, "active");
  }

  function submitProof(missionId: string) {
    if (proofText.trim().length < 4) {
      return;
    }

    updateMissionStatus(missionId, "submitted");
    setProofText("");
  }

  let content = (
    <HomeScreen
      currentUser={currentUser}
      missions={missionRecords}
      tokenSymbol={tokenSymbol}
      walletConnected={walletConnected}
      busyAction={busyAction}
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
        onBack={() => setSelectedMissionId(null)}
        onJoin={joinMission}
        onProofTextChange={setProofText}
        onSubmitProof={submitProof}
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
        tokenSymbol={tokenSymbol}
        walletAddress={currentUser.walletAddress}
        busyAction={busyAction}
        withdrawRequested={withdrawRequested}
        onWalletLink={onWalletLink}
        onWithdraw={() => setWithdrawRequested(true)}
      />
    );
  }

  if (activeTab === "my") {
    content = (
      <MyScreen
        currentUser={currentUser}
        walletAddress={currentUser.walletAddress}
        busyAction={busyAction}
        onWalletLink={onWalletLink}
        onLogout={onLogout}
      />
    );
  }

  return (
    <section className="student-mobile-shell student-app-shell" aria-label="사용자 모바일 워크스페이스">
      <Header
        currentUser={currentUser}
        walletConnected={walletConnected}
        busyAction={busyAction}
        onWalletLink={onWalletLink}
      />

      <div className="student-app-content" ref={contentRef}>
        {content}
      </div>

      <nav className="student-app-tabbar" aria-label="사용자 메뉴">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            className={activeTab === tab.key ? "is-active" : ""}
            type="button"
            onClick={() => openTab(tab.key)}
          >
            <Icon name={tab.icon} />
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>
    </section>
  );
}
