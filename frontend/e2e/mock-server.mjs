// Fake Faten backend for the Playwright suite — answers the endpoints the
// pages call with fixed fixtures. Nothing reaches Gemini or Firestore.
//
//   node e2e/mock-server.mjs            (port 8787, or MOCK_PORT)
//
// Requests are logged in memory; GET /__requests returns them so a test
// can assert what the app sent.

import http from "node:http";
import { readFileSync } from "node:fs";
import { handleTutor } from "./tutor-mock.mjs";

// Real advisor-engine output for a synthetic student (backend/scripts/advisor_e2e_fixture.py).
const ADVISOR = JSON.parse(readFileSync(new URL("./advisor-fixture.json", import.meta.url), "utf8"));

const PORT = Number(process.env.MOCK_PORT || 8787);
const requests = [];
const prefs = { lectures: true, attendance: true, exams: true, reviews: true };

const COMPLETED = [
  { code: "CS1101", nameAr: "مقدمة في البرمجة", nameEn: "Intro to Programming", creditHours: 4, grade: "A+", gradePoints: 4, semester: "الفصل الأول 1444", semesterStatus: "completed" },
  { code: "MATH1101", nameAr: "تفاضل وتكامل", nameEn: "Calculus", creditHours: 4, grade: "B+", gradePoints: 3.5, semester: "الفصل الأول 1444", semesterStatus: "completed" },
  { code: "CS1102", nameAr: "برمجة متقدمة", nameEn: "Advanced Programming", creditHours: 4, grade: "A", gradePoints: 3.75, semester: "الفصل الثاني 1444", semesterStatus: "completed" },
  { code: "CS2201", nameAr: "هياكل البيانات", nameEn: "Data Structures", creditHours: 3, grade: "B", gradePoints: 3, semester: "الفصل الثاني 1444", semesterStatus: "completed" },
];
const CURRENT = [
  { code: "CS3301", nameAr: "الذكاء الاصطناعي", nameEn: "Artificial Intelligence", creditHours: 3, grade: null, gradePoints: null, semester: "الفصل الأول 1448", semesterStatus: "in_progress" },
  { code: "CS3302", nameAr: "قواعد البيانات", nameEn: "Databases", creditHours: 3, grade: null, gradePoints: null, semester: "الفصل الأول 1448", semesterStatus: "in_progress" },
];

export const WORKSPACE = {
  success: true,
  profile: {
    basic: { name: "عمر", major: "علوم الحاسب", studentId: "441000000", totalPlanHours: 132 },
    goals: { currentGpa: 3.56, targetGpa: 3.75 },
    preferences: {},
    lastUpdated: "2026-10-01T08:00:00.000Z",
  },
  transcript: {
    name: "عمر", nameEn: "Omar", studentId: "441000000", university: "جامعة أم القرى", major: "علوم الحاسب",
    faculty: "الحاسبات", degree: "بكالوريوس", gpa: 3.56, earnedHours: 15, attemptedHours: 15,
    completedCourses: COMPLETED, currentCourses: CURRENT, confidence: 95, lastUpdated: "2026-10-01T08:00:00.000Z",
  },
  schedule: {
    schedule: [
      { course_code: "CS3301", course_name: "الذكاء الاصطناعي", day: "الأحد", start_time: "08:00", end_time: "09:40", type: "نظري", room: "A-101" },
      { course_code: "CS3302", course_name: "قواعد البيانات", day: "الثلاثاء", start_time: "10:00", end_time: "11:40", type: "نظري", room: "B-204" },
    ],
    lastUpdated: "2026-10-01T08:00:00.000Z",
  },
  plan: { plan: null, model: null, generatedAt: null, completed: [] },
  chats: { threads: [] },
  achievements: {},
  notifications: [],
};

const ANALYTICS = {
  target_analysis: { required: 3.78, status: "stretch", message: "", remaining_hours: 91 },
  chart_data: [
    { semester: "الفصل الأول 1444", term_gpa: 3.75, cumulative_gpa: 3.75 },
    { semester: "الفصل الثاني 1444", term_gpa: 3.43, cumulative_gpa: 3.6 },
  ],
  advisor_recommendation: { hours: "15", tone: "steady", headline: "", body: "" },
  strengths_radar: [],
  high_roi_courses: [
    { code: "CS3301", name: "الذكاء الاصطناعي", credits: 3, max_point_contribution: 12, projected_delta: 0.06, label: "أعلى أثر على معدلك" },
  ],
  agentic_action: { active: false, intervention_id: "", trigger: "none", severity: "low", headline: "", body: "", scheduled_tasks: [], reasoning: [] },
  gpa_trend_analysis: "معدلك مستقر بين الفصلين مع تحسن في مواد البرمجة.",
};

