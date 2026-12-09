import { GoogleGenAI, ThinkingLevel, type Schema } from '@google/genai';
import { z } from 'zod';
import type { TokenUsage } from '../../packages/shared/schemas';

export interface LLMGenerateOptions<T> {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  responseSchema: Schema;
  imageBase64?: string;
  imageMimeType?: string;
  signal?: AbortSignal;
  thinkingLevel?: ThinkingLevel;
}

export interface LLMGenerateResult<T> {
  data: T;
  tokenUsage: TokenUsage;
  model: string;
}

export interface LLMProvider {
  readonly name: string;
  generateStructured<T>(options: LLMGenerateOptions<T>): Promise<LLMGenerateResult<T>>;
}

function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number {
  const isProTier = model.includes('neon') || model.includes('carbon') || model.includes('pro');
  const inputRate = isProTier ? 0.00000125 : 0.00000015;
  const outputRate = isProTier ? 0.000005 : 0.0000006;
  return Number((inputTokens * inputRate + outputTokens * outputRate).toFixed(6));
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

export class GeminiLLMProvider implements LLMProvider {
  readonly name = 'gemini';
  private client: GoogleGenAI | null = null;

  private getClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      throw new Error(
        'GEMINI_API_KEY is not configured. Add a valid key in Settings > Secrets to run agents.'
      );
    }
    if (!this.client) {
      this.client = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }
    return this.client;
  }

  async generateStructured<T>(options: LLMGenerateOptions<T>): Promise<LLMGenerateResult<T>> {
    if (options.signal?.aborted) {
      throw new Error('Run aborted by user');
    }

    const ai = this.getClient();
    const model = options.model || 'gemini-4-hydrogen';

    const buildContents = (promptText: string) => {
      if (options.imageBase64 && options.imageMimeType) {
        return {
          parts: [
            {
              inlineData: {
                mimeType: options.imageMimeType,
                data: options.imageBase64,
              },
            },
            { text: promptText },
          ],
        };
      }
      return promptText;
    };

    const callModel = async (promptText: string) => {
      if (options.signal?.aborted) {
        throw new Error('Run aborted by user');
      }

      const config: Record<string, unknown> = {
        systemInstruction: options.systemPrompt,
        responseMimeType: 'application/json',
        responseSchema: options.responseSchema,
      };

      if (options.thinkingLevel && model.startsWith('gemini-4')) {
        config.thinkingConfig = { thinkingLevel: options.thinkingLevel };
      }

      const response = await ai.models.generateContent({
        model,
        contents: buildContents(promptText),
        config,
      });

      if (options.signal?.aborted) {
        throw new Error('Run aborted by user');
      }

      const rawText = response.text ?? '';
      const inputTokens = response.usageMetadata?.promptTokenCount ?? 0;
      const outputTokens = response.usageMetadata?.candidatesTokenCount ?? 0;
      const totalTokens = response.usageMetadata?.totalTokenCount ?? inputTokens + outputTokens;

      return {
        rawText,
        usage: {
          inputTokens,
          outputTokens,
          totalTokens,
          estimatedCostUsd: estimateCostUsd(model, inputTokens, outputTokens),
        },
      };
    };

    const firstAttempt = await callModel(options.userPrompt);

    try {
      const parsed = JSON.parse(stripMarkdownFences(firstAttempt.rawText));
      const validated = options.schema.parse(parsed);
      return {
        data: validated,
        tokenUsage: firstAttempt.usage,
        model,
      };
    } catch (firstErr) {
      // Automatic repair retry with Zod error diagnostics
      const errMessage = firstErr instanceof Error ? firstErr.message : String(firstErr);
      const repairPrompt = `The previous JSON output failed schema validation.
Error: ${errMessage}

Broken output:
${firstAttempt.rawText.slice(0, 6000)}

Return ONLY valid JSON matching the required schema.`;

      const repairAttempt = await callModel(repairPrompt);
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
          estimatedCostUsd: estimateCostUsd(model, combinedInput, combinedOutput),
        },
        model,
      };
    }
  }
}

export function createLLMProvider(): LLMProvider {
  const providerName = (process.env.LLM_PROVIDER || 'gemini').toLowerCase();
  if (providerName === 'gemini' || providerName === 'vertex') {
    return new GeminiLLMProvider();
  }
  throw new Error(
    `LLM_PROVIDER="${providerName}" selected, but server is configured for Gemini (@google/genai). Set LLM_PROVIDER=gemini.`
  );
}
