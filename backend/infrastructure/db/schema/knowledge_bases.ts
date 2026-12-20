import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import type { ScanState } from "../../../core/retrieval/extraction/scanned-content.ts";

export const knowledgeBases = sqliteTable("knowledge_bases", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  // Search embeds the query with the model the chunks were embedded with.
  embeddingModel: text("embeddingModel").notNull(),
  createdAt: integer("createdAt").notNull(),
  updatedAt: integer("updatedAt").notNull(),
});

export const knowledgeSources = sqliteTable("knowledge_sources", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kbId: integer("kbId")
    .notNull()
    .references(() => knowledgeBases.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  // 1 is searched first; 2 and 3 only when nothing matched before them.
  priority: integer("priority").$type<1 | 2 | 3>().notNull(),
  createdAt: integer("createdAt").notNull(),
}, (table) => [index("knowledge_sources_kb_id_idx").on(table.kbId)]);

export const knowledgeDocuments = sqliteTable("knowledge_documents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sourceId: integer("sourceId")
    .notNull()
    .references(() => knowledgeSources.id, { onDelete: "cascade" }),
  originalName: text("originalName").notNull(),
  mimeType: text("mimeType").notNull(),
  sizeBytes: integer("sizeBytes").notNull(),
  storagePath: text("storagePath").notNull(),
  // Null until the text is extracted, in the background after upload.
  extractedTextPath: text("extractedTextPath"),
  sha256: text("sha256").notNull(),
  // Scanned pages and images inside the file, and what OCR read from them.
  scan: text("scan", { mode: "json" }).$type<ScanState>(),
  // Chunks the text splits into, once it is known.
  totalChunks: integer("totalChunks"),
  // Why the file could not be indexed, until it is tried again.
  error: text("error"),
  createdAt: integer("createdAt").notNull(),
  // Null until every chunk of the file is stored in knowledge_chunks.
  indexedAt: integer("indexedAt"),
}, (table) => [index("knowledge_documents_source_id_idx").on(table.sourceId)]);

export const knowledgeChunks = sqliteTable(
  "knowledge_chunks",
  {
    documentId: integer("documentId")
      .notNull()
      .references(() => knowledgeDocuments.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunkIndex").notNull(),
    startChar: integer("startChar").notNull(),
    text: text("text").notNull(),
    vector: text("vector").notNull(),
  },
  (table) => [primaryKey({ columns: [table.documentId, table.chunkIndex] })],
);

export type KnowledgeBase = typeof knowledgeBases.$inferSelect;
export type NewKnowledgeBase = typeof knowledgeBases.$inferInsert;
export type KnowledgeSource = typeof knowledgeSources.$inferSelect;
export type NewKnowledgeSource = typeof knowledgeSources.$inferInsert;
export type KnowledgeDocument = typeof knowledgeDocuments.$inferSelect;
export type NewKnowledgeDocument = typeof knowledgeDocuments.$inferInsert;
export type KnowledgeChunk = typeof knowledgeChunks.$inferSelect;
