import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import type { AppDatabase } from "../orm.ts";
import type { ScanState } from "../../../core/retrieval/extraction/scanned-content.ts";
import type { IndexedChunk } from "../../../core/retrieval/indexing.ts";
import {
  knowledgeBases,
  knowledgeChunks,
  knowledgeDocuments,
  knowledgeSources,
  type KnowledgeBase,
  type KnowledgeChunk,
  type KnowledgeDocument,
  type KnowledgeSource,
  type NewKnowledgeBase,
  type NewKnowledgeDocument,
  type NewKnowledgeSource,
} from "../schema/knowledge_bases.ts";

export type {
  KnowledgeBase,
  KnowledgeChunk,
  KnowledgeDocument,
  KnowledgeSource,
  NewKnowledgeBase,
  NewKnowledgeDocument,
  NewKnowledgeSource,
};

export interface KnowledgeBaseSummary extends KnowledgeBase {
  sourceCount: number;
  documentCount: number;
}

/** A chunk with the names a search hit shows. */
export interface SourcedChunk extends KnowledgeChunk {
  documentName: string;
  sourceName: string;
}

export class KnowledgeBaseRepository {
  constructor(private db: AppDatabase) {}

  async createBase(row: NewKnowledgeBase): Promise<KnowledgeBase> {
    const [result] = await this.db.insert(knowledgeBases).values(row).returning();
    return result;
  }

  async findBase(id: number): Promise<KnowledgeBase | undefined> {
    const [row] = await this.db
      .select()
      .from(knowledgeBases)
      .where(eq(knowledgeBases.id, id));
    return row;
  }

  async listBases(): Promise<KnowledgeBaseSummary[]> {
    const bases = await this.db
      .select()
      .from(knowledgeBases)
      .orderBy(asc(knowledgeBases.name));
    const sources = await this.db
      .select({ kbId: knowledgeSources.kbId, documents: count(knowledgeDocuments.id) })
      .from(knowledgeSources)
      .leftJoin(knowledgeDocuments, eq(knowledgeDocuments.sourceId, knowledgeSources.id))
      .groupBy(knowledgeSources.id);
    return bases.map((base) => {
      const own = sources.filter((s) => s.kbId === base.id);
      return {
        ...base,
        sourceCount: own.length,
        documentCount: own.reduce((total, s) => total + s.documents, 0),
      };
    });
  }

  async updateBase(
    id: number,
    patch: Partial<Pick<KnowledgeBase, "name" | "description" | "updatedAt">>,
  ): Promise<void> {
    await this.db.update(knowledgeBases).set(patch).where(eq(knowledgeBases.id, id));
  }

  async deleteBase(id: number): Promise<void> {
    await this.db.delete(knowledgeBases).where(eq(knowledgeBases.id, id));
  }

  async createSource(row: NewKnowledgeSource): Promise<KnowledgeSource> {
    const [result] = await this.db.insert(knowledgeSources).values(row).returning();
    return result;
  }

  async findSource(id: number): Promise<KnowledgeSource | undefined> {
    const [row] = await this.db
      .select()
      .from(knowledgeSources)
      .where(eq(knowledgeSources.id, id));
    return row;
  }

  async listSources(kbId: number): Promise<KnowledgeSource[]> {
    return await this.db
      .select()
      .from(knowledgeSources)
      .where(eq(knowledgeSources.kbId, kbId))
      .orderBy(asc(knowledgeSources.priority), asc(knowledgeSources.name));
  }

  async updateSource(
    id: number,
    patch: Partial<Pick<KnowledgeSource, "name" | "priority">>,
  ): Promise<void> {
    await this.db.update(knowledgeSources).set(patch).where(eq(knowledgeSources.id, id));
  }

  async deleteSource(id: number): Promise<void> {
    await this.db.delete(knowledgeSources).where(eq(knowledgeSources.id, id));
  }

  async createDocument(row: NewKnowledgeDocument): Promise<KnowledgeDocument> {
    const [result] = await this.db.insert(knowledgeDocuments).values(row).returning();
    return result;
  }

  async findDocument(id: number): Promise<KnowledgeDocument | undefined> {
    const [row] = await this.db
      .select()
      .from(knowledgeDocuments)
      .where(eq(knowledgeDocuments.id, id));
    return row;
  }

  async listDocuments(kbId: number): Promise<KnowledgeDocument[]> {
    const rows = await this.db
      .select({ document: knowledgeDocuments })
      .from(knowledgeDocuments)
      .innerJoin(knowledgeSources, eq(knowledgeDocuments.sourceId, knowledgeSources.id))
      .where(eq(knowledgeSources.kbId, kbId))
      .orderBy(asc(knowledgeDocuments.originalName));
    return rows.map((r) => r.document);
  }

  async listSourceDocuments(sourceId: number): Promise<KnowledgeDocument[]> {
    return await this.db
      .select()
      .from(knowledgeDocuments)
      .where(eq(knowledgeDocuments.sourceId, sourceId));
  }

