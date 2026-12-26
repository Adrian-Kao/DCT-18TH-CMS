import Link from "next/link";
export default function NotFound() {
  return (
    <main className="standalone-state">
      <span className="eyebrow">404 / NOT FOUND</span>
      <h1>找不到此管理頁面</h1>
      <p>這個專案提供 CMS 與 API，展覽官網由前端團隊維護。</p>
      <Link className="button primary" href="/admin">
        返回管理後臺
      </Link>
    </main>
  );
}