const STUDY_PACK = {
  title: "مقدمة في الشبكات العصبية",
  summary: ["الشبكة العصبية تتكون من طبقات من العصبونات.", "دالة التنشيط تضيف اللاخطية."],
  key_terms: [
    { term: "Neuron", definition: "وحدة حسابية تجمع المدخلات الموزونة وتمررها لدالة تنشيط." },
    { term: "Activation function", definition: "دالة تحدد خرج العصبون مثل ReLU." },
    { term: "Backpropagation", definition: "خوارزمية لحساب المشتقات وتحديث الأوزان." },
  ],
  quiz: [
    { question: "ما وظيفة دالة التنشيط؟", options: ["إضافة اللاخطية", "تخزين البيانات", "قراءة الملف", "لا شيء"], answer_index: 0, explanation: "تضيف اللاخطية للشبكة." },
  ],
};

const CHAT_REPLY = "موعد اختبارك القادم في مادة الذكاء الاصطناعي يوم الأحد. بالتوفيق!";

// Questions with a canned sourced answer: [match, reply, actions].
const STUDY_REG = "لائحة الدراسة والاختبارات للمرحلة الجامعية (القواعد التنفيذية لجامعة أم القرى)";
const SOURCED_REPLIES = [
  [
    "الحرمان",
    "يُحرم الطالب إذا زاد غيابه بدون عذر عن 15% من المحاضرات.\n📄 المرجع: المادة (14) — لائحة الدراسة والاختبارات",
    [{ tool: "search_regulations", args: { query: "الحرمان" }, result: { success: true, found: true, results: [
      { document: STUDY_REG, article: "المادة 14", heading: "الفصل الخامس: الإجراءات الأكاديمية — المادة 14", issued: "الإصدار الأول — 1444هـ", source_url: "https://uqu.edu.sa/dadregis/151795",
        text: "يلتزم الطالب بحضور الوحدة الدراسية – حضورياً أو افتراضياً – ويحرم من دخول الاختبار النهائي إذا زادت نسبة غيابه بدون عذر عن (15%)." },
    ] } }],
  ],
  [
    "النهائية",
    "الاختبارات النهائية للفصل الأول من 27 ديسمبر 2026 إلى 7 يناير 2027.",
    [{ tool: "get_calendar_info", args: { query_type: "search", query: "الاختبارات النهائية" }, result: { success: true, message: "", data: [
      { title: "الاختبارات النهائية", date: "27 Dec 2026 - 07 Jan 2027", hijri: "18/07 - 29/07/1448", type: "exam" },
    ], source: { document: "التقويم الأكاديمي لجامعة أم القرى 1448هـ", url: "https://uqu.edu.sa/App/AcademicCalendar" } } }],
  ],
];

// An answer that also changes the app: the agent sets the student's target GPA.
SOURCED_REPLIES.push(["هدفي", "تم. جعلت معدلك المستهدف 3.90.", [], [{ type: "UPDATE_TARGET_GPA", payload: { target: 3.9 } }]]);

// Work one can watch: three tools at the pace of the real agent, and a page to go to.
SOURCED_REPLIES.push([
  "كم باقي لي غياب",
  "باقي لك **غيابين** في شبكات الحاسب، و4 في قواعد البيانات. الحد 15% من محاضرات المادة بدون عذر.\n\nلو غبت اليوم سجّلها، وأحسبها لك على طول.",
  [
    { tool: "get_day_schedule", args: { day: "today" }, result: { success: true, lectures: [] } },
    { tool: "get_attendance_status", args: { course: "شبكات الحاسب" }, result: { success: true, courses: [] } },
    { tool: "search_regulations", args: { query: "الغياب" }, result: { success: true, found: false, results: [] } },
  ],
  [{ type: "NAVIGATE", payload: { path: "/attendance" } }],
  Number(process.env.MOCK_PACE ?? 600),
]);

