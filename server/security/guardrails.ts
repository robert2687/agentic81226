import path from 'node:path';
import type { VirtualFile } from '../../packages/shared/schemas';

const SANDBOX_ROOT = '/project';

const DENIED_PACKAGES = new Set([
  'child_process',
  'node-pty',
  'vm2',
  'shelljs',
  'execa',
  'puppeteer',
  'playwright',
  'fs-extra',
]);

const SECRET_PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: 'Google API Key', regex: /AIza[0-9A-Za-z_-]{35}/g },
  { name: 'OpenAI / Stripe Secret Key', regex: /\bsk-[A-Za-z0-9]{20,}\b/g },
  { name: 'GitHub Token', regex: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { name: 'AWS Access Key', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'Env Secret Reference', regex: /process\.env\.(GEMINI_API_KEY|SUPABASE_SERVICE_ROLE_KEY)/g },
];

const UNSAFE_NETWORK_PATTERNS: RegExp[] = [
  /169\.254\.169\.254/,
  /http:\/\/127\.0\.0\.1/,
  /http:\/\/localhost:(?!3000)/,
  /eval\s*\(/,
  /new\s+Function\s*\(/,
];

/**
 * Normalizes a generated file path and guarantees it remains strictly inside /project.
 * Throws an error on traversal attempts or platform file overrides.
 */
export function normalizeSandboxPath(rawPath: string): string {
  if (!rawPath || rawPath.includes('\0')) {
    throw new Error(`Invalid file path: "${rawPath}"`);
  }

  let candidate = rawPath.trim().replace(/\\/g, '/');
  if (!candidate.startsWith('/')) {
    candidate = `${SANDBOX_ROOT}/${candidate}`;
  } else if (!candidate.startsWith(`${SANDBOX_ROOT}/`) && candidate !== SANDBOX_ROOT) {
    candidate = `${SANDBOX_ROOT}${candidate}`;
  }

  const normalized = path.posix.normalize(candidate);
  if (!normalized.startsWith(`${SANDBOX_ROOT}/`)) {
    throw new Error(`Sandbox violation: path "${rawPath}" escapes ${SANDBOX_ROOT}`);
  }

  // Block touching platform config files even inside normalized roots if suspicious
  const baseName = path.posix.basename(normalized);
  if (baseName === '.env' || baseName === '.env.local') {
    throw new Error(`Sandbox violation: cannot write sensitive file "${normalized}"`);
  }

  return normalized;
}

/**
 * Delimits untrusted user input or generated code so prompts cannot hijack system instructions.
 */
export function delimitUntrustedContent(label: string, content: string): string {
  const sanitized = content
    .replace(/<\/?(system|instruction|prompt|tool_call)>/gi, '[filtered-tag]')
    .slice(0, 24000);
  return `<<<BEGIN_UNTRUSTED_${label}>>>\n${sanitized}\n<<<END_UNTRUSTED_${label}>>>`;
}

/**
 * Validates dependencies against denylist and flags extra dependencies beyond Architect's list.
 */
export function auditDependencies(
  proposedDeps: string[],
  approvedExtraDeps: string[] = [],
  architectDeps: string[] = []
): { blocked: string[]; requiresApproval: string[] } {
  const blocked: string[] = [];
  const requiresApproval: string[] = [];
  const architectSet = new Set(architectDeps.map((d) => d.toLowerCase()));
  const approvedSet = new Set(approvedExtraDeps.map((d) => d.toLowerCase()));

  for (const dep of proposedDeps) {
    const clean = dep.trim().toLowerCase();
    if (DENIED_PACKAGES.has(clean)) {
      blocked.push(dep);
    } else if (
      architectSet.size > 0 &&
      !architectSet.has(clean) &&
      !approvedSet.has(clean) &&
      !['react', 'react-dom', 'lucide-react', 'tailwindcss'].includes(clean)
    ) {
      requiresApproval.push(dep);
    }
  }

  return { blocked, requiresApproval };
}

/**
 * Scans generated files for leaked secrets, dangerous imports, or blocked patterns.
 */
export function scanGeneratedFiles(files: VirtualFile[]): {
  safeFiles: VirtualFile[];
  findings: string[];
} {
  const findings: string[] = [];
  const safeFiles: VirtualFile[] = [];

  for (const file of files) {
    const normalizedPath = normalizeSandboxPath(file.path);
    let content = file.content;

    for (const pattern of SECRET_PATTERNS) {
      if (pattern.regex.test(content)) {
        findings.push(`Redacted ${pattern.name} pattern in ${normalizedPath}`);
        content = content.replace(pattern.regex, '[REDACTED_BY_GUARDRAIL]');
      }
      pattern.regex.lastIndex = 0;
    }

    for (const unsafe of UNSAFE_NETWORK_PATTERNS) {
      if (unsafe.test(content)) {
        findings.push(`Potentially unsafe pattern (${unsafe.source}) detected in ${normalizedPath}`);
      }
    }

    for (const pkg of DENIED_PACKAGES) {
      if (content.includes(`'${pkg}'`) || content.includes(`"${pkg}"`)) {
        throw new Error(`Security guardrail blocked prohibited package "${pkg}" in ${normalizedPath}`);
      }
    }

    safeFiles.push({
      ...file,
      path: normalizedPath,
      content,
    });
  }

  return { safeFiles, findings };
}
