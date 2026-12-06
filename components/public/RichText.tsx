import type { ReactNode } from "react";

/** Plain text written by an admin: blank line = new paragraph, "## " = heading, "- " = bullet,
 *  "| a | b |" lines = table (first row is the header), **bold**. Always escaped. */
function inline(text: string): ReactNode[] {
  return text
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : (
        part
      ),
    );
}

const isTableLine = (l: string) =>
  l.trim().startsWith("|") && l.trim().endsWith("|");
const isSeparator = (l: string) => /^\|[\s|:-]*-[\s|:-]*\|$/.test(l.trim());
const cells = (l: string) =>
  l
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

export default function RichText({
  text,
  className = "lp-prose",
}: {
  text: string;
  className?: string;
}) {
  const blocks = text.replace(/\r\n/g, "\n").split(/\n{2,}/);
  const out: ReactNode[] = [];
  blocks.forEach((raw, i) => {
    const lines = raw.split("\n").filter((l) => l.trim() !== "");
    if (lines.length === 0) return;
    let buf: string[] = [];
    let list: string[] = [];
    let table: string[] = [];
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
    const flushTable = (k: string) => {
      const rows = table.filter((l) => !isSeparator(l)).map(cells);
      if (rows.length) {
        const [head, ...body] = rows;
        out.push(
          <div key={k} style={{ overflowX: "auto", margin: "1rem 0" }}>
            <table className="lp-table">
              <thead>
                <tr>
                  {head.map((c, j) => (
                    <th key={j} scope="col">
                      {inline(c)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {body.map((r, j) => (
                  <tr key={j}>
                    {r.map((c, m) =>
                      m === 0 ? (
                        <th key={m} scope="row">
                          {inline(c)}
                        </th>
                      ) : (
                        <td key={m}>{inline(c)}</td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
      }
      table = [];
    };
    const flushAll = (k: string) => {
      flushText(`${k}t`);
      flushList(`${k}l`);
      flushTable(`${k}b`);
    };
    lines.forEach((line, j) => {
      const key = `${i}-${j}`;
      if (line.startsWith("## ")) {
        flushAll(key);
        out.push(<h2 key={key}>{line.slice(3)}</h2>);
      } else if (isTableLine(line)) {
        flushText(`${key}t`);
        flushList(`${key}l`);
        table.push(line);
      } else if (/^[-*] /.test(line)) {
        flushText(`${key}t`);
        flushTable(`${key}b`);
        list.push(line.slice(2));
      } else {
        flushList(`${key}l`);
        flushTable(`${key}b`);
        buf.push(line);
      }
    });
    flushAll(`${i}`);
  });
  return <div className={className}>{out}</div>;
}
