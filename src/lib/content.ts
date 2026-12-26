import { z } from "zod";

export const safeUrl = z
  .string()
  .max(2048)
  .refine((value) => {
    if (!value) return true;
    try {
      return ["https:", "http:", "mailto:"].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  }, "請填入有效的 https、http 或 mailto 連結");
const text = z.string().max(12000);
export const imageSchema = z.object({
  assetId: z.union([z.uuid(), z.literal("")]),
  alt: z.string().max(300),
  caption: z.string().max(500),
  position: z.enum(["center", "top", "bottom", "left", "right"]),
  width: z.enum(["full", "wide", "narrow"]),
});
const id = { id: z.string().min(1).max(100) };
const block = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) =>
  z
    .object({
      type: z.literal(type),
      props: z.object({ ...id, ...shape }).strict(),
    })
    .strict();
export const blockSchema = z.discriminatedUnion("type", [
  block("Heading", {
    text: z.string().max(300),
    size: z.enum(["large", "medium", "small"]),
    align: z.enum(["left", "center"]),
  }),
  block("Paragraph", { text }),
  block("Image", { image: imageSchema }),
  block("ImageText", {
    image: imageSchema,
    text,
    side: z.enum(["left", "right"]),
    ratio: z.enum(["equal", "image-wide"]),
  }),
  block("ImagePair", { left: imageSchema, right: imageSchema }),
  block("Gallery", {
    images: z.array(imageSchema).max(30),
    columns: z.enum(["2", "3"]),
  }),
  block("Team", {
    memberIds: z.array(z.object({ memberId: z.string().max(100) })).max(30),
    layout: z.enum(["grid", "list"]),
  }),
  block("LinkButton", { label: z.string().max(100), url: safeUrl }),
  block("Spacer", {
    size: z.enum(["small", "medium", "large"]),
    line: z.enum(["yes", "no"]),
  }),
]);
export const documentSchema = z
  .object({
    schema_version: z.literal(1),
    meta: z
      .object({
        title: z.string().max(120),
        titleEn: z.string().max(160),
        summary: z.string().max(300),
        tags: z.array(z.string().max(30)).max(10),
        cover: imageSchema,
        hero: imageSchema,
        members: z
          .array(
            z.object({
              id: z.string().min(1).max(100),
              name: z.string().max(80),
              role: z.string().max(120),
              photo: imageSchema,
            }),
          )
          .max(30),
        links: z
          .array(z.object({ label: z.string().max(80), url: safeUrl }))
          .max(10),
      })
      .strict(),
    content: z
      .object({
        root: z.object({ props: z.object({}).strict() }).strict(),
        content: z.array(blockSchema).max(100),
      })
      .strict(),
  })
  .strict();
export type WorkDocument = z.infer<typeof documentSchema>;
export type Block = z.infer<typeof blockSchema>;
export type ImageRef = z.infer<typeof imageSchema>;
export type Asset = {
  id: string;
  group_id: string;
  name: string;
  path: string;
  preview_path: string | null;
  status: string;
  bytes: number;
  width: number | null;
  height: number | null;
  created_at: string;
  url?: string;
};
export type ImageMap = Record<string, string>;
export type Work = {
  id: string;
  group_id: string;
  slug: string;
  publication_status: "unpublished" | "published" | "unlisted";
  groups?: { name: string; code: string };
  work_drafts?: Draft[];
};
export type Draft = {
  work_id: string;
  document: WorkDocument;
  revision: number;
  updated_at: string;
  updated_by: string | null;
  profiles?: { display_name: string } | null;
};
export type Version = {
  id: string;
  work_id: string;
  version: number;
  document: WorkDocument;
  created_at: string;
  created_by: string;
  reviews?: Review[];
};
export type Review = {
  id: string;
  version_id: string;
  status: "pending" | "approved" | "rejected" | "withdrawn";
  comment: string;
  reviewed_at: string | null;
};
export type PublishedWork = {
  work_id: string;
  slug: string;
  version_id: string;
  document: WorkDocument;
  image_map: ImageMap;
  published_at: string;
};
export const emptyImage: ImageRef = {
  assetId: "",
  alt: "",
  caption: "",
  position: "center",
  width: "full",
};
export function emptyDocument(title = ""): WorkDocument {
  return {
    schema_version: 1,
    meta: {
      title,
      titleEn: "",
      summary: "",
      tags: [],
      cover: { ...emptyImage },
      hero: { ...emptyImage },
      members: [],
      links: [],
    },
    content: { root: { props: {} }, content: [] },
  };
}
export function collectAssetIds(value: unknown): string[] {
  const ids = new Set<string>();
  function visit(v: unknown) {
    if (!v || typeof v !== "object") return;
    for (const [key, item] of Object.entries(v)) {
      if (key === "assetId" && typeof item === "string" && item) ids.add(item);
      else visit(item);
    }
  }
  visit(value);
  return [...ids].sort();
}
export function publicationIssues(doc: WorkDocument): string[] {
  const errors: string[] = [];
  if (!doc.meta.title.trim()) errors.push("請填寫作品名稱");
  if (!doc.meta.summary.trim()) errors.push("請填寫一句話摘要");
  if (!doc.meta.cover.assetId) errors.push("請選擇列表封面");
  if (!doc.meta.hero.assetId) errors.push("請選擇主視覺");
  if (!doc.content.content.length) errors.push("至少加入一個內容區塊");
  function visit(v: unknown) {
    if (!v || typeof v !== "object") return;
    if (
      "assetId" in v &&
      (v as ImageRef).assetId &&
      !(v as ImageRef).alt.trim()
    )
      errors.push("每張圖片都需要替代文字");
    Object.values(v).forEach(visit);
  }
  visit(doc);
  for (const b of doc.content.content) {
    if (
      (b.type === "Image" || b.type === "ImageText") &&
      !b.props.image.assetId
    )
      errors.push("圖片區塊尚未選圖");
    if (
      b.type === "ImagePair" &&
      (!b.props.left.assetId || !b.props.right.assetId)
    )
      errors.push("雙欄圖片需要兩張圖片");
    if (
      b.type === "Gallery" &&
      (!b.props.images.length || b.props.images.some((i) => !i.assetId))
    )
      errors.push("相簿尚未完成選圖");
    if (b.type === "LinkButton" && (!b.props.url || !b.props.label.trim()))
      errors.push("連結按鈕需要文字與網址");
    if (
      b.type === "Team" &&
      b.props.memberIds.some(
        (i) => !doc.meta.members.some((m) => m.id === i.memberId),
      )
    )
      errors.push("團隊區塊含不存在的成員");
  }
  if (doc.meta.members.some((m) => !m.name.trim()))
    errors.push("請填寫成員姓名");
  if (doc.meta.links.some((link) => !link.label.trim() || !link.url))
    errors.push("外部連結需要顯示文字與完整網址");
  return [...new Set(errors)];
}
export const statusLabels: Record<string, string> = {
  unpublished: "未發布",
  published: "已發布",
  unlisted: "已下架",
  pending: "待審核",
  approved: "已核准",
  rejected: "已退回",
  withdrawn: "已撤回",
  draft: "草稿",
  processing: "處理中",
  complete: "完成",
  failed: "失敗",
  cache_pending: "快取待更新",
};
