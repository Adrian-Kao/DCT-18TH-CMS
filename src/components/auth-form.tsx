"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, ShieldCheck } from "lucide-react";
import { api } from "@/lib/client-api";

export function AuthForm({
  configured,
  allowlistReady,
  notice = "",
}: {
  configured: boolean;
  allowlistReady: boolean;
  notice?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(
    notice === "access"
      ? "帳號尚未指派組別、已停用或未獲授權，請聯絡管理員。"
      : notice === "password"
        ? "請使用管理員建立的 Email 與密碼登入；忘記密碼請聯絡管理員重設。"
        : "",
  );
  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const form = event.currentTarget;
    const values = new FormData(form);
    try {
      await api("/api/auth/login", {
        email: values.get("email"),
        password: values.get("password"),
      });
      form.reset();
      window.location.assign("/admin");
    } catch (error) {
      setMessage((error as Error).message);
      setBusy(false);
    }
  }
  return (
    <main className="cms-login">
      <section className="cms-login-card">
        <span className="eyebrow">DCT 18TH / CONTENT MANAGEMENT</span>
        <h1>登入管理後臺</h1>
        <p>使用獲授權的 Email 與密碼，管理本組作品與素材。</p>
        <div className="login-access-note">
          <ShieldCheck size={20} />
          <span>Email 須在白名單內，登入後依組別與角色取得操作資格。</span>
        </div>
        {!configured && (
          <div className="notice">
            Supabase 尚未連接，請依設定文件填寫後端 .env。
          </div>
        )}
        {configured && !allowlistReady && (
          <div className="notice">
            請填寫 .env 的 CMS_ALLOWED_EMAILS，空白名單不開放登入。
          </div>
        )}
        <form onSubmit={(event) => void signIn(event)}>
          <label>
            Email
            <input
              name="email"
              type="email"
              autoComplete="username"
              maxLength={254}
              required
              disabled={busy}
              placeholder="member@example.com"
            />
          </label>
          <label>
            密碼
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              maxLength={128}
              required
              disabled={busy}
            />
          </label>
          {message && (
            <p className="notice error-notice" role="status">
              {message}
            </p>
          )}
          <button
            className="button primary login-submit"
            disabled={!configured || !allowlistReady || busy}
            type="submit"
          >
            <span>{busy ? "正在登入…" : "登入管理後臺"}</span>
            <ArrowRight size={18} />
          </button>
        </form>
        <p className="cms-login-help">
          帳號由管理員建立並指派組別。忘記密碼請聯絡管理員重設。
        </p>
        <Link className="api-doc-link" href="/api-docs">
          <BookOpen size={16} />
          查看 Swagger API 文件
        </Link>
      </section>
      <small>DCT 18TH CMS · EMAIL & PASSWORD</small>
    </main>
  );
}
