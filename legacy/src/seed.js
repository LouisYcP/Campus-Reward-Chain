function createSeedState() {
  const now = "2026-03-10T09:00:00.000Z";

  return {
    users: [
      {
        id: "usr_adv_demo",
        role: "advertiser",
        status: "active",
        name: "Loop Media",
        email: "advertiser@demo.com",
        phone: "010-1111-2222",
        walletAddress: "0xA9D93B7F6C21DEMOADVERTISER",
        companyName: "Loop Media",
        schoolName: null,
        year: null,
        depositBalance: 600,
        availableBalance: 400,
        lockedBalance: 200,
        rewardBalance: 0,
        withdrawableBalance: 0,
        banReason: "",
        bannedAt: null,
        bannedBy: null,
        createdAt: now,
        updatedAt: now
      },
      {
        id: "usr_student_demo",
        role: "student",
        status: "active",
        name: "김민준",
        email: "student@demo.com",
        phone: "010-3333-4444",
        walletAddress: "0x5F02C5A8B3D4DEMOSTUDENT",
        companyName: null,
        schoolName: "Korea University",
        year: "3학년",
        depositBalance: 0,
        availableBalance: 0,
        lockedBalance: 0,
        rewardBalance: 0,
        withdrawableBalance: 0,
        banReason: "",
        bannedAt: null,
        bannedBy: null,
        createdAt: now,
        updatedAt: now
      },
      {
        id: "usr_student_demo_2",
        role: "student",
        status: "active",
        name: "박서연",
        email: "student2@demo.com",
        phone: "010-5555-6666",
        walletAddress: "0x90B2DD11A7DEMOSECONDSTUDENT",
        companyName: null,
        schoolName: "Yonsei University",
        year: "2학년",
        depositBalance: 0,
        availableBalance: 0,
        lockedBalance: 0,
        rewardBalance: 0,
        withdrawableBalance: 0,
        banReason: "",
        bannedAt: null,
        bannedBy: null,
        createdAt: now,
        updatedAt: now
      },
      {
        id: "usr_admin_demo",
        role: "admin",
        status: "active",
        name: "운영 관리자",
        email: "admin@demo.com",
        phone: "010-7777-8888",
        walletAddress: "0x8C7D3F90A1DEMOADMIN",
        companyName: null,
        schoolName: null,
        year: null,
        depositBalance: 0,
        availableBalance: 0,
        lockedBalance: 0,
        rewardBalance: 0,
        withdrawableBalance: 0,
        banReason: "",
        bannedAt: null,
        bannedBy: null,
        createdAt: now,
        updatedAt: now
      }
    ],
    authNonces: [],
    campaigns: [
      {
        id: "camp_demo_1",
        advertiserId: "usr_adv_demo",
        title: "신학기 캠퍼스 브랜딩",
        description: "캠퍼스 내 포스터와 행사 인증을 통해 브랜드 노출을 늘리는 캠페인",
        startDate: "2026-03-11T00:00:00.000Z",
        endDate: "2026-03-25T00:00:00.000Z",
        budgetUsdt: 200,
        reservedBudgetUsdt: 100,
        spentUsdt: 0,
        status: "active",
        createdAt: now,
        updatedAt: now
      }
    ],
    missions: [
      {
        id: "mission_demo_1",
        campaignId: "camp_demo_1",
        advertiserId: "usr_adv_demo",
        title: "포스터 인증샷 업로드",
        description: "캠퍼스 게시판에 붙은 포스터를 배경으로 사진 1장을 업로드하세요.",
        rewardUsdt: 20,
        submissionType: "image",
        maxParticipants: 5,
        currentParticipants: 0,
        reservedBudgetUsdt: 100,
        status: "active",
        createdAt: now,
        updatedAt: now
      }
    ],
    participations: [],
    withdrawals: [],
    transactions: [
      {
        id: "tx_demo_deposit_1",
        userId: "usr_adv_demo",
        type: "deposit",
        direction: "in",
        amount: 600,
        asset: "USDT",
        status: "confirmed",
        txHash: "0x4f711ca0b76f48b3d62f625be0d3b2fc8d1d11e4a8c33493d11ef5caad001100",
        network: "Ethereum Sepolia",
        note: "광고주 초기 예치금",
        relatedEntityType: "wallet",
        relatedEntityId: null,
        createdAt: now,
        updatedAt: now
      }
    ]
  };
}

module.exports = {
  createSeedState
};
