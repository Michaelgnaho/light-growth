import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewItems, type ReviewItem } from "@/components/admin/ReviewTools";
import { fmtDate, fmtDateTime, loadPeople, nameMap } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Level review" };

interface Review {
  id: string;
  review_date: string;
  status: "draft" | "completed";
  prepared_at: string;
  completed_at: string | null;
}
interface Row {
  id: string;
  user_id: string;
  from_level: number;
  to_level: number;
  growing_months: number;
  month_averages: Record<string, number>;
  decision: "pending" | "approved" | "rejected";
}

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  // Not a valid id, or not found: show the normal "not found" page.
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: review } = await supabase.from("level_reviews").select("*").eq("id", id).maybeSingle<Review>();
  if (!review) notFound();

  const [people, { data: rows }] = await Promise.all([
    loadPeople(supabase),
    supabase
      .from("level_review_items")
      .select("id, user_id, from_level, to_level, growing_months, month_averages, decision")
      .eq("review_id", id),
  ]);
  const names = nameMap(people);
  const items: ReviewItem[] = ((rows ?? []) as Row[])
    .map((r) => ({ ...r, name: names.get(r.user_id) ?? "Former member" }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const waiting = items.filter((i) => i.decision === "pending").length;

  return (
    <div className="stack">
      <p>
        <Link href="/admin/reviews">← All level reviews</Link>
      </p>
      <div className="page-head">
        <div>
          <h1>Level review · {fmtDate(review.review_date)}</h1>
          <p className="muted">
            {review.status === "completed"
              ? `Completed${review.completed_at ? ` on ${fmtDateTime(review.completed_at)}` : ""}.`
              : `${waiting} member${waiting === 1 ? "" : "s"} waiting for your decision.`}{" "}
            These members were growing in at least two of the three months before this date. Promoting someone moves them up one level and tells them by email and in the app.
          </p>
        </div>
      </div>
      <ReviewItems reviewId={review.id} items={items} />
    </div>
  );
}
