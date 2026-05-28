PRAGMA foreign_keys = ON;

INSERT OR IGNORE INTO users (
  id, role, status, name, email, phone, avatar_url,
  company_name, school_name, year_label,
  ban_reason, banned_at, banned_by_user_id,
  created_at, updated_at
) VALUES (
  'demo-advertiser-user',
  'advertiser',
  'active',
  'K-AD 데모 광고주',
  'demo.advertiser@campus-reward-chain.local',
  '',
  '',
  'K-AD 파트너',
  NULL,
  NULL,
  '',
  NULL,
  NULL,
  '2026-05-26T00:00:00.000Z',
  '2026-05-26T00:00:00.000Z'
);

INSERT OR IGNORE INTO balances (
  user_id, deposited_amount, available_amount, locked_amount,
  reward_amount, withdrawable_amount, updated_at
) VALUES (
  'demo-advertiser-user',
  '25000',
  '18000',
  '7000',
  '0',
  '0',
  '2026-05-26T00:00:00.000Z'
);

INSERT OR IGNORE INTO campaigns (
  id, advertiser_user_id, title, description, start_date, end_date,
  budget_amount, reserved_amount, spent_amount, status, created_at, updated_at
) VALUES
  (
    'campaign-local-cafe',
    'demo-advertiser-user',
    '봄 시즌 로컬 카페 체험',
    '광운대 주변 로컬 카페 방문 체험 캠페인입니다.',
    '2026-05-01',
    '2026-06-30',
    '3000',
    '1440',
    '920',
    'active',
    '2026-05-26T00:00:00.000Z',
    '2026-05-26T00:00:00.000Z'
  ),
  (
    'campaign-sns-review',
    'demo-advertiser-user',
    '신제품 SNS 리뷰',
    'SNS 리뷰와 링크 인증을 받는 브랜드 캠페인입니다.',
    '2026-05-01',
    '2026-06-20',
    '2200',
    '1080',
    '680',
    'active',
    '2026-05-26T00:00:00.000Z',
    '2026-05-26T00:00:00.000Z'
  ),
  (
    'campaign-campus-food',
    'demo-advertiser-user',
    '캠퍼스 푸드 프로모션',
    '학생식당 프로모션 선호도와 참여 데이터를 수집합니다.',
    '2026-05-01',
    '2026-07-15',
    '1800',
    '1560',
    '540',
    'active',
    '2026-05-26T00:00:00.000Z',
    '2026-05-26T00:00:00.000Z'
  );

INSERT OR IGNORE INTO missions (
  id, campaign_id, advertiser_user_id, title, description,
  condition_text, verification_guide, steps_json, reward_amount,
  submission_type, max_participants, current_participants, reserved_budget_amount,
  status, created_at, updated_at
) VALUES
  (
    'mission-local-cafe',
    'campaign-local-cafe',
    'demo-advertiser-user',
    '봄 시즌 로컬 카페 체험',
    '매장 방문 후 지정 메뉴를 체험하고 사진 또는 영수증으로 인증하는 미션입니다.',
    '광운대 주변 제휴 카페에서 지정 메뉴를 주문하고 당일 영수증 또는 매장 사진을 제출해야 합니다.',
    '영수증 또는 매장 사진',
    '["매장 방문","지정 메뉴 주문","사진 또는 영수증 제출"]',
    '8',
    'image',
    180,
    128,
    '1440',
    'active',
    '2026-05-26T00:00:00.000Z',
    '2026-05-26T00:00:00.000Z'
  ),
  (
    'mission-sns-review',
    'campaign-sns-review',
    'demo-advertiser-user',
    '신제품 SNS 리뷰 남기기',
    '브랜드 콘텐츠를 확인하고 개인 SNS에 짧은 리뷰와 링크를 남기는 미션입니다.',
    '브랜드 콘텐츠를 확인한 뒤 개인 SNS에 공개 리뷰를 작성하고 게시물 링크를 제출해야 합니다.',
    '게시물 링크',
    '["콘텐츠 확인","SNS 리뷰 작성","게시물 링크 제출"]',
    '12',
    'mixed',
    120,
    74,
    '1440',
    'active',
    '2026-05-26T00:00:00.000Z',
    '2026-05-26T00:00:00.000Z'
  ),
  (
    'mission-campus-food',
    'campaign-campus-food',
    'demo-advertiser-user',
    '캠퍼스 푸드 프로모션 설문',
    '프로모션 선호도를 응답하고 완료 화면을 제출하는 설문형 미션입니다.',
    '프로모션 메뉴 정보를 확인하고 만족도 설문을 끝까지 제출해야 합니다.',
    '설문 완료 화면',
    '["프로모션 확인","설문 응답","완료 화면 제출"]',
    '5',
    'text',
    500,
    312,
    '2500',
    'active',
    '2026-05-26T00:00:00.000Z',
    '2026-05-26T00:00:00.000Z'
  ),
  (
    'mission-popup-booth',
    'campaign-local-cafe',
    'demo-advertiser-user',
    '신규 제품 팝업 방문 인증',
    '캠퍼스 팝업 부스에서 QR 체크인을 완료하고 짧은 후기를 남기는 미션입니다.',
    '캠퍼스 팝업 부스에 방문해 QR 체크인을 완료하고 짧은 후기 인증을 제출해야 합니다.',
    '부스 QR 인증',
    '["부스 방문","QR 체크인","짧은 후기 작성"]',
    '10',
    'image',
    90,
    42,
    '900',
    'active',
    '2026-05-26T00:00:00.000Z',
    '2026-05-26T00:00:00.000Z'
  );
