from docx import Document
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


MAIN_OUT = "중간보고서_본문_Campus_Reward_Chain.docx"
APPENDIX_OUT = "중간보고서_첨부자료_Campus_Reward_Chain.docx"
COMBINED_OUT = "중간보고서_통합본_Campus_Reward_Chain.docx"

FONT = "Malgun Gothic"
BLUE = RGBColor(46, 116, 181)
MUTED = RGBColor(85, 85, 85)
FILL = "F2F4F7"


def apply_font(run, size=10, bold=False, color=None):
    run.bold = bold
    run.font.name = FONT
    run._element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
    run.font.size = Pt(size)
    if color:
        run.font.color.rgb = color


def set_margins(doc, top=0.75, bottom=0.75, left=0.85, right=0.85):
    section = doc.sections[0]
    section.top_margin = Inches(top)
    section.bottom_margin = Inches(bottom)
    section.left_margin = Inches(left)
    section.right_margin = Inches(right)


def setup_styles(doc, body_size=9.5):
    styles = doc.styles
    for name in ["Normal", "List Bullet", "List Number"]:
        styles[name].font.name = FONT
        styles[name]._element.rPr.rFonts.set(qn("w:eastAsia"), FONT)
        styles[name].font.size = Pt(body_size)
    styles["Normal"].paragraph_format.space_after = Pt(3)
    styles["Normal"].paragraph_format.line_spacing = 1.08
    styles["List Bullet"].paragraph_format.left_indent = Inches(0.24)
    styles["List Bullet"].paragraph_format.first_line_indent = Inches(-0.12)
    styles["List Bullet"].paragraph_format.space_after = Pt(2)


def shade_cell(cell, fill=FILL):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_cell(cell, text, bold=False, size=8.4, fill=None, align=None):
    cell.text = ""
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(0)
    if align:
        p.alignment = align
    r = p.add_run(text)
    apply_font(r, size=size, bold=bold)
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    if fill:
        shade_cell(cell, fill)


def title_block(doc, subtitle, stage):
    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_after = Pt(4)
    run = title.add_run("캡스톤 프로젝트 중간보고서")
    apply_font(run, size=17, bold=True)

    sub = doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    sub.paragraph_format.space_after = Pt(7)
    run = sub.add_run(subtitle)
    apply_font(run, size=10.5, color=MUTED)

    meta = doc.add_table(rows=2, cols=4)
    meta.alignment = WD_TABLE_ALIGNMENT.CENTER
    meta.autofit = False
    widths = [Inches(0.72), Inches(1.65), Inches(0.72), Inches(3.02)]
    rows = [
        ["과목명", "캡스톤디자인", "제출자", "성명 / 학번 기입"],
        ["제출일", "2026. 05. 11.", "진행 단계", stage],
    ]
    for row_idx, row in enumerate(meta.rows):
        for col_idx, cell in enumerate(row.cells):
            cell.width = widths[col_idx]
            label = col_idx in (0, 2)
            set_cell(cell, rows[row_idx][col_idx], bold=label, size=8.3, fill=FILL if label else None)


