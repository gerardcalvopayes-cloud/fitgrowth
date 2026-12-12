type PdfRow = { label: string; value: string; bar?: number };
type PdfSection = { title: string; text?: string; rows: PdfRow[] };
type PdfInput = { title: string; subtitle: string; brand: string; notice: string; accent?: string; sections: PdfSection[] };

// Standard PDF fonts support Spanish text in WinAnsi. Octal escapes keep the file byte-accurate.
const extra: Record<string, number> = { "€": 128, "’": 146, "“": 147, "”": 148, "–": 150, "—": 151, "…": 133 };
function literal(value: string) {
  return "(" + Array.from(value.normalize("NFC"), ch => {
    const code = ch.codePointAt(0)!;
    if (code >= 32 && code <= 126) return "()\\".includes(ch) ? "\\" + ch : ch;
    const byte = extra[ch] ?? (code >= 160 && code <= 255 ? code : 63);
    return "\\" + byte.toString(8).padStart(3, "0");
  }).join("") + ")";
}
function wrap(value: string, limit: number) {
  return value.split("\n").flatMap(line => {
    const words = line.split(/\s+/).flatMap(word => word.length <= limit ? [word] : word.match(new RegExp(`.{1,${limit}}`, "gu")) ?? []);
    const rows: string[] = [];
    let current = "";
    for (const word of words) {
      if (current && current.length + word.length + 1 > limit) { rows.push(current); current = word; }
      else current += (current ? " " : "") + word;
    }
    return [...rows, current];
  });
}
const dark = "0.07 0.1 0.16";
const muted = "0.28 0.35 0.45";
const drawText = (value: string, x: number, y: number, size: number, bold = false, color = dark) =>
  `BT /${bold ? "H2" : "H1"} ${size} Tf ${color} rg 1 0 0 1 ${x} ${y} Tm ${literal(value)} Tj ET\n`;
const rectangle = (x: number, y: number, w: number, h: number, color: string) => `${color} rg ${x} ${y} ${w} ${h} re f\n`;

export function buildPdf(input: PdfInput) {
  const hex = /^#[a-f0-9]{6}$/i.test(input.accent ?? "") ? input.accent! : "#176bff";
  const accent = [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(" ");
  const pages: string[] = [];
  let page = "", y = 0;
  const begin = () => {
    if (page) pages.push(page);
    page = rectangle(44, 756, 507, 3, accent) + drawText("FitGrowth", 44, 780, 16, true, accent)
      + drawText(input.brand.slice(0, 64), 196, 781, 10, true) + drawText(input.notice.slice(0, 96), 44, 736, 9.5, true, muted);
    y = 703;
  };
  const ensure = (height: number) => { if (y - height < 61) begin(); };
  begin();
  for (const line of wrap(input.title, 37)) { ensure(32); page += drawText(line, 44, y, 24, true); y -= 30; }
  for (const line of wrap(input.subtitle, 86)) { ensure(15); page += drawText(line, 44, y, 10, false, muted); y -= 15; }
  for (const section of input.sections) {
    const titles = wrap(section.title, 58);
    ensure(38 + titles.length * 18);
    y -= 17;
    for (const title of titles) { page += drawText(title, 44, y, 14, true); y -= 19; }
    if (section.text) for (const line of wrap(section.text, 86)) {
      ensure(15); page += drawText(line, 44, y, 10, false, muted); y -= 14;
    }
    let index = 0;
    for (const row of section.rows) {
      const labels = wrap(row.label, 51);
      const values = wrap(row.value, 25);
      const height = 13 * Math.max(labels.length, values.length) + (row.bar === undefined ? 9 : 18);
      if (y - height < 61) {
        begin();
        page += drawText(section.title.slice(0, 55) + " (continuación)", 44, y, 13, true);
        y -= 23;
      }
      if (index++ % 2 === 0) page += rectangle(44, y - height + 12, 507, height, "0.94 0.96 0.985");
      labels.forEach((line, i) => { page += drawText(line, 51, y - 13 * i, 9.5); });
      values.forEach((line, i) => { page += drawText(line, 398, y - 13 * i, 9.5, true); });
      if (row.bar !== undefined) page += rectangle(51, y - height + 13, Math.round(320 * row.bar), 3, accent);
      y -= height;
    }
  }
  pages.push(page);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => (5 + i * 2) + " 0 R").join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  ];
  pages.forEach((content, i) => {
    const pageId = 5 + i * 2;
    const stream = content + rectangle(44, 48, 507, 0.5, "0.78 0.82 0.88") + drawText("FitGrowth · Demostración", 44, 32, 8, false, muted)
      + drawText(`${i + 1} / ${pages.length}`, 505, 32, 8, true, muted);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /H1 3 0 R /H2 4 0 R >> >> /Contents ${pageId + 1} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
  });
  let file = "%PDF-1.4\n";
  const offsets = [0];
  for (const [i, object] of objects.entries()) {
    offsets.push(file.length);
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
  }
  const start = file.length;
  file += `xref\n0 ${offsets.length}\n0000000000 65535 f \n` + offsets.slice(1).map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("")
    + `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return file;
}

export function chartRows(lines: PdfRow[]) {
  const max = Math.max(1, ...lines.map(line => Number(line.value) || 0));
  return lines.map(line => ({ ...line, bar: Math.max(0, Number(line.value) || 0) / max }));
}
