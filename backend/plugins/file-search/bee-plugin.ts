import type { z } from "zod";

export interface BeeContext {
  getDataDir(): string;
  getModel(): string;
  requestApproval(
    title: string,
    description: string,
    details?: Record<string, string>,
  ): Promise<boolean>;
  reportStep(label: string): void;
  getConfig(key: string): Promise<string | undefined>;
  /**
   * Searches a knowledge base by priority: the first priority with a match
   * answers, so `hits` all share one priority. No hits means the material
   * does not cover the question. Rejects with a readable message when the
   * base does not exist or cannot be searched.
   */
  searchKnowledge(
    kbId: string,
    query: string,
    opts?: { limit?: number },
  ): Promise<KnowledgeSearchResult>;
}

export interface KnowledgeHit {
  text: string;
  /** 1 is the most authoritative material, 3 the least. */
  priority: 1 | 2 | 3;
  sourceName: string;
  documentId: number;
  documentName: string;
  startChar: number;
  score: number;
}

export interface KnowledgeSearchResult {
  hits: KnowledgeHit[];
  /** Files not fully indexed yet, so the results may be incomplete. */
  pendingDocuments: string[];
}

export interface PluginConfigOption {
  value: string;
  label: string;
}

/** Lists the app fills in when the config is shown. */
export type PluginConfigOptionsSource = "knowledge-bases";

export interface PluginConfigField {
  key: string;
  label: string;
  secret?: boolean;
  /** Picked from this list instead of typed. */
  options?: PluginConfigOption[];
  /** Picked from a list the app fills in, e.g. the existing knowledge bases. */
  optionsFrom?: PluginConfigOptionsSource;
  /** One line under the field explaining what it is for. */
  description?: string;
}

export type SelectionCaseKind = "positive" | "negative" | "ambiguous";

export interface SelectionTestCase<S extends z.ZodType = z.ZodType> {
  query: string;
  kind: SelectionCaseKind;
  shouldInvoke?: boolean;
  expectedParams?: Partial<z.infer<S>>;
}

export type ExecutionTestKind = "happy" | "edge" | "error";

export interface ExecutionTestCase<S extends z.ZodType = z.ZodType> {
  description: string;
  kind: ExecutionTestKind;
  params: z.infer<S>;
  expect: (output: string) => boolean;
}

export interface BeePlugin<S extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  schema: S;
  returnDescription?: string;
  selectionTests: SelectionTestCase<S>[];
  executionTests: ExecutionTestCase<S>[];
  configFields?: PluginConfigField[];
  initialize(context: BeeContext): void | Promise<void>;
  process(
    input: z.infer<S>,
    options?: { signal?: AbortSignal },
  ): string | Promise<string>;
  dispose?(): void | Promise<void>;
}
