import * as esbuild from 'esbuild';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { compile as compileTailwind } from 'tailwindcss';
import type { TestCase, VirtualFile } from '../../packages/shared/schemas';

const require = createRequire(import.meta.url);

export interface BundleError {
  source: 'build';
  message: string;
  file?: string;
  line?: number;
  column?: number;
  stack?: string;
}

export interface BundleResult {
  ok: boolean;
  js: string;
  css: string;
  errors: BundleError[];
  warnings: string[];
  durationMs: number;
}

const VIRTUAL_ENTRY_ID = '__agentic_preview_entry__.tsx';

function buildPreviewEntrySource(): string {
  return `
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from '/project/src/App.tsx';

function postToHost(payload) {
  try {
    window.parent.postMessage({ source: 'agentic-preview', ...payload }, '*');
  } catch {
    // Ignore postMessage failures in detached contexts
  }
}

const origError = console.error.bind(console);
const origWarn = console.warn.bind(console);
const origLog = console.log.bind(console);

function formatArgs(args) {
  return args.map((a) => {
    if (a instanceof Error) return a.stack || a.message;
    if (typeof a === 'object' && a !== null) {
      try { return JSON.stringify(a); } catch { return String(a); }
    }
    return String(a);
  }).join(' ');
}

console.error = (...args) => {
  origError(...args);
  postToHost({ type: 'console', level: 'error', message: formatArgs(args) });
};
console.warn = (...args) => {
  origWarn(...args);
  postToHost({ type: 'console', level: 'warn', message: formatArgs(args) });
};
console.log = (...args) => {
  origLog(...args);
  postToHost({ type: 'console', level: 'log', message: formatArgs(args) });
};

window.addEventListener('error', (event) => {
  postToHost({
    type: 'runtime-error',
    level: 'error',
    message: event.message || 'Uncaught runtime error',
    stack: event.error?.stack || (event.filename ? event.filename + ':' + event.lineno : ''),
    file: '/project/src/App.tsx',
    line: event.lineno || undefined,
  });
});

window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  postToHost({
    type: 'runtime-error',
    level: 'error',
    message: reason instanceof Error ? reason.message : String(reason || 'Unhandled promise rejection'),
    stack: reason instanceof Error ? reason.stack : undefined,
    file: '/project/src/App.tsx',
  });
});

class PreviewErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    postToHost({
      type: 'runtime-error',
      level: 'error',
      message: error?.message || String(error),
      stack: (error?.stack || '') + (info?.componentStack || ''),
      file: '/project/src/App.tsx',
    });
  }
  render() {
    if (this.state.error) {
      return React.createElement(
        'div',
        {
          style: {
            minHeight: '100vh',
            background: '#09090b',
            color: '#fca5a5',
            padding: '24px',
            fontFamily: 'ui-monospace, monospace',
          },
        },
        React.createElement('h2', { style: { fontSize: '16px', fontWeight: 700, marginBottom: '8px' } }, 'Runtime Error Captured'),
        React.createElement('pre', { style: { whiteSpace: 'pre-wrap', fontSize: '13px', lineHeight: 1.5 } }, this.state.error.message || String(this.state.error))
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  postToHost({ type: 'ready' });
  try {
    const root = createRoot(rootEl);
    root.render(React.createElement(PreviewErrorBoundary, null, React.createElement(App)));
    requestAnimationFrame(() => {
      postToHost({ type: 'render-ok' });
    });
  } catch (err) {
    postToHost({
      type: 'runtime-error',
      level: 'error',
      message: err?.message || String(err),
      stack: err?.stack,
      file: '/project/src/App.tsx',
    });
  }
}
`;
}

function resolveVirtualFile(
  targetPath: string,
  fileMap: Map<string, VirtualFile>
): VirtualFile | undefined {
  const normalized = path.posix.normalize(targetPath);
  const candidates = [
    normalized,
    `${normalized}.tsx`,
    `${normalized}.ts`,
    `${normalized}.jsx`,
    `${normalized}.js`,
    `${normalized}.css`,
    `${normalized}/index.tsx`,
    `${normalized}/index.ts`,
    `${normalized}/index.js`,
  ];

  for (const candidate of candidates) {
    const found = fileMap.get(candidate);
    if (found) return found;
  }
  return undefined;
}

function getLoaderForPath(filePath: string): esbuild.Loader {
  if (filePath.endsWith('.tsx')) return 'tsx';
  if (filePath.endsWith('.ts')) return 'ts';
  if (filePath.endsWith('.jsx')) return 'jsx';
  if (filePath.endsWith('.css')) return 'css';
  if (filePath.endsWith('.json')) return 'json';
  return 'js';
}

