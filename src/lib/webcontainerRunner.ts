import type { WebContainer } from '@webcontainer/api';
import type { VirtualFile } from '../../packages/shared/schemas';

export type ProjectFiles = Record<string, string>;

let containerPromise: Promise<WebContainer> | null = null;
let activeServerProcess: { kill: () => void } | null = null;

async function getOrBootWebContainer(): Promise<WebContainer> {
  const { WebContainer: WC } = await import('@webcontainer/api');
  if (!containerPromise) {
    containerPromise = WC.boot();
  }
  return containerPromise;
}

export async function bootAndMountWebContainer(
  files: VirtualFile[],
  onLog: (line: string) => void
): Promise<boolean> {
  if (!window.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
    return false;
  }

  try {
    onLog('[webcontainer] Booting Node.js runtime in browser...');
    const instance = await getOrBootWebContainer();

    const tree: Record<string, { file: { contents: string } }> = {};
    for (const f of files) {
      const rel = f.path.replace(/^\/project\//, '').replace(/^\/+/, '');
      if (!rel || rel.includes('..')) continue;
      const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
      if (dir) {
        await instance.fs.mkdir(dir, { recursive: true });
      }
      await instance.fs.writeFile(rel, f.content);
      tree[rel] = { file: { contents: f.content } };
    }

    onLog(`[webcontainer] Mounted ${Object.keys(tree).length} project files into WebContainer FS.`);
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    onLog(`[webcontainer] Fallback to Sandboxed Bundler (${msg})`);
    return false;
  }
}

export async function applyPatch(files: ProjectFiles): Promise<void> {
  if (!window.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
    return;
  }
  const instance = await getOrBootWebContainer();
  for (const [rawPath, content] of Object.entries(files)) {
    const rel = rawPath.replace(/^\/project\//, '').replace(/^\/+/, '');
    if (!rel || rel.includes('..')) continue;
    const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
    if (dir) {
      await instance.fs.mkdir(dir, { recursive: true });
    }
    await instance.fs.writeFile(rel, content);
  }
}

export async function startProject(
  files: ProjectFiles,
  callbacks: {
    onOutput: (chunk: string) => void;
    onServerReady: (port: number, url: string) => void;
    onError: (message: string) => void;
  }
): Promise<void> {
  if (!window.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
    callbacks.onOutput(
      '[runtime] Cross-origin isolation inactive; using server-side esbuild sandbox preview.\n'
    );
    return;
  }

  try {
    const instance = await getOrBootWebContainer();
    activeServerProcess?.kill();
    await applyPatch(files);

    instance.on('server-ready', (port, url) => {
      callbacks.onServerReady(port, url);
    });

    const installProc = await instance.spawn('npm', ['install']);
    installProc.output.pipeTo(
      new WritableStream({
        write(data) {
          callbacks.onOutput(data);
        },
      })
    );
    const installCode = await installProc.exit;
    if (installCode !== 0) {
      callbacks.onError(`npm install exited with code ${installCode}`);
      return;
    }

    const devProc = await instance.spawn('npm', ['run', 'dev']);
    activeServerProcess = devProc;
    devProc.output.pipeTo(
      new WritableStream({
        write(data) {
          callbacks.onOutput(data);
          if (/\b(SyntaxError|TypeError|ReferenceError|Failed to resolve import)\b/.test(data)) {
            callbacks.onError(data);
          }
        },
      })
    );
  } catch (err) {
    callbacks.onError(err instanceof Error ? err.message : String(err));
  }
}
