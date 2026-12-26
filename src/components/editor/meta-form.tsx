"use client";
import { ImageFields } from "./config";
import { emptyImage, type Asset, type WorkDocument } from "@/lib/content";
export function MetaForm({
  value,
  onChange,
  assets,
}: {
  value: WorkDocument["meta"];
  onChange: (v: WorkDocument["meta"]) => void;
  assets: Asset[];
}) {
  const set = <K extends keyof typeof value>(key: K, v: (typeof value)[K]) =>
    onChange({ ...value, [key]: v });
  return (
    <div className="meta-form">
      <section className="panel">
        <div className="section-title">
          <span className="step-number">01</span>
          <h2>作品基本資料</h2>
        </div>
        <div className="form-row">
          <label>
            作品名稱
            <input
              maxLength={120}
              value={value.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="給你的作品一個名字"
            />
          </label>
          <label>
            英文名稱
            <input
              maxLength={160}
              value={value.titleEn}
              onChange={(e) => set("titleEn", e.target.value)}
              placeholder="Project title in English"
            />
          </label>
        </div>
        <label>
          一句話摘要
          <textarea
            rows={3}
            maxLength={300}
            value={value.summary}
            onChange={(e) => set("summary", e.target.value)}
            placeholder="用一句話，讓觀眾認識你的作品。"
          />
        </label>
        <label>
          分類標籤（以逗號分隔）
          <input
            value={value.tags.join(",")}
            onChange={(e) =>
              set("tags", e.target.value.split(/[,，]/).slice(0, 10))
            }
            placeholder="互動設計,數位敘事,創意科技"
          />
        </label>
      </section>
      <section className="panel">
        <div className="section-title">
          <span className="step-number">02</span>
          <h2>作品視覺</h2>
        </div>
        <div className="form-row">
          <div>
            <h3>列表封面 · 4:3</h3>
            <ImageFields
              assets={assets}
              value={value.cover}
              onChange={(v) => set("cover", v)}
            />
          </div>
          <div>
            <h3>作品主視覺 · 16:9</h3>
            <ImageFields
              assets={assets}
              value={value.hero}
              onChange={(v) => set("hero", v)}
            />
          </div>
        </div>
      </section>
      <section className="panel">
        <div className="section-title">
          <span className="step-number">03</span>
          <h2>團隊成員</h2>
          <button
            className="button subtle"
            onClick={() =>
              set("members", [
                ...value.members,
                {
                  id: crypto.randomUUID(),
                  name: "",
                  role: "",
                  photo: { ...emptyImage },
                },
              ])
            }
            disabled={value.members.length >= 30}
          >
            ＋ 新增成員
          </button>
        </div>
        {!value.members.length && (
          <p className="muted">
            新增成員姓名、分工與照片，再於編輯器加入「團隊成員」區塊。
          </p>
        )}
        {value.members.map((member, index) => (
          <details className="member-form" key={member.id} open>
            <summary>{member.name || `成員 ${index + 1}`}</summary>
            <div className="form-row">
              <label>
                姓名
                <input
                  value={member.name}
                  maxLength={80}
                  onChange={(e) =>
                    set(
                      "members",
                      value.members.map((m, i) =>
                        i === index ? { ...m, name: e.target.value } : m,
                      ),
                    )
                  }
                />
              </label>
              <label>
                分工
                <input
                  value={member.role}
                  maxLength={120}
                  onChange={(e) =>
                    set(
                      "members",
                      value.members.map((m, i) =>
                        i === index ? { ...m, role: e.target.value } : m,
                      ),
                    )
                  }
                />
              </label>
            </div>
            <ImageFields
              assets={assets}
              value={member.photo}
              onChange={(photo) =>
                set(
                  "members",
                  value.members.map((m, i) =>
                    i === index ? { ...m, photo } : m,
                  ),
                )
              }
            />
            <button
              className="text-button danger"
              onClick={() =>
                set(
                  "members",
                  value.members.filter((_, i) => i !== index),
                )
              }
            >
              移除此成員
            </button>
          </details>
        ))}
      </section>
      <section className="panel">
        <div className="section-title">
          <span className="step-number">04</span>
          <h2>外部連結</h2>
          <button
            className="button subtle"
            disabled={value.links.length >= 10}
            onClick={() =>
              set("links", [...value.links, { label: "", url: "" }])
            }
          >
            ＋ 新增連結
          </button>
        </div>
        {value.links.map((link, index) => (
          <div className="form-row" key={index}>
            <label>
              顯示文字
              <input
                value={link.label}
                maxLength={80}
                onChange={(e) =>
                  set(
                    "links",
                    value.links.map((l, i) =>
                      i === index ? { ...l, label: e.target.value } : l,
                    ),
                  )
                }
              />
            </label>
            <label>
              網址
              <input
                value={link.url}
                onChange={(e) =>
                  set(
                    "links",
                    value.links.map((l, i) =>
                      i === index ? { ...l, url: e.target.value } : l,
                    ),
                  )
                }
                placeholder="https://"
              />
            </label>
            <button
              className="text-button danger"
              onClick={() =>
                set(
                  "links",
                  value.links.filter((_, i) => i !== index),
                )
              }
            >
              移除
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}
