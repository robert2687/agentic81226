export interface KnowledgeArticle {
  id: string;
  title: string;
  category: 'Architecture' | 'Security' | 'Runtime' | 'Prompting' | 'Deployment';
  readTime: string;
  summary: string;
  content: string;
}

export interface StudioTemplate {
  id: string;
  title: string;
  category: 'Web App' | 'Internal Tool' | 'DB Dashboard';
  description: string;
  stack: string[];
  prompt: string;
}

export const STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: 'web-app',
    title: 'Web App',
    category: 'Web App',
    description: 'Interactive consumer web application with responsive dark/light layout, search, filtering, and stateful workflows.',
    stack: ['React 18', 'TypeScript', 'Tailwind CSS', 'Lucide Icons'],
    prompt:
      'Build a polished Bookmark & Reading Queue Web App with tag filters, keyboard quick-search, priority pinning, and reading-time estimates in a crisp dark workspace.',
  },
  {
    id: 'internal-tool',
    title: 'Internal Tool',
    category: 'Internal Tool',
    description: 'Operational admin console with multi-column tables, inline status triage, audit trail, and bulk actions.',
    stack: ['React 18', 'TypeScript', 'Tailwind CSS', 'Lucide Icons'],
    prompt:
      'Build an Incident Triage & On-Call Operations Console with severity filters, assignee updates, timeline notes, and SLA countdown indicators.',
  },
  {
    id: 'db-dashboard',
    title: 'DB Dashboard',
    category: 'DB Dashboard',
    description: 'Real-time analytics and schema explorer with structured KPI cards, tabular breakdowns, and query inspector.',
    stack: ['React 18', 'TypeScript', 'Tailwind CSS', 'Lucide Icons'],
    prompt:
      'Build a SaaS Revenue & Customer Cohort Dashboard with interactive period filters, MRR breakdown table, churn alerts, and CSV export.',
  },
];

export const EXAMPLE_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Create a Joke Generator with a dark theme',
    prompt:
      'Create a Joke Generator with a dark theme, category filters (Programming, Puns, One-Liners), a favorites drawer, copy-to-clipboard button, and punchline reveal toggle.',
  },
  {
    label: 'Personal Expense & Budget Tracker',
    prompt:
      'Create a Personal Expense & Budget Tracker with category budgets, quick add transaction form, monthly spending summary bars, and search.',
  },
  {
    label: 'Markdown Technical Notes Studio',
    prompt:
      'Create a split-pane Markdown Technical Notes Studio with folder tags, live preview rendering, word counter, and instant search.',
  },
];