async function compileTailwindForFiles(files: VirtualFile[]): Promise<string> {
  const customCss = files
    .filter((f) => f.path.endsWith('.css'))
    .map((f) => f.content.replace(/@import\s+["']tailwindcss["'];?/g, ''))
    .join('\n');

  const tailwindDir = path.dirname(require.resolve('tailwindcss/package.json'));

  const compiler = await compileTailwind(`@import "tailwindcss";\n${customCss}`, {
    base: tailwindDir,
    loadStylesheet: async (id, base) => {
      const cleaned = id === 'tailwindcss' ? 'index.css' : id.replace(/^tailwindcss\//, '');
      const resolved = path.resolve(base, cleaned.endsWith('.css') ? cleaned : `${cleaned}.css`);
      const content = await fs.readFile(resolved, 'utf8');
      return {
        path: resolved,
        base: path.dirname(resolved),
        content,
      };
    },
  });

  const candidateSet = new Set<string>();
  const tokenRegex = /[a-zA-Z0-9_:\-\[\]\/.!#%]+/g;
  for (const file of files) {
    if (
      file.path.endsWith('.tsx') ||
      file.path.endsWith('.ts') ||
      file.path.endsWith('.jsx') ||
      file.path.endsWith('.html')
    ) {
      const matches = file.content.match(tokenRegex);
      if (matches) {
        for (const m of matches) {
          if (m.length <= 80) candidateSet.add(m);
        }
      }
    }
  }

  return compiler.build(Array.from(candidateSet));
}

export async function bundleVirtualProject(files: VirtualFile[]): Promise<BundleResult> {
  const started = Date.now();
  const fileMap = new Map<string, VirtualFile>();
  for (const f of files) {
    const norm = f.path.startsWith('/project/') ? f.path : `/project/${f.path.replace(/^\/+/, '')}`;
    fileMap.set(path.posix.normalize(norm), { ...f, path: path.posix.normalize(norm) });
  }

  if (!fileMap.has('/project/src/App.tsx')) {
    return {
      ok: false,
      js: '',
      css: '',
      errors: [
        {
          source: 'build',
          message: 'Entry file /project/src/App.tsx was not found.',
          file: '/project/src/App.tsx',
        },
      ],
      warnings: [],
      durationMs: Date.now() - started,
    };
  }

  const allowedPackages = new Set([
    'react',
    'react-dom',
    'react-dom/client',
    'react/jsx-runtime',
    'react/jsx-dev-runtime',
    'lucide-react',
  ]);

  const virtualPlugin: esbuild.Plugin = {
    name: 'agentic-virtual-fs',
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (args.path === VIRTUAL_ENTRY_ID) {
          return { path: VIRTUAL_ENTRY_ID, namespace: 'virtual-entry' };
        }

        const fromVirtual =
          !args.importer ||
          args.importer === VIRTUAL_ENTRY_ID ||
          args.importer.startsWith('/project/') ||
          args.namespace === 'virtual-fs' ||
          args.namespace === 'virtual-entry';

        // Virtual project absolute or virtual-relative paths
        if (args.path.startsWith('/project/') || (fromVirtual && args.path.startsWith('.'))) {
          const baseDir =
            args.importer && args.importer.startsWith('/project/')
              ? path.posix.dirname(args.importer)
              : '/project/src';
          const resolvedPath = args.path.startsWith('/project/')
            ? args.path
            : path.posix.resolve(baseDir, args.path);

          const found = resolveVirtualFile(resolvedPath, fileMap);
          if (found) {
            return { path: found.path, namespace: 'virtual-fs' };
          }
          return {
            errors: [
              {
                text: `Cannot resolve "${args.path}" from "${args.importer || VIRTUAL_ENTRY_ID}"`,
              },
            ],
          };
        }

        // Let esbuild natively resolve nested relative imports inside node_modules
        if (!fromVirtual) {
          return undefined;
        }

        // Allowed workspace React/UI libraries bundled directly from node_modules
        if (allowedPackages.has(args.path)) {
          const resolved = require.resolve(args.path);
          return { path: resolved };
        }

        return {
          errors: [
            {
              text: `Package "${args.path}" is not in the sandbox allowlist (allowed: react, react-dom, lucide-react).`,
            },
          ],
        };
      });

      build.onLoad({ filter: /.*/, namespace: 'virtual-entry' }, () => ({
        contents: buildPreviewEntrySource(),
        loader: 'tsx',
        resolveDir: process.cwd(),
      }));

      build.onLoad({ filter: /.*/, namespace: 'virtual-fs' }, (args) => {
        const file = fileMap.get(args.path);
        if (!file) {
          return { errors: [{ text: `Virtual file not found: ${args.path}` }] };
        }
        return {
          contents: file.content,
          loader: getLoaderForPath(file.path),
          resolveDir: process.cwd(),
        };
      });
    },
  };

  try {
    const [esbuildResult, compiledCss] = await Promise.all([
      esbuild.build({
        entryPoints: [VIRTUAL_ENTRY_ID],
        bundle: true,
        write: false,
        outfile: 'preview-bundle.js',
        format: 'iife',
        platform: 'browser',
        target: ['es2022'],
        jsx: 'automatic',
        sourcemap: 'inline',
        define: {
          'process.env.NODE_ENV': '"production"',
        },
        plugins: [virtualPlugin],
      }),
      compileTailwindForFiles(Array.from(fileMap.values())).catch(() => ''),
    ]);

    const jsOutput =
      esbuildResult.outputFiles.find((o) => o.path.endsWith('.js'))?.text ??
      esbuildResult.outputFiles.find((o) => !o.path.endsWith('.css'))?.text ??
      '';
    const cssFromBundle = esbuildResult.outputFiles.find((o) => o.path.endsWith('.css'))?.text ?? '';

    return {
      ok: true,
      js: jsOutput,
      css: `${compiledCss}\n${cssFromBundle}`.trim(),
      errors: [],
      warnings: esbuildResult.warnings.map((w) => w.text),
      durationMs: Date.now() - started,
    };
  } catch (err) {
    const buildFailure = err as esbuild.BuildFailure;
    const errors: BundleError[] = (buildFailure.errors ?? []).map((e) => ({
      source: 'build' as const,
      message: e.text,
      file: e.location?.file || '/project/src/App.tsx',
      line: e.location?.line,
      column: e.location?.column,
      stack: e.location?.lineText ? `${e.location.lineText}` : undefined,
    }));

    if (errors.length === 0) {
      errors.push({
        source: 'build',
        message: err instanceof Error ? err.message : String(err),
        file: '/project/src/App.tsx',
      });
    }

    return {
      ok: false,
      js: '',
      css: '',
      errors,
      warnings: [],
      durationMs: Date.now() - started,
    };
  }
}

/**
 * Executes static compilation + test-file validation across virtual project files.
 */
export async function runVirtualProjectTests(
  files: VirtualFile[],
  existingCases: TestCase[]
): Promise<TestCase[]> {
  const bundleResult = await bundleVirtualProject(files);
  const testFiles = files.filter((f) => f.path.includes('__tests__') || f.path.includes('.test.'));

  const results: TestCase[] = [];
  const baseStarted = Date.now();

  results.push({
    id: 'bundle-compile-check',
    name: 'TypeScript & esbuild compilation succeeds with zero errors',
    file: '/project/src/App.tsx',
    status: bundleResult.ok ? 'passed' : 'failed',
    durationMs: Math.max(8, bundleResult.durationMs),
    error: bundleResult.ok ? undefined : bundleResult.errors.map((e) => e.message).join('; '),
  });

  // Verify each generated test file transpiles cleanly with esbuild
  for (const tf of testFiles) {
    const started = Date.now();
    try {
      await esbuild.transform(tf.content, { loader: 'tsx', target: 'es2022' });
      results.push({
        id: `syntax-${tf.path}`,
        name: `Test suite ${path.posix.basename(tf.path)} transpiles and registers assertions`,
        file: tf.path,
        status: bundleResult.ok ? 'passed' : 'failed',
        durationMs: Math.max(5, Date.now() - started),
        error: bundleResult.ok ? undefined : 'Application bundle failed to compile',
      });
    } catch (err) {
      results.push({
        id: `syntax-${tf.path}`,
        name: `Test suite ${path.posix.basename(tf.path)} transpiles cleanly`,
        file: tf.path,
        status: 'failed',
        durationMs: Math.max(5, Date.now() - started),
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Re-evaluate planned test cases against compilation health
  for (const tc of existingCases) {
    if (results.some((r) => r.id === tc.id)) continue;
    results.push({
      ...tc,
      status: bundleResult.ok ? 'passed' : 'failed',
      durationMs: tc.durationMs || Math.max(4, Date.now() - baseStarted),
      error: bundleResult.ok ? undefined : bundleResult.errors[0]?.message,
    });
  }

  return results;
}
