# dayainow · Personal Projects

**React·TypeScript를 주력으로 웹·모바일과 AI 관련 서비스를 개발하는 프론트엔드 중심 풀스택 개발자입니다.**
기획부터 디자인, UI·API 구현, QA와 배포까지 연결하고, 그 과정에서 반복되는 작업을 개발 도구와 재사용 가능한 템플릿으로 정리합니다.

[포트폴리오 사이트](https://candid-blini-c6f102.netlify.app/) · [프로젝트 상세 문서](./personal-projects.md) · [문의](https://github.com/dayainow/dayainow/issues)

## 프로젝트

웹 서비스, 모바일 앱, MCP 및 개발 도구를 분야별로 정리했습니다.

<!-- agent-blackbox:start -->
### AX 실험 · 에이전트 신뢰성

[**Agent Blackbox**](./agent-blackbox/README.md) · Python 표준 라이브러리

청구 100개 중 80개만 보일 때 실제 부족과 조회 중단을 어떻게 구별할까?
합성 입고 기록을 오프라인에서 재생하고, 두 번째 조회 응답 하나가 판정에 미치는 영향을 추적했습니다.
같은 판정으로 끝난 두 기록에서 중복 전표도 구분했습니다.

[90초 시연](./agent-blackbox/README.md#90-second-walkthrough) · [실행 결과](./agent-blackbox/evidence/report.txt) · [5가지 가정 비교](./agent-blackbox/evidence/sensitivity.md) · [한국어 실습](./agent-blackbox/LAB.ko.md)
<!-- agent-blackbox:end -->

### MCP 서버

| 프로젝트 | 한 줄 소개 | 역할·기술 | 링크 |
| --- | --- | --- | --- |
| [**마음길잡이**](https://github.com/dayainow/mind-guide-mcp) | 카카오 PlayMCP 등록 — 카카오톡 한 마디로 정신건강복지센터·복지제도 연결, 위기 시 즉시 연락처 안내 | Python · FastMCP · 공공데이터 · Render · 카카오 PlayMCP | [GitHub](https://github.com/dayainow/mind-guide-mcp) · [PlayMCP](https://playmcp.kakao.com) |
| [**API Layer Codegen MCP**](https://github.com/dayainow/dayainow/tree/main/api-layer-codegen-mcp) | OpenAPI 탐지 → TypeScript/Zod/TanStack Query API 레이어 생성까지 stdio 하네스로 검증하는 MCP 서버 | TypeScript · MCP · OpenAPI · Zod · TanStack Query | [소스](https://github.com/dayainow/dayainow/tree/main/api-layer-codegen-mcp) |

### 웹 서비스

| 프로젝트 | 한 줄 소개 | 역할·기술 | 링크 |
| --- | --- | --- | --- |
| [**Aurora · 공급 약속 검토실**](https://github.com/dayainow/dayainow/tree/main/aurora-w05) | 삼일PwC AX 인재전쟁 W05 참가 — 고객별 납기 검증·설비/수락 물량 대안 비교 → AI 검토 → 모의 승인·부서 작업. 조건 변경 시 승인 무효화 | 기획·구현·QA / Python · SQLite · JavaScript · Codex | [README·실행·검증](https://github.com/dayainow/dayainow/tree/main/aurora-w05) · v3 |
| [**청년정책 처방전**](https://github.com/dayainow/youthrx-app) | 오프라인 마포청년축제 부스 운영(80여 명 체험) — 맞춤형 청년정책 약봉투 처방 진단 앱 | React · Vite · TypeScript · Tailwind | [GitHub](https://github.com/dayainow/youthrx-app) |
| [**CorpBrain**](https://github.com/dayainow/corp-brain) | RBAC 기반 로컬 RAG 사내 문서 챗봇 — 문서 트리 탐색·Slack 연동·품질 게이트(Hit@3 80%)·옵션형 Cross-encoder 리랭킹 | Next.js · Ollama · AI SDK · PgVector · Redis | [GitHub](https://github.com/dayainow/corp-brain) |
| [**OlaLab**](https://github.com/dayainow/ola) | 100+ AI 도구 큐레이션·커뮤니티 플랫폼 | Next.js · NestJS · Prisma · Supabase | [GitHub](https://github.com/dayainow/ola) |
| [**HarnessHub**](https://github.com/dayainow/harness-hub) | AI 에이전트·하네스 **발견·평가·설치** 카탈로그 (3D UI, CLI) | Next.js · NestJS · R3F · Redis | [GitHub](https://github.com/dayainow/harness-hub) |
| [**Folio**](https://github.com/dayainow/folio) | 일지·문서·칸반·프로세스를 한 화면에서 연결하는 **local-first 개발자 워크스페이스** — Writing-first UI · `[[위키링크]]` 그래프 · MCP 자동기록 · Beacon 연동 | Next.js · React · TypeScript · Supabase · MCP | [GitHub](https://github.com/dayainow/folio) · v1.7.0 |
| [Zarami](https://zarami-iota.vercel.app/) | 실제 채용 데이터 기반 AI 커리어 로드맵 및 퀘스트 가이드 플랫폼 (개인화 스킬 트리·GitHub 잔디 연동 인증) | Next.js · TypeScript · Supabase · React Flow · Gemini & Groq | [GitHub](https://github.com/dayainow/zarami) · [v1.0](https://zarami-iota.vercel.app/) |
| [**Beacon**](https://github.com/dayainow/beacon-project-os) | 프로젝트 폴더의 파일·Git을 자동 관찰해 부족한 근거, P0–P4 Gate, 산출물·변경 이력을 보여주고 Project Book으로 남기는 **로컬 우선 Project Navigation OS** | TypeScript · Node.js · SQLite · esbuild · pnpm | [GitHub](https://github.com/dayainow/beacon-project-os) · [v0.2.0](https://github.com/dayainow/beacon-project-os/releases/tag/v0.2.0) |
| [**Critter**](https://github.com/dayainow/critter) | AI 행동 에이전트 크루가 웹 랜딩페이지와 온보딩을 출시 전에 점검하고 행동 근거를 Mission Report로 정리하는 사전 검증 플랫폼 | Product Planning · UX Research · AI Agent Design | [GitHub](https://github.com/dayainow/critter) |
| [**Goodz**](https://github.com/dayainow/goodz) | 기획→배포를 Template·Project Run·Stage·Task·GO/HOLD/KILL Gate·증거·감사 이력으로 관리하는 **Process Control Plane**. Commerce와 Internal Service는 이식성 Reference | TypeScript · Turborepo · React · Express · SQLite · GHA CI | [GitHub](https://github.com/dayainow/goodz) |
| [**Astra Forge · 아스트라포지**](https://github.com/dayainow/dayainow/tree/main/inquiry-desk) | 문의 데스크(Inquiry Desk) — 문의 원문·요구사항·확인 질문 분리, 상담 상태 관리, JSON 백업·검증·중복 복원 방지 | 기획·UI·검증·QA / Vanilla JS · HTML · CSS · Node.js | [README·아키텍처·스크린샷](https://github.com/dayainow/dayainow/tree/main/inquiry-desk) |

### 모바일 · 인터랙션

| 프로젝트 | 한 줄 소개 | 역할·기술 | 링크 |
| --- | --- | --- | --- |
| [**모아몬 (Moamon)**](https://github.com/dayainow/lorehatch) | 알을 부화시키고 집중 시간과 함께 도트 친구를 키우는 **local-first 펫 정원** — 30종(60가지 모습)·5개 서식지·친구 이야기 15편·추억 수첩·macOS 바탕화면 파트너 | JavaScript · PWA · Swift (macOS) | [GitHub](https://github.com/dayainow/lorehatch) · [**알파 체험**](https://dayainow.github.io/lorehatch/) |
| [**캡슐체스 (Capsule Chess)**](https://github.com/dayainow/dayainow/tree/main/capsule-chess) | 5×5 체스를 몬스터 배틀 RPG 감성으로 만든 모바일 앱. 캡슐 리그 20단계 · 오늘의 퍼즐 · 퍼즐 도장 120문제 · 폰 진화 · 배지·업적 | Expo · React Native | [소스·README](https://github.com/dayainow/dayainow/tree/main/capsule-chess) · 스토어 출시 준비 중 |
| [**오늘의 도서관**](https://github.com/dayainow/today-library) | 전국 공공도서관 **지금 열린 곳** 검색·즐겨찾기·길찾기 | Expo · TypeScript · Vercel API | [**배포**](https://today-library-sigma.vercel.app) |
| [**0원의품격**](https://github.com/dayainow/zero-won-poomgyeok) | 0원 문화행사·전시 정보 앱 | Expo · TypeScript · Vercel API | [**배포**](https://zero-won-poomgyeok.vercel.app) |
| [**메모빌**](https://github.com/dayainow/memoville) | 감정 일기 → **3D 마을** 성장 인터랙션 | Expo · Three.js · R3F | [**프로토타입**](https://prototype-web-eosin.vercel.app) |

---

## 구현 역량

```text
Frontend     TypeScript · React · Next.js · Tailwind · Zustand · TanStack Query
             복잡한 폼·권한·전역 상태 · 반응형 UI · Storybook/격리 개발 패턴

Mobile       Expo · React Native · EAS · 위치·검색·오프라인 즐겨찾기

Backend      NestJS · Node.js · Prisma · Supabase · Vercel Serverless · Redis · PgVector

Delivery     GitHub Actions(CI/CD) · Vercel 배포 · SEO/OG · Rate Limiting

AI Workflow  Cursor · MCP · Figma MCP · 역할 분리 에이전트 · Skill/Rule 표준화 · RAG 품질 게이트(Hit@K)
```

| 영역 | 실무에서 하는 일 |
| --- | --- |
| **프론트엔드** | B2C/B2B UI 구현, 디자인 시스템 연동, 성능·접근성 개선 |
| **풀스택** | API 설계·연동, DB 스키마, 인증·권한, 배포 파이프라인 |
| **AI 활용** | 코드 생성기가 아닌 **검증 가능한 워크플로**로 운영 (역할·게이트·재현) · **MCP 서버 직접 개발·배포** |
| **도구화** | 반복 작업을 npm 패키지·GHA 워크플로·Cursor Skill로 추출 |

---

<!-- one-thin-slice:start -->
## 역량 개발

### [One Thin Slice](./one-thin-slice/README.md) · 요구가 바뀔 때 무엇을 다시 만들었나

첫 시연에서는 한 사람이 빈 시간을 보고 회의실을 예약한 뒤 결과를 확인했습니다. 이후 저장 방식을 메모리에서 SQLite로 바꾸고 두 사람이 동시에 10시를 신청하게 했습니다. 결과는 **성공 1건, 중복 안내 1건, 저장 1행**이었습니다.

**점검 시간인 11시를 목록에서 숨기면 예약도 막힐까요?** 목록만 바꾼 실험에서는 기존 테스트 6개가 모두 통과했지만 11시를 직접 신청하면 예약됐습니다. 직접 신청을 검사하는 테스트를 추가하고 조회와 신청에 같은 점검 규칙을 적용했습니다. 이때 저장 코드는 그대로 유지했습니다.

기본 브랜치(`main`)를 내려받은 뒤 저장소 최상위 폴더에서 Python 3.9 이상으로 실행하세요.

```sh
cd one-thin-slice && python3 -B demo.py
```

[90초 시연](./one-thin-slice/README.md#90-second-walkthrough) · [변경 전후 비교](./one-thin-slice/LAB.ko.md) · [실행 결과](./one-thin-slice/evidence/final.txt) · [복사용 업무 양식](./one-thin-slice/ONE_DEPTH.md)
<!-- one-thin-slice:end -->

---

## 오픈소스 — 개발 자동화 & 워크플로

제품 개발 중 만들어 검증한 도구입니다. 팀에 **이식 가능한 패키지·템플릿** 형태로 공개합니다.

### 배포 · 품질

| 프로젝트 | 소개 |
| --- | --- |
| [**CI/CD Harness**](https://github.com/dayainow/ci-cd-harness) | `build → test → deploy` 표준화, GHA Summary·HTML 리포트·Slack/Discord 알림 |
| [**Frontend Agent Orchestrator Kit**](https://github.com/dayainow/frontend-agent-orchestrator-kit) | 기획/디자인 → 컴포넌트 → Mocking → 테스트 → 배포 검증을 묶는 프론트엔드 AI 에이전트 하네스 · 실전 적용: [Goodz Process Control Plane](https://github.com/dayainow/goodz) |
| [**Frontend Collab Kit**](https://github.com/dayainow/frontend-collab-kit) | 팀 단위 ESLint/Prettier/Husky + 컴포넌트 스캐폴딩 CLI |

### AI 협업 · 디자인 연동

| 프로젝트 | 소개 |
| --- | --- |
| [**Figma-to-Code Harness**](https://github.com/dayainow/figma-to-code-harness) | Figma REST API Node → TypeScript React AST 파이프라인 & Webhook 자동 PR & 4대 업계 엔진(Figma Code Connect, Visual Copilot, Locofy, MCP AST) 샌드박스 |
| [**Figma Publish Harness**](https://github.com/dayainow/figma-publish) | Figma ↔ Next.js **양방향** 퍼블·동기화 (Skill · Rule · MCP 순서 표준화) |
| [**Role-Based AI Harness**](https://github.com/dayainow/ai-agent-harness-methodology) | planner → 설계 → 구현 → QA **역할·핸드오프** 방법론 |
| [**3-Layer Harness**](https://github.com/dayainow/3-layer-harness) | Hooks · 공유 지침 · 전문 에이전트 템플릿 |
| [**Web Performance Audit Skill**](https://github.com/dayainow/web-performance-audit-skill) | Lighthouse → 병목 진단 → 개선안 → 재검증 루프 |

### 프론트엔드 개발 · 검증

| 프로젝트 | 소개 |
| --- | --- |
| [**AI Test Guard**](https://github.com/dayainow/ai-test-guard) | 프론트엔드 테스트 **3층**(Vitest Unit · Storybook Visual · Playwright E2E + Stagehand AI E2E) 하이브리드 하네스 |
| [**Frontend Security Suite**](https://github.com/dayainow/frontend-security-harness) | 프론트엔드 **4대 보안(XSS, CSP, API Header, Storage)** 통합 검증 하네스 |
| [**Component Harness**](https://github.com/dayainow/component-harness) | UI **격리 샌드박스** — spec 기반 deterministic 검증 |
| [**Form Validation Harness**](https://github.com/dayainow/form-validation-harness) | 복잡한 폼 **Zod Chaos 주입** · 조건부 의존성 스위칭 · 타임머신 스냅샷 |
| [**GA Analytics Harness**](https://github.com/dayainow/ga-analytics-harness) | Notion GA4 명세 → `trackEvent` 코드 · MSW 캡처 · compliance · Husky/GHA 게이트 |
| [**Auth Permission Harness**](https://github.com/dayainow/auth-permission-harness) | 모노레포 **권한·기관 Mock** — 로그인 없이 RBAC UI 개발 |
| [**Audio Player Harness**](https://github.com/dayainow/audio-player-harness) | 전역 플레이어 상태 주입·MP3/HLS/에러 시나리오 검증 |
| [**WebView Bridge Harness**](https://github.com/dayainow/webview-bridge-harness) | Flutter WebView 브릿지 **브라우저 Mock** — 네이티브 없이 연동 개발 |
| [**Web Vitals RUM Harness**](https://github.com/dayainow/web-vitals-rum-harness) | 실사용자 LCP·INP·CLS·TTFB 수집 → Lighthouse 분석 연결 |

### 모바일 · 앱 개발 검증

| 프로젝트 | 소개 |
| --- | --- |
| [**Expo Release Harness**](https://github.com/dayainow/expo-release-harness) | Expo/EAS 빌드 · OTA 업데이트 · 스토어 배포 전 체크리스트 자동화 |
| [**Mobile Permission Harness**](https://github.com/dayainow/mobile-permission-harness) | 위치·카메라·알림·사진 접근 권한 Mock — 실제 디바이스 없이 상태별 UI 개발 |
| [**Deep Link Harness**](https://github.com/dayainow/deep-link-harness) | 앱 딥링크·Universal Link·App Link 라우팅 검증 |
| [**Offline Sync Harness**](https://github.com/dayainow/offline-sync-harness) | 오프라인 저장·재시도 큐·네트워크 복구 시 동기화 시나리오 검증 |

### 자동화 구성 방식 (요약)

업계 표준에 맞춰, 프로젝트마다 아래 층을 조합합니다.

```text
① AI 규칙      Cursor Skill · Rule · Prompt  (협업 순서·품질 게이트)
② 로컬 품질    Husky · ESLint · Prettier     (커밋 시)
③ UI 검증      Component Harness · Storybook · AI Test Guard (개발 중)
④ CI/CD        GitHub Actions · CI/CD Harness (push 후 build/test/deploy)
```

```text
제품 루프:  planner → domain-design → data-contract → implementation → qa-reviewer
디자인:     Figma MCP → metadata 재귀 → design_context → 코드 구현
성능:       RUM(실사용자) → Lighthouse(원인) → 코드 수정 → RUM(개선 확인)
```

---

## 기술 스택

```text
Language   TypeScript (주력), JavaScript, Python
Frontend   React, Next.js App Router, Tailwind CSS, Zustand, TanStack Query
Mobile     Expo, React Native, EAS Build
Backend    NestJS, Node.js, Prisma, Supabase, Vercel Serverless
3D / UX    Three.js, React Three Fiber, Framer Motion
Data       공공데이터 API, CDN 캐시, cron, seed fallback
Infra      Vercel, GitHub Actions, Redis, SEO/OG, JSON-LD
Dev / AI   Cursor, Claude, MCP, Figma MCP, Lighthouse, web-vitals
```

---

## 일하는 방식

```text
아이디어 → MVP → 실사용 검증 → 패턴 추출 → 오픈소스·다음 제품에 재사용
```

- **End-to-end**: 기획(PRD)·디자인(Figma)·UI·API·QA·배포·출시 준비까지 직접 수행 — [Goodz](https://github.com/dayainow/goodz)에서 Template·Task·Gate·증거·감사 이력으로 시스템화
- **프로토타입 우선**: 동작하는 제품 루프를 먼저 만들고 구조를 다듬음
- **품질 게이트**: 린트·테스트·CI를 코드와 함께 유지 — AI 산출물도 동일 기준 적용
- **UX**: 정보는 충실하되 화면은 과하지 않게 — 읽기 쉬운 인터페이스 지향

---


## 조직 랩 · Skill Step Labs

아키텍처·성능·보안 주제를 실습하는 프로젝트를 [Skill Step Labs](https://github.com/skill-step-labs)에 정리합니다. 아래 저장소에서 각 주제의 구현과 실습 내용을 확인할 수 있습니다.

| 도메인 카테고리 | 랩 레포지토리 (Public) | 핵심 다루는 주제 |
| --- | --- | --- |
| **🎨 Frontend & Web** | [**b2b-mes-admin-lab**](https://github.com/skill-step-labs/b2b-mes-admin-lab) | FSD Next.js 16, AG-Grid/Handsontable 대용량 그리드, Module Federation, BFF 게이트웨이, Zustand & TanStack Query |
| | [**frontend-performance-lab**](https://github.com/skill-step-labs/frontend-performance-lab) | Vite vs Webpack 빌드 최적화, Canvas(Chart.js) 대 SVG(D3), RN WebView 비동기 RPC 브릿지, PWA, App Store 파이프라인 |
| | [**frontend-coding-interview-lab**](https://github.com/skill-step-labs/frontend-coding-interview-lab) | IT 대기업 프론트엔드 코딩 테스트 & 자료구조/알고리즘 및 바닐라 JS/React 하드코딩 유닛 테스트 |
| | [**frontend-security-lab**](https://github.com/skill-step-labs/frontend-security-lab) | XSS DOMPurify 방어, CSRF & HTTP-Only SameSite Cookie 이중 토큰, CSP 헤더, CORS Preflight |
| **⚡ Fullstack & Backend** | [**fullstack-reliability-lab**](https://github.com/skill-step-labs/fullstack-reliability-lab) | HTTP Idempotency Key 멱등성 보장, Exponential Backoff + Jitter 재시도, 낙관적 락(Optimistic Lock), SWR 캐싱 |
| | [**backend-performance-lab**](https://github.com/skill-step-labs/backend-performance-lab) | Python FastAPI 비동기 서빙, PostgreSQL 커넥션 풀링, N+1 쿼리 차단, Redis 캐시 및 Stampede 방지 |
| **🐳 Infra & DevOps** | [**docker-infra-lab**](https://github.com/skill-step-labs/docker-infra-lab) | Multi-stage Dockerfile 최적화, Docker Compose 오케스트레이션, Nginx Reverse Proxy |
| **🧠 AI & Data Platform** | [**llm-rag-data-platform-lab**](https://github.com/skill-step-labs/llm-rag-data-platform-lab) | RAG(검색 증강 생성), ChromaDB/FAISS 벡터 스토어, 코사인 유사도 검색, AWS Bedrock Claude 3.5 파이프라인 |
| | [**ai-product-patterns-lab**](https://github.com/skill-step-labs/ai-product-patterns-lab) | SSE(Server-Sent Events) 실시간 토큰 스트리밍, AI Provider Fallback 서킷 브레이커, Token Rate Limiter |
| **📱 Mobile Native** | [**android-architecture-lab**](https://github.com/skill-step-labs/android-architecture-lab) | Android Clean Architecture 3계층, MVI (Model-View-Intent), Jetpack Compose, Kotlin Coroutines / StateFlow |

---

<div align="center">

📫 문의: [GitHub Issues](https://github.com/dayainow/dayainow/issues)

</div>
