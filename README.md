![Daeui Hong · 홍대의 — Frontend, AI products and developer tools](./pastelwhale.png)

[한국어](./README.ko.md) · [Selected work](#user-content-selected-work) · [Private projects](#user-content-projects-with-private-source-code) · [42 repositories](#user-content-42-public-repositories-by-topic) · [7 more projects](#user-content-inside-this-repository) · [Contact](https://candid-blini-c6f102.netlify.app/#contact)

**I’m Daeui Hong, a frontend engineer with 4+ years of experience.** I build web and mobile products with React, TypeScript and Flutter. Lately I’ve been building tools that let people review an AI agent’s work before acting on it.

**10–15s → 3–5s** from tapping Play to the player opening. I parallelized file downloads in Flutter and preloaded media in the WebView. [More work experience](./PROJECTS.md#work-experience)

<a name="featured-projects"></a>

## Selected work

<table>
<tr>
<td width="34%" align="center"><a href="https://dayainow.github.io/ai-got-kinder/"><img src="https://raw.githubusercontent.com/dayainow/ai-got-kinder/main/media/en-home.png" width="226" alt="Original message and suggested rewrite"></a></td>
<td><strong><a href="https://github.com/dayainow/ai-got-kinder">AI Got Kinder</a></strong> · AI writing assistant<p>A rewrite turned “maybe next week” into a promise. I built a side-by-side review that ties approval to the exact draft. Change the draft and it needs a fresh review.</p><a href="https://dayainow.github.io/ai-got-kinder/">Try three examples</a> · <a href="https://github.com/dayainow/ai-got-kinder/blob/d72a8b4ed4b939333ab02006c47a56f902228ab4/src/review.mjs#L19-L29">Review logic</a> · <a href="https://github.com/dayainow/ai-got-kinder/blob/d72a8b4ed4b939333ab02006c47a56f902228ab4/test/review.test.mjs#L24-L27">Tests</a></td>
</tr>
<tr>
<td width="34%" align="center"><a href="https://github.com/dayainow/folio/blob/main/docs/agents.md"><img src="https://raw.githubusercontent.com/dayainow/folio/main/screenshots/projects-dashboard-en.png" width="226" alt="Folio project dashboard"></a></td>
<td><strong><a href="https://github.com/dayainow/folio">Folio</a></strong> · Project scheduling with MCP<p>Can we launch on Jan 14? In this demo, the QA owner’s first opening is Jan 18. My planner finds a teammate who could cover Jan 12–13 and compares the two schedules.</p><a href="https://github.com/dayainow/folio/blob/main/docs/agents.md">Run the example</a> · <a href="https://github.com/dayainow/folio/blob/a0149091f6ed92076b5c3c1e873a894002639066/src/mcp/wbs-options.ts#L70-L105">Scheduling logic</a> · <a href="https://github.com/dayainow/folio/blob/a0149091f6ed92076b5c3c1e873a894002639066/src/mcp/agent-demo.test.ts#L22-L34">Tests</a></td>
</tr>
<tr>
<td width="34%" align="center"><a href="https://github.com/dayainow/youthrx-app#readme"><img src="https://raw.githubusercontent.com/dayainow/youthrx-app/main/images/screen_intro.png" width="46%" alt="YouthRx kiosk welcome screen"> <img src="https://raw.githubusercontent.com/dayainow/youthrx-app/main/images/screen_result_v2.png" width="46%" alt="Personalized program recommendations"></a></td>
<td><strong><a href="https://github.com/dayainow/youthrx-app">YouthRx</a></strong> · Festival kiosk<p>About 80 festival visitors tried the youth program finder. I built the QR handoff and tested 5,120 answer combinations to check that each link restores the same recommendations.</p><a href="https://github.com/dayainow/youthrx-app#readme">See the screens</a> · <a href="https://github.com/dayainow/youthrx-app/blob/5db164798d81ecd5715642be50b6a90227ff1016/src/engine/qr.ts#L15-L54">QR handoff</a> · <a href="https://github.com/dayainow/youthrx-app/blob/5db164798d81ecd5715642be50b6a90227ff1016/scripts/check-coverage.ts#L17-L49">Tests</a></td>
</tr>
</table>

<a name="projects-with-private-code"></a>

## Projects with private source code

| Project | My contribution |
| :--- | :--- |
| **OlaLab**<br>Next.js · NestJS | I built the tool directory and connected it to community content. Visitors can start with a task, pick an AI tool and follow a guided exercise. [Explore OlaLab](https://www.olalab.kr/en) |
| **Memoville**<br>Expo · Three.js | I connected an Expo mood journal to a 3D village. A journal entry changes the weather and how villagers react. [Explore the village](https://prototype-web-eosin.vercel.app/) |
| **Critter**<br>UX research | I designed a pre-launch review in which AI testers walk through onboarding and document where they get stuck. [Planning notes in Korean](./personal-projects.md#웹-서비스) |

<a name="all-public-repositories"></a>

## 42 public repositories by topic

[AI](#user-content-ai-search--review) · [Planning](#user-content-planning--operations) · [Apps](#user-content-public-services--interactive-apps) · [Design](#user-content-design-to-code--team-workflows) · [Testing](#user-content-ui-testing--security) · [Mobile](#user-content-mobile-integration--release) · [Performance](#user-content-performance-analytics--delivery) · [Archive](#user-content-profile--archive)

<a name="ai-and-data"></a>

### AI search & review

| Project | What the user can verify |
| :--- | :--- |
| **[AI Got Kinder](https://github.com/dayainow/ai-got-kinder)**<br><sub>Claude · Codex</sub> | Compare a rewrite with the original to catch added promises, apologies or deadlines. |
| **[Enterprise AI Sandbox](https://github.com/dayainow/enterprise-ai-sandbox)**<br><sub>Python</sub> | An invoice says 100 and the query returns 80. A complete lookup confirms a shortfall. A timeout triggers a retry request. [90-second walkthrough](https://github.com/dayainow/enterprise-ai-sandbox#90-second-walkthrough) · [Timeout tests](https://github.com/dayainow/enterprise-ai-sandbox/blob/3aaa3f0144c04f009220ebdd43ee760168f80290/tests/test_match.py#L66-L83) |
| **[Evidence Triage Plugin](https://github.com/dayainow/samil-pwc-evidence-triage-plugin)**<br><sub>Codex · Python</sub> | Flag missing approvals and conflicting transaction records before drafting audit workpapers. Hackathon prototype. |
| **[CorpBrain](https://github.com/dayainow/corp-brain)**<br><sub>Ollama · pgvector</sub> | Search company documents by access level and follow citations from a chat answer to the source. |
| **[Obsidian Chat Bot](https://github.com/dayainow/obsidian_chat_bot)**<br><sub>TypeScript · RAG</sub> | Index a local Obsidian vault and rank passages from Markdown notes for a chat response. |
| **[HarnessHub](https://github.com/dayainow/harness-hub)**<br><sub>Next.js · NestJS</sub> | Compare agent frameworks by supported models, benchmark results and licenses before adopting one. [License labels](https://github.com/dayainow/harness-hub/blob/959bedab4cd55eca39069aa27f176d770e885b99/client_front/src/components/LicenseBadge.tsx#L1-L42) |
| **[Mind Guide MCP](https://github.com/dayainow/mind-guide-mcp)**<br><sub>Python · FastMCP</sub> | Look up nearby counseling centers and welfare programs through Kakao PlayMCP. |

<a name="web-products"></a>

### Planning & operations

| Project | Workflow |
| :--- | :--- |
| **[Folio](https://github.com/dayainow/folio)**<br><sub>Next.js · MCP</sub> | Edit the same task in Kanban and Gantt, then compare how a change affects dependent tasks. |
| **[Beacon](https://github.com/dayainow/beacon-project-os)**<br><sub>Node.js · SQLite</sub> | Read a local folder and Git history to find missing deliverables and compile a project record. |
| **[Goodz](https://github.com/dayainow/goodz)**<br><sub>React · Express</sub> | Define project stages, assign tasks and record why the team chose to proceed, pause or stop. |
| **[CARE ID](https://github.com/dayainow/care-id-dpp-platform)**<br><sub>TypeScript</sub> | Trace a garment through a simulated digital product passport and inspect the brand’s admin view. |

<a name="mobile-and-interactive-apps"></a>

### Public services & interactive apps

| Project | What people can do |
| :--- | :--- |
| **[YouthRx](https://github.com/dayainow/youthrx-app)**<br><sub>React · TypeScript</sub> | Answer questions on a shared tablet and scan a QR code to take personalized youth program recommendations home. |
| **[Today’s Library](https://github.com/dayainow/today-library)**<br><sub>Expo · Public data</sub> | Find libraries open right now, sort by distance and save favorites. [Open app](https://today-library-sigma.vercel.app/) |
| **[Zero Won](https://github.com/dayainow/zero-won-poomgyeok)**<br><sub>Expo · Public data</sub> | Browse free exhibitions, concerts and library events in one place. |
| **[Zarami](https://github.com/dayainow/zarami)**<br><sub>Next.js · React Flow</sub> | Turn recurring skills in job postings into a learning map and track progress through quests. |
| **[Moamon](https://github.com/dayainow/lorehatch)**<br><sub>JavaScript · PWA</sub> | Grow a pixel pet during focus sessions and unlock its next form. [30-second demo](https://dayainow.github.io/lorehatch/?lang=en&mode=demo) |
| **[Humanity Association](https://github.com/dayainow/humanity-association)**<br><sub>Next.js · Zustand</sub> | Share a small act of kindness on an anonymous community board. |
| **[Classjinu Mockup](https://github.com/dayainow/classjinu-mockup)**<br><sub>HTML</sub> | Compare three static homepage concepts for an education advising service. |
| **[On-It](https://github.com/dayainow/On-It)**<br><sub>TypeScript</sub> | Organize personal concerns and look for a counselor. Fork of [On-It](https://github.com/josuhun0613/On-It). |

<a name="developer-tools"></a>

### Design to code & team workflows

| Project | What the tool produces |
| :--- | :--- |
| **[Figma-to-Code Harness](https://github.com/dayainow/figma-to-code-harness)**<br><sub>React · Tailwind</sub> | Translate Figma Auto Layout rules for spacing and alignment into React components and Tailwind classes. |
| **[Figma Publish Harness](https://github.com/dayainow/figma-publish)**<br><sub>Figma MCP · Next.js</sub> | Guide a team through both directions of a design handoff, from Figma to code and back. |
| **[Component Harness](https://github.com/dayainow/component-harness)**<br><sub>Vite · React</sub> | Preview a component in isolation and compare its states before adding it to a page. |
| **[Frontend Collab Kit](https://github.com/dayainow/frontend-collab-kit)**<br><sub>ESLint · Husky</sub> | Generate components from team templates and run shared formatting and lint checks before commit. |
| **[3-Layer Harness](https://github.com/dayainow/3-layer-harness)**<br><sub>Shell · Hooks</sub> | Set up a project with shared instructions, automatic checks and role-specific agents. |
| **[Frontend Agent Orchestrator Kit](https://github.com/dayainow/frontend-agent-orchestrator-kit)**<br><sub>React · Next.js</sub> | Split a UI task across agents for implementation, mock data, testing and release checks. |

<a name="ui-testing"></a>

### UI testing & security

| Project | Scenario under test |
| :--- | :--- |
| **[AI Test Guard](https://github.com/dayainow/ai-test-guard)**<br><sub>Vitest · Playwright</sub> | Check a UI change at three levels with unit tests, Storybook previews and browser flows. |
| **[Form Validation Harness](https://github.com/dayainow/form-validation-harness)**<br><sub>React Hook Form</sub> | Replay form inputs to see when a conditional field becomes required or triggers an error. |
| **[Auth Permission Harness](https://github.com/dayainow/auth-permission-harness)**<br><sub>TypeScript</sub> | Switch roles and organizations in the browser to check which menus and pages each user can access. |
| **[Audio Player Harness](https://github.com/dayainow/audio-player-harness)**<br><sub>React · HLS</sub> | Load sample tracks and broken URLs to inspect playback state and error handling. |
| **[Frontend Security Harness](https://github.com/dayainow/frontend-security-harness)**<br><sub>JSDOM · MSW</sub> | Run frontend security policy checks in a simulated browser before release. |

<a name="mobile-integration"></a>

### Mobile integration & release

| Project | Device or network behavior |
| :--- | :--- |
| **[WebView Bridge Harness](https://github.com/dayainow/webview-bridge-harness)**<br><sub>Flutter · Next.js</sub> | Simulate Flutter payment callbacks in a browser and compare success, cancellation and failure. [Payment callbacks](https://github.com/dayainow/webview-bridge-harness/blob/a4c4c7fdbcaec1b1a5623fc2ff4ad47eccc6d2d3/public/webview-bridge-mock.js#L120-L131) |
| **[Mobile Permission Harness](https://github.com/dayainow/mobile-permission-harness)**<br><sub>TypeScript</sub> | Preview what the app shows when a user allows, denies or blocks camera and location access. |
| **[Deep Link Harness](https://github.com/dayainow/deep-link-harness)**<br><sub>TypeScript</sub> | Verify that an external link opens the intended app screen with the expected parameters. |
| **[Offline Sync Harness](https://github.com/dayainow/offline-sync-harness)**<br><sub>TypeScript</sub> | Queue edits made offline and replay them in order when the network returns. |
| **[Expo Release Harness](https://github.com/dayainow/expo-release-harness)**<br><sub>Expo · EAS</sub> | Catch mismatched app IDs, build profiles and update settings before store submission. |

<a name="engineering-labs"></a>

### Performance, analytics & delivery

| Project | What gets measured or checked |
| :--- | :--- |
| **[Web Vitals RUM Harness](https://github.com/dayainow/web-vitals-rum-harness)**<br><sub>Next.js · Web Vitals</sub> | Collect loading speed, responsiveness and layout shifts from real visits by page and device. |
| **[Web Performance Audit Skill](https://github.com/dayainow/web-performance-audit-skill)**<br><sub>Lighthouse</sub> | Find likely bottlenecks in a Lighthouse report, then repeat the measurement after a change. |
| **[Frontend Performance Lab](https://github.com/dayainow/frontend-performance-lab)**<br><sub>Vite · Webpack</sub> | Compare bundle sizes across build tools and rendering costs across chart libraries. |
| **[GA Analytics Harness](https://github.com/dayainow/ga-analytics-harness)**<br><sub>GA4 · MSW</sub> | Check event names and parameters against an analytics spec in CI. |
| **[CI/CD Harness](https://github.com/dayainow/ci-cd-harness)**<br><sub>GitHub Actions</sub> | Run existing build, test and deploy commands and collect each stage’s result in one report. |

<a name="profile-and-notes"></a>

### Profile & archive

| Project | Contents |
| :--- | :--- |
| **[dayainow](https://github.com/dayainow/dayainow)**<br><sub>Markdown</sub> | This bilingual portfolio and seven smaller projects, from Python experiments to mobile games. |
| **[Profile backup](https://github.com/dayainow/profile-repo-backup)**<br><sub>Markdown</sub> | An earlier version of the profile, saved before the portfolio redesign. |

<a name="inside-this-repo"></a>

## Inside this repository

| Project | What to explore |
| :--- | :--- |
| **[Agent Blackbox](https://github.com/dayainow/dayainow/tree/main/agent-blackbox)** | Replay a failed receipt lookup and replace one response to see when the agent changes its decision. [90-second walkthrough](https://github.com/dayainow/dayainow/blob/main/agent-blackbox/README.md#90-second-walkthrough) |
| **[One Thin Slice](https://github.com/dayainow/dayainow/tree/main/one-thin-slice)** | Reproduce a direct booking for a hidden time slot and check the fix with a regression test. [90-second walkthrough](https://github.com/dayainow/dayainow/blob/main/one-thin-slice/README.md#90-second-walkthrough) |
| **[Aurora](https://github.com/dayainow/dayainow/tree/main/aurora-w05)** | Compare capacity and delivery dates before accepting an order. Changing the assumptions resets approval. |
| **[Inquiry Desk](https://github.com/dayainow/dayainow/tree/main/inquiry-desk)** | Separate a customer’s words, requirements and follow-up questions in a local case tracker. |
| **[API Layer Codegen MCP](https://github.com/dayainow/dayainow/tree/main/api-layer-codegen-mcp)** | Generate TypeScript types, Zod schemas and query hooks from an API specification. |
| **[Capsule Chess](https://github.com/dayainow/dayainow/tree/main/capsule-chess)** | Play short 5×5 chess matches against league rivals and practice with daily puzzles. [Play](https://dayainow.github.io/dayainow/) |
| **[Mini Chess](https://github.com/dayainow/dayainow/tree/main/minichess-prototype)** | Try the compact board and starting positions in the original web prototype. |

[Back to topics](#user-content-42-public-repositories-by-topic) · [Timeline](./PROJECTS.md#github-timeline--2026) · [Contact](https://candid-blini-c6f102.netlify.app/#contact) · [Skill Step Labs](https://github.com/skill-step-labs) · [Project questions](https://github.com/dayainow/dayainow/issues)
