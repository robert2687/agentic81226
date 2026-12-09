import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: [
      'apiKey',
      'token',
      'GEMINI_API_KEY',
      'NVIDIA_API_KEY',
      'githubToken',
      'Authorization',
      'headers.authorization',
      '*.apiKey',
      '*.nvidiaApiKey',
      '*.token',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: 'agentic-studio-server',
    tracingEnabled: process.env.LANGSMITH_TRACING === 'true' || Boolean(process.env.OTEL_EXPORTER_OTLP_ENDPOINT),
  },
});

export function createRunLogger(runId: string, projectId?: string) {
  return logger.child({
    runId,
    projectId: projectId || 'unknown',
  });
}
