import { z } from 'zod';

export const AgentIdSchema = z.enum([
  'orchestrator',
  'planner',
  'designer',
  'architect',
  'coder',
  'tester',
  'reviewer',
  'patcher',
]);
export type AgentId = z.infer<typeof AgentIdSchema>;

export const AgentStatusSchema = z.enum(['idle', 'running', 'done', 'error']);
export type AgentStatus = z.infer<typeof AgentStatusSchema>;

export const EventLevelSchema = z.enum(['info', 'warn', 'error', 'success']);
export type EventLevel = z.infer<typeof EventLevelSchema>;

export const TokenUsageSchema = z.object({
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
  estimatedCostUsd: z.number().nonnegative(),
});
export type TokenUsage = z.infer<typeof TokenUsageSchema>;

export const AgentEventSchema = z.object({
  id: z.string(),
  runId: z.string(),
  agent: AgentIdSchema,
  status: AgentStatusSchema,
  level: EventLevelSchema,
  message: z.string(),
  timestamp: z.string(),
  filesChanged: z.array(z.string()),
  tokenUsage: TokenUsageSchema.optional(),
});
export type AgentEvent = z.infer<typeof AgentEventSchema>;

export const VirtualFileSchema = z.object({
  path: z.string().min(1),
  content: z.string(),
  language: z.string().optional(),
});
export type VirtualFile = z.infer<typeof VirtualFileSchema>;

export const PRDFeatureSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  priority: z.enum(['must', 'should', 'could']),
  acceptanceCriteria: z.array(z.string()),
});

export const PRDSchema = z.object({
  title: z.string(),
  summary: z.string(),
  targetUsers: z.array(z.string()),
  features: z.array(PRDFeatureSchema),
  userFlows: z.array(
    z.object({
      name: z.string(),
      steps: z.array(z.string()),
    })
  ),
  diffNotes: z.array(z.string()).optional(),
});
export type PRD = z.infer<typeof PRDSchema>;

export const DesignSpecSchema = z.object({
  themeMode: z.enum(['dark', 'light']),
  palette: z.object({
    background: z.string(),
    surface: z.string(),
    primary: z.string(),
    accent: z.string(),
    text: z.string(),
    muted: z.string(),
  }),
  typography: z.object({
    displayFont: z.string(),
    bodyFont: z.string(),
    monoFont: z.string(),
  }),
  components: z.array(
    z.object({
      name: z.string(),
      purpose: z.string(),
      states: z.array(z.string()),
    })
  ),
  accessibilityNotes: z.array(z.string()),
});
export type DesignSpec = z.infer<typeof DesignSpecSchema>;

export const ArchitectureSpecSchema = z.object({
  overview: z.string(),
  fileTree: z.array(z.string()),
  dependencies: z.array(z.string()),
  dataModels: z.array(
    z.object({
      name: z.string(),
      fields: z.array(z.object({ name: z.string(), type: z.string() })),
    })
  ),
  apiContracts: z.array(
    z.object({
      method: z.string(),
      path: z.string(),
      description: z.string(),
    })
  ),
});
export type ArchitectureSpec = z.infer<typeof ArchitectureSpecSchema>;

export const CoderOutputSchema = z.object({
  summary: z.string(),
  files: z.array(VirtualFileSchema).min(1),
});
export type CoderOutput = z.infer<typeof CoderOutputSchema>;

export const ReviewFindingSchema = z.object({
  severity: z.enum(['critical', 'warning', 'info']),
  category: z.enum(['security', 'a11y', 'performance', 'style']),
  file: z.string(),
  message: z.string(),
  suggestion: z.string(),
});
export type ReviewFinding = z.infer<typeof ReviewFindingSchema>;

export const ReviewerOutputSchema = z.object({
  approved: z.boolean(),
  summary: z.string(),
  findings: z.array(ReviewFindingSchema),
});
export type ReviewerOutput = z.infer<typeof ReviewerOutputSchema>;

export const TestCaseSchema = z.object({
  id: z.string(),
  name: z.string(),
  file: z.string(),
  status: z.enum(['passed', 'failed']),
  durationMs: z.number().nonnegative(),
  error: z.string().optional(),
});
export type TestCase = z.infer<typeof TestCaseSchema>;

export const TesterOutputSchema = z.object({
  testFiles: z.array(VirtualFileSchema),
  cases: z.array(
    z.object({
      name: z.string(),
      file: z.string(),
      assertion: z.string(),
    })
  ),
});
export type TesterOutput = z.infer<typeof TesterOutputSchema>;

export const PatchOutputSchema = z.object({
  diagnosis: z.string(),
  rootCause: z.string(),
  patches: z.array(
    z.object({
      path: z.string(),
      unifiedDiff: z.string().optional(),
      updatedContent: z.string(),
    })
  ),
  escalateToUser: z.boolean(),
  escalationReason: z.string().optional(),
});
export type PatchOutput = z.infer<typeof PatchOutputSchema>;