def heading(doc, text, level=1, compact=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(6 if compact else 9)
    p.paragraph_format.space_after = Pt(3)
    run = p.add_run(text)
    apply_font(run, size=12.2 if level == 1 else 10.5, bold=True, color=BLUE if level == 1 else None)
    return p


def body(doc, text, size=9.5, after=3):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = 1.08
    run = p.add_run(text)
    apply_font(run, size=size)
    return p


def bullet(doc, text, size=9.2):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.line_spacing = 1.06
    run = p.add_run(text)
    apply_font(run, size=size)
    return p


def make_table(doc, headers, rows, widths, size=8.2):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    for i, header in enumerate(headers):
        table.rows[0].cells[i].width = widths[i]
        set_cell(table.rows[0].cells[i], header, bold=True, size=size, fill=FILL, align=WD_ALIGN_PARAGRAPH.CENTER)
    for values in rows:
        cells = table.add_row().cells
        for i, value in enumerate(values):
            cells[i].width = widths[i]
            set_cell(cells[i], value, size=size)
    return table


def build_main():
    doc = Document()
    set_margins(doc)
    setup_styles(doc, body_size=9.5)
    title_block(
        doc,
        "Campus Reward Chain: 블록체인 기반 광고 미션 보상 플랫폼",
        "MVP 구조 재설계 및 인증 기능 구현 단계",
    )

    heading(doc, "1. 프로젝트 개요 및 문제 정의", compact=True)
    body(
        doc,
        "본 프로젝트는 교내외 광고주가 학생 대상 광고 미션을 개설하고, 학생이 미션 수행 증빙을 제출하면 검수 후 보상을 지급받는 웹 기반 플랫폼을 개발하는 것을 목표로 한다. 기존 광고·프로모션 방식은 참여 내역, 검수 결과, 보상 지급 이력이 분산되어 광고주는 예산 집행 상태를 추적하기 어렵고, 학생은 보상 지급의 신뢰성을 확인하기 어렵다.",
    )
    body(
        doc,
        "이에 따라 캠페인·미션·증빙·검수 상태는 서비스 데이터베이스에서 관리하고, 실제 보상 지급 결과는 테스트넷 기반 토큰 트랜잭션 해시와 연결하는 구조를 채택하였다. 핵심 문제는 광고주·학생·관리자 역할 흐름을 하나의 웹 서비스 안에서 안정적으로 연결하고, 보상 지급 이력을 신뢰 가능한 방식으로 기록하는 것이다.",
    )

    heading(doc, "2. 프로젝트 목표", compact=True)
    bullet(doc, "광고주가 캠페인과 미션을 생성하고, 학생 제출 증빙을 검수할 수 있는 운영 구조 구현")
    bullet(doc, "학생이 미션 참여, 증빙 제출, 보상 지급 상태 확인을 수행할 수 있는 사용자 흐름 제공")
    bullet(doc, "관리자가 사용자, 지급 흐름, 실패 트랜잭션, 중복 지급 위험을 모니터링할 수 있는 기반 마련")
    bullet(doc, "보상 지급 결과를 화면 표시가 아니라 트랜잭션 해시와 연결하여 추적 가능한 구조로 확장")

    heading(doc, "3. 현재까지의 진행 내용", compact=True)
    body(
        doc,
        "초기 데모 MVP는 기존 기능 확인과 교수님 시연 흐름 보존을 위해 legacy 디렉터리로 분리하였다. 이후 실제 서비스 확장성과 유지보수성을 고려하여 프론트엔드는 React, TypeScript, Vite 기반의 apps/web 구조로, 백엔드는 Hono, TypeScript, Cloudflare Workers 기반의 apps/api 구조로 재설계하였다.",
    )
    make_table(
        doc,
        ["구분", "수행 내용"],
        [
            ["서비스 구조", "기존 단일 파일 중심 데모를 보존하고, 웹/API/문서 구조를 신규 MVP 기준으로 분리"],
            ["인증/권한", "Google 로그인, MetaMask 지갑 연결, nonce 발급, 서명 검증, 세션 쿠키 흐름 구현"],
            ["관리자 접근", "관리자는 공개 가입 없이 Google allowlist와 숨은 /admin 경로로 접근하도록 설계"],
            ["데이터 모델", "users, auth_identities, campaigns, missions, participations, balances, withdrawals, chain_transactions 등 D1 테이블 초안 작성"],
            ["화면 구현", "로그인 랜딩, 가입 후속 폼, 사용자 워크스페이스, 광고주 Overview/Managing/Analytics/Deposit/Settings 화면 구조 구현"],
            ["문서화", "PRD, 아키텍처, 지갑 인증·테스트넷 연동, 광고주 대시보드 UI, MVP 하드닝 로드맵 작성"],
        ],
        [Inches(1.05), Inches(5.05)],
        size=8.2,
    )

    heading(doc, "4. 현재까지의 주요 결과", compact=True)
    body(
        doc,
        "현재 결과물은 완성 서비스라기보다 최종 발표 가능한 MVP로 발전시키기 위한 기반 구조이다. 특히 로컬 JSON 기반 데모에서 벗어나 Cloudflare Pages, Workers, D1 배포를 전제로 한 구조로 이동했다는 점이 가장 큰 진척이다. 또한 보상 지급을 단순 화면 처리로 끝내지 않고 chain_transactions 테이블과 txHash 저장 구조로 연결할 수 있도록 설계하였다.",
    )
    make_table(
        doc,
        ["구분", "진행 결과", "산출물"],
        [
            ["서비스 구조", "웹/API 앱을 독립 실행 가능한 형태로 정리", "README, architecture"],
            ["인증 기능", "Google, 지갑 서명, 세션, 관리자 allowlist 흐름 구현", "apps/api, apps/web"],
            ["데이터 모델", "캠페인·미션·참여·잔액·출금·체인 트랜잭션 테이블 설계", "D1 migration SQL"],
            ["화면 구현", "광고주 운영 대시보드 주요 메뉴와 상태 표시 화면 구성", "React components"],
        ],
        [Inches(0.9), Inches(3.35), Inches(1.85)],
        size=7.8,
    )

    heading(doc, "5. 향후 개발 계획", compact=True)
    make_table(
        doc,
        ["단계", "개발 내용"],
        [
            ["1단계", "D1 연결 및 로컬 실행 검증, Google Client ID와 SESSION_SECRET 환경값 설정"],
            ["2단계", "캠페인/미션 CRUD, 학생 참여·증빙 제출, 광고주 승인·반려 API 구현"],
            ["3단계", "Sepolia 또는 mock USDT 기준 예치·지급·출금 txHash 저장 및 상태 표시 구현"],
            ["4단계", "관리자 모니터링, 실패 트랜잭션 재처리, 중복 지급 방지, 최소 통합 테스트 추가"],
            ["5단계", "발표용 시나리오 정리, Cloudflare Pages/Workers 배포, 데모 데이터 구성"],
        ],
        [Inches(0.75), Inches(5.35)],
        size=8.0,
    )

    heading(doc, "6. 중간 점검 및 최종 발표 시연 계획", compact=True)
    body(
        doc,
        "가장 중요한 리스크는 실제 테스트넷 트랜잭션 상태와 서비스 데이터베이스 상태가 불일치할 수 있다는 점이다. 이를 줄이기 위해 지급 상태를 created, submitted, pending_onchain, confirmed, failed 등으로 세분화하고, 실패 건은 관리자 화면에서 재시도할 수 있도록 보완할 예정이다. 최종 발표에서는 광고주가 미션을 생성하고, 학생이 참여·증빙을 제출하며, 광고주 승인 후 지급 상태와 트랜잭션 해시가 남는 흐름을 중심으로 시연한다.",
        size=9.2,
    )

    doc.save(MAIN_OUT)


def appendix_heading(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    run = p.add_run(text)
    apply_font(run, size=13, bold=True, color=BLUE)


def build_appendix():
    doc = Document()
    set_margins(doc, top=0.85, bottom=0.85, left=0.9, right=0.9)
    setup_styles(doc, body_size=10)

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = title.add_run("캡스톤 프로젝트 중간보고서 첨부자료")
    apply_font(run, size=17, bold=True)

    sub = doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = sub.add_run("Campus Reward Chain 세부 설계 및 구현 참고자료")
    apply_font(run, size=10.5, color=MUTED)

    body(
        doc,
        "본 첨부자료는 본문에서 설명한 내용을 보충하기 위한 참고용 자료이다. 평가에 필요한 핵심 내용은 본문에 포함하였으며, 아래 자료는 프로젝트의 세부 설계 방향과 구현 과정을 확인하는 용도로 정리하였다.",
    )

    appendix_heading(doc, "첨부 1. PRD 문서 요약")
    body(doc, "서비스 목적은 광고주와 학생을 연결하는 블록체인 기반 광고 미션 플랫폼의 MVP 요구사항을 정의하는 것이다. MVP는 과도한 범위를 줄이고, 검수 가능한 미션 보상 시스템을 먼저 구현하는 데 초점을 둔다.")
    bullet(doc, "포함 범위: 역할 기반 사용자 관리, Google/지갑 인증, 캠페인·미션 생성, 학생 참여·증빙 제출, 광고주 승인·반려, 보상 지급 요청 및 트랜잭션 기록")
    bullet(doc, "제외 범위: 모바일 앱, 완전 자동 즉시 지급, 고급 추천/랭킹, 다국가 세무·법인 대응")
    bullet(doc, "핵심 원칙: 검수 후 지급, 플랫폼 원장과 블록체인 원장 분리, 온체인 최소화, 웹 MVP 우선")

    appendix_heading(doc, "첨부 2. 아키텍처 문서 요약")
    body(doc, "신규 구조는 학생·광고주용 공개 서비스와 숨은 관리자 접근 흐름을 분리하는 방향으로 설계하였다. 무료 또는 저비용 배포가 가능한 Cloudflare 기반 구성을 목표로 한다.")
    make_table(
        doc,
        ["영역", "구성"],
        [
            ["Frontend", "React + TypeScript + Vite, Cloudflare Pages 배포 예정"],
            ["Backend", "Hono + TypeScript + Cloudflare Workers, /api/* REST API 제공"],
            ["Database", "Cloudflare D1 기준으로 사용자, 미션, 참여, 지급, 트랜잭션 테이블 설계"],
            ["Auth", "Google Sign-In, MetaMask 지갑 서명 로그인, 관리자 allowlist"],
            ["Storage", "증빙 파일 업로드 필요 시 Cloudflare R2 연동 예정"],
        ],
        [Inches(1.25), Inches(5.05)],
        size=8.8,
    )

    appendix_heading(doc, "첨부 3. 지갑 인증 및 테스트넷 연동 설계")
    body(doc, "지갑 로그인은 MetaMask 연결, 서버 nonce 발급, 사용자 서명, 서버 서명 검증, 세션 발급 순서로 진행된다. 서비스는 사용자의 복구문구나 개인키를 입력받지 않고, 서명 결과와 지갑 주소만 검증한다.")
    bullet(doc, "예상 인증 API: POST /api/auth/wallet/nonce, POST /api/auth/wallet/verify, GET /api/auth/me, POST /api/auth/logout")
    bullet(doc, "테스트넷 흐름: 광고주 예치, 학생 보상 지급, 학생 출금 요청에 대해 txHash와 상태를 저장")
    bullet(doc, "권장 상태 모델: created, submitted, pending_onchain, confirmed, failed, replaced")
    bullet(doc, "권장 네트워크: Sepolia, mock USDT 또는 직접 배포한 ERC-20 토큰")

    appendix_heading(doc, "첨부 4. 광고주 대시보드 UI 기획안")
    body(doc, "광고주 화면은 왼쪽 사이드바와 오른쪽 콘텐츠 영역으로 구성하며, 광고 운영 도구처럼 상태 파악과 작업 흐름을 분리하는 데 초점을 둔다.")
    bullet(doc, "Overview: 예치금, 총 지급 금액, 진행중 광고, 완료 광고, 대기 광고 등 KPI 제공")
    bullet(doc, "Managing: 광고 생성, 수정, 중단, 재개, 종료, 상세 확인")
    bullet(doc, "Analytics: MVP에서는 잠금 또는 더미 화면으로 제공하고, 향후 유료/심화 분석 영역으로 확장")
    bullet(doc, "Deposit: 광고주 예치금과 집행 내역, 테스트넷 입금 상태 확인")
    bullet(doc, "Settings: 계정 정보, 지갑 연결 상태, 가이드, 로그아웃")

    appendix_heading(doc, "첨부 5. MVP 하드닝 로드맵")
    body(doc, "최종 발표 전까지 우선순위는 지갑 기반 인증, 테스트넷 트랜잭션 검증, 역할별 API 이식, 중복 지급 방지, 관리자 모니터링 안정화이다.")
    make_table(
        doc,
        ["우선순위", "보완 항목"],
        [
            ["P0", "지갑 연결 로그인, nonce 서명 검증, 테스트넷 txHash 저장, 역할별 권한 검증"],
            ["P1", "증빙 파일 업로드 분리, 감사 로그, 실패 재시도, 중복 지급 방지, 테스트 코드 추가"],
            ["P2", "레이아웃 정리, 상태 배지/알림 문구 통일, 모바일 반응형 보강"],
        ],
        [Inches(1.0), Inches(5.3)],
        size=8.8,
    )

    appendix_heading(doc, "참고: 본문 평가용 핵심 요약")
    body(doc, "본문은 문제 정의, 실제 수행한 작업, 현재 결과, 향후 계획을 중심으로 2페이지 이내로 정리하였다. 첨부자료는 본문을 보충하는 참고용 문서이며, PRD·아키텍처·지갑 인증·대시보드 UI·로드맵의 세부 내용을 분리하여 담았다.")

    doc.save(APPENDIX_OUT)


def add_appendix_content(doc):
    doc.add_page_break()

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_after = Pt(5)
    run = title.add_run("첨부자료")
    apply_font(run, size=17, bold=True)

    sub = doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    sub.paragraph_format.space_after = Pt(8)
    run = sub.add_run("Campus Reward Chain 세부 설계 및 구현 참고자료")
    apply_font(run, size=10.5, color=MUTED)

    body(
        doc,
        "본 첨부자료는 본문에서 설명한 내용을 보충하기 위한 참고용 자료이다. 평가에 필요한 핵심 내용은 본문에 포함하였으며, 아래 자료는 프로젝트의 세부 설계 방향과 구현 과정을 확인하는 용도로 정리하였다.",
    )

    appendix_heading(doc, "첨부 1. PRD 문서 요약")
    body(doc, "서비스 목적은 광고주와 학생을 연결하는 블록체인 기반 광고 미션 플랫폼의 MVP 요구사항을 정의하는 것이다. MVP는 과도한 범위를 줄이고, 검수 가능한 미션 보상 시스템을 먼저 구현하는 데 초점을 둔다.")
    bullet(doc, "포함 범위: 역할 기반 사용자 관리, Google/지갑 인증, 캠페인·미션 생성, 학생 참여·증빙 제출, 광고주 승인·반려, 보상 지급 요청 및 트랜잭션 기록")
    bullet(doc, "제외 범위: 모바일 앱, 완전 자동 즉시 지급, 고급 추천/랭킹, 다국가 세무·법인 대응")
    bullet(doc, "핵심 원칙: 검수 후 지급, 플랫폼 원장과 블록체인 원장 분리, 온체인 최소화, 웹 MVP 우선")

    appendix_heading(doc, "첨부 2. 아키텍처 문서 요약")
    body(doc, "신규 구조는 학생·광고주용 공개 서비스와 숨은 관리자 접근 흐름을 분리하는 방향으로 설계하였다. 무료 또는 저비용 배포가 가능한 Cloudflare 기반 구성을 목표로 한다.")
    make_table(
        doc,
        ["영역", "구성"],
        [
            ["Frontend", "React + TypeScript + Vite, Cloudflare Pages 배포 예정"],
            ["Backend", "Hono + TypeScript + Cloudflare Workers, /api/* REST API 제공"],
            ["Database", "Cloudflare D1 기준으로 사용자, 미션, 참여, 지급, 트랜잭션 테이블 설계"],
            ["Auth", "Google Sign-In, MetaMask 지갑 서명 로그인, 관리자 allowlist"],
            ["Storage", "증빙 파일 업로드 필요 시 Cloudflare R2 연동 예정"],
        ],
        [Inches(1.25), Inches(5.05)],
        size=8.8,
    )

    appendix_heading(doc, "첨부 3. 지갑 인증 및 테스트넷 연동 설계")
    body(doc, "지갑 로그인은 MetaMask 연결, 서버 nonce 발급, 사용자 서명, 서버 서명 검증, 세션 발급 순서로 진행된다. 서비스는 사용자의 복구문구나 개인키를 입력받지 않고, 서명 결과와 지갑 주소만 검증한다.")
    bullet(doc, "예상 인증 API: POST /api/auth/wallet/nonce, POST /api/auth/wallet/verify, GET /api/auth/me, POST /api/auth/logout")
    bullet(doc, "테스트넷 흐름: 광고주 예치, 학생 보상 지급, 학생 출금 요청에 대해 txHash와 상태를 저장")
    bullet(doc, "권장 상태 모델: created, submitted, pending_onchain, confirmed, failed, replaced")
    bullet(doc, "권장 네트워크: Sepolia, mock USDT 또는 직접 배포한 ERC-20 토큰")

    appendix_heading(doc, "첨부 4. 광고주 대시보드 UI 기획안")
    body(doc, "광고주 화면은 왼쪽 사이드바와 오른쪽 콘텐츠 영역으로 구성하며, 광고 운영 도구처럼 상태 파악과 작업 흐름을 분리하는 데 초점을 둔다.")
    bullet(doc, "Overview: 예치금, 총 지급 금액, 진행중 광고, 완료 광고, 대기 광고 등 KPI 제공")
    bullet(doc, "Managing: 광고 생성, 수정, 중단, 재개, 종료, 상세 확인")
    bullet(doc, "Analytics: MVP에서는 잠금 또는 더미 화면으로 제공하고, 향후 유료/심화 분석 영역으로 확장")
    bullet(doc, "Deposit: 광고주 예치금과 집행 내역, 테스트넷 입금 상태 확인")
    bullet(doc, "Settings: 계정 정보, 지갑 연결 상태, 가이드, 로그아웃")

    appendix_heading(doc, "첨부 5. MVP 하드닝 로드맵")
    body(doc, "최종 발표 전까지 우선순위는 지갑 기반 인증, 테스트넷 트랜잭션 검증, 역할별 API 이식, 중복 지급 방지, 관리자 모니터링 안정화이다.")
    make_table(
        doc,
        ["우선순위", "보완 항목"],
        [
            ["P0", "지갑 연결 로그인, nonce 서명 검증, 테스트넷 txHash 저장, 역할별 권한 검증"],
            ["P1", "증빙 파일 업로드 분리, 감사 로그, 실패 재시도, 중복 지급 방지, 테스트 코드 추가"],
            ["P2", "레이아웃 정리, 상태 배지/알림 문구 통일, 모바일 반응형 보강"],
        ],
        [Inches(1.0), Inches(5.3)],
        size=8.8,
    )


def build_combined():
    doc = Document()
    set_margins(doc)
    setup_styles(doc, body_size=9.5)
    title_block(
        doc,
        "Campus Reward Chain: 블록체인 기반 광고 미션 보상 플랫폼",
        "MVP 구조 재설계 및 인증 기능 구현 단계",
    )

    heading(doc, "1. 프로젝트 개요 및 문제 정의", compact=True)
    body(
        doc,
        "본 프로젝트는 교내외 광고주가 학생 대상 광고 미션을 개설하고, 학생이 미션 수행 증빙을 제출하면 검수 후 보상을 지급받는 웹 기반 플랫폼을 개발하는 것을 목표로 한다. 기존 광고·프로모션 방식은 참여 내역, 검수 결과, 보상 지급 이력이 분산되어 광고주는 예산 집행 상태를 추적하기 어렵고, 학생은 보상 지급의 신뢰성을 확인하기 어렵다.",
    )
    body(
        doc,
        "이에 따라 캠페인·미션·증빙·검수 상태는 서비스 데이터베이스에서 관리하고, 실제 보상 지급 결과는 테스트넷 기반 토큰 트랜잭션 해시와 연결하는 구조를 채택하였다. 핵심 문제는 광고주·학생·관리자 역할 흐름을 하나의 웹 서비스 안에서 안정적으로 연결하고, 보상 지급 이력을 신뢰 가능한 방식으로 기록하는 것이다.",
    )

    heading(doc, "2. 프로젝트 목표", compact=True)
    bullet(doc, "광고주가 캠페인과 미션을 생성하고, 학생 제출 증빙을 검수할 수 있는 운영 구조 구현")
    bullet(doc, "학생이 미션 참여, 증빙 제출, 보상 지급 상태 확인을 수행할 수 있는 사용자 흐름 제공")
    bullet(doc, "관리자가 사용자, 지급 흐름, 실패 트랜잭션, 중복 지급 위험을 모니터링할 수 있는 기반 마련")
    bullet(doc, "보상 지급 결과를 화면 표시가 아니라 트랜잭션 해시와 연결하여 추적 가능한 구조로 확장")

    heading(doc, "3. 현재까지의 진행 내용", compact=True)
    body(
        doc,
        "초기 데모 MVP는 기존 기능 확인과 교수님 시연 흐름 보존을 위해 legacy 디렉터리로 분리하였다. 이후 실제 서비스 확장성과 유지보수성을 고려하여 프론트엔드는 React, TypeScript, Vite 기반의 apps/web 구조로, 백엔드는 Hono, TypeScript, Cloudflare Workers 기반의 apps/api 구조로 재설계하였다.",
    )
    make_table(
        doc,
        ["구분", "수행 내용"],
        [
            ["서비스 구조", "기존 단일 파일 중심 데모를 보존하고, 웹/API/문서 구조를 신규 MVP 기준으로 분리"],
            ["인증/권한", "Google 로그인, MetaMask 지갑 연결, nonce 발급, 서명 검증, 세션 쿠키 흐름 구현"],
            ["관리자 접근", "관리자는 공개 가입 없이 Google allowlist와 숨은 /admin 경로로 접근하도록 설계"],
            ["데이터 모델", "users, auth_identities, campaigns, missions, participations, balances, withdrawals, chain_transactions 등 D1 테이블 초안 작성"],
            ["화면 구현", "로그인 랜딩, 가입 후속 폼, 사용자 워크스페이스, 광고주 Overview/Managing/Analytics/Deposit/Settings 화면 구조 구현"],
            ["문서화", "PRD, 아키텍처, 지갑 인증·테스트넷 연동, 광고주 대시보드 UI, MVP 하드닝 로드맵 작성"],
        ],
        [Inches(1.05), Inches(5.05)],
        size=8.2,
    )

    heading(doc, "4. 현재까지의 주요 결과", compact=True)
    body(
        doc,
        "현재 결과물은 완성 서비스라기보다 최종 발표 가능한 MVP로 발전시키기 위한 기반 구조이다. 특히 로컬 JSON 기반 데모에서 벗어나 Cloudflare Pages, Workers, D1 배포를 전제로 한 구조로 이동했다는 점이 가장 큰 진척이다. 또한 보상 지급을 단순 화면 처리로 끝내지 않고 chain_transactions 테이블과 txHash 저장 구조로 연결할 수 있도록 설계하였다.",
    )
    make_table(
        doc,
        ["구분", "진행 결과", "산출물"],
        [
            ["서비스 구조", "웹/API 앱을 독립 실행 가능한 형태로 정리", "README, architecture"],
            ["인증 기능", "Google, 지갑 서명, 세션, 관리자 allowlist 흐름 구현", "apps/api, apps/web"],
            ["데이터 모델", "캠페인·미션·참여·잔액·출금·체인 트랜잭션 테이블 설계", "D1 migration SQL"],
            ["화면 구현", "광고주 운영 대시보드 주요 메뉴와 상태 표시 화면 구성", "React components"],
        ],
        [Inches(0.9), Inches(3.35), Inches(1.85)],
        size=7.8,
    )

    heading(doc, "5. 향후 개발 계획", compact=True)
    make_table(
        doc,
        ["단계", "개발 내용"],
        [
            ["1단계", "D1 연결 및 로컬 실행 검증, Google Client ID와 SESSION_SECRET 환경값 설정"],
            ["2단계", "캠페인/미션 CRUD, 학생 참여·증빙 제출, 광고주 승인·반려 API 구현"],
            ["3단계", "Sepolia 또는 mock USDT 기준 예치·지급·출금 txHash 저장 및 상태 표시 구현"],
            ["4단계", "관리자 모니터링, 실패 트랜잭션 재처리, 중복 지급 방지, 최소 통합 테스트 추가"],
            ["5단계", "발표용 시나리오 정리, Cloudflare Pages/Workers 배포, 데모 데이터 구성"],
        ],
        [Inches(0.75), Inches(5.35)],
        size=8.0,
    )

    heading(doc, "6. 중간 점검 및 최종 발표 시연 계획", compact=True)
    body(
        doc,
        "가장 중요한 리스크는 실제 테스트넷 트랜잭션 상태와 서비스 데이터베이스 상태가 불일치할 수 있다는 점이다. 이를 줄이기 위해 지급 상태를 created, submitted, pending_onchain, confirmed, failed 등으로 세분화하고, 실패 건은 관리자 화면에서 재시도할 수 있도록 보완할 예정이다. 최종 발표에서는 광고주가 미션을 생성하고, 학생이 참여·증빙을 제출하며, 광고주 승인 후 지급 상태와 트랜잭션 해시가 남는 흐름을 중심으로 시연한다.",
        size=9.2,
    )

    add_appendix_content(doc)
    doc.save(COMBINED_OUT)


if __name__ == "__main__":
    build_main()
    build_appendix()
    build_combined()
    print(MAIN_OUT)
    print(APPENDIX_OUT)
    print(COMBINED_OUT)
