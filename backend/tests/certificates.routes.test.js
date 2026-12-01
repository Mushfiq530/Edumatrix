// Run: node --test backend/tests/certificates.routes.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const cert = require("./_harness")("../routes/certificates");
const { makeCertificatePdf, textWidth, clean } = require("../services/pdf");

const student = { id: 9, role: "student" };
const row = { code: "EDU-A1B2C3D4E5F6", student_name: "Rahul", course_title: "DSA (Advanced)", instructor_name: "Aarav", completed_at: new Date("2026-09-20"), issued_at: new Date("2026-09-21") };
const one = async () => [[[row], {}], []];

test("GET /:courseId: token user + course id only; adds verify_path; runs on the caller's pool", async () => {
  cert.state.mysqlImpl = one;
  const r = await cert.call("GET /:courseId", { user: student, params: { courseId: "5" }, query: { user_id: 1 } });
  const q = cert.queries.pop();
  assert.strictEqual(r.code, 200);
  assert.strictEqual(r.body.data.verify_path, "/api/verify/EDU-A1B2C3D4E5F6");
  assert.match(q.sql, /CALL GetMyCertificate\(\?, \?, \?\)/);
  assert.deepStrictEqual(q.p.slice(0, 2), [9, 5]);
  assert.match(q.p[2], /^EDU-[0-9A-F]{12}$/);
  assert.strictEqual(q.user, "s_user");
  assert.strictEqual((await cert.call("GET /:courseId", { user: student, params: { courseId: "x" } })).code, 400);
});

test("GET /:courseId: every request offers a fresh random code; an empty result (code collision) is retried, then fails", async () => {
  const seen = [];
  cert.state.mysqlImpl = async (sql, p) => { seen.push(p[2]); return seen.length < 2 ? [[[], {}], []] : one(); };
  const r = await cert.call("GET /:courseId", { user: student, params: { courseId: "5" } });
  assert.strictEqual(r.code, 200);
  assert.strictEqual(seen.length, 2);
  assert.notStrictEqual(seen[0], seen[1]);
  cert.state.mysqlImpl = async () => [[[], {}], []];
  assert.strictEqual((await cert.call("GET /:courseId", { user: student, params: { courseId: "5" } })).code, 500);
});

test("GET /:courseId: not enrolled / not completed -> 400; blocked account -> 403", async () => {
  cert.state.mysqlImpl = async () => { throw cert.denial("Course not completed yet"); };
  const r = await cert.call("GET /:courseId", { user: student, params: { courseId: "5" } });
  assert.strictEqual(r.code, 400); assert.strictEqual(r.body.message, "Course not completed yet");
  cert.state.mysqlImpl = async () => { throw cert.denial("Account is blocked"); };
  assert.strictEqual((await cert.call("GET /:courseId", { user: student, params: { courseId: "5" } })).code, 403);
});

test("GET /:courseId/pdf: sends a real PDF with attachment headers", async () => {
  cert.state.mysqlImpl = one;
  const r = await cert.call("GET /:courseId/pdf", { user: student, params: { courseId: "5" } });
  assert.strictEqual(r.code, 200);
  assert.strictEqual(r.headers["Content-Type"], "application/pdf");
  assert.match(r.headers["Content-Disposition"], /attachment; filename="edumatrix-certificate-EDU-A1B2C3D4E5F6\.pdf"/);
  assert.strictEqual(r.body.subarray(0, 5).toString(), "%PDF-");
  assert.strictEqual(Number(r.headers["Content-Length"]), r.body.length);
});

test("pdf: xref offsets are exact; text is escaped; non-ASCII becomes '?'; long text stays inside the page", () => {
  const pdf = makeCertificatePdf({ ...row, student_name: "A (b) \\ \u09b0\u09be", course_title: "x".repeat(400) }).toString("latin1");
  const xrefAt = Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.strictEqual(pdf.slice(xrefAt, xrefAt + 4), "xref");
  const offs = [...pdf.matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
  offs.forEach((o, i) => assert.ok(pdf.slice(o).startsWith(`${i + 1} 0 obj`), "object " + (i + 1)));
  assert.ok(pdf.includes("(A \\(b\\) \\\\ ??) Tj"));
  for (const m of pdf.matchAll(/BT \/F1 (\d+) Tf ([\d.]+) [\d.]+ Td \((.*)\) Tj ET/g)) {
    const t = m[3].replace(/\\(.)/g, "$1");
    assert.ok(Number(m[2]) >= 0 && Number(m[2]) + textWidth(t, Number(m[1])) <= 842 - 30, "line inside the border: " + t.slice(0, 20));
  }
  assert.strictEqual(clean("a\nb\u00e9"), "a b?");
});

test("SQL: certificates are issued only for completed enrollments, with a random code; grants are right", () => {
  const DB = path.join(__dirname, "..", "..", "database");
  const s = fs.readFileSync(path.join(DB, "procedures.sql"), "utf8");
  const i = s.indexOf("CREATE PROCEDURE GetMyCertificate(");
  const b = s.slice(i, s.indexOf("END //", i));
  assert.ok(b.indexOf("Course not completed yet") < b.indexOf("INSERT INTO certificates"));
  assert.ok(!/RANDOM_BYTES/.test(b.replace(/--.*$/gm, "")), "no RANDOM_BYTES call: MariaDB 10.4 lacks it");
  assert.match(b, /p_code VARCHAR\(20\)/);
  assert.match(b, /REGEXP '\^EDU-\[0-9A-F\]\{12\}\$'/);
  assert.ok(b.indexOf("Invalid certificate code") < b.indexOf("INSERT INTO certificates"));
  assert.match(fs.readFileSync(path.join(DB, "schema_extended.sql"), "utf8"), /UNIQUE KEY unique_certificate_code \(code\)/);
  const g = fs.readFileSync(path.join(DB, "roles_and_grants.sql"), "utf8").split("\n").filter((l) => !l.trim().startsWith("--"));
  const v = g.find((l) => l.includes("VerifyCertificate"));
  assert.ok(v && /student/.test(v) && !/teacher|admin/.test(v));
  const m = g.find((l) => l.includes("GetMyCertificate"));
  assert.ok(/student/.test(m) && /teacher/.test(m) && /admin/.test(m));
});