export const KNOWLEDGE_ARTICLES: KnowledgeArticle[] = [
  {
    id: 'langgraph-pipeline',
    title: 'How the 7-Agent LangGraph Pipeline Coordinates Builds',
    category: 'Architecture',
    readTime: '4 min read',
    summary:
      'Understand how Orchestrator routes state checkpoints across Planner, Visual Designer, Architect, Coder, Tester, Reviewer, and Patcher.',
    content: `# Multi-Agent StateGraph Execution

Agentic Studio runs a deterministic **StateGraph** on the Express backend with checkpointing per \`runId\`:

1. **Orchestrator** validates token and wall-clock budgets, records audit entries, and initializes the shared state.
2. **Planner** translates natural language (and optional reference screenshots) into a structured Product Requirements Document (PRD) validated by Zod.
3. **Visual Designer** establishes exact color tokens, typography scale, component states, and WCAG AA accessibility notes.
4. **Architect** specifies the sandbox file tree under \`/project/src/\`, safe dependencies, and data contracts.
5. **Coder** generates complete, self-contained TypeScript/React files inside the \`/project\` allowlist.
6. **Tester** produces Vitest assertions and runs static + esbuild bundle checks.
7. **Reviewer** audits security, accessibility, and React invariants—automatically looping back to **Coder** (max 2 loops) when critical findings appear.

## Closed-Loop Self-Healing

Whenever the live preview captures a compilation error, uncaught runtime exception, or console error, the **Patcher** receives the exact stack trace and affected files, computes a minimal unified diff, and retries automatically up to 3 iterations before escalating.`,
  },
  {
    id: 'coop-coep-runtime',
    title: 'WebContainer Isolation vs. Sandboxed Runtime Mode',
    category: 'Runtime',
    readTime: '3 min read',
    summary:
      'Why crossOriginIsolated & SharedArrayBuffer govern native WebContainer booting and how Sandboxed Bundler keeps previews live anywhere.',
    content: `# Cross-Origin Isolation & Dual Runtimes

Native \`@webcontainer/api\` requires \`Cross-Origin-Opener-Policy: same-origin\` and \`Cross-Origin-Embedder-Policy: require-corp\` so browsers expose \`SharedArrayBuffer\`.

When Agentic Studio runs inside a nested cross-origin iframe that does not delegate isolation headers, the **Browser Compatibility Guard** automatically detects this and engages **Sandboxed Runtime Mode**:

- Server-side \`esbuild\` compiles your virtual \`/project/src/*\` files into an isolated browser bundle.
- Tailwind CSS v4 compiles exact utility styles from your generated JSX in milliseconds.
- The preview executes inside a strict \`sandbox="allow-scripts allow-forms allow-modals"\` iframe (with no \`allow-same-origin\`) and reports runtime errors over a typed \`postMessage\` channel.`,
  },
  {
    id: 'guardrails-sandboxing',
    title: 'Prompt Injection Defense, Path Allowlists & Dependency Auditing',
    category: 'Security',
    readTime: '5 min read',
    summary:
      'How untrusted prompt delimiters, POSIX path normalization, and package denylists protect the studio host.',
    content: `# Defense in Depth

All user prompts, refinement requests, and generated source code are treated as **untrusted data**:

- **Instruction Separation**: User content is wrapped in explicit \`<<<BEGIN_UNTRUSTED_*>>>\` delimiters with filtered instruction tags.
- **Sandbox Path Confinement**: Every write passes \`normalizeSandboxPath()\` to guarantee paths remain strictly inside \`/project/\` and never overwrite \`.env\` or host platform files.
- **Package Denylist**: System-level modules such as \`child_process\`, \`node-pty\`, \`vm2\`, and \`puppeteer\` are rejected before execution.
- **Zero Client Secrets**: \`GEMINI_API_KEY\` stays strictly on the Express server and is never shipped in client bundles.`,
  },
  {
    id: 'structured-prompts',
    title: 'Customizing Agent Prompts & Model Routing',
    category: 'Prompting',
    readTime: '3 min read',
    summary:
      'Tune individual system prompts, thinking budgets, and per-agent Gemini models from the Agents panel or /packages/shared/prompts/*.md.',
    content: `# Editing Agent Prompts

Every specialized agent reads its system instructions from \`/packages/shared/prompts/<agent>.md\`.

- Open the **Agents** tab in the sidebar to edit any agent's prompt, select its Gemini model, adjust token limits, or reset back to factory defaults.
- Changes persist immediately to the server markdown files via \`PUT /api/prompts/:agentId\`.
- Use the **Planner** prompt to enforce domain standards (e.g., strict WCAG AA or offline-first state) across every project generated in your workspace.`,
  },
  {
    id: 'vercel-github-deploy',
    title: 'Exporting ZIP Archives, Pushing to GitHub & Deploying to Vercel',
    category: 'Deployment',
    readTime: '4 min read',
    summary:
      'Ship generated projects directly from Active Session via one-click ZIP export, GitHub REST sync, or Vercel deployment headers.',
    content: `# Shipping Your Generated App

From the **Active Session** toolbar you can export any working snapshot:

1. **Download ZIP**: Packages \`/project/*\` into a clean project archive ready for \`npm install && npm run dev\`.
2. **Push to GitHub**: Authenticates once with your GitHub Personal Access Token (sent over HTTPS Bearer header, never stored by Agentic Studio) and commits every file cleanly to a new or existing repository.
3. **Deploy to Vercel**: Uses the included \`vercel.json\` with COOP, COEP, and strict CSP headers preconfigured.`,
  },
];