// What the agent did, proposed or read, in the server's own result shapes: the
// chat shows each as a card (src/lib/result-cards.ts).
const near = { total_lectures: 28, excused: 0, unexcused: 3, max_unexcused: 4, max_total: 7, remaining_unexcused: 1, level: "warning", level_ar: "" };
const absent = { id: "abs-mock", date: "2026-10-13", excused: false };
SOURCED_REPLIES.push([
  "سجّل غيابي",
  "سجّلته.",
  [{ tool: "record_absence", args: { course: "قواعد البيانات" }, result: { success: true, recorded: { course: "قواعد البيانات", code: "CS3302", ...absent }, status: { code: "CS3302", name: "قواعد البيانات", ...near }, attendance: { courses: { CS3302: { entries: [absent], totalOverride: null } }, lastUpdated: "2026-10-13T08:00:00.000Z" } } }],
]);
SOURCED_REPLIES.push([
  "عندي ميد",
  "سجّلته، وبالتوفيق.",
  [{ tool: "add_upcoming_exam", args: { subject: "قواعد البيانات" }, result: { success: true, id: "exam-mock", message: "", warning: "تنبيه: في نفس اليوم اختبار الذكاء الاصطناعي أيضاً.",
    exam: { id: "exam-mock", subject: "قواعد البيانات", course_code: "CS3302", date: "2027-05-19", time: "10:00", duration_minutes: 120, location: "B-204", exam_type: "midterm", notes: "", done: false } } }],
]);
SOURCED_REPLIES.push([
  "سوّ لي خطة",
  "جهّزت لك أسبوع على وقت فراغك. إذا عجبك اعتمده.",
  [{ tool: "create_study_plan", args: {}, result: { success: true, proposed: true, sessions: 3, replaces: 0, message: "", plan: { overview: "", dailySummary: [], tasks: [
    ["قواعد البيانات", "CS3302", "الأحد", "17:00", "high", "اختبارها بعد 4 أيام."], ["الذكاء الاصطناعي", "CS3301", "الثلاثاء", "18:00", "medium", ""], ["قواعد البيانات", "CS3302", "الأربعاء", "17:30", "high", "اختبارها بعد 4 أيام."],
  ].map(([courseName, courseCode, suggestedDay, suggestedTime, priority, reason]) => ({ title: `مراجعة ${courseName}`, courseCode, courseName, durationMinutes: 60, suggestedDay, suggestedTime, priority, reason })) } } }],
]);
// The first tool fails, the second works: slow enough to see which.
SOURCED_REPLIES.push([
  "وش محاضراتي بكرة",
  "عندك محاضرتين، وأولها الثمان.",
  [
    { tool: "get_calendar_info", args: { query: "بكرة" }, result: { success: false, message: "" } },
    { tool: "get_day_schedule", args: { day: "tomorrow" }, result: { success: true, date: "2026-10-14", weekday: "الأربعاء", holiday: null, weekend: false, lectures: [
      { course: "الذكاء الاصطناعي", code: "CS3301", start: "08:00", end: "09:40", type: "نظري", location: "12 / 13", room: "13", prayer_during: [] },
      { course: "قواعد البيانات", code: "CS3302", start: "11:00", end: "12:40", type: "نظري", location: "B / B-204", room: "B-204", prayer_during: ["الظهر 12:05"] },
    ] } },
  ],
  [],
  Number(process.env.MOCK_PACE ?? 250) * 4,
]);

const ADMIN_OVERVIEW = {
  users: { total: 128, new_7d: 9, new_30d: 31 },
  usage: { active_today: 17, active_7d: 54, requests_today: 96 },
  devices: 23,
  feedback: {
    days: 30, total: 40, up: 34, down: 6, satisfaction: 85,
    by_tool: { search_regulations: { up: 12, down: 4 }, get_upcoming_exams: { up: 9, down: 1 }, "(بدون أداة)": { up: 13, down: 1 } },
    recent_down: [{ createdAt: "2026-10-12T09:30:00+00:00", question: "كم مرة اقدر اأجل؟", answer: "تقدر تأجل فصلين متتاليين…", comment: "الجواب ناقص", tools: ["search_regulations"] }],
  },
  reported_reviews: [{ code: "CS1101", course: "مقدمة في البرمجة", id: "a".repeat(20), tip: "الدكتور ما يشرح", reports: 3, hidden: true, updatedAt: "2026-10-01" }],
};

function chatReply(body) {
  const msgs = Array.isArray(body?.messages) ? body.messages : [];
  const q = String(body?.message ?? msgs.filter((m) => m?.role === "user").at(-1)?.content ?? "");
  const hit = SOURCED_REPLIES.find(([m]) => q.includes(m));
  return hit ? { message: hit[1], actions: hit[2], client_actions: hit[3] ?? [], pace: hit[4] } : { message: CHAT_REPLY, actions: [], client_actions: [] };
}