  /** The same file, by content, anywhere in the base. */
  async findDocumentBySha256(
    kbId: number,
    sha256: string,
  ): Promise<KnowledgeDocument | undefined> {
    const [row] = await this.db
      .select({ document: knowledgeDocuments })
      .from(knowledgeDocuments)
      .innerJoin(knowledgeSources, eq(knowledgeDocuments.sourceId, knowledgeSources.id))
      .where(and(eq(knowledgeSources.kbId, kbId), eq(knowledgeDocuments.sha256, sha256)));
    return row?.document;
  }

  async deleteDocument(id: number): Promise<void> {
    await this.db.delete(knowledgeDocuments).where(eq(knowledgeDocuments.id, id));
  }

  async findUnindexedDocumentIds(): Promise<number[]> {
    const rows = await this.db
      .select({ id: knowledgeDocuments.id })
      .from(knowledgeDocuments)
      .where(isNull(knowledgeDocuments.indexedAt));
    return rows.map((r) => r.id);
  }

  async setExtractedText(
    id: number,
    extractedTextPath: string,
    scan: ScanState | null,
  ): Promise<void> {
    await this.db
      .update(knowledgeDocuments)
      .set({ extractedTextPath, scan })
      .where(eq(knowledgeDocuments.id, id));
  }

  async updateScan(id: number, scan: ScanState): Promise<void> {
    await this.db
      .update(knowledgeDocuments)
      .set({ scan })
      .where(eq(knowledgeDocuments.id, id));
  }

  async setTotalChunks(id: number, totalChunks: number): Promise<void> {
    await this.db
      .update(knowledgeDocuments)
      .set({ totalChunks })
      .where(eq(knowledgeDocuments.id, id));
  }

  async setError(id: number, error: string | null): Promise<void> {
    await this.db
      .update(knowledgeDocuments)
      .set({ error })
      .where(eq(knowledgeDocuments.id, id));
  }

  async markIndexed(id: number, indexedAt: number): Promise<void> {
    await this.db
      .update(knowledgeDocuments)
      .set({ indexedAt })
      .where(eq(knowledgeDocuments.id, id));
  }

  /** Back to how an upload leaves it: no text, no chunks, nothing indexed. */
  async resetIndexing(id: number): Promise<void> {
    await this.db.delete(knowledgeChunks).where(eq(knowledgeChunks.documentId, id));
    await this.db
      .update(knowledgeDocuments)
      .set({ extractedTextPath: null, scan: null, totalChunks: null, indexedAt: null, error: null })
      .where(eq(knowledgeDocuments.id, id));
  }

  async countChunks(documentId: number): Promise<number> {
    const [{ total }] = await this.db
      .select({ total: count() })
      .from(knowledgeChunks)
      .where(eq(knowledgeChunks.documentId, documentId));
    return total;
  }

  /** Chunks stored so far for each document of the base. */
  async countChunksByDocument(kbId: number): Promise<Map<number, number>> {
    const rows = await this.db
      .select({ documentId: knowledgeChunks.documentId, total: count() })
      .from(knowledgeChunks)
      .innerJoin(knowledgeDocuments, eq(knowledgeChunks.documentId, knowledgeDocuments.id))
      .innerJoin(knowledgeSources, eq(knowledgeDocuments.sourceId, knowledgeSources.id))
      .where(eq(knowledgeSources.kbId, kbId))
      .groupBy(knowledgeChunks.documentId);
    return new Map(rows.map((r) => [r.documentId, r.total]));
  }

  async addChunk(documentId: number, chunk: IndexedChunk): Promise<void> {
    await this.db.insert(knowledgeChunks).values({ documentId, ...chunk });
  }

  /** Embeddings of up to `limit` chunks of the base, picked at random. */
  async sampleChunkVectors(kbId: number, limit: number): Promise<string[]> {
    const rows = await this.db
      .select({ vector: knowledgeChunks.vector })
      .from(knowledgeChunks)
      .innerJoin(knowledgeDocuments, eq(knowledgeChunks.documentId, knowledgeDocuments.id))
      .innerJoin(knowledgeSources, eq(knowledgeDocuments.sourceId, knowledgeSources.id))
      .where(eq(knowledgeSources.kbId, kbId))
      .orderBy(sql`random()`)
      .limit(limit);
    return rows.map((r) => r.vector);
  }

  async findChunksByPriority(
    kbId: number,
    priority: KnowledgeSource["priority"],
  ): Promise<SourcedChunk[]> {
    const rows = await this.db
      .select({
        chunk: knowledgeChunks,
        documentName: knowledgeDocuments.originalName,
        sourceName: knowledgeSources.name,
      })
      .from(knowledgeChunks)
      .innerJoin(knowledgeDocuments, eq(knowledgeChunks.documentId, knowledgeDocuments.id))
      .innerJoin(knowledgeSources, eq(knowledgeDocuments.sourceId, knowledgeSources.id))
      .where(and(eq(knowledgeSources.kbId, kbId), eq(knowledgeSources.priority, priority)))
      .orderBy(asc(knowledgeChunks.documentId), asc(knowledgeChunks.chunkIndex));
    return rows.map(({ chunk, documentName, sourceName }) => ({
      ...chunk,
      documentName,
      sourceName,
    }));
  }
}
