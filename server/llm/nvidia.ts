import { z } from 'zod';
import type { LLMGenerateOptions, LLMGenerateResult, LLMProvider } from './provider';

const DEFAULT_BASE_URL = 'https://integrate.api.nvidia.com/v1';

function sanitizeBaseUrl(rawUrl?: string): string {
  const candidate = (rawUrl || '').trim();
  if (!candidate) return DEFAULT_BASE_URL;

  const parsed = new URL(candidate);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Invalid NVIDIA_BASE_URL protocol: ${parsed.protocol}`);
  }
  if (parsed.hostname === '169.254.169.254') {
    throw new Error('Blocked unsafe metadata host in NVIDIA_BASE_URL');
  }
  return candidate.replace(/\/+$/, '');
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

function estimateNvidiaCostUsd(inputTokens: number, outputTokens: number): number {
  return Number((inputTokens * 0.0000003 + outputTokens * 0.0000009).toFixed(6));
}

export class NvidiaProvider implements LLMProvider {
  readonly id = 'nvidia';
  readonly name = 'nvidia';
  private readonly baseUrl: string;

  constructor(
    private readonly apiKey: string,
    baseUrl: string = DEFAULT_BASE_URL
  ) {
    if (!apiKey || !apiKey.trim()) {
      throw new Error('NVIDIA_API_KEY is required to initialize NvidiaProvider');
    }
    this.baseUrl = sanitizeBaseUrl(baseUrl);
  }

  async listModels(signal?: AbortSignal): Promise<string[]> {
    const response = await fetch(`${this.baseUrl}/models`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: 'application/json',
      },
      signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`NVIDIA /models failed (${response.status}): ${errText.slice(0, 300)}`);
    }

    const json = (await response.json()) as { data?: Array<{ id?: string }> };
    const ids = (json.data ?? [])
      .map((item) => item.id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    return Array.from(new Set(ids));
  }

  async generateStructured<T>(options: LLMGenerateOptions<T>): Promise<LLMGenerateResult<T>> {
    if (options.signal?.aborted) {
      throw new Error('Run aborted by user');
    }

    const modelId = options.model.startsWith('nvidia:')
      ? options.model.slice('nvidia:'.length)
      : options.model;

    const schemaHint = JSON.stringify(options.responseSchema);
    const systemContent = `${options.systemPrompt}\n\nRespond ONLY with valid JSON matching this schema:\n${schemaHint}`;

    const callCompletion = async (promptText: string) => {
      if (options.signal?.aborted) {
        throw new Error('Run aborted by user');
      }

      const userContent =
        options.imageBase64 && options.imageMimeType
          ? [
              { type: 'text', text: promptText },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${options.imageMimeType};base64,${options.imageBase64}`,
                },
              },
            ]
          : promptText;

      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        signal: options.signal,
        body: JSON.stringify({
          model: modelId,
          messages: [
            { role: 'system', content: systemContent },
            { role: 'user', content: userContent },
          ],
          temperature: 0.2,
          max_tokens: 4096,
          response_format: { type: 'json_object' },
        }),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        throw new Error(
          `NVIDIA chat/completions error (${response.status}): ${errBody.slice(0, 400)}`
        );
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
          total_tokens?: number;
        };
      };

      const rawText = payload.choices?.[0]?.message?.content ?? '';
      const inputTokens = payload.usage?.prompt_tokens ?? 0;
      const outputTokens = payload.usage?.completion_tokens ?? 0;
      const totalTokens = payload.usage?.total_tokens ?? inputTokens + outputTokens;

      return {
        rawText,
        usage: {
          inputTokens,
          outputTokens,
          totalTokens,
          estimatedCostUsd: estimateNvidiaCostUsd(inputTokens, outputTokens),
        },
      };
    };

    const firstAttempt = await callCompletion(options.userPrompt);

    try {
      const parsed = JSON.parse(stripMarkdownFences(firstAttempt.rawText));
      const validated = options.schema.parse(parsed);
      return {
        data: validated,
        tokenUsage: firstAttempt.usage,
        model: `nvidia:${modelId}`,
      };
    } catch (firstErr) {
      const errMessage =
        firstErr instanceof z.ZodError
          ? firstErr.message
          : firstErr instanceof Error
            ? firstErr.message
            : String(firstErr);

      const repairPrompt = `The previous JSON output failed validation.
Error: ${errMessage}

Broken output:
${firstAttempt.rawText.slice(0, 6000)}

Return ONLY valid JSON matching the required schema.`;

      const repairAttempt = await callCompletion(repairPrompt);
      const parsedRepair = JSON.parse(stripMarkdownFences(repairAttempt.rawText));
      const validatedRepair = options.schema.parse(parsedRepair);

      const combinedInput = firstAttempt.usage.inputTokens + repairAttempt.usage.inputTokens;
      const combinedOutput = firstAttempt.usage.outputTokens + repairAttempt.usage.outputTokens;
      const combinedTotal = firstAttempt.usage.totalTokens + repairAttempt.usage.totalTokens;

      return {
        data: validatedRepair,
        tokenUsage: {
          inputTokens: combinedInput,
          outputTokens: combinedOutput,
          totalTokens: combinedTotal,
          estimatedCostUsd: estimateNvidiaCostUsd(combinedInput, combinedOutput),
        },
        model: `nvidia:${modelId}`,
      };
    }
  }
}
