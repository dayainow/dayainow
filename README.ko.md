![Daeui Hong · 홍대의 — Frontend, AI products and developer tools](./pastelwhale.png)

[English](./README.md) · [대표작](#대표-프로젝트) · [비공개 프로젝트](#코드가-비공개인-프로젝트) · [공개 저장소 42개](#분야별-공개-저장소-42개) · [추가 프로젝트 7개](#프로필-저장소-안의-프로젝트) · [연락처](https://candid-blini-c6f102.netlify.app/#contact)

**웹과 모바일 제품을 4년 넘게 개발한 프론트엔드 엔지니어 홍대의입니다.** React와 TypeScript, Flutter를 다룹니다. 최근에는 AI가 제안한 문장과 일정 변경안을 사람이 직접 검토하고 결정할 수 있는 도구를 만듭니다.

**재생 버튼을 누르고 플레이어가 열리기까지 10~15초 → 3~5초**. 푸딩툰 앱에서 파일을 병렬로 내려받고 WebView에서 미디어를 미리 읽도록 바꿨습니다. [실무 경험](./PROJECTS.md#실무-경험)

<a name="featured-projects"></a>

## 대표 프로젝트

<table>
<tr>
<td width="34%" align="center"><a href="https://dayainow.github.io/ai-got-kinder/"><img src="https://raw.githubusercontent.com/dayainow/ai-got-kinder/main/media/ko-home.png" width="226" alt="원문과 AI 수정안 비교 화면"></a></td>
<td><strong><a href="https://github.com/dayainow/ai-got-kinder">갓카인더</a></strong> · 한영 글쓰기 도구<p>“다음 주는 아직 모르겠어”가 “꼭 갈게”로 바뀌면 없던 약속이 생깁니다. 원문과 수정안을 나란히 보여 주고 문장이 바뀌면 이전 승인을 해제하도록 만들었습니다.</p><a href="https://dayainow.github.io/ai-got-kinder/">예제 체험</a> · <a href="https://github.com/dayainow/ai-got-kinder/blob/d72a8b4ed4b939333ab02006c47a56f902228ab4/src/review.mjs#L19-L29">승인 로직</a> · <a href="https://github.com/dayainow/ai-got-kinder/blob/d72a8b4ed4b939333ab02006c47a56f902228ab4/test/review.test.mjs#L24-L27">테스트</a></td>
</tr>
<tr>
<td width="34%" align="center"><a href="https://github.com/dayainow/folio/blob/main/docs/agents.md#한국어"><img src="https://raw.githubusercontent.com/dayainow/folio/main/screenshots/projects-dashboard.png" width="226" alt="Folio 프로젝트 대시보드"></a></td>
<td><strong><a href="https://github.com/dayainow/folio">Folio</a></strong> · MCP 일정 비교<p>1월 14일 출시를 앞두고 QA 담당자가 자리를 비운 예시입니다. 기존 담당자가 가능한 18~19일과 동료가 맡을 수 있는 12~13일을 비교하고, 실제 배정은 팀이 결정하도록 했습니다.</p><a href="https://github.com/dayainow/folio/blob/main/docs/agents.md#한국어">시연 방법</a> · <a href="https://github.com/dayainow/folio/blob/a0149091f6ed92076b5c3c1e873a894002639066/src/mcp/wbs-options.ts#L70-L105">일정 계산</a> · <a href="https://github.com/dayainow/folio/blob/a0149091f6ed92076b5c3c1e873a894002639066/src/mcp/agent-demo.test.ts#L22-L34">테스트</a></td>
</tr>
<tr>
<td width="34%" align="center"><a href="https://github.com/dayainow/youthrx-app#readme"><img src="https://raw.githubusercontent.com/dayainow/youthrx-app/main/images/screen_intro.png" width="46%" alt="청년정책 처방전 시작 화면"> <img src="https://raw.githubusercontent.com/dayainow/youthrx-app/main/images/screen_result_v2.png" width="46%" alt="맞춤 청년정책 결과 화면"></a></td>
<td><strong><a href="https://github.com/dayainow/youthrx-app">청년정책 처방전</a></strong> · 축제 키오스크<p>마포청년축제에서 약 80명이 체험했습니다. 태블릿의 청년정책 추천 결과를 휴대폰에 전달하는 QR 기능을 만들고, 응답 조합 5,120개로 결과 복원을 자동 검증했습니다.</p><a href="https://github.com/dayainow/youthrx-app#readme">화면 보기</a> · <a href="https://github.com/dayainow/youthrx-app/blob/5db164798d81ecd5715642be50b6a90227ff1016/src/engine/qr.ts#L15-L54">QR 구현</a> · <a href="https://github.com/dayainow/youthrx-app/blob/5db164798d81ecd5715642be50b6a90227ff1016/scripts/check-coverage.ts#L17-L49">테스트</a></td>
</tr>
</table>

<a name="projects-with-private-code"></a>

## 코드가 비공개인 프로젝트

| 프로젝트 | 직접 맡은 부분 |
| :--- | :--- |
| **OlaLab**<br>Next.js · NestJS | 도구 탐색 화면을 만들고 커뮤니티 데이터와 연결했습니다. 하려는 일에 맞는 AI 도구를 찾고 실습까지 이어 갈 수 있습니다. [서비스 열기](https://www.olalab.kr/ko) |
| **메모빌**<br>Expo · Three.js | Expo 감정 일기와 3D 마을을 연결했습니다. 일기를 쓰면 그날의 기분에 따라 날씨와 주민 반응이 달라집니다. [마을 체험](https://prototype-web-eosin.vercel.app/) |
| **Critter**<br>UX 리서치 | 출시 전 AI 테스터가 첫 화면에서 가입 과정을 따라가며 어디서 막혔는지 근거와 함께 보고서로 남기는 흐름을 설계했습니다. [기획 소개](./personal-projects.md#웹-서비스) |

<a name="all-public-repositories"></a>

## 분야별 공개 저장소 42개

[AI 검색](#ai-검색검토) · [업무 관리](#프로젝트-관리업무-시스템) · [앱·서비스](#생활-서비스모바일게임) · [디자인·협업](#디자인-구현팀-협업) · [UI 테스트](#ui-테스트보안) · [모바일 연동](#모바일-연동출시) · [성능·배포](#성능분석배포) · [기록](#프로필기록)

<a name="ai-and-data"></a>

### AI 검색·검토

| 프로젝트 | 사용자가 확인할 수 있는 것 |
| :--- | :--- |
| **[AI Got Kinder](https://github.com/dayainow/ai-got-kinder)**<br><sub>Claude · Codex</sub> | 원문과 AI 수정안을 대조해 새로 생긴 약속이나 사과, 기한을 찾습니다. |
| **[Enterprise AI Sandbox](https://github.com/dayainow/enterprise-ai-sandbox)**<br><sub>Python</sub> | 청구 100개 중 입고 80개가 보일 때, 조회가 끝났으면 20개 부족으로 판정하고 중단됐으면 재조회를 요청합니다. [90초 시연](https://github.com/dayainow/enterprise-ai-sandbox#90-second-walkthrough) · [조회 중단 테스트](https://github.com/dayainow/enterprise-ai-sandbox/blob/3aaa3f0144c04f009220ebdd43ee760168f80290/tests/test_match.py#L66-L83) |
| **[Evidence Triage Plugin](https://github.com/dayainow/samil-pwc-evidence-triage-plugin)**<br><sub>Codex · Python</sub> | 감사 조서 작성 전에 누락된 승인 자료와 거래 증빙 간 불일치를 찾는 해커톤 시제품입니다. |
| **[CorpBrain](https://github.com/dayainow/corp-brain)**<br><sub>Ollama · pgvector</sub> | 사용자 권한에 맞는 사내 문서를 검색하고 답변에서 근거 문서까지 따라갑니다. |
| **[Obsidian Chat Bot](https://github.com/dayainow/obsidian_chat_bot)**<br><sub>TypeScript · RAG</sub> | 로컬 Obsidian 노트를 색인하고 질문과 관련된 문단을 찾아 답변에 활용합니다. |
| **[HarnessHub](https://github.com/dayainow/harness-hub)**<br><sub>Next.js · NestJS</sub> | AI 에이전트 도구를 도입하기 전에 지원 모델, 평가 결과, 라이선스를 비교합니다. [라이선스 표시](https://github.com/dayainow/harness-hub/blob/959bedab4cd55eca39069aa27f176d770e885b99/client_front/src/components/LicenseBadge.tsx#L1-L42) |
| **[마음길잡이](https://github.com/dayainow/mind-guide-mcp)**<br><sub>Python · FastMCP</sub> | 카카오 PlayMCP에서 지역과 상황에 맞는 상담기관과 복지제도를 찾습니다. |

<a name="web-products"></a>

### 프로젝트 관리·업무 시스템

| 프로젝트 | 업무 흐름 |
| :--- | :--- |
| **[Folio](https://github.com/dayainow/folio)**<br><sub>Next.js · MCP</sub> | 칸반과 간트에서 같은 작업을 편집하고 일정 변경이 후속 작업에 미치는 영향을 비교합니다. |
| **[Beacon](https://github.com/dayainow/beacon-project-os)**<br><sub>Node.js · SQLite</sub> | 프로젝트 폴더와 Git 이력에서 빠진 산출물을 찾고 작업 과정을 문서로 남깁니다. |
| **[Goodz](https://github.com/dayainow/goodz)**<br><sub>React · Express</sub> | 단계별 업무를 지정하고 프로젝트를 진행·보류·종료한 이유와 근거를 기록합니다. |
| **[CARE ID](https://github.com/dayainow/care-id-dpp-platform)**<br><sub>TypeScript</sub> | 의류의 생산·유통 이력을 디지털 제품 여권과 브랜드 관리 화면에서 확인하는 시뮬레이션입니다. |

<a name="mobile-and-interactive-apps"></a>

### 생활 서비스·모바일·게임

| 프로젝트 | 사용 경험 |
| :--- | :--- |
| **[청년정책 처방전](https://github.com/dayainow/youthrx-app)**<br><sub>React · TypeScript</sub> | 공용 태블릿에서 질문에 답하고 내게 맞는 청년정책을 QR로 휴대폰에 가져갑니다. |
| **[오늘의 도서관](https://github.com/dayainow/today-library)**<br><sub>Expo · 공공데이터</sub> | 현재 문을 연 도서관을 가까운 순으로 찾고 자주 가는 곳을 저장합니다. [앱 열기](https://today-library-sigma.vercel.app/) |
| **[0원의품격](https://github.com/dayainow/zero-won-poomgyeok)**<br><sub>Expo · 공공데이터</sub> | 무료 전시와 공연, 도서관 행사를 한곳에서 찾습니다. |
| **[자람이](https://github.com/dayainow/zarami)**<br><sub>Next.js · React Flow</sub> | 채용 공고에 반복해서 등장하는 기술을 학습 지도로 만들고 퀘스트로 진도를 확인합니다. |
| **[모아몬](https://github.com/dayainow/lorehatch)**<br><sub>JavaScript · PWA</sub> | 집중하는 동안 도트 펫을 키우고 성장 단계를 열어 갑니다. [30초 체험](https://dayainow.github.io/lorehatch/?lang=ko&mode=demo) |
| **[인류애협회](https://github.com/dayainow/humanity-association)**<br><sub>Next.js · Zustand</sub> | 일상에서 겪은 작은 친절을 익명으로 나누는 커뮤니티 게시판입니다. |
| **[클래스지누 시안](https://github.com/dayainow/classjinu-mockup)**<br><sub>HTML</sub> | 학점은행제 상담 사이트의 첫 화면 시안 세 가지를 비교할 수 있습니다. |
| **[On-It](https://github.com/dayainow/On-It)**<br><sub>TypeScript</sub> | 고민을 정리하고 상담사를 찾는 서비스입니다. [원본 프로젝트](https://github.com/josuhun0613/On-It)의 포크입니다. |

<a name="developer-tools"></a>

### 디자인 구현·팀 협업

| 프로젝트 | 도구가 만드는 결과 |
| :--- | :--- |
| **[Figma-to-Code Harness](https://github.com/dayainow/figma-to-code-harness)**<br><sub>React · Tailwind</sub> | Figma Auto Layout의 방향·간격·정렬 규칙을 React TSX와 Tailwind 클래스로 변환합니다. |
| **[Figma Publish Harness](https://github.com/dayainow/figma-publish)**<br><sub>Figma MCP · Next.js</sub> | Figma 디자인을 Next.js 화면으로 옮기고 구현 결과를 다시 Figma에 반영하는 절차를 정리했습니다. |
| **[Component Harness](https://github.com/dayainow/component-harness)**<br><sub>Vite · React</sub> | 페이지에 연결하기 전에 컴포넌트를 따로 띄워 상태별 화면을 비교합니다. |
| **[Frontend Collab Kit](https://github.com/dayainow/frontend-collab-kit)**<br><sub>ESLint · Husky</sub> | 팀 템플릿으로 컴포넌트를 만들고 커밋 전에 공통 포맷과 린트 규칙을 검사합니다. |
| **[3-Layer Harness](https://github.com/dayainow/3-layer-harness)**<br><sub>Shell · Hooks</sub> | 공통 지침과 자동 검사 훅, 역할별 에이전트를 새 프로젝트에 적용하는 템플릿입니다. |
| **[Frontend Agent Orchestrator Kit](https://github.com/dayainow/frontend-agent-orchestrator-kit)**<br><sub>React · Next.js</sub> | 화면 구현부터 모의 데이터 준비, 테스트, 배포 확인까지 에이전트별로 역할을 나눕니다. |

<a name="ui-testing"></a>

### UI 테스트·보안

| 프로젝트 | 재현하는 상황 |
| :--- | :--- |
| **[AI Test Guard](https://github.com/dayainow/ai-test-guard)**<br><sub>Vitest · Playwright</sub> | 단위 테스트, Storybook 화면 비교, 브라우저 시나리오로 UI 변경을 세 단계에서 검증합니다. |
| **[Form Validation Harness](https://github.com/dayainow/form-validation-harness)**<br><sub>React Hook Form</sub> | 입력 과정을 재생해 조건부 필드가 언제 필수로 바뀌고 오류가 발생하는지 찾습니다. |
| **[Auth Permission Harness](https://github.com/dayainow/auth-permission-harness)**<br><sub>TypeScript</sub> | 브라우저에서 역할과 소속 기관을 바꿔 사용자별 메뉴와 페이지 접근 범위를 확인합니다. |
| **[Audio Player Harness](https://github.com/dayainow/audio-player-harness)**<br><sub>React · HLS</sub> | 샘플 음원과 잘못된 주소를 주입해 플레이어 상태와 오류 처리 화면을 확인합니다. |
| **[Frontend Security Harness](https://github.com/dayainow/frontend-security-harness)**<br><sub>JSDOM · MSW</sub> | 배포 전에 모의 브라우저 환경에서 프론트엔드 보안 정책 준수 여부를 검사합니다. |

<a name="mobile-integration"></a>

### 모바일 연동·출시

| 프로젝트 | 기기·네트워크 동작 |
| :--- | :--- |
| **[WebView Bridge Harness](https://github.com/dayainow/webview-bridge-harness)**<br><sub>Flutter · Next.js</sub> | 브라우저에서 Flutter 앱의 결제 성공·취소·실패 응답을 재현해 웹 화면을 비교합니다. [결제 처리 코드](https://github.com/dayainow/webview-bridge-harness/blob/a4c4c7fdbcaec1b1a5623fc2ff4ad47eccc6d2d3/public/webview-bridge-mock.js#L120-L131) |
| **[Mobile Permission Harness](https://github.com/dayainow/mobile-permission-harness)**<br><sub>TypeScript</sub> | 카메라와 위치 권한을 허용·거부·차단했을 때 앱이 보여 주는 화면을 확인합니다. |
| **[Deep Link Harness](https://github.com/dayainow/deep-link-harness)**<br><sub>TypeScript</sub> | 외부 링크가 올바른 앱 화면으로 이동하고 필요한 값을 전달하는지 확인합니다. |
| **[Offline Sync Harness](https://github.com/dayainow/offline-sync-harness)**<br><sub>TypeScript</sub> | 오프라인에서 요청을 대기열에 저장하고 연결이 복구되면 순서대로 다시 전송합니다. |
| **[Expo Release Harness](https://github.com/dayainow/expo-release-harness)**<br><sub>Expo · EAS</sub> | 스토어 제출 전에 앱 식별자와 빌드 프로필, 업데이트 설정이 서로 맞는지 검사합니다. |

<a name="engineering-labs"></a>

### 성능·분석·배포

| 프로젝트 | 측정·검증 대상 |
| :--- | :--- |
| **[Web Vitals RUM Harness](https://github.com/dayainow/web-vitals-rum-harness)**<br><sub>Next.js · Web Vitals</sub> | 실제 방문자의 로딩 속도, 응답성, 화면 밀림을 페이지와 기기별로 수집합니다. |
| **[Web Performance Audit Skill](https://github.com/dayainow/web-performance-audit-skill)**<br><sub>Lighthouse</sub> | Lighthouse 보고서에서 병목을 찾고 수정 전후의 측정값을 비교합니다. |
| **[Frontend Performance Lab](https://github.com/dayainow/frontend-performance-lab)**<br><sub>Vite · Webpack</sub> | 빌드 도구별 번들 크기와 차트 라이브러리별 렌더링 비용을 비교합니다. |
| **[GA Analytics Harness](https://github.com/dayainow/ga-analytics-harness)**<br><sub>GA4 · MSW</sub> | GA4 이벤트 이름과 전송 값이 기획 명세와 일치하는지 CI에서 검사합니다. |
| **[CI/CD Harness](https://github.com/dayainow/ci-cd-harness)**<br><sub>GitHub Actions</sub> | 기존 빌드·테스트·배포 명령을 실행하고 단계별 결과를 하나의 보고서로 모읍니다. |

<a name="profile-and-notes"></a>

### 프로필·기록

| 프로젝트 | 수록 내용 |
| :--- | :--- |
| **[dayainow](https://github.com/dayainow/dayainow)**<br><sub>Markdown</sub> | 한영 포트폴리오와 Python 실험, 모바일 게임 등 아래의 프로젝트 7개를 담았습니다. |
| **[프로필 백업](https://github.com/dayainow/profile-repo-backup)**<br><sub>Markdown</sub> | 포트폴리오 개편 전의 GitHub 프로필을 보관한 저장소입니다. |

<a name="inside-this-repo"></a>

## 프로필 저장소 안의 프로젝트

| 프로젝트 | 살펴볼 기능 |
| :--- | :--- |
| **[Agent Blackbox](https://github.com/dayainow/dayainow/tree/main/agent-blackbox)** | 입고 조회 실패를 재생하고 응답 하나를 바꿔 에이전트의 판정이 언제 달라지는지 추적합니다. [90초 시연](https://github.com/dayainow/dayainow/blob/main/agent-blackbox/README.md#90-second-walkthrough) |
| **[One Thin Slice](https://github.com/dayainow/dayainow/tree/main/one-thin-slice)** | 목록에서 숨긴 시간대를 직접 예약할 수 있었던 문제를 재현하고 회귀 테스트로 수정 결과를 확인합니다. [90초 시연](https://github.com/dayainow/dayainow/blob/main/one-thin-slice/README.md#90-second-walkthrough) |
| **[Aurora](https://github.com/dayainow/dayainow/tree/main/aurora-w05)** | 주문 수락 전 설비와 납기를 비교하고 조건이 바뀌면 기존 승인을 무효화합니다. |
| **[Inquiry Desk](https://github.com/dayainow/dayainow/tree/main/inquiry-desk)** | 문의 원문과 요구사항, 다시 물어볼 내용을 구분하고 상담 상태를 관리합니다. |
| **[API Layer Codegen MCP](https://github.com/dayainow/dayainow/tree/main/api-layer-codegen-mcp)** | API 명세를 읽어 TypeScript 타입과 Zod 스키마, TanStack Query 훅을 생성합니다. |
| **[Capsule Chess](https://github.com/dayainow/dayainow/tree/main/capsule-chess)** | 5×5 체스판에서 리그 상대와 대결하고 매일 새 퍼즐을 풉니다. [플레이](https://dayainow.github.io/dayainow/) |
| **[Mini Chess](https://github.com/dayainow/dayainow/tree/main/minichess-prototype)** | 초기 웹 프로토타입에서 작은 체스판과 기물 배치를 시험합니다. |

[분야별 목차](#분야별-공개-저장소-42개) · [저장소 연표](./PROJECTS.md#github-timeline--2026) · [연락처](https://candid-blini-c6f102.netlify.app/#contact) · [Skill Step Labs](https://github.com/skill-step-labs) · [공개 프로젝트 문의](https://github.com/dayainow/dayainow/issues)
