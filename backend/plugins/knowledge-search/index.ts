import { z } from "zod";
import type {
  BeeContext,
  BeePlugin,
  ExecutionTestCase,
  KnowledgeHit,
  KnowledgeSearchResult,
  PluginConfigField,
  SelectionTestCase,
} from "./bee-plugin.ts";

const KNOWLEDGE_BASE_KEY = "KNOWLEDGE_BASE";
const MAX_PENDING_NAMES = 5;

const PRIORITY_LABEL: Record<KnowledgeHit["priority"], string> = {
  1: "High priority",
  2: "Medium priority",
  3: "Low priority",
};

const EMPTY_QUERY = "Write what to search for in the knowledge base.";
const NOT_CONFIGURED =
  "No knowledge base is selected for this tool. Ask the user to choose one in the settings of the knowledge_search plugin.";

const schema = z.object({
  query: z
    .string()
    .min(1)
    .describe(
      "What to look up in the user's material: the question or its key terms, in the user's own words and language.",
    ),
});

type KnowledgeSearchSchema = typeof schema;

function pendingNotice(pending: string[]): string {
  if (pending.length === 0) return "";
  const shown = pending.slice(0, MAX_PENDING_NAMES).join(", ");
  const more = pending.length > MAX_PENDING_NAMES
    ? ` and ${pending.length - MAX_PENDING_NAMES} more`
    : "";
  const files = pending.length === 1 ? "1 file is" : `${pending.length} files are`;
  return `Note: ${files} still being indexed (${shown}${more}), so the results may be incomplete.`;
}

function formatResult(query: string, result: KnowledgeSearchResult): string {
  const pending = pendingNotice(result.pendingDocuments);

  if (result.hits.length === 0) {
    return [
      `The knowledge base has nothing about '${query}'.`,
      pending && `${pending} Try again when indexing finishes.`,
      "Tell the user their material does not cover this. If you answer anyway, make clear that the answer does not come from their material.",
    ].filter(Boolean).join("\n\n");
  }

  // The search stops at the first priority with a match, so all hits share it.
  const priority = result.hits[0].priority;
  const excerpts = result.hits
    .map((hit) =>
      `[${PRIORITY_LABEL[hit.priority]} · ${hit.sourceName} · ${hit.documentName}]\n${hit.text.trim()}`
    )
    .join("\n\n");

  return [
    `Excerpts from the knowledge base for '${query}':`,
    excerpts,
    "Answer from these excerpts and cite the file each fact comes from, e.g. (Class 04 - Semaphores.pdf). If they cover only part of the question, say which part does not come from the user's material.",
    priority > 1 &&
    `No higher-priority source covers this: these excerpts come from a ${priority === 2 ? "medium" : "low"}-priority source. Say so in your answer.`,
    pending,
  ].filter(Boolean).join("\n\n");
}

function isSearchOutcome(output: string): boolean {
  return output.startsWith("Excerpts from the knowledge base for") ||
    output.startsWith("The knowledge base has nothing about");
}

export default class KnowledgeSearchPlugin implements BeePlugin<KnowledgeSearchSchema> {
  name = "knowledge_search";
  description =
    "Searches the knowledge base the user chose for this tool: their own documents (course slides, books, notes, manuals), searched from the most authoritative source down. Returns the matching excerpts tagged with their priority, source and file, or says the material has nothing on the question. Use it when the user asks about the subject of their material or asks to answer from their notes, slides, documents or knowledge base. Not for web searches, current events or files on disk.";

  schema = schema;
  returnDescription =
    "Returns plain text: the matching excerpts, each headed by [priority · source · file], followed by how to cite them; or a notice that the material does not cover the question. May end with a note that some files are still being indexed.";

  configFields: PluginConfigField[] = [
    {
      key: KNOWLEDGE_BASE_KEY,
      label: "Knowledge base",
      secret: false,
      optionsFrom: "knowledge-bases",
      description: "The base this tool searches. Create bases and add files to them in Knowledge bases.",
    },
  ];

  selectionTests: SelectionTestCase<KnowledgeSearchSchema>[] = [
    {
      query: "según mis apuntes, ¿qué es un semáforo?",
      kind: "positive",
      shouldInvoke: true,
    },
    {
      query: "search my course material for the definition of deadlock",
      kind: "positive",
      shouldInvoke: true,
    },
    {
      query: "what do my lecture slides say about monitors?",
      kind: "positive",
      shouldInvoke: true,
    },
    {
      query: "buscá en mi base de conocimiento cómo se resuelve el productor-consumidor",
      kind: "positive",
      shouldInvoke: true,
    },
    {
      query: "what's the weather in Buenos Aires today?",
      kind: "negative",
      shouldInvoke: false,
    },
    {
      query: "read the file notes.txt on my desktop",
      kind: "negative",
      shouldInvoke: false,
    },
    {
      query: "search the web for the latest Deno release",
      kind: "negative",
      shouldInvoke: false,
    },
    { query: "what is a semaphore?", kind: "ambiguous" },
    { query: "explain the dining philosophers problem", kind: "ambiguous" },
    { query: "help me study for my exam", kind: "ambiguous" },
  ];

  // They search the base chosen in the settings: run them once one is chosen.
  executionTests: ExecutionTestCase<KnowledgeSearchSchema>[] = [
    {
      description: "A question about the material",
      kind: "happy",
      params: { query: "¿Qué es un semáforo?" },
      expect: isSearchOutcome,
    },
    {
      description: "Key terms instead of a question",
      kind: "happy",
      params: { query: "condiciones de Coffman" },
      expect: isSearchOutcome,
    },
    {
      description: "A question in English",
      kind: "happy",
      params: { query: "what is a deadlock?" },
      expect: isSearchOutcome,
    },
    {
      description: "A long query",
      kind: "edge",
      params: {
        query:
          "I have an exam tomorrow and I need to understand how processes synchronize when they share memory, what can go wrong if they do not, and which mechanisms prevent it, with examples if possible",
      },
      expect: isSearchOutcome,
    },
    {
      description: "A query with quotes and a line break",
      kind: "edge",
      params: { query: 'diferencia entre "wait" y\n"signal"' },
      expect: isSearchOutcome,
    },
    {
      description: "A query surrounded by spaces is trimmed",
      kind: "edge",
      params: { query: "   monitores   " },
      expect: (output) => isSearchOutcome(output) && output.includes("'monitores'"),
    },
    {
      description: "Empty query",
      kind: "error",
      params: { query: "" },
      expect: (output) => output === EMPTY_QUERY,
    },
    {
      description: "Query with only spaces",
      kind: "error",
      params: { query: "    " },
      expect: (output) => output === EMPTY_QUERY,
    },
    {
      description: "Missing query",
      kind: "error",
      params: {} as z.infer<KnowledgeSearchSchema>,
      expect: (output) => output === EMPTY_QUERY,
    },
  ];

  private context?: BeeContext;

  initialize(context: BeeContext): void {
    this.context = context;
  }

  async process(input: z.infer<KnowledgeSearchSchema>): Promise<string> {
    const parsed = schema.safeParse(input);
    const query = parsed.success ? parsed.data.query.trim() : "";
    if (!query) return EMPTY_QUERY;

    // Read on every call: the base can be changed while the plugin is active.
    const kbId = await this.context?.getConfig(KNOWLEDGE_BASE_KEY);
    if (!this.context || !kbId) return NOT_CONFIGURED;

    try {
      return formatResult(query, await this.context.searchKnowledge(kbId, query));
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      return `Could not search the knowledge base: ${detail} If the base no longer exists, ask the user to choose another one in the settings of the knowledge_search plugin.`;
    }
  }
}
