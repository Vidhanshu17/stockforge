function escapePdfText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[^\x20-\x7E]/g, " ");
}

export function createMockPdfUrl(title: string, tenantName: string, lines: string[]): string {
  const safeTitle = escapePdfText(title);
  const safeTenant = escapePdfText(tenantName);
  const generatedAt = escapePdfText(new Date().toLocaleString("en-US"));

  const ops: string[] = [
    "BT",
    "/F1 18 Tf",
    "48 750 Td",
    `(${safeTitle}) Tj`,
    "/F1 10 Tf",
    "0 -20 Td",
    `(Tenant: ${safeTenant}   |   Generated: ${generatedAt}) Tj`,
    "0 -14 Td",
    "(--------------------------------------------------------------------------------) Tj",
    "0 -18 Td",
    "/F1 9 Tf",
  ];

  const maxLines = lines.slice(0, 42);
  for (const line of maxLines) {
    ops.push(`(${escapePdfText(line)}) Tj`);
    ops.push("0 -14 Td");
  }
  ops.push("ET");

  const streamContent = ops.join("\n");
  const encoder = new TextEncoder();

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${encoder.encode(streamContent).length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(encoder.encode(pdf).length);
    pdf += obj;
  }

  const xrefOffset = encoder.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const blob = new Blob([pdf], { type: "application/pdf" });
  return URL.createObjectURL(blob);
}
