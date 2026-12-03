import Link from "next/link";
import { redirect } from "next/navigation";
import AdminNav from "@/components/admin/AdminNav";
import { createClient } from "@/lib/supabase/server";
import "./admin.css";

export const metadata = { title: { default: "Admin", template: "%s · Admin" } };

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: me } = await supabase
    .from("profiles")
    .select("full_name, status, roles")
    .eq("id", user.id)
    .single<{ full_name: string; status: string; roles: string[] }>();

  // The database enforces admin rights on every action; this only decides what to show.
  if (!me || me.status !== "active" || !me.roles.includes("admin")) {
    return (
      <main className="page narrow stack">
        <h1>Admins only</h1>
        <p>
          This area is for Academy admins. If you should have access, ask an
          existing admin to add the admin role to your account.
        </p>
        <Link href="/today">Back to the app</Link>
      </main>
    );
  }

  return (
    <>
      <AdminNav name={me.full_name} />
      <main className="admin-main stack">{children}</main>
    </>
  );
}
