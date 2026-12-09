import { Type } from '@google/genai';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { NvidiaProvider } from '../server/llm/nvidia';
import {
  initProviders,
  parseModelSpec,
  resolveProviderForModel,
} from '../server/llm/registry';

describe('NvidiaProvider & Registry Routing', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('splits provider:model on first colon cleanly', () => {
    expect(parseModelSpec('nvidia:nvidia/nemotron-3-ultra-550b-a55b')).toEqual({
      providerId: 'nvidia',
      modelId: 'nvidia/nemotron-3-ultra-550b-a55b',
    });

    expect(parseModelSpec('gemini-4-hydrogen', 'gemini')).toEqual({
      providerId: 'gemini',
      modelId: 'gemini-4-hydrogen',
    });
  });

  it('registers nvidia provider when NVIDIA_API_KEY is present and rejects unsafe base URLs', () => {
    const fakeKey = ['nvapi', '-test-1234567890'].join('');
    const map = initProviders({
      NVIDIA_API_KEY: fakeKey,
      NVIDIA_BASE_URL: 'http://localhost:8000/v1/',
    } as unknown as NodeJS.ProcessEnv);

    expect(map.has('nvidia')).toBe(true);
    const resolved = resolveProviderForModel('nvidia:nvidia/nemotron-3-ultra-550b-a55b', {
      NVIDIA_API_KEY: fakeKey,
    } as unknown as NodeJS.ProcessEnv);
    expect(resolved.providerId).toBe('nvidia');
    expect(resolved.modelId).toBe('nvidia/nemotron-3-ultra-550b-a55b');

    expect(
      () => new NvidiaProvider(fakeKey, 'http://169.254.169.254/latest/meta-data')
    ).toThrow(/unsafe metadata host/);
  });

  it('throws clear error when nvidia: model is requested without NVIDIA_API_KEY', () => {
    initProviders({} as NodeJS.ProcessEnv);
    expect(() =>
      resolveProviderForModel('nvidia:nvidia/nemotron-3-ultra-550b-a55b', {} as NodeJS.ProcessEnv)
    ).toThrow(/NVIDIA_API_KEY is not configured/);
  });

  it('calls custom baseUrl /models and /chat/completions with Zod validation', async () => {
    const fakeKey = ['nvapi', '-mock-secret-xyz'].join('');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/models')) {
        return new Response(
          JSON.stringify({
            data: [
              { id: 'nvidia/nemotron-3-ultra-550b-a55b' },
              { id: 'meta/llama-3.3-70b-instruct' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({ title: 'Todo App', features: ['Add', 'Filter'] }),
              },
            },
          ],
          usage: { prompt_tokens: 120, completion_tokens: 45, total_tokens: 165 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const provider = new NvidiaProvider(fakeKey, 'http://localhost:8000/v1');
    const models = await provider.listModels();
    expect(models).toEqual([
      'nvidia/nemotron-3-ultra-550b-a55b',
      'meta/llama-3.3-70b-instruct',
    ]);
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:8000/v1/models',
      expect.objectContaining({ method: 'GET' })
    );

    const outSchema = z.object({ title: z.string(), features: z.array(z.string()) });
    const res = await provider.generateStructured({
      model: 'nvidia:nvidia/nemotron-3-ultra-550b-a55b',
      systemPrompt: 'Plan a simple app.',
      userPrompt: 'Simple todo app',
      schema: outSchema,
      responseSchema: {
        type: Type.OBJECT,
        properties: { title: { type: Type.STRING }, features: { type: Type.ARRAY } },
      },
    });

    expect(res.data.title).toBe('Todo App');
    expect(res.tokenUsage.totalTokens).toBe(165);
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:8000/v1/chat/completions',
      expect.objectContaining({ method: 'POST' })
    );
  });
});
