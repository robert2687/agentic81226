import { describe, expect, it } from 'vitest';
import { END, MemorySaver, START, StateGraph } from '../server/orchestrator/stateGraph';
import { bundleVirtualProject } from '../server/runtime/bundler';

describe('StateGraph & Virtual Bundler', () => {
  it('executes conditional edges and persists checkpoints in MemorySaver', async () => {
    interface CounterState extends Record<string, unknown> {
      count: number;
      log: string[];
    }

    const checkpointer = new MemorySaver<CounterState>();
    const graph = new StateGraph<CounterState>()
      .addNode('stepA', async (s) => ({
        count: s.count + 1,
        log: [...s.log, 'A'],
      }))
      .addNode('stepB', async (s) => ({
        count: s.count + 10,
        log: [...s.log, 'B'],
      }))
      .addEdge(START, 'stepA')
      .addConditionalEdges('stepA', (s) => (s.count < 2 ? 'loop' : 'finish'), {
        loop: 'stepB',
        finish: END,
      })
      .addEdge('stepB', END);

    const compiled = graph.compile({ checkpointer });
    let last: CounterState = { count: 0, log: [] };

    for await (const step of compiled.stream({ count: 0, log: [] }, { threadId: 'test-thread-1' })) {
      last = step.state;
    }

    expect(last.count).toBe(11);
    expect(last.log).toEqual(['A', 'B']);
    expect(checkpointer.getHistory('test-thread-1').length).toBe(2);
  });

  it('compiles a valid React virtual app and reports structured errors on syntax defects', async () => {
    const okResult = await bundleVirtualProject([
      {
        path: '/project/src/App.tsx',
        content: `
import { useState } from 'react';
export default function App() {
  const [n, setN] = useState(0);
  return <button className="bg-slate-900 text-white p-4" onClick={() => setN(n + 1)}>{n}</button>;
}`,
      },
    ]);

    expect(okResult.ok).toBe(true);
    expect(okResult.js.length).toBeGreaterThan(100);
    expect(okResult.css).toContain('bg-slate-900');

    const badResult = await bundleVirtualProject([
      {
        path: '/project/src/App.tsx',
        content: `export default function App() { return <div><span>Broken JSX</div>; }`,
      },
    ]);

    expect(badResult.ok).toBe(false);
    expect(badResult.errors.length).toBeGreaterThan(0);
  });
});
