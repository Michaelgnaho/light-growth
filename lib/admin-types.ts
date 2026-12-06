export type Role = "member" | "mentor" | "admin";
export type AccountStatus = "pending" | "active" | "suspended" | "rejected";

/** A profile row as the admin screens use it. */
export interface Person {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  country: string | null;
  time_zone: string;
  referral_source: string | null;
  status: AccountStatus;
  roles: Role[];
  level: number;
  level_since: string | null;
  mentor_id: string | null;
  buddy_id: string | null;
  mentor_sees_all: boolean;
  created_at: string;
}

export interface TaskRow {
  id: string;
  level: number;
  title: string;
  is_oral: boolean;
  recurrence: "once" | "daily" | "weekly" | "biweekly";
  start_date: string;
  end_date: string | null;
  sort_order: number;
  archived: boolean;
  link_url: string | null;
  link_label: string | null;
}

export const LEVEL_NAMES: Record<number, string> = {
  1: "Foundation",
  2: "Discipline",
  3: "Fruitfulness",
  4: "Leadership",
};
