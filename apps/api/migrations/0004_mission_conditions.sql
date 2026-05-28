ALTER TABLE missions ADD COLUMN condition_text TEXT NOT NULL DEFAULT '';
ALTER TABLE missions ADD COLUMN verification_guide TEXT NOT NULL DEFAULT '';
ALTER TABLE missions ADD COLUMN steps_json TEXT NOT NULL DEFAULT '[]';

UPDATE missions
SET condition_text = CASE
      WHEN condition_text = '' THEN description
      ELSE condition_text
    END,
    verification_guide = CASE
      WHEN verification_guide = '' AND submission_type = 'text' THEN '설문 완료 화면'
      WHEN verification_guide = '' AND submission_type = 'mixed' THEN '게시물 링크'
      WHEN verification_guide = '' THEN '영수증 또는 매장 사진'
      ELSE verification_guide
    END,
    steps_json = CASE
      WHEN steps_json = '[]' AND submission_type = 'text' THEN '["프로모션 확인","설문 응답","완료 화면 제출"]'
      WHEN steps_json = '[]' AND submission_type = 'mixed' THEN '["콘텐츠 확인","SNS 리뷰 작성","게시물 링크 제출"]'
      WHEN steps_json = '[]' THEN '["매장 방문","지정 메뉴 주문","사진 또는 영수증 제출"]'
      ELSE steps_json
    END;
