import Link from "next/link";
import { SwaggerViewer } from "@/components/swagger-viewer";
import { frontendEffects, fieldEffects } from "@/lib/public-contract";
export const metadata = { title: "API 文件 · DCT CMS" };
export default function ApiDocs() {
  return (
    <main className="api-documentation">
      <header>
        <div>
          <p className="eyebrow">DCT 18TH / CMS API</p>
          <h1>前端串接文件</h1>
          <p>
            官網維持自己的設計，透過下列 API
            取得正式作品。發布與下架會改變公開資料；前端需先完成 API 串接。
          </p>
        </div>
        <nav>
          <Link className="button" href="/admin">
            回到管理後臺
          </Link>
          <a
            className="button"
            href="/api/openapi"
            target="_blank"
            rel="noreferrer"
          >
            OpenAPI JSON
          </a>
        </nav>
      </header>
      <section className="panel">
        <h2>後臺操作如何影響前端</h2>
        <div className="api-table">
          <table>
            <thead>
              <tr>
                <th>後臺操作</th>
                <th>影響公開 API</th>
                <th>前端變化</th>
              </tr>
            </thead>
            <tbody>
              {frontendEffects.map((e) => (
                <tr key={e.action}>
                  <td>{e.label}</td>
                  <td>{e.changesPublicApi ? "是" : "否"}</td>
                  <td>{e.effect}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <h2>欄位對照（發布後生效）</h2>
        <div className="api-table">
          <table>
            <thead>
              <tr>
                <th>後臺欄位</th>
                <th>API 回傳</th>
                <th>前端用途</th>
              </tr>
            </thead>
            <tbody>
              {fieldEffects.map((e) => (
                <tr key={e.field}>
                  <td>
                    <code>{e.field}</code>
                  </td>
                  <td>
                    <code>{e.output}</code>
                  </td>
                  <td>{e.frontend}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="notice">
        公開 API 可直接測試。管理 API 需要在同一瀏覽器登入有權限的 Email
        帳號；Try it out 的寫入操作會實際修改資料。未連接 Supabase 時回傳
        503。前端請使用 fetch 的 cache: &quot;no-store&quot;，避免繼續顯示舊版。
      </p>
      <SwaggerViewer />
    </main>
  );
}
