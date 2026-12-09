import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { runGenerationPipeline } from '../server/orchestrator/pipeline';
import { bundleVirtualProject } from '../server/runtime/bundler';

interface BenchmarkCase {
  id: string;
  name: string;
  prompt: string;
  stack: string[];
}

const BENCHMARK_PROMPTS: BenchmarkCase[] = [
  {
    id: 'todo-app',
    name: 'Minimalist Todo App',
    prompt: 'Create a dark-themed Todo App with categories, due labels, and completion filter tabs.',
    stack: ['React 18', 'TypeScript', 'Tailwind CSS'],
  },
  {
    id: 'saas-dashboard',
    name: 'Metrics Dashboard',
    prompt: 'Create a SaaS Telemetry Dashboard with KPI cards, period toggle, and searchable service status table.',
    stack: ['React 18', 'TypeScript', 'Tailwind CSS'],
  },
  {
    id: 'scientific-calculator',
    name: 'Scientific Calculator',
    prompt: 'Create a dark-mode Scientific Calculator with keyboard support and calculation history tape.',
    stack: ['React 18', 'TypeScript', 'Tailwind CSS'],
  },
  {
    id: 'crud-inventory',
    name: 'Inventory CRUD Console',
    prompt: 'Create an Inventory Manager CRUD app with add/edit/delete item modal, low-stock filter, and search.',
    stack: ['React 18', 'TypeScript', 'Tailwind CSS'],
  },
  {
    id: 'product-landing',
    name: 'Developer CLI Landing Page',
    prompt: 'Create a responsive Developer CLI Landing Page with interactive pricing toggle, feature grid, and waitlist form.',
    stack: ['React 18', 'TypeScript', 'Tailwind CSS'],
  },
];

async function runBenchmark() {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
    console.log('GEMINI_API_KEY not set. Printing benchmark suite definition only:');
    console.table(BENCHMARK_PROMPTS.map((b) => ({ id: b.id, name: b.name })));
    return;
  }

  const results: Array<{
    id: string;
    ok: boolean;
    files: number;
    tokens: number;
    wallClockMs: number;
  }> = [];

  for (const item of BENCHMARK_PROMPTS) {
    const started = Date.now();
    const controller = new AbortController();
    try {
      const state = await runGenerationPipeline(
        {
          runId: randomUUID(),
          projectId: `eval-${item.id}`,
          prompt: item.prompt,
          stack: item.stack,
          planningOnly: false,
          refineMode: false,
          budget: {
            maxTokens: 120000,
            maxWallClockMs: 180000,
            maxPatchIterations: 3,
            maxReviewLoops: 2,
          },
        },
        { onEvent: () => {}, onAudit: () => {} },
        controller.signal
      );

      const bundle = await bundleVirtualProject(state.files);
      results.push({
        id: item.id,
        ok: bundle.ok,
        files: state.files.length,
        tokens: state.tokenUsage.totalTokens,
        wallClockMs: Date.now() - started,
      });
    } catch (err) {
      console.error(`Benchmark ${item.id} failed:`, err);
      results.push({
        id: item.id,
        ok: false,
        files: 0,
        tokens: 0,
        wallClockMs: Date.now() - started,
      });
    }
  }

  console.table(results);
  const passCount = results.filter((r) => r.ok).length;
  console.log(`Pass Rate: ${passCount}/${results.length}`);
}

runBenchmark().catch((err) => {
  console.error(err);
  process.exit(1);
});
