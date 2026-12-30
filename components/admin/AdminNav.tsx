"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import SignOutButton from "@/components/SignOutButton";

const LINKS = [
  { href: "/admin", label: "Overview", exact: true },
  { href: "/admin/members", label: "Members" },
  { href: "/admin/announcements", label: "Announcements" },
  { href: "/admin/tasks", label: "Tasks" },
  { href: "/admin/extensions", label: "Extra time" },
  { href: "/admin/reviews", label: "Level reviews" },
  { href: "/admin/reflections", label: "Reflections" },
  { href: "/admin/content", label: "Content" },
  { href: "/admin/resources", label: "Resources" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/audit", label: "Activity log" },
];

export default function AdminNav({ name }: { name: string }) {
  const path = usePathname();
  return (
    <header className="admin-top">
      <div className="admin-top-inner">
        <strong className="admin-brand">Academy admin</strong>
        <nav aria-label="Admin" className="admin-links">
          {LINKS.map((l) => {
            const active = l.exact
              ? path === l.href
              : path === l.href || path.startsWith(`${l.href}/`);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
        <span className="admin-spacer" />
        <span className="admin-who">{name}</span>
        <Link href="/today" className="admin-back">
          Back to the app
        </Link>
        <SignOutButton className="admin-logout" />
      </div>
    </header>
  );
}
