"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { localNow, sameCountry } from "@/lib/admin";
import { LEVEL_NAMES, type Person, type Role } from "@/lib/admin-types";
import { NoticeBanner, useRun } from "./useRun";

interface Props {
  person: Person;
  people: Person[];
  isSelf: boolean;
}

const ALL_ROLES: { key: Role; label: string; hint: string }[] = [
  {
    key: "member",
    label: "Member",
    hint: "Gets daily tasks and reports on them.",
  },
  {
    key: "mentor",
    label: "Mentor",
    hint: "Sees their mentees and can adjust reports.",
  },
  { key: "admin", label: "Admin", hint: "Can use this admin area." },
];

function LevelSelect({
  value,
  onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {[1, 2, 3, 4].map((l) => (
        <option key={l} value={l}>
          Level {l} · {LEVEL_NAMES[l]}
        </option>
      ))}
    </select>
  );
}

/** The people a member could be paired with: active members who have no buddy yet, same country first. */
function BuddyOptions({
  person,
  candidates,
}: {
  person: Person;
  candidates: Person[];
}) {
  const free = candidates.filter((m) => m.id !== person.id && !m.buddy_id);
  const same = free.filter((m) => sameCountry(m.country, person.country));
  const other = free.filter((m) => !sameCountry(m.country, person.country));
  const label = (m: Person) =>
    `${m.full_name} · ${m.country ?? "no country"} · ${m.time_zone} (${localNow(m.time_zone)} now)`;
  return (
    <>
      <option value="">No buddy yet</option>
      {same.length > 0 && (
        <optgroup
          label={`Same country${person.country ? ` (${person.country})` : ""}`}
        >
          {same.map((m) => (
            <option key={m.id} value={m.id}>
              {label(m)}
            </option>
          ))}
        </optgroup>
      )}
      {other.length > 0 && (
        <optgroup label="Other countries">
          {other.map((m) => (
            <option key={m.id} value={m.id}>
              {label(m)}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );
}

function warnIfDifferentCountry(a: Person, b: Person | undefined): boolean {
  if (!b || sameCountry(a.country, b.country)) return true;
  return window.confirm(
    `${a.full_name} is in ${a.country ?? "an unknown country"} (${a.time_zone}) and ${b.full_name} is in ${b.country ?? "an unknown country"} (${b.time_zone}). Pair them anyway?`,
  );
}

function ApproveForm({
  person,
  mentors,
  members,
}: {
  person: Person;
  mentors: Person[];
  members: Person[];
}) {
  const { run, busy, notice } = useRun();
  const [level, setLevel] = useState(person.level || 1);
  const [mentor, setMentor] = useState(person.mentor_id ?? "");
  const [buddy, setBuddy] = useState("");
  const rejected = person.status === "rejected";

  return (
    <section className="card stack">
      <h2>{rejected ? "Approve after all" : "Approve this member"}</h2>
      <p className="muted">
        {rejected
          ? "This registration was rejected."
          : "They have registered and are waiting for you."}{" "}
        Their email must be verified first.
      </p>
      <div className="grid-form">
        <label className="field">
          <span>Starting level</span>
          <LevelSelect value={level} onChange={setLevel} />
        </label>
        <label className="field">
          <span>Mentor</span>
          <select value={mentor} onChange={(e) => setMentor(e.target.value)}>
            <option value="">No mentor yet</option>
            {mentors.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Buddy</span>
          <select value={buddy} onChange={(e) => setBuddy(e.target.value)}>
            <BuddyOptions person={person} candidates={members} />
          </select>
        </label>
      </div>
      <div className="row wrap">
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={() => {
            if (
              !warnIfDifferentCountry(
                person,
                members.find((m) => m.id === buddy),
              )
            )
              return;
            run(
              () =>
                createClient().rpc("approve_member", {
                  p_user: person.id,
                  p_level: level,
                  p_mentor: mentor || null,
                  p_buddy: buddy || null,
                }),
              "Approved. They will get a welcome message.",
            );
          }}
        >
          Approve
        </button>
        {!rejected && (
          <button
            className="btn danger"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Reject ${person.full_name}'s registration?`))
                run(
                  () =>
                    createClient().rpc("reject_member", { p_user: person.id }),
                  "Registration rejected.",
                );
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
      <p className="muted">
        {suspended
          ? "This account is suspended and cannot use the app."
          : "This account is active."}
      </p>
      {suspended ? (
        <button
          className="btn btn-primary"
          disabled={busy}
          onClick={() =>
            run(
              () =>
                createClient()
                  .from("profiles")
                  .update({ status: "active" })
                  .eq("id", person.id),
              "Account reactivated.",
            )
          }
        >
          Reactivate account
        </button>
      ) : (
        <button
          className="btn danger"
          disabled={busy || isSelf}
          onClick={() => {
            if (
              window.confirm(
                `Suspend ${person.full_name}? They will lose access until you reactivate them.`,
              )
            )
              run(
                () =>
                  createClient()
                    .from("profiles")
                    .update({ status: "suspended" })
                    .eq("id", person.id),
                "Account suspended.",
              );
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
  const toggle = (r: Role) =>
    setRoles((cur) =>
      cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r],
    );
  const [seesAll, setSeesAll] = useState(person.mentor_sees_all);

  return (
    <section className="card stack">
      <h2>Roles</h2>
      {ALL_ROLES.map((r) => (
        <label key={r.key} className="check">
          <input
            type="checkbox"
            checked={roles.includes(r.key)}
            disabled={isSelf && r.key === "admin"}
            onChange={() => toggle(r.key)}
          />
          <span>
            <strong>{r.label}</strong>
            <br />
            <span className="muted">{r.hint}</span>
          </span>
        </label>
      ))}
      {roles.includes("mentor") && (
        <label className="check">
          <input
            type="checkbox"
            checked={seesAll}
            onChange={(e) => setSeesAll(e.target.checked)}
          />
          <span>
            This mentor can also see members who belong to other mentors
          </span>
        </label>
      )}
      {isSelf && <p className="help">You cannot remove your own admin role.</p>}
      <button
        className="btn btn-primary"
        disabled={busy || roles.length === 0}
        onClick={() =>
          run(
            () =>
              createClient()
                .from("profiles")
                .update({
                  roles,
                  mentor_sees_all: roles.includes("mentor") ? seesAll : false,
                })
                .eq("id", person.id),
            "Roles saved.",
          )
        }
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
      <p className="muted">
        Move this member up or down. The change is added to their level history.
      </p>
      <label className="field">
        <span>Level</span>
        <LevelSelect value={level} onChange={setLevel} />
      </label>
      <button
        className="btn btn-primary"
        disabled={
          busy || level === person.level || !person.roles.includes("member")
        }
        onClick={() =>
          run(
            () =>
              createClient().rpc("reset_levels", {
                p_user: person.id,
                p_to: level,
              }),
            (n) => (n === 0 ? "Nothing changed." : `Moved to level ${level}.`),
          )
        }
      >
        Change level
      </button>
      {!person.roles.includes("member") && (
        <p className="help">Only people with the member role have a level.</p>
      )}
      <NoticeBanner notice={notice} />
    </section>
  );
}

function PairingForm({
  person,
  mentors,
  members,
  people,
}: {
  person: Person;
  mentors: Person[];
  members: Person[];
  people: Person[];
}) {
  const mentorRun = useRun();
  const buddyRun = useRun();
  const [mentor, setMentor] = useState(person.mentor_id ?? "");
  const [buddy, setBuddy] = useState("");
  const current = person.buddy_id
    ? people.find((p) => p.id === person.buddy_id)
    : undefined;
  const isMember = person.roles.includes("member");

  return (
    <section className="card stack">
      <h2>Mentor and buddy</h2>
      <label className="field">
        <span>Mentor</span>
        <select value={mentor} onChange={(e) => setMentor(e.target.value)}>
          <option value="">No mentor</option>
          {mentors.map((m) => (
            <option key={m.id} value={m.id}>
              {m.full_name}
            </option>
          ))}
        </select>
      </label>
      <button
        className="btn"
        disabled={mentorRun.busy || mentor === (person.mentor_id ?? "")}
        onClick={() =>
          mentorRun.run(
            () =>
              createClient()
                .from("profiles")
                .update({ mentor_id: mentor || null })
                .eq("id", person.id),
            "Mentor saved.",
          )
        }
      >
        Save mentor
      </button>
      <NoticeBanner notice={mentorRun.notice} />

      <h3>Buddy</h3>
      {person.buddy_id ? (
        <>
          <p>
            Buddy: <strong>{current?.full_name ?? "Unknown"}</strong>
            {current && (
              <span className="muted">
                {" "}
                · {current.country ?? "no country"} · {current.time_zone} (
                {localNow(current.time_zone)} now)
              </span>
            )}
          </p>
          <p className="help">
            A member keeps their buddy until you remove the pairing. Removing it
            frees both people to be paired again.
          </p>
          <button
            className="btn danger"
            disabled={buddyRun.busy}
            onClick={() => {
              if (
                window.confirm(
                  `Remove the pairing between ${person.full_name} and ${current?.full_name ?? "their buddy"}? Both will have no buddy until you pair them again.`,
                )
              )
                buddyRun.run(
                  () =>
                    createClient().rpc("clear_buddy", { p_user: person.id }),
                  "Pairing removed. Both members are free to be paired again.",
                );
            }}
          >
            Remove pairing
          </button>
        </>
      ) : !isMember ? (
        <p className="muted">Only people with the member role have a buddy.</p>
      ) : (
        <>
          <label className="field">
            <span>Choose a buddy</span>
            <select value={buddy} onChange={(e) => setBuddy(e.target.value)}>
              <BuddyOptions person={person} candidates={members} />
            </select>
          </label>
          <button
            className="btn"
            disabled={buddyRun.busy || !buddy}
            onClick={() => {
              if (
                !warnIfDifferentCountry(
                  person,
                  members.find((m) => m.id === buddy),
                )
              )
                return;
              buddyRun.run(
                () =>
                  createClient().rpc("set_buddy", {
                    p_a: person.id,
                    p_b: buddy,
                  }),
                "Buddies paired. Each is now the other's buddy.",
              );
            }}
          >
            Pair as buddies
          </button>
          <p className="help">
            Only people who do not have a buddy yet are listed, and people in
            the same country come first so their days line up. Each person has
            one buddy, permanently, until you remove the pairing.
          </p>
        </>
      )}
      <NoticeBanner notice={buddyRun.notice} />
    </section>
  );
}

function RemoveForm({ person, isSelf }: { person: Person; isSelf: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  async function remove() {
    if (
      !window.confirm(
        `Remove ${person.full_name} permanently? This cannot be undone.`,
      )
    )
      return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/members/${person.id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setNotice({
          ok: false,
          text: json.error ?? "The person could not be removed.",
        });
        setBusy(false);
        return;
      }
      router.push("/admin/members");
      router.refresh();
    } catch {
      setNotice({
        ok: false,
        text: "You seem to be offline. Please try again.",
      });
      setBusy(false);
    }
  }

  return (
    <section className="card stack">
      <h2>Remove member</h2>
      <p className="muted">
        Suspending only blocks the person from the app, and you can undo it.{" "}
        <strong>Removing is permanent.</strong> It deletes their login and all
        of their information: reports, scores, reflections, voice recordings,
        chat messages and settings. If they have a buddy, their buddy is left
        without one so you can pair them again. Use it when someone asks to be
        deleted, or for sign-ups you do not want to keep.
      </p>
      <label className="field">
        <span>Type REMOVE to confirm</span>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
          disabled={isSelf}
        />
      </label>
      <div className="row">
        <button
          className="btn danger-solid"
          disabled={busy || isSelf || text !== "REMOVE"}
          onClick={remove}
        >
          {busy
            ? "Removing…"
            : `Remove ${person.full_name.split(" ")[0]} permanently`}
        </button>
      </div>
      {isSelf && <p className="help">You cannot remove your own account.</p>}
      <NoticeBanner notice={notice} />
    </section>
  );
}

export default function MemberActions({ person, people, isSelf }: Props) {
  const others = people.filter(
    (p) => p.id !== person.id && p.status === "active",
  );
  const mentors = others.filter(
    (p) => p.roles.includes("mentor") || p.roles.includes("admin"),
  );
  const members = others.filter((p) => p.roles.includes("member"));
  const needsApproval =
    person.status === "pending" || person.status === "rejected";

  return (
    <div className="stack">
      {needsApproval && (
        <ApproveForm person={person} mentors={mentors} members={members} />
      )}
      <div className="grid-2">
        {!needsApproval && <StatusForm person={person} isSelf={isSelf} />}
        <RolesForm person={person} isSelf={isSelf} />
        {person.status === "active" && <LevelForm person={person} />}
        {person.status === "active" && (
          <PairingForm
            person={person}
            mentors={mentors}
            members={members}
            people={people}
          />
        )}
      </div>
      <RemoveForm person={person} isSelf={isSelf} />
    </div>
  );
}
