"use client";
import type { Config, Field } from "@puckeditor/core";
import { useRef } from "react";
import { BlockView, WorkHeader } from "@/components/work-content";
import {
  emptyImage,
  type Asset,
  type Block,
  type ImageMap,
  type ImageRef,
  type WorkDocument,
} from "@/lib/content";
export type Components = {
  [K in Block["type"]]: Omit<Extract<Block, { type: K }>["props"], "id">;
};
export function ImageFields({
  value,
  onChange,
  assets,
}: {
  value: ImageRef;
  onChange: (v: ImageRef) => void;
  assets: Asset[];
}) {
  const v = value || emptyImage;
  return (
    <div className="image-fields">
      <label>
        圖片
        <select
          value={v.assetId}
          onChange={(e) => onChange({ ...v, assetId: e.target.value })}
        >
          <option value="">選擇素材…</option>
          {assets.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      {assets.find((a) => a.id === v.assetId)?.url && (
        <img
          className="field-preview"
          alt={v.alt}
          src={assets.find((a) => a.id === v.assetId)?.url}
        />
      )}
      <label>
        替代文字
        <input
          value={v.alt}
          maxLength={300}
          placeholder="描述圖片內容，供螢幕閱讀器使用"
          onChange={(e) => onChange({ ...v, alt: e.target.value })}
        />
      </label>
      <label>
        圖說
        <input
          value={v.caption}
          maxLength={500}
          onChange={(e) => onChange({ ...v, caption: e.target.value })}
        />
      </label>
      <div className="form-row">
        <label>
          裁切位置
          <select
            value={v.position}
            onChange={(e) =>
              onChange({
                ...v,
                position: e.target.value as ImageRef["position"],
              })
            }
          >
            {Object.entries({
              center: "置中",
              top: "上方",
              bottom: "下方",
              left: "左側",
              right: "右側",
            }).map(([k, l]) => (
              <option value={k} key={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label>
          寬度
          <select
            value={v.width}
            onChange={(e) =>
              onChange({ ...v, width: e.target.value as ImageRef["width"] })
            }
          >
            <option value="full">滿版</option>
            <option value="wide">寬</option>
            <option value="narrow">窄</option>
          </select>
        </label>
      </div>
    </div>
  );
}
function MarkdownField({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  function insert(prefix: string, suffix = "") {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart,
      end = el.selectionEnd;
    onChange(
      value.slice(0, start) +
        prefix +
        (value.slice(start, end) || "文字") +
        suffix +
        value.slice(end),
    );
    el.focus();
  }
  return (
    <div>
      <div className="markdown-tools">
        <button
          type="button"
          onClick={() => insert("**", "**")}
          aria-label="粗體"
        >
          <b>B</b>
        </button>
        <button type="button" onClick={() => insert("\n- ")}>
          清單
        </button>
        <button
          type="button"
          onClick={() => insert("[", "](https://example.com)")}
        >
          連結
        </button>
      </div>
      <textarea
        ref={ref}
        rows={10}
        value={value}
        maxLength={12000}
        onChange={(e) => onChange(e.target.value)}
      />
      <small>支援 Markdown：粗體、清單與連結。</small>
    </div>
  );
}
export function createEditorConfig(
  document: WorkDocument,
  images: ImageMap,
  assets: Asset[],
): Config<Components> {
  const image: Field<ImageRef> = {
    type: "custom",
    label: "圖片設定",
    render: ({ value, onChange }) => (
      <ImageFields value={value} onChange={onChange} assets={assets} />
    ),
  };
  const paragraph: Field<string> = {
    type: "custom",
    label: "段落內容",
    render: ({ value, onChange }) => (
      <MarkdownField value={value} onChange={onChange} />
    ),
  };
  const view = (block: Block) => (
    <BlockView block={block} document={document} images={images} />
  );
  return {
    root: {
      fields: {},
      render: ({ children }) => (
        <article className="work-content">
          <WorkHeader document={document} images={images} />
          {children}
        </article>
      ),
    },
    categories: {
      text: {
        title: "文字與連結",
        components: ["Heading", "Paragraph", "LinkButton"],
      },
      media: {
        title: "圖片與排版",
        components: ["Image", "ImageText", "ImagePair", "Gallery"],
      },
      other: { title: "團隊與留白", components: ["Team", "Spacer"] },
    },
    components: {
      Heading: {
        label: "標題",
        fields: {
          text: { type: "text", label: "標題文字" },
          size: {
            type: "select",
            label: "尺寸",
            options: [
              { label: "大", value: "large" },
              { label: "中", value: "medium" },
              { label: "小", value: "small" },
            ],
          },
          align: {
            type: "radio",
            label: "對齊",
            options: [
              { label: "靠左", value: "left" },
              { label: "置中", value: "center" },
            ],
          },
        },
        defaultProps: { text: "作品理念", size: "medium", align: "left" },
        render: (props) =>
          view({ type: "Heading", props: { ...props, id: "" } }),
      },
      Paragraph: {
        label: "文字段落",
        fields: { text: paragraph },
        defaultProps: { text: "從一個問題出發，探索設計的可能。" },
        render: (props) =>
          view({ type: "Paragraph", props: { ...props, id: "" } }),
      },
      Image: {
        label: "單張圖片",
        fields: { image },
        defaultProps: { image: { ...emptyImage } },
        render: (props) => view({ type: "Image", props: { ...props, id: "" } }),
      },
      ImageText: {
        label: "圖文配置",
        fields: {
          image,
          text: paragraph,
          side: {
            type: "radio",
            label: "圖片位置",
            options: [
              { label: "左圖右文", value: "left" },
              { label: "右圖左文", value: "right" },
            ],
          },
          ratio: {
            type: "select",
            label: "比例",
            options: [
              { label: "1 : 1", value: "equal" },
              { label: "3 : 2", value: "image-wide" },
            ],
          },
        },
        defaultProps: {
          image: { ...emptyImage },
          text: "介紹你的設計過程。",
          side: "left",
          ratio: "equal",
        },
        render: (props) =>
          view({ type: "ImageText", props: { ...props, id: "" } }),
      },
      ImagePair: {
        label: "雙欄圖片",
        fields: {
          left: { ...image, label: "左側圖片" },
          right: { ...image, label: "右側圖片" },
        },
        defaultProps: { left: { ...emptyImage }, right: { ...emptyImage } },
        render: (props) =>
          view({ type: "ImagePair", props: { ...props, id: "" } }),
      },
      Gallery: {
        label: "相簿",
        fields: {
          images: {
            type: "array",
            label: "圖片清單",
            arrayFields: {
              assetId: {
                type: "select",
                label: "素材",
                options: [
                  { label: "選擇圖片", value: "" },
                  ...assets.map((a) => ({ label: a.name, value: a.id })),
                ],
              },
              alt: { type: "text", label: "替代文字" },
              caption: { type: "text", label: "圖說" },
              position: {
                type: "select",
                label: "位置",
                options: ["center", "top", "bottom", "left", "right"].map(
                  (v) => ({ label: v, value: v }),
                ),
              },
              width: {
                type: "select",
                label: "寬度",
                options: ["full", "wide", "narrow"].map((v) => ({
                  label: v,
                  value: v,
                })),
              },
            },
            defaultItemProps: emptyImage,
            getItemSummary: (i) => i.caption || i.alt || "新圖片",
            max: 30,
          },
          columns: {
            type: "radio",
            label: "欄數",
            options: [
              { label: "兩欄", value: "2" },
              { label: "三欄", value: "3" },
            ],
          },
        },
        defaultProps: { images: [], columns: "3" },
        render: (props) =>
          view({ type: "Gallery", props: { ...props, id: "" } }),
      },
      Team: {
        label: "團隊成員",
        fields: {
          memberIds: {
            type: "array",
            label: "選取成員（留空顯示全員）",
            arrayFields: {
              memberId: {
                type: "select",
                label: "成員",
                options: document.meta.members.map((m) => ({
                  label: m.name,
                  value: m.id,
                })),
              },
            },
            defaultItemProps: { memberId: document.meta.members[0]?.id || "" },
            max: 30,
          },
          layout: {
            type: "radio",
            label: "排列",
            options: [
              { label: "網格", value: "grid" },
              { label: "清單", value: "list" },
            ],
          },
        },
        defaultProps: { memberIds: [], layout: "grid" },
        render: (props) => view({ type: "Team", props: { ...props, id: "" } }),
      },
      LinkButton: {
        label: "連結按鈕",
        fields: {
          label: { type: "text", label: "按鈕文字" },
          url: { type: "text", label: "完整網址" },
        },
        defaultProps: { label: "探索更多", url: "" },
        render: (props) =>
          view({ type: "LinkButton", props: { ...props, id: "" } }),
      },
      Spacer: {
        label: "分隔與留白",
        fields: {
          size: {
            type: "select",
            label: "間距",
            options: [
              { label: "小", value: "small" },
              { label: "中", value: "medium" },
              { label: "大", value: "large" },
            ],
          },
          line: {
            type: "radio",
            label: "分隔線",
            options: [
              { label: "顯示", value: "yes" },
              { label: "隱藏", value: "no" },
            ],
          },
        },
        defaultProps: { size: "medium", line: "no" },
        render: (props) =>
          view({ type: "Spacer", props: { ...props, id: "" } }),
      },
    },
  };
}
