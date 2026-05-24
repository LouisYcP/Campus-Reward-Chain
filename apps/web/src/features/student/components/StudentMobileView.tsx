import { useState } from "react";

import type { PublicConfig, PublicUser } from "../../../lib/types";
import { getInitials, shortenWalletAddress } from "../../../shared/lib/display";

type StudentTabKey = "home" | "missions" | "rewards" | "my";

type StudentMobileViewProps = {
  currentUser: PublicUser;
  config: PublicConfig;
  busyAction: string | null;
  onWalletLink: () => void;
  onLogout: () => void;
};

const studentTabs: Array<{
  key: StudentTabKey;
  label: string;
}> = [
  { key: "home", label: "홈" },
  { key: "missions", label: "미션" },
  { key: "rewards", label: "보상" },
  { key: "my", label: "마이" }
];

const missionPreviews = [
  {
    id: "mission_1",
    title: "캠퍼스 카페 방문 인증",
    brand: "로컬 카페",
    reward: "8 USDC",
    timeLeft: "오늘 마감",
    participants: 128
  },
  {
    id: "mission_2",
    title: "신제품 SNS 리뷰 남기기",
    brand: "브랜드 캠페인",
    reward: "12 USDC",
    timeLeft: "3일 남음",
    participants: 74
  },
  {
    id: "mission_3",
    title: "동아리 행사 설문 참여",
    brand: "캠퍼스 리서치",
    reward: "5 USDC",
    timeLeft: "상시",
    participants: 312
  }
];

