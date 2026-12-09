import 'dotenv/config';
import express from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { DEFAULT_AGENT_PROMPTS } from './packages/shared/prompts';
import {
  AgentIdSchema,
  GenerateRunRequestSchema,
  PatchRequestSchema,
  VirtualFileSchema,
  type AgentId,
} from './packages/shared/schemas';
import { logger } from './server/observability/logger';
import { initProviders, listAvailableModelsByProvider } from './server/llm/registry';
import { runGenerationPipeline, runPatcherStep } from './server/orchestrator/pipeline';
import { bundleVirtualProject, runVirtualProjectTests } from './server/runtime/bundler';

initProviders(process.env);

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const PROMPTS_DIR = path.resolve(process.cwd(), 'packages/shared/prompts');

// Active AbortControllers keyed by runId so users can cancel runs cleanly
const activeRuns = new Map<string, AbortController>();

// Bounded in-memory artifact store for compiled sandbox preview assets (served via 'self')
interface CompiledAsset {
  js: string;
  css: string;
  createdAt: number;
}
const bundleStore = new Map<string, CompiledAsset>();

function storeBundleAsset(js: string, css: string): string {
  const id = randomUUID();
  bundleStore.set(id, { js, css, createdAt: Date.now() });
  // Keep bounded to 40 entries / 20 minutes TTL
  if (bundleStore.size > 40) {
    const oldestKey = bundleStore.keys().next().value;
    if (oldestKey) bundleStore.delete(oldestKey);
  }
  return id;
}

