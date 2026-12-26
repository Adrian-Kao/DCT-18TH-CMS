"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  LayoutDashboard,
  Layers3,
  ImageIcon,
  History,
  Users,
  ClipboardCheck,
  Grid2X2,
  LogOut,
  Radio,
  Menu,
  X,
  BookOpen,
} from "lucide-react";
import { useState } from "react";
import { browserClient } from "@/lib/supabase/browser";
export function AdminShell({
  children,
  name,
  group,
  admin,
  demo = false,
}: {
  children: React.ReactNode;
  name: string;
  group: string;
  admin: boolean;
  demo?: boolean;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const links = [
    { href: "/admin", label: "工作總覽", icon: LayoutDashboard },
    { href: "/admin/work", label: "作品編輯", icon: Layers3 },
    { href: "/admin/assets", label: "素材庫", icon: ImageIcon },
    { href: "/admin/versions", label: "版本與紀錄", icon: History },
  ];
  const manage = [
    { href: "/admin/manage/works", label: "所有組別作品", icon: Grid2X2 },
    {
      href: "/admin/manage/reviews",
      label: "審核與發布",
      icon: ClipboardCheck,
    },
    { href: "/admin/manage/accounts", label: "帳號與組別", icon: Users },
  ];
  async function signOut() {
    if (!confirm("確定登出？請先儲存尚未完成的修改。")) return;
    try {
      const { error } = await browserClient().auth.signOut();
      if (error) throw error;
      window.location.href = "/admin/login";
    } catch {
      setNotice("登出失敗，請重試");
    }
  }
  return (
    <div className="admin-app">
      <button
        className="mobile-menu icon-button"
        onClick={() => setOpen(!open)}
        aria-label="切換導覽"
      >
        {open ? <X /> : <Menu />}
      </button>
      <aside className={`admin-sidebar ${open ? "is-open" : ""}`}>
        <Link href={demo ? "/demo" : "/admin"} className="brand">
          <span className="brand-symbol">
            d<span>18</span>
          </span>
          <div>
            DCT 18TH<small>CONTENT STUDIO</small>
          </div>
        </Link>
        <div className="workspace-tag">
          <span className="status-dot" />
          <div>
            {group}
            <small>
              {admin
                ? "全站管理工作空間"
                : demo
                  ? "可自由操作的示範空間"
                  : "共同創作工作空間"}
            </small>
          </div>
        </div>
        <nav>
          <div className="nav-caption">WORKSPACE</div>
          {links.map((l) => (
            <Link
              onClick={() => setOpen(false)}
              className={`nav-item ${(demo ? l.href === "/admin/work" : path === l.href) ? "active" : ""}`}
              href={demo && l.href === "/admin/work" ? "/demo" : l.href}
              key={l.href}
            >
              <l.icon size={18} />
              {l.label}
              {l.href === "/admin/work" && <span className="nav-indicator" />}
            </Link>
          ))}
          {admin && (
            <>
              <div className="nav-caption">MANAGEMENT</div>
              {manage.map((l) => (
                <Link
                  onClick={() => setOpen(false)}
                  className={`nav-item ${path === l.href ? "active" : ""}`}
                  href={l.href}
                  key={l.href}
                >
                  <l.icon size={18} />
                  {l.label}
                </Link>
              ))}
            </>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="studio-note">
            <Radio size={19} />
            <p>
              每個想法，
              <br />
              都值得被看見。
            </p>
            <span>MAKE IDEAS VISIBLE.</span>
          </div>
          <Link className="nav-item" href="/api-docs" target="_blank">
            <BookOpen size={16} />
            Swagger API 文件
            <ArrowUpRight size={14} />
          </Link>
          <div className="user-card">
            <span className="avatar">{name.slice(0, 1)}</span>
            <div>
              {name}
              <small>
                {admin ? "管理員" : demo ? "示範使用者" : "創作團隊"}
              </small>
            </div>
            {!demo && (
              <button
                className="icon-button"
                onClick={() => void signOut()}
                aria-label="登出"
              >
                <LogOut size={16} />
              </button>
            )}
          </div>
          {notice && <small role="alert">{notice}</small>}
        </div>
      </aside>
      <div className="admin-main">
        <header className="admin-topbar">
          <span>政大數位內容 · 第十八屆畢業展</span>
          <div>
            <span className="connection-dot" />
            {demo ? "示範工作空間" : "創作工作空間"}
            <span className="topbar-divider" />
            2026 — 2027
          </div>
        </header>
        {children}
        <footer className="admin-footer">
          <span>DCT 18TH CONTENT STUDIO</span>
          <span>把想法，留在這裡。</span>
        </footer>
      </div>
    </div>
  );
}
