"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LEVEL_NAMES, type Person, type Role } from "@/lib/admin-types";
import { NoticeBanner, useRun } from "./useRun";

interface Props {
  person: Person;
  people: Person[];
  isSelf: boolean;
}

const ALL_ROLES: { key: Role; label: string; hint: string }[] = [
  { key: "member", label: "Member", hint: "Gets daily tasks and reports on them." },
  { key: "mentor", label: "Mentor", hint: "Sees their mentees and can adjust reports." },
  { key: "admin", label: "Admin", hint: "Can use this admin area." },
];

function LevelSelect({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {[1, 2, 3, 4].map((l) => (
        <option key={l} value={l}>Level {l} · {LEVEL_NAMES[l]}</option>
      ))}
    </select>
  );
}

function ApproveForm({ person, mentors, members }: { person: Person; mentors: Person[]; members: Person[] }) {
  const { run, busy, notice } = useRun();
  const [level, setLevel] = useState(person.level || 1);
  const [mentor, setMentor] = useState(person.mentor_id ?? "");
  const [buddy, setBuddy] = useState("");
  const rejected = person.status === "rejected";

  return (
    <section className="card stack">
      <h2>{rejected ? "Approve after all" : "Approve this member"}</h2>
      <p className="muted">{rejected ? "This registration was rejected." : "They have registered and are waiting for you."} Their email must be verified first.</p>
      <div className="grid-form">
        <label className="field"><span>Starting level</span><LevelSelect value={level} onChange={setLevel} /></label>
        <label className="field">
          <span>Mentor</span>
          <select value={mentor} onChange={(e) => setMentor(e.target.value)}>
            <option value="">No mentor yet</option>
            {mentors.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Buddy</span>
          <select value={buddy} onChange={(e) => setBuddy(e.target.value)}>
            <option value="">No buddy yet</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </select>
        </label>
      </div>
      <div className="row wrap">
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={() =>
            run(
              () => createClient().rpc("approve_member", { p_user: person.id, p_level: level, p_mentor: mentor || null, p_buddy: buddy || null }),
              "Approved. They will get a welcome message.",
            )
          }
        >
          Approve
        </button>
        {!rejected && (
          <button
            className="btn danger"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Reject ${person.full_name}'s registration?`)) run(() => createClient().rpc("reject_member", { p_user: person.id }), "Registration rejected.");
            }}
          >
            Reject
          </button>
        )}
      </div>
      <NoticeBanner notice={notice} />
    </section>
  );
}

function StatusForm({ person, isSelf }: { person: Person; isSelf: boolean }) {
  const { run, busy, notice } = useRun();
  const suspended = person.status === "suspended";
  return (
    <section className="card stack">
      <h2>Account access</h2>
      <p className="muted">{suspended ? "This account is suspended and cannot use the app." : "This account is active."}</p>
      {suspended ? (
        <button className="btn btn-primary" disabled={busy} onClick={() => run(() => createClient().from("profiles").update({ status: "active" }).eq("id", person.id), "Account reactivated.")}>
          Reactivate account
        </button>
      ) : (
        <button
          className="btn danger"
          disabled={busy || isSelf}
          onClick={() => {
            if (window.confirm(`Suspend ${person.full_name}? They will lose access until you reactivate them.`))
              run(() => createClient().from("profiles").update({ status: "suspended" }).eq("id", person.id), "Account suspended.");
          }}
        >
          Suspend account
        </button>
      )}
      {isSelf && <p className="help">You cannot suspend your own account.</p>}
      <NoticeBanner notice={notice} />
    </section>
  );
}

