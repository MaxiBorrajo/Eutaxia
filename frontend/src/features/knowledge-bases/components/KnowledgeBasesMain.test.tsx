import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMockApiClient, ok, type MockRoute } from "@/test-utils/mockApiClient";
import type { KnowledgeBase, KnowledgeDocument, KnowledgeSource } from "../types";

/**
 * The knowledge bases view against a fake backend: every call goes through
 * apiClient, so mocking that one module controls the whole flow.
 */
const { mockApiClient } = vi.hoisted(() => ({
  mockApiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    request: vi.fn(),
  },
}));

vi.mock("@/lib/apiClient", () => ({ apiClient: mockApiClient }));

function setRoutes(routes: MockRoute[]) {
  const real = createMockApiClient([
    ...routes,
    { method: "get", match: "/api/models", handler: () => ok([]) },
    { method: "get", match: "/api/models/options", handler: () => ok([]) },
    {
      method: "get",
      match: "/api/models/current",
      handler: () => ok({ model: "", provider: "ollama", keyId: "" }),
    },
    {
      method: "get",
      match: "/api/models/embedding-status",
      handler: () => ok({ available: true, model: "nomic-embed-text" }),
    },
  ]);
  mockApiClient.get.mockImplementation(real.get);
  mockApiClient.post.mockImplementation(real.post);
  mockApiClient.put.mockImplementation(real.put);
  mockApiClient.patch.mockImplementation(real.patch);
  mockApiClient.delete.mockImplementation(real.delete);
}

function doc(overrides: Partial<KnowledgeDocument>): KnowledgeDocument {
  return {
    id: 1,
    sourceId: 1,
    originalName: "Clase 04 - Semaforos.pdf",
    mimeType: "application/pdf",
    sizeBytes: 2048,
    createdAt: 1,
    indexedAt: 2,
    status: "ready",
    error: null,
    chunks: { done: 12, total: 12 },
    scan: null,
    ...overrides,
  };
}

function source(overrides: Partial<KnowledgeSource>): KnowledgeSource {
  return { id: 1, kbId: 1, name: "Slides", priority: 1, createdAt: 1, documents: [], ...overrides };
}

function base(sources: KnowledgeSource[]): KnowledgeBase {
  return {
    id: 1,
    name: "Concurrent Programming",
    description: "Course material",
    embeddingModel: "nomic-embed-text",
    createdAt: 1,
    updatedAt: 1,
    sources,
  };
}

const summary = {
  id: 1,
  name: "Concurrent Programming",
  description: "Course material",
  embeddingModel: "nomic-embed-text",
  sourceCount: 0,
  documentCount: 0,
  createdAt: 1,
  updatedAt: 1,
};

