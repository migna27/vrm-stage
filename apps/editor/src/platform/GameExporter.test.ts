import { describe, expect, it } from "vitest";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { createSampleProject } from "@vrmstage/project-schema";
import {
  buildPortableProjectArchive,
  buildStandalonePlayableHtml,
  buildWebPlayableZip,
  injectProjectIntoPlayerHtml,
  parsePortableProjectArchive,
  sanitizeAssetFileName
} from "./GameExporter";

const SAMPLE_TEMPLATE =
  "<!doctype html><html><head><meta charset='utf-8'/><title>VRMStage Player</title></head><body><div id='root'></div></body></html>";

describe("GameExporter", () => {
  it("deduplicates colliding asset filenames safely", () => {
    const used = new Set<string>();
    expect(sanitizeAssetFileName("avatar.vrm", used)).toBe("avatar.vrm");
    expect(sanitizeAssetFileName("avatar.vrm", used)).toBe("avatar_2.vrm");
    expect(sanitizeAssetFileName("folder/my file!.glb", used)).toBe("my_file_.glb");
  });

  it("safely injects project JSON containing </script> and $-tokens without corrupting HTML", () => {
    const project = createSampleProject();
    project.meta.title = "Juego $& </script> <Demo>";
    project.dialogues[0].nodes.push({
      id: "xss_test",
      type: "say",
      speakerName: "Hana",
      text: "Cierre </script> y $1 token & salto\u2028linea"
    });

    const html = injectProjectIntoPlayerHtml(SAMPLE_TEMPLATE, project);
    expect(html).toContain("<title>Juego $&amp; &lt;/script&gt; &lt;Demo&gt;</title>");
    expect(html).toContain("window.__VRMSTAGE_PROJECT__=");
    expect(html).not.toContain("</script> y $1");
    expect(html).toContain("\\u003c/script\\u003e");
  });

  it("builds a standalone playable HTML with base64 embedded assets", async () => {
    const project = createSampleProject();
    const assetBytes = new Uint8Array([1, 2, 3, 4, 255]);
    const assetId = "local_vrma_test";
    project.assets.push({
      id: assetId,
      name: "wave.vrma",
      kind: "vrma",
      url: "blob:http://localhost/mock",
      bundlePath: "assets/wave.vrma",
      addedAt: "2026-12-28T00:00:00.000Z"
    });

    const blobs = new Map<string, Blob>([
      [assetId, new Blob([assetBytes], { type: "model/gltf-binary" })]
    ]);
    const result = await buildStandalonePlayableHtml(SAMPLE_TEMPLATE, project, blobs);
    expect(result.fileName.endsWith(".html")).toBe(true);
    expect(result.embeddedAssetCount).toBe(1);
    expect(result.html).toContain("window.__VRMSTAGE_EMBEDDED_ASSETS__=");
    expect(result.html).toContain('"local_vrma_test"');
    expect(result.html).toContain("./assets/wave.vrma");
    expect(result.totalBytes).toBeGreaterThan(SAMPLE_TEMPLATE.length);
  });

  it("builds a valid itch.io/web ZIP package with runtime, manifest, assets, and launchers", async () => {
    const project = createSampleProject();
    const payload = new Uint8Array([10, 20, 30, 40]);
    const assetId = "local_glb_prop";
    project.assets.push({
      id: assetId,
      name: "sword.glb",
      kind: "glb",
      url: "blob:http://localhost/sword",
      addedAt: "2026-12-28T00:00:00.000Z"
    });

    const blobs = new Map<string, Blob>([
      [assetId, new Blob([payload], { type: "model/gltf-binary" })]
    ]);
    const zipResult = await buildWebPlayableZip(SAMPLE_TEMPLATE, project, blobs);
    expect(zipResult.fileName.endsWith("-web.zip")).toBe(true);
    expect(zipResult.assetCount).toBe(1);

    const extracted = unzipSync(zipResult.zipBytes);
    expect(extracted["index.html"]).toBeDefined();
    expect(extracted["project.vrmproj.json"]).toBeDefined();
    expect(extracted["assets/sword.glb"]).toEqual(payload);
    expect(extracted["Jugar-Windows.bat"]).toBeDefined();
    expect(extracted["jugar-mac-linux.sh"]).toBeDefined();
    expect(extracted["LEEME.txt"]).toBeDefined();

    const parsedProj = JSON.parse(strFromU8(extracted["project.vrmproj.json"]));
    const swordAsset = parsedProj.assets.find((a: { id: string }) => a.id === assetId);
    expect(swordAsset.url).toBe("./assets/sword.glb");
  });

  it("round-trips portable .vrmstage.zip archives with blobs and thumbnail, rejecting missing manifest", async () => {
    const project = createSampleProject();
    const rawBytes = new Uint8Array([9, 8, 7, 6, 5, 4]);
    const assetId = "local_tex_cover";
    project.assets.push({
      id: assetId,
      name: "cover.png",
      kind: "texture",
      url: "blob:http://localhost/cover",
      addedAt: "2026-12-30T00:00:00.000Z"
    });
    const blobs = new Map<string, Blob>([[assetId, new Blob([rawBytes], { type: "image/png" })]]);
    const thumb = "data:image/jpeg;base64,QUJD";

    const archive = await buildPortableProjectArchive(project, blobs, thumb);
    expect(archive.fileName.endsWith(".vrmstage.zip")).toBe(true);
    expect(archive.assetCount).toBe(1);

    const rawEntries = unzipSync(archive.zipBytes);
    expect(rawEntries["project.vrmproj.json"]).toBeDefined();
    expect(rawEntries["manifest.json"]).toBeDefined();
    expect(rawEntries["thumbnail.txt"]).toBeDefined();

    const imported = parsePortableProjectArchive(archive.zipBytes);
    expect(imported.project.meta.title).toBe(project.meta.title);
    expect(imported.thumbnailDataUrl).toBe(thumb);
    const restoredBlob = imported.assetBlobs.get(assetId);
    expect(restoredBlob).toBeDefined();
    expect(new Uint8Array(await restoredBlob!.arrayBuffer())).toEqual(rawBytes);

    const brokenZip = zipSync({ "README.txt": strToU8("no manifest here") });
    expect(() => parsePortableProjectArchive(brokenZip)).toThrow("project.vrmproj.json");
  });
});