// ── Course reviews (in memory; /__reset clears them) ──
const AVG = { difficulty: 3, workload: 4, usefulness: 5 };
const communityCourses = () => [
  { code: "CS1101", name: "مقدمة في البرمجة", count: 2 + (myReview ? 1 : 0), averages: AVG, recommend_pct: 100 },
  { code: "MATH1101", name: "تفاضل وتكامل", count: 1, averages: { difficulty: 5, workload: 4, usefulness: 3 }, recommend_pct: 0 },
];
let myReview = null;
function courseDetail(code) {
  const base = communityCourses().find((c) => c.code === code) ?? { code, name: null, count: 0, averages: { difficulty: null, workload: null, usefulness: null }, recommend_pct: null };
  const others = code === "CS1101"
    ? [{ id: "r1", ratings: AVG, recommend: true, tip: "ركّز على حل التمارين كل أسبوع.", semester: "الأول 1447", status: "completed", updatedAt: "2026-10-01", mine: false }]
    : [];
  const mine = code === "CS1101" && myReview ? [myReview] : [];
  return { ...base, reviews: [...mine, ...others], my_review: mine[0] ?? null, can_review: code === "CS1101", my_course_name: code === "CS1101" ? "مقدمة في البرمجة" : null, record_verified: true };
}
function handleCommunity(req, res, p, body) {
  if (p === "/api/community/courses") return send(res, 200, { courses: communityCourses() });
  const m = p.match(/^\/api\/community\/courses\/([^/]+)(\/review|\/reviews\/[^/]+\/report)?$/);
  if (!m) return send(res, 404, { detail: "غير موجود في الخادم الوهمي." });
  const code = decodeURIComponent(m[1]);
  if (m[2] === "/review" && req.method === "PUT") {
    myReview = { id: "mine", ratings: { difficulty: body.difficulty, workload: body.workload, usefulness: body.usefulness }, recommend: body.recommend, tip: body.tip ?? "", semester: body.semester ?? "", status: "completed", updatedAt: "2026-11-15", mine: true };
    return send(res, 200, courseDetail(code));
  }
  if (m[2] === "/review" && req.method === "DELETE") {
    myReview = null;
    return send(res, 200, courseDetail(code));
  }
  if (m[2]) return send(res, 200, { success: true });
  return send(res, 200, courseDetail(code));
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...headers });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

