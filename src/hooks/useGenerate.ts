import { useCallback, useRef, useState } from 'react';
import { applyPatch, startProject, type ProjectFiles } from '../lib/webcontainerRunner';

export interface AgentLogEntry {
  agent: string;
  status: string;
  message: string;
}

const MAX_PATCH_ATTEMPTS = 3;

export function useGenerate(modelSpec?: { planner?: string; coder?: string; patcher?: string }) {
  const [log, setLog] = useState<AgentLogEntry[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [busy, setBusy] = useState(false);
  const filesRef = useRef<ProjectFiles>({});
  const attempts = useRef(0);
  const patching = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const push = (e: AgentLogEntry) => setLog((l) => [...l, e]);

  /** Patcher loop: send error + files to the server, write the fix, let Vite hot reload. */
  const heal = useCallback(
    async (errorText: string) => {
      if (patching.current || attempts.current >= MAX_PATCH_ATTEMPTS) return;
      patching.current = true;
      attempts.current += 1;
      push({
        agent: 'patcher',
        status: 'running',
        message: `Fix attempt ${attempts.current}/${MAX_PATCH_ATTEMPTS}`,
      });
      try {
        const res = await fetch('/api/patch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            error: errorText,
            files: filesRef.current,
            model: modelSpec?.patcher,
          }),
        });
        const { files } = (await res.json()) as { files: ProjectFiles };
        if (Object.keys(files ?? {}).length === 0) throw new Error('Patcher returned no changes');
        filesRef.current = { ...filesRef.current, ...files };
        await applyPatch(files);
        push({
          agent: 'patcher',
          status: 'done',
          message: `Patched: ${Object.keys(files).join(', ')}`,
        });
      } catch (e) {
        push({ agent: 'patcher', status: 'error', message: String(e) });
      } finally {
        setTimeout(() => {
          patching.current = false;
        }, 4000);
      }
    },
    [modelSpec?.patcher]
  );

  const generate = useCallback(
    async (prompt: string) => {
      setBusy(true);
      setLog([]);
      setPreviewUrl(undefined);
      attempts.current = 0;
      abortRef.current?.abort();
      const abort = (abortRef.current = new AbortController());

      try {
        const res = await fetch('/api/generate', {
          method: 'POST',
          signal: abort.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, models: modelSpec }),
        });
        if (!res.ok || !res.body) throw new Error(`Server error ${res.status}`);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const chunks = buffer.split('\n\n');
          buffer = chunks.pop() ?? '';
          for (const chunk of chunks) {
            if (!chunk.startsWith('data: ')) continue;
            const ev = JSON.parse(chunk.slice(6)) as
              | { type: 'agent'; agent: string; status: string; message: string }
              | { type: 'error'; message: string }
              | { type: 'files'; files: ProjectFiles }
              | { type: 'done' };
            if (ev.type === 'agent') {
              push({ agent: ev.agent, status: ev.status, message: ev.message });
            }
            if (ev.type === 'error') {
              push({ agent: 'system', status: 'error', message: ev.message });
            }
            if (ev.type === 'files') {
              filesRef.current = ev.files;
              push({
                agent: 'system',
                status: 'running',
                message: 'Installing dependencies in WebContainer...',
              });
              await startProject(ev.files, {
                onOutput: (c) => window.dispatchEvent(new CustomEvent('wc:output', { detail: c })),
                onServerReady: (_p, url) => setPreviewUrl(url),
                onError: (m) => heal(m),
              });
            }
          }
        }
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          push({ agent: 'system', status: 'error', message: String(e) });
        }
      } finally {
        setBusy(false);
      }
    },
    [heal, modelSpec]
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  return { generate, stop, busy, log, previewUrl };
}
