import { describe, expect, it } from "vitest";
import {
  collectAssetIds,
  documentSchema,
  emptyDocument,
  publicationIssues,
  safeUrl,
} from "../src/lib/content";
import { demoAssetId, demoDraft } from "../src/lib/demo";
describe("content boundary", () => {
  it("accepts editor data and collects image IDs without duplicates", () => {
    expect(documentSchema.parse(demoDraft.document)).toEqual(
      demoDraft.document,
    );
    expect(collectAssetIds(demoDraft.document)).toEqual([demoAssetId]);
    expect(publicationIssues(demoDraft.document)).toEqual([]);
  });
  it("allows incomplete drafts but rejects them for publication", () => {
    expect(documentSchema.safeParse(emptyDocument()).success).toBe(true);
    expect(publicationIssues(emptyDocument()).length).toBeGreaterThanOrEqual(5);
  });
  it.each([
    "javascript:alert(1)",
    "data:text/html,hi",
    "//evil.test",
    "file:///secret",
    "  javascript:alert(1)",
  ])("rejects unsafe link %s", (url) => {
    expect(safeUrl.safeParse(url).success).toBe(false);
  });
  it("rejects arbitrary HTML components, props, schema changes and huge block lists", () => {
    const doc = structuredClone(demoDraft.document);
    expect(
      documentSchema.safeParse({ ...doc, schema_version: 2 }).success,
    ).toBe(false);
    expect(
      documentSchema.safeParse({
        ...doc,
        content: {
          ...doc.content,
          content: [{ type: "HTML", props: { id: "x", html: "<script>" } }],
        },
      }).success,
    ).toBe(false);
    expect(
      documentSchema.safeParse({
        ...doc,
        content: {
          ...doc.content,
          content: [
            {
              type: "Heading",
              props: { ...doc.content.content[0].props, onClick: "alert(1)" },
            },
          ],
        },
      }).success,
    ).toBe(false);
    expect(
      documentSchema.safeParse({
        ...doc,
        content: {
          ...doc.content,
          content: Array(101).fill(doc.content.content[0]),
        },
      }).success,
    ).toBe(false);
  });
  it("requires image descriptions and complete image layouts", () => {
    const doc = structuredClone(demoDraft.document);
    doc.meta.hero.alt = "";
    expect(publicationIssues(doc)).toContain("每張圖片都需要替代文字");
  });
});
