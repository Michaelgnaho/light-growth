import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewItems, type ReviewItem } from "@/components/admin/ReviewTools";
import { fmtDate, loadPeople, nameMap } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Level review" };

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: review } = await supabase.from("level_reviews").select("id, review_date, status").eq("id", id).maybeSingle<{ id: string; review_date: string; status: string }>();
  if (!review) notFound();

  const [people, { data: rows }] = await Promise.all([
    loadPeople(supabase),
    supabase.from("level_review_items").select("id, user_id, from_level, to_level, growing_months, month_averages, decision").eq("review_id", id),
  ]);
  const names = nameMap(people);
  const items: ReviewItem[] = ((rows ?? []) as Omit<ReviewItem, "name">[])
    .map((r) => ({ ...r, name: names.get(r.user_id) ?? "Unknown member" }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="stack">
      <p><Link href="/admin/reviews">← All reviews</Link></p>
      <div className="page-head">
        <div>
          <h1>Review of {fmtDate(review.review_date)}</h1>
          <p className="muted">{review.status === "completed" ? "Every decision has been made." : "Some people are still waiting for your decision."}</p>
        </div>
      </div>
      <ReviewItems reviewId={review.id} items={items} />
    </div>
  );
}
