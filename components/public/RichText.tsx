import type { ReactNode } from "react";

/** Plain text written by an admin: blank line = new paragraph, "## " = heading, "- " = bullet, **bold**. Always escaped. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
  );
}

export default function RichText({ text, className = "lp-prose" }: { text: string; className?: string }) {
  const blocks = text.replace(/\r\n/g, "\n").split(/\n{2,}/);
  const out: ReactNode[] = [];
  blocks.forEach((raw, i) => {
    const lines = raw.split("\n").filter((l) => l.trim() !== "");
    if (lines.length === 0) return;
    let buf: string[] = [];
    let list: string[] = [];
    const flushText = (k: string) => {
      if (buf.length) out.push(<p key={k}>{inline(buf.join(" "))}</p>);
      buf = [];
    };
    const flushList = (k: string) => {
      if (list.length)
        out.push(
          <ul key={k}>
            {list.map((l, j) => (
              <li key={j}>{inline(l)}</li>
            ))}
          </ul>,
        );
      list = [];
    };
    lines.forEach((line, j) => {
      const key = `${i}-${j}`;
      if (line.startsWith("## ")) {
        flushText(`${key}t`);
        flushList(`${key}l`);
        out.push(<h2 key={key}>{line.slice(3)}</h2>);
      } else if (/^[-*] /.test(line)) {
        flushText(`${key}t`);
        list.push(line.slice(2));
      } else {
        flushList(`${key}l`);
        buf.push(line);
      }
    });
    flushText(`${i}-t`);
    flushList(`${i}-l`);
  });
  return <div className={className}>{out}</div>;
}