export const BudgetConfigSchema = z.object({
  maxTokens: z.number().int().min(4000).max(500000),
  maxWallClockMs: z.number().int().min(15000).max(600000),
  maxPatchIterations: z.number().int().min(1).max(5),
  maxReviewLoops: z.number().int().min(0).max(3),
});
export type BudgetConfig = z.infer<typeof BudgetConfigSchema>;

export const AgentConfigSchema = z.object({
  id: AgentIdSchema,
  name: z.string(),
  role: z.string(),
  model: z.string(),
  temperature: z.number().min(0).max(2),
  maxTokens: z.number().int().min(512).max(65536),
  systemPrompt: z.string(),
});
export type AgentConfig = z.infer<typeof AgentConfigSchema>;

export const AuditLogEntrySchema = z.object({
  id: z.string(),
  runId: z.string(),
  timestamp: z.string(),
  agent: AgentIdSchema,
  action: z.string(),
  detail: z.string(),
  filesTouched: z.array(z.string()),
});
export type AuditLogEntry = z.infer<typeof AuditLogEntrySchema>;

export const ProjectSnapshotSchema = z.object({
  id: z.string(),
  label: z.string(),
  timestamp: z.string(),
  prompt: z.string(),
  files: z.array(VirtualFileSchema),
  prd: PRDSchema.optional(),
  tokenUsage: TokenUsageSchema,
});
export type ProjectSnapshot = z.infer<typeof ProjectSnapshotSchema>;

export const ProjectStatusSchema = z.enum(['Ready', 'Building', 'Live', 'Error']);
export type ProjectStatus = z.infer<typeof ProjectStatusSchema>;

export const ProjectSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(120),
  description: z.string(),
  status: ProjectStatusSchema,
  stack: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
  files: z.array(VirtualFileSchema),
  snapshots: z.array(ProjectSnapshotSchema),
  prd: PRDSchema.optional(),
  design: DesignSpecSchema.optional(),
  architecture: ArchitectureSpecSchema.optional(),
  tests: z.array(TestCaseSchema).optional(),
  reviewFindings: z.array(ReviewFindingSchema).optional(),
  auditLogs: z.array(AuditLogEntrySchema),
});
export type Project = z.infer<typeof ProjectSchema>;

export const GenerateRunRequestSchema = z.object({
  projectId: z.string().min(1),
  prompt: z.string().min(3).max(8000),
  stack: z.array(z.string()).default(['React 18', 'TypeScript', 'Tailwind CSS']),
  planningOnly: z.boolean().default(false),
  refineMode: z.boolean().default(false),
  imageBase64: z.string().optional(),
  imageMimeType: z.string().optional(),
  existingFiles: z.array(VirtualFileSchema).optional(),
  existingPrd: PRDSchema.optional(),
  approvedExtraDeps: z.array(z.string()).optional(),
  budget: BudgetConfigSchema.default({
    maxTokens: 120000,
    maxWallClockMs: 180000,
    maxPatchIterations: 3,
    maxReviewLoops: 2,
  }),
  agentConfigs: z.record(AgentIdSchema, AgentConfigSchema.partial()).optional(),
});
export type GenerateRunRequest = z.infer<typeof GenerateRunRequestSchema>;

export const PatchRequestSchema = z.object({
  projectId: z.string().min(1),
  runId: z.string().optional(),
  errors: z.array(
    z.object({
      source: z.enum(['build', 'runtime', 'test', 'console']),
      message: z.string(),
      stack: z.string().optional(),
      file: z.string().optional(),
      line: z.number().optional(),
    })
  ).min(1),
  files: z.array(VirtualFileSchema).min(1),
  iteration: z.number().int().min(1).max(3).default(1),
  maxPatchIterations: z.number().int().min(1).max(3).default(3),
  agentConfig: AgentConfigSchema.partial().optional(),
});
export type PatchRequest = z.infer<typeof PatchRequestSchema>;

export const PreviewMessageSchema = z.object({
  source: z.literal('agentic-preview'),
  type: z.enum(['ready', 'console', 'runtime-error', 'render-ok']),
  level: z.enum(['log', 'warn', 'error']).optional(),
  message: z.string().optional(),
  stack: z.string().optional(),
  file: z.string().optional(),
  line: z.number().optional(),
});
export type PreviewMessage = z.infer<typeof PreviewMessageSchema>;

export const PipelineStatusSchema = z.enum([
  'idle',
  'running',
  'completed',
  'aborted',
  'escalated',
  'error',
]);
export type PipelineStatus = z.infer<typeof PipelineStatusSchema>;

export interface GraphState {
  runId: string;
  projectId: string;
  prompt: string;
  stack: string[];
  planningOnly: boolean;
  refineMode: boolean;
  imageBase64?: string;
  imageMimeType?: string;
  prd: PRD | null;
  design: DesignSpec | null;
  architecture: ArchitectureSpec | null;
  files: VirtualFile[];
  testCases: TestCase[];
  reviewFindings: ReviewFinding[];
  errors: Array<{ source: string; message: string; stack?: string; file?: string }>;
  iteration: number;
  reviewLoop: number;
  budget: BudgetConfig;
  tokenUsage: TokenUsage;
  startedAt: number;
  status: PipelineStatus;
}
