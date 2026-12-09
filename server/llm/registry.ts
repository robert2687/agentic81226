import { NvidiaProvider } from './nvidia';
import { GeminiLLMProvider, type LLMProvider } from './provider';

export const GEMINI_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-4-neon',
  'gemini-4-carbon',
] as const;

export const NVIDIA_DEFAULT_MODELS = [
  'nvidia/nemotron-3-ultra-550b-a55b',
  'meta/llama-3.3-70b-instruct',
  'qwen/qwen2.5-coder-32b-instruct',
] as const;

const providers = new Map<string, LLMProvider>();

export function initProviders(env: NodeJS.ProcessEnv = process.env): Map<string, LLMProvider> {
  providers.clear();

  // Always register Gemini provider (enforces GEMINI_API_KEY check on invocation)
  providers.set('gemini', new GeminiLLMProvider());

  if (env.NVIDIA_API_KEY && env.NVIDIA_API_KEY.trim()) {
    providers.set(
      'nvidia',
      new NvidiaProvider(env.NVIDIA_API_KEY.trim(), env.NVIDIA_BASE_URL || undefined)
    );
  }

  return providers;
}

export function getRegisteredProviders(
  env: NodeJS.ProcessEnv = process.env
): Map<string, LLMProvider> {
  if (providers.size === 0) {
    initProviders(env);
  }
  return providers;
}

export function listProviderIds(env: NodeJS.ProcessEnv = process.env): string[] {
  return Array.from(getRegisteredProviders(env).keys());
}

export function getProvider(
  id: string,
  env: NodeJS.ProcessEnv = process.env
): LLMProvider {
  const provider = getRegisteredProviders(env).get(id.toLowerCase());
  if (!provider) {
    throw new Error(`Provider "${id}" is not registered`);
  }
  return provider;
}

/**
 * Splits a model specification on the first colon (`provider:modelId`).
 * Examples:
 * - "nvidia:nvidia/nemotron-3-ultra-550b-a55b" -> { providerId: "nvidia", modelId: "nvidia/nemotron-3-ultra-550b-a55b" }
 * - "gemini-4-hydrogen" -> { providerId: "gemini", modelId: "gemini-4-hydrogen" }
 */
export function parseModelSpec(
  modelSpec: string,
  defaultProvider: string = process.env.LLM_PROVIDER || 'gemini'
): { providerId: string; modelId: string } {
  const trimmed = (modelSpec || '').trim();
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0) {
    return {
      providerId: trimmed.slice(0, colonIdx).toLowerCase(),
      modelId: trimmed.slice(colonIdx + 1),
    };
  }
  return {
    providerId: defaultProvider.toLowerCase(),
    modelId: trimmed || 'gemini-4-hydrogen',
  };
}

export function resolveProviderForModel(
  modelSpec: string,
  env: NodeJS.ProcessEnv = process.env
): { provider: LLMProvider; modelId: string; providerId: string } {
  const reg = getRegisteredProviders(env);
  const { providerId, modelId } = parseModelSpec(modelSpec, env.LLM_PROVIDER || 'gemini');

  const provider = reg.get(providerId);
  if (!provider) {
    if (providerId === 'nvidia') {
      throw new Error(
        'NVIDIA model requested, but NVIDIA_API_KEY is not configured in server environment.'
      );
    }
    throw new Error(
      `LLM provider "${providerId}" is not registered. Available providers: ${Array.from(reg.keys()).join(', ')}.`
    );
  }

  return { provider, modelId, providerId };
}

export async function listAvailableModelsByProvider(
  env: NodeJS.ProcessEnv = process.env
): Promise<Record<string, string[]>> {
  const reg = getRegisteredProviders(env);
  const result: Record<string, string[]> = {
    gemini: [...GEMINI_MODELS],
  };

  const nvidia = reg.get('nvidia');
  if (nvidia && nvidia instanceof NvidiaProvider) {
    try {
      const liveModels = await nvidia.listModels();
      result.nvidia = liveModels.length > 0 ? liveModels : [...NVIDIA_DEFAULT_MODELS];
    } catch {
      result.nvidia = [...NVIDIA_DEFAULT_MODELS];
    }
  }

  return result;
}
