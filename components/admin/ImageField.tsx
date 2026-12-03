"use client";
import { useRef, useState } from "react";
import { uploadImage } from "@/lib/image";

/** A picture with Upload / Remove. The address is stored by the parent form. */
export default function ImageField({ label, value, onChange, folder, help }: { label: string; value: string; onChange: (url: string) => void; folder: string; help?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setErr(null);
    try {
      const { url } = await uploadImage("site-images", folder, file);
      onChange(url);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "The upload failed.");
    }
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="field">
      <span>{label}</span>
      <div className="row wrap" style={{ alignItems: "flex-start" }}>
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 10, border: "1px solid var(--border)" }} />
        ) : (
          <div style={{ width: 96, height: 96, borderRadius: 10, border: "1px dashed var(--border)", display: "grid", placeItems: "center" }} className="muted">
            None
          </div>
        )}
        <div className="stack">
          <div className="row wrap">
            <button type="button" className="btn small" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? "Uploading…" : value ? "Replace" : "Upload"}
            </button>
            {value && (
              <button type="button" className="btn small danger" disabled={busy} onClick={() => onChange("")}>
                Remove
              </button>
            )}
          </div>
          {help && <p className="help">{help}</p>}
        </div>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
      {err && (
        <div className="banner error" role="alert">
          {err}
        </div>
      )}
    </div>
  );
}