const server = http.createServer(async (req, res) => {
  const cors = {
    "Access-Control-Allow-Origin": req.headers.origin || "*",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
  };
  for (const [k, v] of Object.entries(cors)) res.setHeader(k, v);
  if (req.method === "OPTIONS") return res.writeHead(204).end();

  const url = new URL(req.url, `http://localhost:${PORT}`);
  const raw = await readBody(req);
  const isJson = (req.headers["content-type"] || "").includes("application/json");
  let body = null;
  if (isJson && raw.length) {
    try {
      body = JSON.parse(raw.toString("utf8"));
    } catch {
      body = null;
    }
  }
  if (url.pathname !== "/__requests") {
    requests.push({ method: req.method, path: url.pathname, auth: req.headers.authorization || null, body });
  }

  const p = url.pathname;
  if (p === "/__requests") return send(res, 200, requests);
  if (p === "/__reset") {
    requests.length = 0;
    myReview = null;
    return send(res, 200, { ok: true });
  }
  if (p === "/health") return send(res, 200, { status: "ok" });
  if (!req.headers.authorization && p.startsWith("/api/")) {
    return send(res, 401, { detail: "سجّل دخولك أولاً." });
  }
  if (p === "/api/workspace" && req.method === "GET") return send(res, 200, WORKSPACE);
  if (p.startsWith("/api/workspace/")) return send(res, 200, { success: true });
  if (p === "/api/analytics/dashboard") return send(res, 200, ANALYTICS);
  if (p === "/api/news") return send(res, 200, { items: [{ title: "بدء التسجيل في المقررات الصيفية", url: "https://uqu.edu.sa/", date: "2026-10-10" }] });
  if (p === "/api/plan/generate-ai" && req.method === "POST") {
    // Two sessions per course on fixed days, so the plan page has a predictable week.
    const slots = [["الأحد", "16:00"], ["الأربعاء", "18:00"], ["الإثنين", "17:00"], ["الخميس", "19:00"], ["الثلاثاء", "20:00"], ["السبت", "11:00"]];
    const tasks = (body?.courses ?? []).slice(0, 3).flatMap((c, i) =>
      [0, 1].map((j) => ({
        title: j === 0 ? `مراجعة ${c.name}` : `حل تمارين ${c.name}`,
        courseCode: c.code,
        courseName: c.name,
        durationMinutes: j === 0 ? 50 : 45,
        suggestedDay: slots[(i * 2 + j) % slots.length][0],
        suggestedTime: slots[(i * 2 + j) % slots.length][1],
        priority: i === 0 ? "high" : "medium",
        reason: `بعد محاضرة ${c.name} بيوم، والمادة بثلاث ساعات.`,
      })),
    );
    return send(res, 200, {
      plan: { overview: "وزّعت جلستين لكل مادة بعيداً عن محاضراتك، والأثقل في وقت نشاطك.", tasks, dailySummary: [{ day: "الأحد", summary: "بداية الأسبوع: مراجعة خفيفة بعد المحاضرة.", totalMinutes: 50 }] },
      model: "mock",
      generatedAt: new Date().toISOString(),
    });
  }
  if (p === "/api/pomodoro/stats") return send(res, 200, { todaySessions: 2, totalSessions: 40, totalFocusMinutes: 1000, currentStreak: 4, longestStreak: 9 });
  if (p === "/api/pomodoro/log") return send(res, 200, { success: true });
  if (p === "/api/memory") return send(res, 200, { items: [] });
  if (p === "/api/feedback") return send(res, 200, { success: true });
  if (p === "/api/study/pdf") return send(res, 200, STUDY_PACK);
  if (handleTutor(req, p, body, send, res, raw)) return;
  if (p === "/api/advisor/catalog") return send(res, 200, ADVISOR.catalog);
  if (p === "/api/advisor/settings") return send(res, 200, req.method === "PUT" ? { ...ADVISOR.settings, ...body } : ADVISOR.settings);
  if (p === "/api/advisor/latest") return send(res, 200, { run: null });
  if (p === "/api/advisor/analyze") return send(res, 200, ADVISOR.run);
  if (p === "/api/advisor/validate-schedule") return send(res, 200, ADVISOR.validate);
  if (p === "/api/advisor/compare-majors") return send(res, 200, ADVISOR.compare);
  if (p.startsWith("/api/advisor/instructors/")) return send(res, 200, ADVISOR.instructors);
  if (p === "/api/advisor/instructor-map") return send(res, 200, ADVISOR.instructor_map);
  if (p === "/api/advisor/ask") return send(res, 200, ADVISOR.ask);
  if (p === "/api/notifications/prefs") {
    // Echo the saved prefs without keeping them, so parallel tests stay independent.
    return send(res, 200, { success: true, prefs: req.method === "PUT" && body ? { ...prefs, ...body } : prefs });
  }
  if (p.startsWith("/api/notifications/")) return send(res, 200, { success: true, id: "device1", sent: 1 });
  if (p.startsWith("/api/admin/")) {
    // Only the e2e admin account (uid e2e-admin) passes, like ADMIN_EMAILS on the server.
    if (!String(req.headers.authorization).endsWith("e2e-admin")) return send(res, 403, { detail: "هذي الصفحة لمشرف فطن فقط." });
    if (p === "/api/admin/me") return send(res, 200, { admin: true });
    if (p === "/api/admin/overview") return send(res, 200, ADMIN_OVERVIEW);
    return send(res, 200, { success: true });
  }
  if (p.startsWith("/api/community/")) return handleCommunity(req, res, p, body);
  if (p === "/api/chat/stream") {
    res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" });
    const reply = chatReply(body);
    const steps = reply.actions.length ? reply.actions.map((a) => ({ tool: a.tool, about: a.args?.query ?? a.args?.course, ok: a.result?.success !== false })) : [{ tool: "get_upcoming_exams", ok: true }];
    for (const { ok, ...s } of steps) {
      res.write(`data: ${JSON.stringify({ type: "status", ...s })}\n\n`);
      if (reply.pace) await new Promise((r) => setTimeout(r, reply.pace));
      res.write(`data: ${JSON.stringify({ type: "step", tool: s.tool, ok })}\n\n`);
    }
    for (const word of reply.message.split(" ")) {
      res.write(`data: ${JSON.stringify({ type: "token", text: word + " " })}\n\n`);
      if (reply.pace) await new Promise((r) => setTimeout(r, reply.pace / 15));
    }
    res.write(`data: ${JSON.stringify({ type: "done", response: { success: true, message: reply.message, conversationId: "conv-e2e", actions: reply.actions, client_actions: reply.client_actions } })}\n\n`);
    return res.end();
  }
  if (p === "/api/chat") return send(res, 200, { success: true, ...chatReply(body), conversationId: "conv-e2e" });
  return send(res, 404, { detail: "غير موجود في الخادم الوهمي." });
});

server.listen(PORT, () => console.log(`[mock-server] listening on http://localhost:${PORT}`));
