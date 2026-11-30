import SettingsForm, {
  type SettingsRow,
} from "@/components/admin/SettingsForm";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("settings").select("*").single();
  if (!data)
    return <div className="card muted">Settings could not be loaded.</div>;
  const row = data as SettingsRow & Record<string, unknown>;
  const initial: SettingsRow = {
    community_tz: row.community_tz,
    release_time: row.release_time,
    partial_value: row.partial_value,
    extension_limit: row.extension_limit,
    approval_mode: row.approval_mode,
    growing_threshold: row.growing_threshold,
    review_months: row.review_months,
    review_day: row.review_day,
    default_second_reminder: row.default_second_reminder,
    voice_notes_enabled: row.voice_notes_enabled === true,
    voice_max_seconds: row.voice_max_seconds,
    whatsapp_group_url: (row.whatsapp_group_url as string | null) ?? null,
  };
  return (
    <div className="stack">
      <div className="page-head">
        <h1>Settings</h1>
      </div>
      <SettingsForm initial={initial} />
    </div>
  );
}
