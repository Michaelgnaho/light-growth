import Link from "next/link";
import { PrepareReview, ResetLevels } from "@/components/admin/ReviewTools";
import { fmtDate, fmtDateTime, todayIn } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Level reviews" };

interface Review {
  id: string;
  review_date: string;
  status: "draft" | "completed";
  prepared_at: string;
  completed_at: string | null;
}
interface ItemRow {
  review_id: string;
  decision: "pending" | "approved" | "rejected";
}

export default async function ReviewsPage() {
  const supabase = await createClient();
  const { data: settings } = await supabase
    .from("settings")
    .select("community_tz, review_months, review_day")
    .single<{
      community_tz: string;
      review_months: number[];
      review_day: number;
    }>();
  const today = todayIn(settings?.community_tz ?? "Africa/Lagos");

  const [{ data: reviews }, { data: items }] = await Promise.all([
    supabase
      .from("level_reviews")
      .select("*")
      .order("review_date", { ascending: false })
      .limit(40),
    supabase
      .from("level_review_items")
      .select("review_id, decision")
      .limit(5000),
  ]);

  const counts = new Map<
    string,
    { pending: number; approved: number; rejected: number }
  >();
  for (const i of (items ?? []) as ItemRow[]) {
    const c = counts.get(i.review_id) ?? {
      pending: 0,
      approved: 0,
      rejected: 0,
    };
    c[i.decision] += 1;
    counts.set(i.review_id, c);
  }
  const list = (reviews ?? []) as Review[];

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Level reviews</h1>
          <p className="muted">
            Members who have been growing for at least two of the last three
            months are suggested for the next level. You decide who is promoted.
            {settings && settings.review_months.length > 0 && (
              <>
                {" "}
                Reviews are prepared automatically on day {
                  settings.review_day
                }{" "}
                of the months you set in Settings.
              </>
            )}
          </p>
        </div>
      </div>

      <PrepareReview today={today} />

      <h2 className="section-title">Past and open reviews</h2>
      {list.length === 0 ? (
        <div className="card muted">No review has been prepared yet.</div>
      ) : (
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Review date</th>
                <th>Status</th>
                <th>Waiting</th>
                <th>Promoted</th>
                <th>Declined</th>
                <th>Prepared</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const c = counts.get(r.id) ?? {
                  pending: 0,
                  approved: 0,
                  rejected: 0,
                };
                return (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/admin/reviews/${r.id}`}>
                        {fmtDate(r.review_date)}
                      </Link>
                    </td>
                    <td>
                      <span
                        className={`badge ${r.status === "completed" ? "active" : "pending"}`}
                      >
                        {r.status === "completed"
                          ? "completed"
                          : "needs decisions"}
                      </span>
                    </td>
                    <td>{c.pending}</td>
                    <td>{c.approved}</td>
                    <td>{c.rejected}</td>
                    <td>{fmtDateTime(r.prepared_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ResetLevels />
    </div>
  );
}
