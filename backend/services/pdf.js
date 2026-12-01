// Dependency-free certificate PDF (one landscape A4 page, built-in Helvetica).
// Built-in PDF fonts have no Bangla glyphs, so characters outside printable ASCII print as '?'
// on the PDF; the JSON certificate and /api/verify/:code always carry the real Unicode name.
// (Proper Bangla needs an embedded TTF - a developer-machine follow-up.)

// Helvetica advance widths (1/1000 em) for ASCII 32..126, used to centre and fit text.
const W = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,
  556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,
  1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,
  667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,
  333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,
  556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];

const clean = (v) => String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').replace(/[^\x20-\x7e]/g, '?');
const textWidth = (t, size) => [...t].reduce((n, ch) => n + W[ch.charCodeAt(0) - 32], 0) * size / 1000;
const esc = (t) => t.replace(/[\\()]/g, (c) => '\\' + c);

// Largest size <= `size` that fits `maxW`; if even `minSize` is too wide the text is cut with "...".
function fit(text, size, maxW, minSize = 12) {
  let t = text;
  let s = size;
  while (s > minSize && textWidth(t, s) > maxW) s -= 1;
  while (t.length > 3 && textWidth(t, s) > maxW) t = t.slice(0, -4) + '...';
  return { t, s };
}

const dateText = (d) => {
  const dt = d instanceof Date ? d : new Date(d);
  return Number.isNaN(dt.getTime()) ? '' : dt.toISOString().slice(0, 10);
};

/** cert: { student_name, course_title, instructor_name, code, completed_at } -> Buffer (PDF) */
function makeCertificatePdf(cert) {
  const PW = 842, PH = 595, MAXW = PW - 160;
  const ops = [];
  const center = (raw, y, size, minSize) => {
    const { t, s } = fit(clean(raw), size, MAXW, minSize);
    const x = ((PW - textWidth(t, s)) / 2).toFixed(2);
    ops.push(`BT /F1 ${s} Tf ${x} ${y} Td (${esc(t)}) Tj ET`);
  };
  const gray = (g) => ops.push(`${g} ${g} ${g} rg`);

  ops.push('0.10 0.30 0.70 RG 4 w 30 30 782 535 re S');   // outer border
  ops.push('0.10 0.30 0.70 RG 1 w 40 40 762 515 re S');   // inner border
  ops.push('0.10 0.30 0.70 rg');  center('EduMatrix', 500, 20, 20);
  gray(0.1);                      center('Certificate of Completion', 440, 40, 24);
  gray(0.35);                     center('This is to certify that', 385, 16, 16);
  ops.push('0.10 0.30 0.70 rg');  center(cert.student_name, 330, 36, 14);
  gray(0.35);                     center('has successfully completed the course', 285, 16, 16);
  gray(0.1);                      center(cert.course_title, 240, 28, 12);
  gray(0.35);                     center('Instructor: ' + clean(cert.instructor_name), 195, 14, 12);
  center('Completed on ' + dateText(cert.completed_at), 170, 14, 12);
  center('Certificate ID: ' + clean(cert.code), 90, 12, 12);
  center('Verify this certificate in the EduMatrix app or at /api/verify/' + clean(cert.code), 72, 10, 8);

  const stream = ops.join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((o) => { out += String(o).padStart(10, '0') + ' 00000 n \n'; });
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

module.exports = { makeCertificatePdf, textWidth, clean };
