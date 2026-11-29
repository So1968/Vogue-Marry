export function sourceTitle(fileName = "") {
  const name = String(fileName).split(/[\\/]/u).pop();
  const known = {
    "journal_de_bord_exporte.md": "Journal de bord — document de travail",
    "journal_de_bord_valide.md": "Journal de bord validé",
    "log_pose.md": "Log Pose — reprise du cap",
  };
  return (Object.hasOwn(known, name.toLowerCase()) && known[name.toLowerCase()]) || name.replace(/\.(md|markdown|txt)$/iu, "").replace(/[_-]+/gu, " ");
}
export function safeSourceLink(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}
export function inlineSource(text) {
  if (text.length > 8192) return [{ type: "text", text }];
  const result = [];
  const pattern = /\*\*[^*]{1,2048}\*\*|`[^`]{1,2048}`|\[[^\]]{1,512}\]\([^\s)]{1,2048}\)/gu;
  let previous = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > previous) result.push({ type: "text", text: text.slice(previous, match.index) });
    const raw = match[0];
    if (raw.startsWith("**")) result.push({ type: "strong", text: raw.slice(2, -2) });
    else if (raw.startsWith("`")) result.push({ type: "code", text: raw.slice(1, -1) });
    else {
      const split = raw.indexOf("](");
      const href = safeSourceLink(raw.slice(split + 2, -1));
      result.push(href && text[match.index - 1] !== "!" ? { type: "link", text: raw.slice(1, split), href } : { type: "text", text: raw });
    }
    previous = match.index + raw.length;
  }
  if (previous < text.length) result.push({ type: "text", text: text.slice(previous) });
  return result;
}
export function sourceBlocks(content = "") {
  const lines = String(content).replace(/\r\n?/gu, "\n").split("\n");
  const blocks = [];
  const cells = (line) => line.trim().replace(/^\||\|$/gu, "").split("|").map((cell) => cell.trim());
  for (let index = 0; index < lines.length;) {
    const line = lines[index];
    if (!line.trim()) { index++; continue; }
    if (/^\s*```/u.test(line)) {
      const code = []; index++;
      while (index < lines.length && !/^\s*```/u.test(lines[index])) code.push(lines[index++]);
      if (index < lines.length) index++;
      blocks.push({ type: "code", text: code.join("\n") }); continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/u);
    if (heading) { blocks.push({ type: "heading", level: heading[1].length, text: heading[2] }); index++; continue; }
    if (line.includes("|") && lines[index + 1]?.includes("|") && cells(lines[index + 1]).every((cell) => /^:?-{3,}:?$/u.test(cell))) {
      const headers = cells(line), rows = []; index += 2;
      while (index < lines.length && lines[index].includes("|") && lines[index].trim()) rows.push(cells(lines[index++]));
      blocks.push({ type: "table", headers, rows }); continue;
    }
    const list = line.match(/^\s*(?:([-*+])|(\d+)\.)\s+(.+)$/u);
    if (list) {
      const ordered = Boolean(list[2]), items = [];
      while (index < lines.length) {
        const item = lines[index].match(/^\s*(?:([-*+])|(\d+)\.)\s+(.+)$/u);
        if (!item || Boolean(item[2]) !== ordered) break;
        items.push(item[3]); index++;
      }
      blocks.push({ type: "list", ordered, items }); continue;
    }
    blocks.push({ type: "paragraph", text: line }); index++;
  }
  return blocks;
}
