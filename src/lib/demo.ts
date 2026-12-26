import {
  emptyDocument,
  emptyImage,
  type Asset,
  type Draft,
  type ImageMap,
} from "./content";
export const demoAssetId = "10000000-0000-4000-8000-000000000001";
const doc = emptyDocument("在訊號之間");
doc.meta.titleEn = "BETWEEN SIGNALS";
doc.meta.summary = "當數位訊號化作可觸碰的風景，我們重新感受人與人之間的距離。";
doc.meta.tags = ["互動裝置", "感官體驗", "創意科技"];
doc.meta.cover = {
  ...emptyImage,
  assetId: demoAssetId,
  alt: "抽象幾何圖形交織，探索訊號與空間的關係",
};
doc.meta.hero = { ...doc.meta.cover };
doc.meta.members = [
  {
    id: "member-1",
    name: "林以安",
    role: "互動設計・視覺統籌",
    photo: { ...emptyImage },
  },
  {
    id: "member-2",
    name: "陳思宇",
    role: "創意程式・聲音設計",
    photo: { ...emptyImage },
  },
];
doc.content.content = [
  {
    type: "Heading",
    props: {
      id: "heading-1",
      text: "在連線與斷線之間，\n找到相遇的可能。",
      size: "large",
      align: "left",
    },
  },
  {
    type: "Paragraph",
    props: {
      id: "paragraph-1",
      text: "我們每天傳送無數訊息，卻很少停下來，感受訊號背後的溫度。\n\n**《在訊號之間》** 是一場關於連結的探索。透過觀眾的移動與觸碰，原本看不見的數位關係，逐漸形成一片持續變化的風景。",
    },
  },
  {
    type: "ImageText",
    props: {
      id: "imagetext-1",
      image: { ...doc.meta.hero, caption: "每一次靠近，都改變了風景。" },
      text: "### 設計從感受開始\n\n我們將日常中的微小互動轉譯成視覺語言，讓每個人的參與，都成為作品的一部分。\n\n- 身體作為介面\n- 關係作為媒材\n- 相遇作為創作",
      side: "left",
      ratio: "equal",
    },
  },
  { type: "Spacer", props: { id: "spacer-1", size: "medium", line: "yes" } },
  {
    type: "Heading",
    props: {
      id: "heading-2",
      text: "讓想像成形的人",
      size: "medium",
      align: "left",
    },
  },
  { type: "Team", props: { id: "team-1", memberIds: [], layout: "grid" } },
];
export const demoDraft: Draft = {
  work_id: "demo",
  document: doc,
  revision: 1,
  updated_at: "2026-12-26T06:00:00Z",
  updated_by: null,
};
export const demoImages: ImageMap = { [demoAssetId]: "/demo-visual.svg" };
export const demoAssets: Asset[] = [
  {
    id: demoAssetId,
    group_id: "demo",
    name: "between-signals-key-visual.svg（示範）",
    path: "",
    preview_path: "",
    status: "ready",
    bytes: 3200,
    width: 1600,
    height: 1000,
    created_at: "2026-12-26T06:00:00Z",
    url: "/demo-visual.svg",
  },
];