function StudentHome({
  tokenSymbol,
  onOpenMissions,
  onWalletLink,
  walletConnected,
  busyAction
}: {
  tokenSymbol: string;
  onOpenMissions: () => void;
  onWalletLink: () => void;
  walletConnected: boolean;
  busyAction: string | null;
}) {
  return (
    <div className="student-mobile-stack">
      <section className="student-hero-card">
        <p className="student-section-label">이번 주 예상 보상</p>
        <strong>24 {tokenSymbol}</strong>
        <span>참여 가능 미션 7개가 열려 있습니다.</span>
      </section>

      <section className="student-action-grid" aria-label="빠른 실행">
        <button className="student-action-card student-action-card-primary" type="button" onClick={onOpenMissions}>
          <span>미션 찾기</span>
          <strong>바로 참여</strong>
        </button>
        <button className="student-action-card" type="button" onClick={onWalletLink} disabled={walletConnected || busyAction === "wallet-link"}>
          <span>지갑</span>
          <strong>{walletConnected ? "연결됨" : busyAction === "wallet-link" ? "연결 중" : "연결하기"}</strong>
        </button>
      </section>

      <section className="student-section">
        <div className="student-section-header">
          <div>
            <p className="student-section-label">추천 미션</p>
            <h2>지금 참여하기 좋은 미션</h2>
          </div>
          <button className="student-text-button" type="button" onClick={onOpenMissions}>
            전체
          </button>
        </div>

        <div className="student-mission-list">
          {missionPreviews.slice(0, 2).map((mission) => (
            <article className="student-mission-card" key={mission.id}>
              <div>
                <p>{mission.brand}</p>
                <h3>{mission.title}</h3>
                <span>{mission.timeLeft} · 참여 {mission.participants}명</span>
              </div>
              <strong>{mission.reward}</strong>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function StudentMissions() {
  return (
    <section className="student-section student-mobile-stack">
      <div className="student-section-header">
        <div>
          <p className="student-section-label">Mission feed</p>
          <h2>참여 가능한 미션</h2>
        </div>
      </div>

      <div className="student-filter-row" aria-label="미션 필터">
        <button className="student-filter-chip student-filter-chip-active" type="button">
          전체
        </button>
        <button className="student-filter-chip" type="button">
          가까운 마감
        </button>
        <button className="student-filter-chip" type="button">
          높은 보상
        </button>
      </div>

      <div className="student-mission-list">
        {missionPreviews.map((mission) => (
          <article className="student-mission-card student-mission-card-large" key={mission.id}>
            <div>
              <p>{mission.brand}</p>
              <h3>{mission.title}</h3>
              <span>{mission.timeLeft} · 참여 {mission.participants}명</span>
            </div>
            <div className="student-mission-actions">
              <strong>{mission.reward}</strong>
              <button className="student-primary-button" type="button">
                보기
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function StudentRewards({
  tokenSymbol,
  walletAddress,
  onWalletLink,
  busyAction
}: {
  tokenSymbol: string;
  walletAddress: string;
  onWalletLink: () => void;
  busyAction: string | null;
}) {
  const walletConnected = Boolean(walletAddress);

  return (
    <div className="student-mobile-stack">
      <section className="student-hero-card student-hero-card-reward">
        <p className="student-section-label">출금 가능 보상</p>
        <strong>16 {tokenSymbol}</strong>
        <span>승인 대기 보상 8 {tokenSymbol}</span>
      </section>

      <section className="student-section">
        <div className="student-section-header">
          <div>
            <p className="student-section-label">Wallet</p>
            <h2>보상 받을 지갑</h2>
          </div>
        </div>

        <div className="student-wallet-card">
          <span>{walletConnected ? shortenWalletAddress(walletAddress) : "지갑이 아직 연결되지 않았습니다."}</span>
          <button className="student-primary-button" type="button" onClick={onWalletLink} disabled={walletConnected || busyAction === "wallet-link"}>
            {walletConnected ? "완료" : busyAction === "wallet-link" ? "연결 중" : "연결"}
          </button>
        </div>
      </section>

      <button className="student-withdraw-button" type="button" disabled={!walletConnected}>
        출금 요청하기
      </button>
    </div>
  );
}

function StudentMy({
  currentUser,
  onLogout,
  busyAction
}: {
  currentUser: PublicUser;
  onLogout: () => void;
  busyAction: string | null;
}) {
  return (
    <div className="student-mobile-stack">
      <section className="student-profile-card">
        <div className="student-avatar" aria-hidden="true">
          {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt="" /> : <span>{getInitials(currentUser.name)}</span>}
        </div>
        <div>
          <p className="student-section-label">Profile</p>
          <h2>{currentUser.name}</h2>
          <span>{currentUser.email}</span>
        </div>
      </section>

      <section className="student-section">
        <div className="student-setting-row">
          <span>전화번호</span>
          <strong>{currentUser.phone || "미등록"}</strong>
        </div>
        <div className="student-setting-row">
          <span>계정 상태</span>
          <strong>{currentUser.status}</strong>
        </div>
        <div className="student-setting-row">
          <span>가입일</span>
          <strong>{new Date(currentUser.createdAt).toLocaleDateString("ko-KR")}</strong>
        </div>
      </section>

      <button className="student-logout-button" type="button" onClick={onLogout} disabled={busyAction === "logout"}>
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
  const walletConnected = Boolean(currentUser.walletAddress);

  let content = (
    <StudentHome
      tokenSymbol={config.chain.tokenSymbol}
      walletConnected={walletConnected}
      busyAction={busyAction}
      onWalletLink={onWalletLink}
      onOpenMissions={() => setActiveTab("missions")}
    />
  );

  if (activeTab === "missions") {
    content = <StudentMissions />;
  } else if (activeTab === "rewards") {
    content = (
      <StudentRewards
        tokenSymbol={config.chain.tokenSymbol}
        walletAddress={currentUser.walletAddress}
        busyAction={busyAction}
        onWalletLink={onWalletLink}
      />
    );
  } else if (activeTab === "my") {
    content = <StudentMy currentUser={currentUser} busyAction={busyAction} onLogout={onLogout} />;
  }

  return (
    <section className="student-mobile-shell" aria-label="학생 모바일 워크스페이스">
      <header className="student-mobile-header">
        <div>
          <p>K-AD Student</p>
          <h1>{currentUser.name}님</h1>
        </div>
        <span className={walletConnected ? "student-wallet-pill student-wallet-pill-linked" : "student-wallet-pill"}>
          {walletConnected ? "Wallet" : "No wallet"}
        </span>
      </header>

      <div className="student-mobile-content">{content}</div>

      <nav className="student-bottom-nav" aria-label="학생 메뉴">
        {studentTabs.map((tab) => (
          <button
            key={tab.key}
            className={activeTab === tab.key ? "student-bottom-nav-item student-bottom-nav-item-active" : "student-bottom-nav-item"}
            type="button"
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </nav>
    </section>
  );
}