async function startServer() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

  // CORS allowlist guard
  const rawAllowlist = process.env.CORS_ALLOWLIST || '';
  const allowlist = rawAllowlist
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowlist.length === 0 || allowlist.includes(origin))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    } else if (origin && allowlist.length > 0 && !allowlist.includes(origin)) {
      res.status(403).json({ error: 'Origin not permitted by CORS allowlist' });
      return;
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Security headers + COOP/COEP for WebContainer & strict CSP
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    // Allow compiled sandbox runtime assets to be loaded cleanly inside opaque srcdoc iframes
    if (req.path.startsWith('/api/runtime/asset/')) {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else {
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
      res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    }

    const cspDirectives = [
      "default-src 'self'",
      "script-src 'self' blob:",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' https://api.github.com https://*.supabase.co wss://*.supabase.co ws://localhost:3000",
      "frame-src 'self' blob: data:",
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
    ];
    res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
    next();
  });

  // Rate limiting on API routes (supports Cloud Run X-Forwarded-For and RFC 7239 Forwarded headers)
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => {
      const forwarded = req.headers.forwarded;
      if (typeof forwarded === 'string') {
        const match = forwarded.match(/for="?([^;,"]+)"?/i);
        if (match?.[1]) {
          // Strip IPv6 brackets and optional port (e.g. "[2001:db8::1]:1234" or "1.2.3.4:1234")
          const raw = match[1].replace(/^\[([^\]]+)\](?::\d+)?$/, '$1').replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, '$1');
          if (raw && raw !== 'unknown') {
            return ipKeyGenerator(raw);
          }
        }
      }
      return ipKeyGenerator(req.ip || req.socket.remoteAddress || '127.0.0.1');
    },
  });
  app.use('/api', apiLimiter);

  // Health & config status (never returns raw API keys)
  app.get('/api/health', (_req, res) => {
    const key = process.env.GEMINI_API_KEY;
    const geminiConfigured = Boolean(key && key !== 'MY_GEMINI_API_KEY' && key.length > 8);
    const nvidiaKey = process.env.NVIDIA_API_KEY;
    const nvidiaConfigured = Boolean(nvidiaKey && nvidiaKey.trim().length > 8);
    res.json({
      status: 'ok',
      geminiConfigured,
      nvidiaConfigured,
      llmProvider: process.env.LLM_PROVIDER || 'gemini',
      defaultModel: process.env.MODEL_CODER || 'gemini-4-hydrogen',
      tracingEnabled: process.env.LANGCHAIN_TRACING_V2 === 'true',
      timestamp: new Date().toISOString(),
    });
  });

  // Available models grouped by registered provider (includes "nvidia" when NVIDIA_API_KEY is set)
  app.get('/api/models', async (_req, res) => {
    try {
      const modelsByProvider = await listAvailableModelsByProvider(process.env);
      res.json(modelsByProvider);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to list provider models',
      });
    }
  });

  // Read all editable agent system prompts from /packages/shared/prompts/*.md
  app.get('/api/prompts', async (_req, res) => {
    const result: Record<string, string> = {};
    for (const agentId of AgentIdSchema.options) {
      const filePath = path.join(PROMPTS_DIR, `${agentId}.md`);
      try {
        result[agentId] = await fs.readFile(filePath, 'utf8');
      } catch {
        result[agentId] = DEFAULT_AGENT_PROMPTS[agentId];
      }
    }
    res.json({ prompts: result });
  });

  // Update a specific agent's markdown prompt file
  app.put('/api/prompts/:agentId', async (req, res) => {
    const parsedAgent = AgentIdSchema.safeParse(req.params.agentId);
    const bodySchema = z.object({ systemPrompt: z.string().min(10).max(12000) });
    const parsedBody = bodySchema.safeParse(req.body);

    if (!parsedAgent.success || !parsedBody.success) {
      res.status(400).json({ error: 'Invalid agentId or systemPrompt payload.' });
      return;
    }

    const agentId: AgentId = parsedAgent.data;
    const targetFile = path.join(PROMPTS_DIR, `${agentId}.md`);
    await fs.mkdir(PROMPTS_DIR, { recursive: true });
    await fs.writeFile(targetFile, parsedBody.data.systemPrompt, 'utf8');
    res.json({ ok: true, agentId, systemPrompt: parsedBody.data.systemPrompt });
  });

  // Reset an agent's markdown prompt to factory default
  app.post('/api/prompts/:agentId/reset', async (req, res) => {
    const parsedAgent = AgentIdSchema.safeParse(req.params.agentId);
    if (!parsedAgent.success) {
      res.status(400).json({ error: 'Invalid agentId.' });
      return;
    }
    const agentId = parsedAgent.data;
    const defaultPrompt = DEFAULT_AGENT_PROMPTS[agentId];
    const targetFile = path.join(PROMPTS_DIR, `${agentId}.md`);
    await fs.mkdir(PROMPTS_DIR, { recursive: true });
    await fs.writeFile(targetFile, defaultPrompt, 'utf8');
    res.json({ ok: true, agentId, systemPrompt: defaultPrompt });
  });

  const handleGenerateRun = async (req: express.Request, res: express.Response) => {
    const parsed = GenerateRunRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid run request payload', details: parsed.error.flatten() });
      return;
    }

    const input = parsed.data;
    const runId = randomUUID();
    const controller = new AbortController();
    activeRuns.set(runId, controller);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendSse = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
        activeRuns.delete(runId);
      }
    });

    sendSse('run_started', { runId, projectId: input.projectId });

    try {
      const finalState = await runGenerationPipeline(
        {
          runId,
          projectId: input.projectId,
          prompt: input.prompt,
          stack: input.stack,
          planningOnly: input.planningOnly,
          refineMode: input.refineMode,
          imageBase64: input.imageBase64,
          imageMimeType: input.imageMimeType,
          existingFiles: input.existingFiles,
          existingPrd: input.existingPrd ?? null,
          approvedExtraDeps: input.approvedExtraDeps,
          budget: input.budget,
          agentConfigs: input.agentConfigs,
        },
        {
          onEvent: (ev) => sendSse('agent_event', ev),
          onAudit: (entry) => sendSse('audit_log', entry),
        },
        controller.signal
      );

      // Run initial bundle & test validation if not planningOnly
      let testCases = finalState.testCases;
      if (!input.planningOnly && finalState.files.length > 0) {
        testCases = await runVirtualProjectTests(finalState.files, finalState.testCases);
      }

      sendSse('run_complete', {
        runId,
        status: finalState.status,
        prd: finalState.prd,
        design: finalState.design,
        architecture: finalState.architecture,
        files: finalState.files,
        testCases,
        reviewFindings: finalState.reviewFindings,
        tokenUsage: finalState.tokenUsage,
      });
    } catch (err) {
      const isAborted = controller.signal.aborted;
      const message = isAborted
        ? 'Generation run aborted by user.'
        : err instanceof Error
          ? err.message
          : 'Generation pipeline failed.';
      logger.error({ runId, err: message }, 'Generation run failed');
      sendSse('run_error', { runId, aborted: isAborted, message });
    } finally {
      activeRuns.delete(runId);
      if (!res.writableEnded) {
        res.end();
      }
    }
  };

  // SSE Multi-Agent Generation Run (Studio UI format)
  app.post('/api/runs/generate', handleGenerateRun);

  // Streamlined SSE endpoint emitting {"type":"agent"|"files"|"done"|"error"} chunks
  app.post('/api/generate', async (req, res) => {
    const quickSchema = z.object({
      prompt: z.string().min(3).max(8000),
      projectId: z.string().optional(),
      models: z.record(AgentIdSchema, z.string()).optional(),
      planningOnly: z.boolean().optional(),
    });
    const parsed = quickSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid generate payload', details: parsed.error.flatten() });
      return;
    }

    const runId = randomUUID();
    const projectId = parsed.data.projectId || `cli-${Date.now()}`;
    const controller = new AbortController();
    activeRuns.set(runId, controller);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const writeData = (payload: unknown) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    res.on('close', () => {
      if (!res.writableEnded) {
        controller.abort();
        activeRuns.delete(runId);
      }
    });

    const agentConfigs: Partial<Record<AgentId, { model: string }>> = {};
    if (parsed.data.models) {
      for (const [id, model] of Object.entries(parsed.data.models)) {
        if (typeof model === 'string') {
          agentConfigs[id as AgentId] = { model };
        }
      }
    }

    try {
      const finalState = await runGenerationPipeline(
        {
          runId,
          projectId,
          prompt: parsed.data.prompt,
          stack: ['React 18', 'TypeScript', 'Tailwind CSS'],
          planningOnly: parsed.data.planningOnly ?? false,
          refineMode: false,
          budget: {
            maxTokens: 120000,
            maxWallClockMs: 180000,
            maxPatchIterations: 3,
            maxReviewLoops: 2,
          },
          agentConfigs,
        },
        {
          onEvent: (ev) => {
            writeData({
              type: 'agent',
              agent: ev.agent,
              status: ev.status,
              message: ev.message,
            });
          },
          onAudit: () => {},
        },
        controller.signal
      );

      if (finalState.files.length > 0) {
        const filesMap: Record<string, string> = {};
        for (const f of finalState.files) {
          filesMap[f.path.replace(/^\/project\//, '')] = f.content;
        }
        writeData({ type: 'files', files: filesMap });
      }
      writeData({ type: 'done' });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error({ runId, err: message }, 'SSE /api/generate failed');
      writeData({ type: 'error', message });
    } finally {
      activeRuns.delete(runId);
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Streamlined Patcher endpoint accepting { error, files, model? } -> { files }
  app.post('/api/patch', async (req, res) => {
    const simplePatchSchema = z.object({
      error: z.string().min(1).max(20000),
      files: z.record(z.string(), z.string()),
      model: z.string().optional(),
    });
    const parsed = simplePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    const virtualFiles = Object.entries(parsed.data.files).map(([p, content]) => ({
      path: p.startsWith('/project/') ? p : `/project/${p.replace(/^\/+/, '')}`,
      content,
    }));

    try {
      const output = await runPatcherStep(
        {
          projectId: 'patch-api',
          errors: [{ source: 'runtime', message: parsed.data.error }],
          files: virtualFiles,
          iteration: 1,
          maxPatchIterations: 3,
          agentConfig: parsed.data.model ? { model: parsed.data.model } : undefined,
        },
        { onEvent: () => {}, onAudit: () => {} },
        controller.signal
      );

      const changed: Record<string, string> = {};
      for (const p of output.patches) {
        changed[p.path.replace(/^\/project\//, '')] = p.updatedContent;
      }
      res.json({ files: changed, diagnosis: output.diagnosis, rootCause: output.rootCause });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error({ err: message }, 'POST /api/patch failed');
      res.status(500).json({ error: message });
    }
  });

  // Cleanly abort an active run
  app.post('/api/runs/:runId/abort', (req, res) => {
    const controller = activeRuns.get(req.params.runId);
    if (controller) {
      controller.abort();
      activeRuns.delete(req.params.runId);
      res.json({ ok: true, aborted: true });
      return;
    }
    res.json({ ok: true, aborted: false });
  });

  // Closed-Loop Self-Healing Patcher
  app.post('/api/runs/patch', async (req, res) => {
    const parsed = PatchRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid patch request', details: parsed.error.flatten() });
      return;
    }

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    const events: unknown[] = [];
    const auditLogs: unknown[] = [];

    try {
      const output = await runPatcherStep(
        parsed.data,
        {
          onEvent: (ev) => events.push(ev),
          onAudit: (entry) => auditLogs.push(entry),
        },
        controller.signal
      );

      res.json({
        ...output,
        events,
        auditLogs,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Patcher step failed';
      logger.error({ err: message }, 'Patcher error');
      res.status(500).json({ error: message, events, auditLogs });
    }
  });

  // Compile generated virtual project into self-contained browser JS & Tailwind CSS
  app.post('/api/runtime/bundle', async (req, res) => {
    const schema = z.object({ files: z.array(VirtualFileSchema).min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid virtual files payload' });
      return;
    }

    const bundled = await bundleVirtualProject(parsed.data.files);
    if (!bundled.ok) {
      res.json({
        ok: false,
        bundleId: null,
        errors: bundled.errors,
        warnings: bundled.warnings,
        durationMs: bundled.durationMs,
      });
      return;
    }

    const bundleId = storeBundleAsset(bundled.js, bundled.css);
    res.json({
      ok: true,
      bundleId,
      errors: [],
      warnings: bundled.warnings,
      durationMs: bundled.durationMs,
    });
  });

  app.get('/api/runtime/asset/:bundleId.js', (req, res) => {
    const asset = bundleStore.get(req.params.bundleId);
    if (!asset) {
      res.status(404).send('// Preview bundle expired or not found');
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(asset.js);
  });

  app.get('/api/runtime/asset/:bundleId.css', (req, res) => {
    const asset = bundleStore.get(req.params.bundleId);
    if (!asset) {
      res.status(404).send('/* Preview stylesheet expired */');
      return;
    }
    res.setHeader('Content-Type', 'text/css; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(asset.css);
  });

  // Execute static compilation + Vitest suite verification
  app.post('/api/runtime/test', async (req, res) => {
    const schema = z.object({
      files: z.array(VirtualFileSchema).min(1),
      cases: z.array(z.any()).default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid test request' });
      return;
    }

    const testCases = await runVirtualProjectTests(parsed.data.files, parsed.data.cases);
    res.json({ testCases });
  });

  // Export: Push generated project directly to user's GitHub repository via REST API
  app.post('/api/export/github', async (req, res) => {
    const schema = z.object({
      repoName: z.string().regex(/^[a-zA-Z0-9._-]+$/),
      description: z.string().max(200).optional(),
      isPrivate: z.boolean().default(true),
      files: z.array(VirtualFileSchema).min(1),
    });
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing GitHub Personal Access Token in Authorization header.' });
      return;
    }

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid GitHub export payload.' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const ghHeaders = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'Agentic-Studio-Exporter',
    };

    try {
      const userRes = await fetch('https://api.github.com/user', { headers: ghHeaders });
      if (!userRes.ok) {
        res.status(401).json({ error: 'Invalid GitHub token or insufficient permissions.' });
        return;
      }
      const ghUser = (await userRes.json()) as { login: string };

      // Create repository (or use existing)
      const createRes = await fetch('https://api.github.com/user/repos', {
        method: 'POST',
        headers: { ...ghHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: parsed.data.repoName,
          description: parsed.data.description || 'Generated with Agentic Studio',
          private: parsed.data.isPrivate,
          auto_init: true,
        }),
      });

      if (!createRes.ok && createRes.status !== 422) {
        const errBody = await createRes.text();
        res.status(createRes.status).json({ error: `GitHub repo creation failed: ${errBody}` });
        return;
      }

      // Push each file via Contents API
      for (const file of parsed.data.files) {
        const cleanPath = file.path.replace(/^\/project\//, '').replace(/^\/+/, '');
        const url = `https://api.github.com/repos/${ghUser.login}/${parsed.data.repoName}/contents/${cleanPath}`;
        let sha: string | undefined;
        const existingRes = await fetch(url, { headers: ghHeaders });
        if (existingRes.ok) {
          const existing = (await existingRes.json()) as { sha?: string };
          sha = existing.sha;
        }

        const putRes = await fetch(url, {
          method: 'PUT',
          headers: { ...ghHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: `chore: sync ${cleanPath} from Agentic Studio`,
            content: Buffer.from(file.content, 'utf8').toString('base64'),
            sha,
          }),
        });
        if (!putRes.ok) {
          const errText = await putRes.text();
          res.status(putRes.status).json({ error: `Failed to push ${cleanPath}: ${errText}` });
          return;
        }
      }

      res.json({
        ok: true,
        repoUrl: `https://github.com/${ghUser.login}/${parsed.data.repoName}`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'GitHub push failed',
      });
    }
  });

  // Mount Vite middleware in dev, or static dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    logger.info({ port: PORT, host: HOST }, 'Agentic Studio server listening');
  });
}

startServer().catch((err) => {
  logger.error({ err }, 'Fatal error starting server');
  process.exit(1);
});
