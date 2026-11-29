const maxColumns = 88;
const maxLines = 49;

function wrap(value: string) {
  const chars = Array.from(value);
  const lines: string[] = [];
  for (let start = 0; start < chars.length; start += maxColumns) {
    lines.push(chars.slice(start, start + maxColumns).join(""));
  }
  return lines.length ? lines : [""];
}

function textCommand(line: string) {
  const visible = line
    .replace(/[^\x20-\x7e\xa0-\xff]/gu, "?")
    .replace(/[\\()\xa0-\xff]/g, char => "\\" + char.charCodeAt(0).toString(8).padStart(3, "0"));
  const draw = "(" + visible + ") Tj";
  if (/^[\x20-\x7e\xa0-\xff]*$/.test(line)) return draw + " T*";
  const utf16 = line.split("").map(char => char.charCodeAt(0).toString(16).padStart(4, "0")).join("");
  return "/Span << /ActualText <FEFF" + utf16 + "> >> BDC " + draw + " EMC T*";
}

export function pdf(heading: string[], entries: string[][]) {
  const title = heading.flatMap(wrap);
  const pages = [title.slice()];
  for (const entry of entries) {
    const lines = entry.flatMap(wrap);
    if (pages[pages.length - 1].length + lines.length > maxLines) pages.push(title.slice());
    pages[pages.length - 1].push(...lines);
  }

  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [" + pages.map((_, i) => (4 + i * 2) + " 0 R").join(" ") + "] /Count " + pages.length + " >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>",
  ];
  for (const [i, page] of pages.entries()) {
    const content = 5 + i * 2;
    const stream = "BT /F1 9.25 Tf 15 TL 48 790 Td\n" + page.map(textCommand).join("\n") + "\nET";
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents " + content + " 0 R >>",
      "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
    );
  }
  let output = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = output.length;
    output += (i + 1) + " 0 obj\n" + object + "\nendobj\n";
    return offset;
  });
  const xref = output.length;
  const size = objects.length + 1;
  output += "xref\n0 " + size + "\n0000000000 65535 f \n" + offsets.map(o => String(o).padStart(10, "0") + " 00000 n \n").join("") + "trailer\n<< /Size " + size + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF";
  return new TextEncoder().encode(output);
}
