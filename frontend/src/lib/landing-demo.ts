/**
 * What the landing page's small screens (components/landing/screens.tsx) take
 * from the app. Copied, so that page does not download the whole map and the
 * regulations; __tests__/landing-demo.test.ts checks the copies.
 */

/** Ways from the main entrance, as lib/navEngine.ts finds them on the building's plan. */
export const WAYS = [
  { to: "قاعة 1", room: "Room_1", metres: 48, d: "94.7,50.1 93.1,50.0 93.1,48.9 89.6,42.8 82.0,42.7 78.0,42.7 73.4,42.6 69.9,42.5 66.3,42.5 61.3,42.4 61.5,41.5 61.7,40.7 61.4,40.6" },
  { to: "المكتبة", room: "Room_32", metres: 32, d: "94.7,50.1 93.1,50.0 93.0,52.1 89.3,57.3 81.9,57.1 76.5,57.0 73.7,57.0 73.7,56.4 73.8,55.9 73.7,55.9" },
  { to: "المدرج", room: "Room_57", metres: 17, d: "94.7,50.1 93.1,50.0 93.1,48.9 89.6,42.8 89.6,39.8 88.0,39.8" },
];

/** backend/knowledge/regulations_index.json, study_exams:art14, the executive rule. */
export const ARTICLE =
  "يحرم الطالب من دخول الاختبار النهائي إذا زادت نسبة غيابه بعذر عن (25%)، أو بدون عذر عن (15%) من مجموع الوحدات الدراسية، والدروس العملية، والميدانية، والسريرية، ويُعد الطالب المحروم من دخول الاختبار النهائي راسباً في المقرر، ويرصد له التقدير محروم (ح) أو (DN) في خانة الدرجة في كشف النتيجة.";