async function renderView({ selected }: { selected: boolean }) {
  const { ModelsProvider } = await import("@/features/models/ModelsContext");
  const { KnowledgeBasesProvider, useKnowledgeBases } = await import("../KnowledgeBasesContext");
  const { KnowledgeBasesMain } = await import("./KnowledgeBasesMain");

  // Clicking the base in the sidebar, which this test does not render.
  function SelectFirst() {
    const { knowledgeBases, selectKnowledgeBase } = useKnowledgeBases();
    const firstId = knowledgeBases[0]?.id;
    useEffect(() => {
      if (selected && firstId) selectKnowledgeBase(firstId);
    }, [firstId]);
    return null;
  }

  render(
    <ModelsProvider>
      <KnowledgeBasesProvider>
        <SelectFirst />
        <KnowledgeBasesMain />
      </KnowledgeBasesProvider>
    </ModelsProvider>,
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("KnowledgeBasesMain", () => {
  it("creates a base from the empty view and opens it", async () => {
    let created = false;
    setRoutes([
      { method: "get", match: "/api/knowledge-bases", handler: () => ok(created ? [summary] : []) },
      {
        method: "post",
        match: "/api/knowledge-bases",
        handler: (body) => {
          created = true;
          return ok({ ...base([]), ...(body as object) });
        },
      },
      { method: "get", match: "/api/knowledge-bases/1", handler: () => ok(base([])) },
    ]);
    await renderView({ selected: false });

    await userEvent.type(screen.getByPlaceholderText(/Concurrent Programming/), "Concurrent Programming");
    await userEvent.click(screen.getByRole("button", { name: "Create knowledge base" }));

    expect(await screen.findByRole("heading", { name: "Concurrent Programming" })).toBeInTheDocument();
    expect(mockApiClient.post).toHaveBeenCalledWith("/api/knowledge-bases", {
      name: "Concurrent Programming",
      description: "",
    });
    // Every priority invites adding a source.
    expect(screen.getAllByText(/No sources here yet/)).toHaveLength(3);
  });

  it("lists sources under their priority with each file's status", async () => {
    setRoutes([
      { method: "get", match: "/api/knowledge-bases", handler: () => ok([summary]) },
      {
        method: "get",
        match: "/api/knowledge-bases/1",
        handler: () =>
          ok(
            base([
              source({ documents: [doc({})] }),
              source({
                id: 2,
                name: "Textbook",
                priority: 2,
                documents: [
                  doc({
                    id: 2,
                    sourceId: 2,
                    originalName: "Capitulo 7.pdf",
                    status: "failed",
                    indexedAt: null,
                    error: "The embedding model is not installed.",
                  }),
                ],
              }),
            ]),
          ),
      },
    ]);
    await renderView({ selected: true });

    const high = await screen.findByRole("region", { name: "High priority" });
    expect(within(high).getByText("Clase 04 - Semaforos.pdf")).toBeInTheDocument();
    expect(within(high).getByText(/Ready · 12 chunks/)).toBeInTheDocument();

    const medium = screen.getByRole("region", { name: "Medium priority" });
    expect(within(medium).getByText(/The embedding model is not installed/)).toBeInTheDocument();
    expect(within(medium).getByRole("button", { name: /Retry/ })).toBeInTheDocument();

    expect(within(screen.getByRole("region", { name: "Low priority" })).getByText(/No sources here yet/))
      .toBeInTheDocument();
  });

  it("uploads a folder with each file named after its path, renamed where you changed it", async () => {
    const uploadedNames: string[] = [];
    setRoutes([
      { method: "get", match: "/api/knowledge-bases", handler: () => ok([summary]) },
      {
        method: "get",
        match: "/api/knowledge-bases/1",
        handler: () =>
          ok(base([source({ documents: uploadedNames.map((name, i) => doc({ id: i + 1, originalName: name })) })])),
      },
      {
        method: "post",
        match: "/api/knowledge-bases/sources/1/documents",
        handler: (form) => {
          const files = (form as FormData).getAll("files") as File[];
          uploadedNames.push(...files.map((f) => f.name));
          return ok({ documents: files.map((f, i) => doc({ id: i + 1, originalName: f.name })), skipped: [] });
        },
      },
    ]);
    await renderView({ selected: true });

    // A folder picker gives each file its path, starting with the chosen folder.
    const inFolder = (path: string) => {
      const file = new File(["x"], path.split("/").pop()!);
      Object.defineProperty(file, "webkitRelativePath", { value: path });
      return file;
    };
    await userEvent.upload(await screen.findByTestId("source-1-folder-input"), [
      inFolder("Concurrente/Unidad 1/Clase 04.pdf"),
      inFolder("Concurrente/Resumen.md"),
      inFolder("Concurrente/Thumbs.db"),
      inFolder("Concurrente/clase grabada.mp4"),
    ]);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Name for Unidad 1/Clase 04.pdf")).toHaveValue("Unidad 1/Clase 04");
    expect(within(dialog).getByText(/Left out.*clase grabada\.mp4/)).toBeInTheDocument();
    expect(within(dialog).queryByText(/Thumbs\.db/)).not.toBeInTheDocument();

    const summaryName = within(dialog).getByLabelText("Name for Resumen.md");
    await userEvent.clear(summaryName);
    await userEvent.type(summaryName, "Resumen del parcial 2023");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add 2 files" }));

    // The extension stays, so the backend still knows how to read the file.
    expect(await screen.findByText("Resumen del parcial 2023.md")).toBeInTheDocument();
    expect(uploadedNames).toEqual(["Resumen del parcial 2023.md", "Unidad 1/Clase 04.pdf"]);
  });

  it("uploads nothing when the review is cancelled", async () => {
    setRoutes([
      { method: "get", match: "/api/knowledge-bases", handler: () => ok([summary]) },
      { method: "get", match: "/api/knowledge-bases/1", handler: () => ok(base([source({})])) },
    ]);
    await renderView({ selected: true });

    await userEvent.upload(
      await screen.findByTestId("source-1-file-input"),
      new File(["x"], "Clase 04 - Semaforos.pdf", { type: "application/pdf" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Name for Clase 04 - Semaforos.pdf")).toHaveValue("Clase 04 - Semaforos");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });

  it("polls the progress of files that are still indexing", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { STATUS_POLL_MS } = await import("../hooks/useKnowledgeBase");
    setRoutes([
      { method: "get", match: "/api/knowledge-bases", handler: () => ok([summary]) },
      {
        method: "get",
        match: "/api/knowledge-bases/1",
        handler: () =>
          ok(base([source({ documents: [doc({ status: "pending", indexedAt: null, chunks: { done: 3, total: 12 } })] })])),
      },
      { method: "get", match: "/api/knowledge-bases/1/status", handler: () => ok([doc({})]) },
    ]);
    await renderView({ selected: true });

    expect(await screen.findByText(/Indexing · 3\/12 chunks/)).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(STATUS_POLL_MS));
    expect(await screen.findByText(/Ready · 12 chunks/)).toBeInTheDocument();

    // Nothing is pending any more, so polling stops.
    const polls = mockApiClient.get.mock.calls.filter(([path]) => path === "/api/knowledge-bases/1/status").length;
    await act(() => vi.advanceTimersByTimeAsync(STATUS_POLL_MS * 2));
    expect(mockApiClient.get.mock.calls.filter(([path]) => path === "/api/knowledge-bases/1/status")).toHaveLength(polls);
  });

  it("indexes every file again once confirmed, and shows them indexing", async () => {
    let reindexed = false;
    setRoutes([
      { method: "get", match: "/api/knowledge-bases", handler: () => ok([summary]) },
      {
        method: "get",
        match: "/api/knowledge-bases/1",
        handler: () =>
          ok(base([source({
            documents: [reindexed ? doc({ status: "pending", indexedAt: null, chunks: { done: 0, total: null } }) : doc({})],
          })])),
      },
      {
        method: "post",
        match: "/api/knowledge-bases/1/reindex",
        handler: () => {
          reindexed = true;
          return ok([]);
        },
      },
      { method: "get", match: "/api/knowledge-bases/1/status", handler: () => ok([]) },
    ]);
    await renderView({ selected: true });

    await userEvent.click(await screen.findByTitle("Index every file again from its original"));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Index all 1 file again")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Index again" }));

    expect(await screen.findByText(/Waiting to be indexed/)).toBeInTheDocument();
    expect(mockApiClient.post).toHaveBeenCalledWith("/api/knowledge-bases/1/reindex");
    // While files index, indexing again would race them.
    expect(screen.getByTitle("Wait for the files being indexed to finish")).toBeDisabled();
  });

  it("says so when a search finds nothing in the material", async () => {
    setRoutes([
      { method: "get", match: "/api/knowledge-bases", handler: () => ok([summary]) },
      { method: "get", match: "/api/knowledge-bases/1", handler: () => ok(base([source({ documents: [doc({})] })])) },
      {
        method: "post",
        match: "/api/knowledge-bases/1/search",
        handler: () => ok({ hits: [], pendingDocuments: [] }),
      },
    ]);
    await renderView({ selected: true });

    await userEvent.click(await screen.findByRole("tab", { name: "Try a search" }));
    await userEvent.type(screen.getByLabelText("Question to search for"), "receta de flan");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByText(/Nothing in this base covers 'receta de flan'/)).toBeInTheDocument();
  });

  it("shows each excerpt with the priority, source and file it came from", async () => {
    setRoutes([
      { method: "get", match: "/api/knowledge-bases", handler: () => ok([summary]) },
      { method: "get", match: "/api/knowledge-bases/1", handler: () => ok(base([source({ documents: [doc({})] })])) },
      {
        method: "post",
        match: "/api/knowledge-bases/1/search",
        handler: () =>
          ok({
            hits: [
              {
                text: "Un semáforo es un contador con dos operaciones atómicas.",
                priority: 1,
                sourceName: "Slides",
                documentId: 1,
                documentName: "Clase 04 - Semaforos.pdf",
                startChar: 0,
                score: 0.142,
              },
            ],
            pendingDocuments: [],
          }),
      },
    ]);
    await renderView({ selected: true });

    await userEvent.click(await screen.findByRole("tab", { name: "Try a search" }));
    await userEvent.type(screen.getByLabelText("Question to search for"), "qué es un semáforo");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));

    const excerpts = await screen.findByRole("list", { name: "Excerpts found" });
    expect(within(excerpts).getByText(/dos operaciones atómicas/)).toBeInTheDocument();
    expect(within(excerpts).getByText(/High priority · Slides/)).toBeInTheDocument();
    expect(within(excerpts).getByText("+0.142")).toBeInTheDocument();

    // The file name opens the original.
    await userEvent.click(within(excerpts).getByRole("button", { name: "Clase 04 - Semaforos.pdf" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByTitle("Clase 04 - Semaforos.pdf")).toHaveAttribute(
      "src",
      "/api/knowledge-bases/documents/1/file?inline=1",
    );
  });
});
