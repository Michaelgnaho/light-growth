import Link from "next/link";
import { PrepareReview, ResetLevels } from "@/components/admin/ReviewTools";
import { fmtDate, todayIn } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Level reviews" };

interface Review { id: string; review_date: string; status: "draft" | "completed"; completed_at: string | null }

export default async function ReviewsPage() {
  const supabase = await createClient();
  const [{ data: settings }, { data: reviews }] = await Promise.all([
    supabase.from("settings").select("community_tz").single<{ community_tz: string }>(),
    supabase.from("level_reviews").select("id, review_date, status, completed_at").order("review_date", { ascending: false }).limit(20),
  ]);
  const today = todayIn(settings?.community_tz ?? "Africa/Lagos");
  const list = (reviews ?? []) as Review[];

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Level reviews</h1>
          <p className="muted">Members who have been growing steadily are suggested for the next level. You decide who moves up.</p>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="card muted">No reviews yet. The first one is prepared automatically on the next review day, or you can prepare one below.</div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Review date</th><th>Status</th><th /></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td>{fmtDate(r.review_date)}</td>
                  <td><span className={`badge ${r.status === "completed" ? "active" : "pending"}`}>{r.status === "completed" ? "finished" : "needs decisions"}</span></td>
                  <td><Link href={`/admin/reviews/${r.id}`}>Open</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid-2">
        <PrepareReview today={today} />
        <ResetLevels />
      </div>
    </div>
  );
}
