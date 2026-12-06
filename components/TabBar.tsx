"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function TabBar({ showReflections, showAdmin = false, showMentor = false, unread = 0 }: { showReflections: boolean; showAdmin?: boolean; showMentor?: boolean; unread?: number }) {
  const path = usePathname();
  const tabs = [
    { href: "/today", label: "Today" },
    { href: "/buddy", label: "My buddy" },
    ...(showMentor ? [{ href: "/mentor", label: "Mentor" }] : []),
    ...(showReflections ? [{ href: "/reflections", label: "Reflections" }] : []),
    { href: "/reminders", label: "Reminders" },
    ...(showAdmin ? [{ href: "/admin", label: "Admin" }] : []),
  ];
  return (
    <nav className={`tabbar${tabs.length > 5 ? " many" : ""}`} aria-label="Main" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={path === t.href || path.startsWith(`${t.href}/`) ? "page" : undefined}>
          {t.label}
          {t.href === "/buddy" && unread > 0 && (
            <span className="badge" style={{ marginLeft: ".3rem" }} aria-label={`${unread} unread message${unread > 1 ? "s" : ""}`}>
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
