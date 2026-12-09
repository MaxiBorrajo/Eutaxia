import { saveToDownloads } from "../../../core/files/save-to-downloads.ts";
import type { EutaxiaMicrokernel } from "../../../core/microkernel/eutaxia-microkernel.ts";
import { zipTsFolder } from "../../../core/files/zip-folder.ts";
import { ResponseBuilder } from "../../../core/api/response.ts";

export async function handleExportPlugin(
  kernel: EutaxiaMicrokernel,
  name: string,
  headers: Record<string, string>,
): Promise<Response> {
  const dir = await kernel.getExternalPluginDir(name);
  if (!dir) {
    return ResponseBuilder.error(
      ["Plugin not found or not an imported (external) plugin."],
      undefined,
      { status: 404, headers },
    );
  }

  const zipBlob = await zipTsFolder(dir, name);

  const filePath = await saveToDownloads(
    `${name}.zip`,
    new Uint8Array(await zipBlob.arrayBuffer()),
  );

  return ResponseBuilder.success({ path: filePath }, { headers });
}
