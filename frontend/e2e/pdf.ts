/** Small real PDFs the browser's own parser reads: text placed at (x, y). */
type Item = [x: number, y: number, text: string];

export function makePdf(pages: Item[][]): Buffer {
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const kids: string[] = [];
  for (const items of pages) {
    const stream = items.map(([x, y, s]) => `BT /F1 8 Tf ${x} ${y} Td (${s.replace(/[\\()]/g, "\\$&")}) Tj ET`).join("\n");
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 800 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length} 0 R >>`);
    kids.push(`${objects.length} 0 R`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`;
  let out = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  return Buffer.from(`${out}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, "latin1");
}

/** Laid out like the university's transcript: identity, one graded term, one registered. */
export function transcriptPdf({ studentId = "441000000", nameEn = "OMAR ALI", courses = 5 } = {}): Buffer {
  const columns = [30, 90, 210, 240, 270, 310, 345];
  const row = (y: number, cells: string[]): Item[] => cells.map((c, i) => [columns[i], y, c]);
  const graded = [
    ["CS1101", "Programming", "4", "4", "96", "A+", "16"],
    ["MATH1101", "Calculus", "4", "4", "85", "B+", "14"],
    ["CS1102", "Advanced Programming", "4", "4", "91", "A", "15"],
    ["CS2201", "Data Structures", "3", "3", "80", "B", "9"],
    ["CS2202", "Algorithms", "3", "3", "95", "A+", "12"],
  ].slice(0, courses);
  return makePdf([
    [
      [30, 800, `Student ID : ${studentId}`],
      [30, 785, `Name : ${nameEn}`],
      [30, 770, "Major : Computer Science"],
      [30, 740, "First Semester 2025/2026"],
      ...row(725, ["Course Code", "Course Name", "Crd.", "Pass", "Degree", "Grade", "Points"]),
      ...graded.flatMap((c, i) => row(710 - i * 15, c)),
      [30, 600, "First Semester 2026/2027"],
      ...row(585, ["CS3301", "Artificial Intelligence", "0", "0", "0"]),
      [30, 560, "Crd Hrs : 18"],
      [150, 560, "Passed Hrs : 18"],
    ],
  ]);
}

export const schedulePdf = () =>
  makePdf([[[30, 800, "Sunday"], [130, 800, "Tuesday"], [30, 780, "CS3301 08:00 - 09:40"], [130, 780, "CS3302 10:00 - 11:40"]]]);
