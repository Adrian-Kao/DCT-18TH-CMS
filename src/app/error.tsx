"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="standalone-state">
      <span className="eyebrow">SOMETHING WENT WRONG</span>
      <h1>暫時無法載入內容</h1>
      <p>請稍後重試。尚未送出的編輯可從本機復原副本恢復。</p>
      <button className="button primary" onClick={reset}>
        重新載入
      </button>
    </main>
  );
}