function RolesForm({ person, isSelf }: { person: Person; isSelf: boolean }) {
  const { run, busy, notice } = useRun();
  const [roles, setRoles] = useState<Role[]>(person.roles);
  const toggle = (r: Role) => setRoles((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));
  const [seesAll, setSeesAll] = useState(person.mentor_sees_all);

  return (
    <section className="card stack">
      <h2>Roles</h2>
      {ALL_ROLES.map((r) => (
        <label key={r.key} className="check">
          <input type="checkbox" checked={roles.includes(r.key)} disabled={isSelf && r.key === "admin"} onChange={() => toggle(r.key)} />
          <span><strong>{r.label}</strong><br /><span className="muted">{r.hint}</span></span>
        </label>
      ))}
      {roles.includes("mentor") && (
        <label className="check">
          <input type="checkbox" checked={seesAll} onChange={(e) => setSeesAll(e.target.checked)} />
          <span>This mentor can also see members who belong to other mentors</span>
        </label>
      )}
      {isSelf && <p className="help">You cannot remove your own admin role.</p>}
      <button
        className="btn btn-primary"
        disabled={busy || roles.length === 0}
        onClick={() => run(() => createClient().from("profiles").update({ roles, mentor_sees_all: roles.includes("mentor") ? seesAll : false }).eq("id", person.id), "Roles saved.")}
      >
        Save roles
      </button>
      {roles.length === 0 && <p className="help">Choose at least one role.</p>}
      <NoticeBanner notice={notice} />
    </section>
  );
}

function LevelForm({ person }: { person: Person }) {
  const { run, busy, notice } = useRun();
  const [level, setLevel] = useState(person.level);
  return (
    <section className="card stack">
      <h2>Level</h2>
      <p className="muted">Move this member up or down. The change is added to their level history.</p>
      <label className="field"><span>Level</span><LevelSelect value={level} onChange={setLevel} /></label>
      <button
        className="btn btn-primary"
        disabled={busy || level === person.level || !person.roles.includes("member")}
        onClick={() =>
          run(
            () => createClient().rpc("reset_levels", { p_user: person.id, p_to: level }),
            (n) => (n === 0 ? "Nothing changed." : `Moved to level ${level}.`),
          )
        }
      >
        Change level
      </button>
      {!person.roles.includes("member") && <p className="help">Only people with the member role have a level.</p>}
      <NoticeBanner notice={notice} />
    </section>
  );
}

function PairingForm({ person, mentors, members }: { person: Person; mentors: Person[]; members: Person[] }) {
  const mentorRun = useRun();
  const buddyRun = useRun();
  const [mentor, setMentor] = useState(person.mentor_id ?? "");
  const [buddy, setBuddy] = useState(person.buddy_id ?? "");

  return (
    <section className="card stack">
      <h2>Mentor and buddy</h2>
      <label className="field">
        <span>Mentor</span>
        <select value={mentor} onChange={(e) => setMentor(e.target.value)}>
          <option value="">No mentor</option>
          {mentors.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </select>
      </label>
      <button
        className="btn"
        disabled={mentorRun.busy || mentor === (person.mentor_id ?? "")}
        onClick={() => mentorRun.run(() => createClient().from("profiles").update({ mentor_id: mentor || null }).eq("id", person.id), "Mentor saved.")}
      >
        Save mentor
      </button>
      <NoticeBanner notice={mentorRun.notice} />

      <label className="field">
        <span>Buddy</span>
        <select value={buddy} onChange={(e) => setBuddy(e.target.value)}>
          <option value="">No buddy</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
        </select>
      </label>
      <button
        className="btn"
        disabled={buddyRun.busy || buddy === (person.buddy_id ?? "")}
        onClick={() =>
          buddyRun.run(
            () => (buddy ? createClient().rpc("set_buddy", { p_a: person.id, p_b: buddy }) : createClient().rpc("clear_buddy", { p_user: person.id })),
            buddy ? "Buddies paired. Each is now the other's buddy." : "Buddy removed.",
          )
        }
      >
        Save buddy
      </button>
      <p className="help">Buddies are a pair. Choosing someone pairs both of you, and ends any earlier pairing either of you had.</p>
      <NoticeBanner notice={buddyRun.notice} />
    </section>
  );
}

export default function MemberActions({ person, people, isSelf }: Props) {
  const others = people.filter((p) => p.id !== person.id && p.status === "active");
  const mentors = others.filter((p) => p.roles.includes("mentor") || p.roles.includes("admin"));
  const members = others.filter((p) => p.roles.includes("member"));
  const needsApproval = person.status === "pending" || person.status === "rejected";

  return (
    <div className="stack">
      {needsApproval && <ApproveForm person={person} mentors={mentors} members={members} />}
      <div className="grid-2">
        {!needsApproval && <StatusForm person={person} isSelf={isSelf} />}
        <RolesForm person={person} isSelf={isSelf} />
        {person.status === "active" && <LevelForm person={person} />}
        {person.status === "active" && <PairingForm person={person} mentors={mentors} members={members} />}
      </div>
    </div>
  );
}
