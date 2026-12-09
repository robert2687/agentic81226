export const START = '__START__';
export const END = '__END__';

export type NodeAction<S> = (state: S) => Promise<Partial<S>>;
export type RouterFn<S> = (state: S) => string;

export interface Checkpoint<S> {
  threadId: string;
  step: number;
  node: string;
  state: S;
  timestamp: string;
}

export class MemorySaver<S> {
  private checkpoints = new Map<string, Checkpoint<S>[]>();

  save(threadId: string, step: number, node: string, state: S): void {
    const list = this.checkpoints.get(threadId) ?? [];
    list.push({
      threadId,
      step,
      node,
      state: structuredClone(state),
      timestamp: new Date().toISOString(),
    });
    this.checkpoints.set(threadId, list);
  }

  getHistory(threadId: string): Checkpoint<S>[] {
    return this.checkpoints.get(threadId) ?? [];
  }
}

export class StateGraph<S extends Record<string, unknown>> {
  private nodes = new Map<string, NodeAction<S>>();
  private edges = new Map<string, string>();
  private conditionalEdges = new Map<
    string,
    { router: RouterFn<S>; mapping: Record<string, string> }
  >();

  addNode(name: string, action: NodeAction<S>): this {
    this.nodes.set(name, action);
    return this;
  }

  addEdge(from: string, to: string): this {
    this.edges.set(from, to);
    return this;
  }

  addConditionalEdges(
    from: string,
    router: RouterFn<S>,
    mapping: Record<string, string>
  ): this {
    this.conditionalEdges.set(from, { router, mapping });
    return this;
  }

  compile(options?: { checkpointer?: MemorySaver<S> }) {
    const nodes = this.nodes;
    const edges = this.edges;
    const conditionalEdges = this.conditionalEdges;
    const checkpointer = options?.checkpointer;

    return {
      async *stream(
        initialState: S,
        config: { threadId: string; signal?: AbortSignal; maxSteps?: number }
      ): AsyncGenerator<{ node: string; state: S }> {
        let state = structuredClone(initialState);
        let currentNode = edges.get(START);
        let step = 0;
        const maxSteps = config.maxSteps ?? 25;

        while (currentNode && currentNode !== END) {
          if (config.signal?.aborted) {
            throw new Error('Pipeline aborted by user');
          }
          if (step >= maxSteps) {
            throw new Error(`Graph exceeded maximum steps (${maxSteps})`);
          }

          const action = nodes.get(currentNode);
          if (!action) {
            throw new Error(`Graph node "${currentNode}" is not registered`);
          }

          const delta = await action(state);
          state = { ...state, ...delta };
          step += 1;

          if (checkpointer) {
            checkpointer.save(config.threadId, step, currentNode, state);
          }

          yield { node: currentNode, state };

          const cond = conditionalEdges.get(currentNode);
          if (cond) {
            const branchKey = cond.router(state);
            currentNode = cond.mapping[branchKey] ?? END;
          } else {
            currentNode = edges.get(currentNode) ?? END;
          }
        }
      },
    };
  }
}
