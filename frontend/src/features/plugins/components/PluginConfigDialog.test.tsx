import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PluginConfigDialog } from "./PluginConfigDialog";
import type { PluginConfigApi } from "../api/pluginConfig";
import type { PluginConfigFieldValue } from "../types";

function fakeApi(fields: PluginConfigFieldValue[]) {
  const values = new Map(fields.map((f) => [f.key, f.value]));
  const api = {
    get: vi.fn(async () => ({
      success: true,
      data: fields.map((f) => ({ ...f, value: values.get(f.key) ?? null })),
    })),
    set: vi.fn(async (_plugin: string, key: string, value: string) => {
      values.set(key, value);
      return { success: true };
    }),
    remove: vi.fn(async () => ({ success: true })),
  };
  return api as unknown as PluginConfigApi & typeof api;
}

const knowledgeBase: PluginConfigFieldValue = {
  key: "KNOWLEDGE_BASE",
  label: "Knowledge base",
  secret: false,
  masked: null,
  value: "1",
  options: [
    { value: "1", label: "Concurrent Programming" },
    { value: "2", label: "Operating Systems" },
  ],
  description: "The base this tool searches.",
};

const instanceUrl: PluginConfigFieldValue = {
  key: "SEARXNG_INSTANCE_URL",
  label: "SearXNG instance URL",
  secret: false,
  masked: null,
  value: null,
};

describe("PluginConfigDialog", () => {
  it("shows a field with choices as a list, with its description", async () => {
    render(
      <PluginConfigDialog
        pluginName="knowledge_search"
        onOpenChange={() => {}}
        api={fakeApi([knowledgeBase])}
      />,
    );

    expect(await screen.findByText("Concurrent Programming")).toBeInTheDocument();
    expect(screen.getByText("The base this tool searches.")).toBeInTheDocument();
    // Picking saves right away: there is nothing to confirm.
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  });

  it("saves a choice as soon as it is picked", async () => {
    const api = fakeApi([knowledgeBase]);
    render(
      <PluginConfigDialog pluginName="knowledge_search" onOpenChange={() => {}} api={api} />,
    );

    // The list reacts to real pointer events, which fireEvent does not send.
    const user = userEvent.setup();
    await user.click(await screen.findByRole("combobox", { name: "Knowledge base" }));
    await user.click(await screen.findByRole("option", { name: "Operating Systems" }));

    await waitFor(() =>
      expect(api.set).toHaveBeenCalledWith("knowledge_search", "KNOWLEDGE_BASE", "2"),
    );
  });

  it("an empty list says there is nothing to choose yet", async () => {
    render(
      <PluginConfigDialog
        pluginName="knowledge_search"
        onOpenChange={() => {}}
        api={fakeApi([{ ...knowledgeBase, value: null, options: [] }])}
      />,
    );

    expect(await screen.findByText("Nothing to choose from yet")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Knowledge base" })).toBeDisabled();
  });

  it("a plain value stays visible after saving", async () => {
    const api = fakeApi([instanceUrl]);
    render(
      <PluginConfigDialog pluginName="web_search" onOpenChange={() => {}} api={api} />,
    );

    const input = await screen.findByPlaceholderText("Not set");
    fireEvent.change(input, { target: { value: "https://searx.example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(api.set).toHaveBeenCalledWith(
        "web_search",
        "SEARXNG_INSTANCE_URL",
        "https://searx.example.com",
      ),
    );
    await waitFor(() => expect(input).toHaveValue("https://searx.example.com"));
  });
});
