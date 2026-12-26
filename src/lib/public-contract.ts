import { z } from "zod";
import {
  blockSchema,
  documentSchema,
  imageSchema,
  type ImageRef,
  type PublishedWork,
} from "./content";

export const publicImageSchema = imageSchema.extend({
  url: z.url().nullable(),
});
export type PublicImage = z.infer<typeof publicImageSchema>;
const [
  Heading,
  Paragraph,
  Image,
  ImageText,
  ImagePair,
  Gallery,
  Team,
  LinkButton,
  Spacer,
] = blockSchema.options;
export const publicBlockSchema = z.discriminatedUnion("type", [
  Heading,
  Paragraph,
  Image.extend({
    props: Image.shape.props.extend({ image: publicImageSchema }),
  }),
  ImageText.extend({
    props: ImageText.shape.props.extend({ image: publicImageSchema }),
  }),
  ImagePair.extend({
    props: ImagePair.shape.props.extend({
      left: publicImageSchema,
      right: publicImageSchema,
    }),
  }),
  Gallery.extend({
    props: Gallery.shape.props.extend({
      images: z.array(publicImageSchema).max(30),
    }),
  }),
  Team,
  LinkButton,
  Spacer,
]);
export const publicWorkSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  titleEn: z.string(),
  summary: z.string(),
  tags: z.array(z.string()),
  cover: publicImageSchema,
  hero: publicImageSchema,
  members: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      role: z.string(),
      photo: publicImageSchema,
    }),
  ),
  links: documentSchema.shape.meta.shape.links,
  schemaVersion: z.literal(1),
  blocks: z.array(publicBlockSchema),
  image: z.string(),
  description: z.string(),
  galleryImages: z.array(z.string()),
  versionId: z.uuid(),
  publishedAt: z.string(),
  frontendPath: z.string(),
});
export const publicWorkSummarySchema = publicWorkSchema.pick({
  id: true,
  slug: true,
  title: true,
  titleEn: true,
  summary: true,
  tags: true,
  cover: true,
  versionId: true,
  publishedAt: true,
  frontendPath: true,
});
export const navigationSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  label: z.string(),
  href: z.string(),
});
export type PublicWork = z.infer<typeof publicWorkSchema>;

function plainText(markdown: string) {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/^\s*[-*+]\s+/gm, "• ")
    .trim();
}
export function toPublicWork(row: PublishedWork): PublicWork {
  const doc = documentSchema.parse(row.document);
  const image = (value: ImageRef): PublicImage => {
    const url = row.image_map[value.assetId];
    return { ...value, url: url && /^https?:\/\//i.test(url) ? url : null };
  };
  const blocks = doc.content.content.map((block) => {
    if (block.type === "Image" || block.type === "ImageText")
      return {
        ...block,
        props: { ...block.props, image: image(block.props.image) },
      };
    if (block.type === "ImagePair")
      return {
        ...block,
        props: {
          ...block.props,
          left: image(block.props.left),
          right: image(block.props.right),
        },
      };
    if (block.type === "Gallery")
      return {
        ...block,
        props: { ...block.props, images: block.props.images.map(image) },
      };
    return block;
  });
  const galleryImages = doc.content.content
    .filter((b) => b.type === "Gallery")
    .flatMap((b) => b.props.images.map((i) => image(i).url))
    .filter((u): u is string => !!u);
  const paragraphs = doc.content.content
    .filter((b) => b.type === "Paragraph")
    .map((b) => plainText(b.props.text))
    .filter(Boolean);
  return publicWorkSchema.parse({
    id: row.work_id,
    slug: row.slug,
    title: doc.meta.title,
    titleEn: doc.meta.titleEn,
    summary: doc.meta.summary,
    tags: doc.meta.tags,
    cover: image(doc.meta.cover),
    hero: image(doc.meta.hero),
    members: doc.meta.members.map((m) => ({ ...m, photo: image(m.photo) })),
    links: doc.meta.links,
    schemaVersion: 1,
    blocks,
    image: image(doc.meta.hero).url || "",
    description: paragraphs.join("\n\n") || doc.meta.summary,
    galleryImages,
    versionId: row.version_id,
    publishedAt: row.published_at,
    frontendPath: `/works/${row.slug}`,
  });
}
export function toPublicSummary(row: PublishedWork) {
  return publicWorkSummarySchema.parse(toPublicWork(row));
}

export const frontendEffects = [
  {
    action: "save",
    label: "儲存 / 自動儲存草稿",
    changesPublicApi: false,
    effect: "只更新本組草稿；官網與公開 API 維持現有版本。",
  },
  {
    action: "upload",
    label: "上傳 / 更換素材",
    changesPublicApi: false,
    effect: "只加入私人素材庫；選圖、儲存及送審都不會直接公開圖片。",
  },
  {
    action: "submit",
    label: "送審 / 撤回",
    changesPublicApi: false,
    effect: "建立固定送審快照或撤回審核，不更改公開資料。",
  },
  {
    action: "review",
    label: "核准 / 退回",
    changesPublicApi: false,
    effect: "只變更審核狀態，核准後仍需由管理員按發布。",
  },
  {
    action: "publish",
    label: "發布已核准版本 / 還原已核准版本",
    changesPublicApi: true,
    effect:
      "圖片備齊後更新作品列表、導覽與指定 slug 的 API；前端下一次成功讀取可取得該版本。",
  },
  {
    action: "unpublish",
    label: "下架",
    changesPublicApi: true,
    effect:
      "作品從列表與導覽 API 移除，作品 API 回傳 404；原圖公開網址與外部快取不保證立即消失。",
  },
  {
    action: "account",
    label: "帳號 / 白名單 / 組別權限",
    changesPublicApi: false,
    effect: "只影響後臺資格，不會自動下架已發布作品。",
  },
] as const;
export const fieldEffects = [
  {
    field: "meta.title / meta.titleEn",
    output: "title / titleEn / navigation.label",
    frontend: "作品卡片、作品標題與側邊導覽",
  },
  {
    field: "meta.summary / meta.tags",
    output: "summary / tags",
    frontend: "作品摘要、分類與搜尋篩選",
  },
  {
    field: "meta.cover",
    output: "cover.url / cover.position / cover.alt",
    frontend: "首頁作品卡片或展場熱點封面",
  },
  {
    field: "meta.hero",
    output: "hero / image",
    frontend: "作品頁主視覺；image 相容既有 WorkContent",
  },
  {
    field: "content.Paragraph",
    output: "blocks / description（純文字）",
    frontend: "作品介紹；完整 Markdown 與排序在 blocks 中",
  },
  {
    field: "content.Gallery",
    output: "blocks / galleryImages",
    frontend: "作品相簿；galleryImages 為動態長度陣列",
  },
  {
    field: "其餘內容區塊與排序",
    output: "blocks",
    frontend: "前端依 type、順序與 props 套用自己的元件；CMS 不提供官網版型",
  },
  {
    field: "meta.members / meta.links",
    output: "members / links",
    frontend: "團隊介紹、成員照片與外部連結",
  },
  {
    field: "works.slug（建立時決定）",
    output: "slug / frontendPath",
    frontend: "作品網址與既有 QR Code，例如 /works/1",
  },
] as const;
