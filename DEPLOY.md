# نشر فطن مجانًا

| الجزء | المكان | التكلفة |
|---|---|---|
| الواجهة (Next.js كموقع ثابت) | Firebase Hosting — `https://fatenai.web.app` | مجاني (خطة Spark) |
| الخادم (FastAPI) | Render — خطة Free | مجاني، بدون بطاقة |
| قاعدة البيانات وتسجيل الدخول | Firebase (نفس المشروع) | مجاني |
| الذكاء الاصطناعي | Gemini | مجاني ضمن حدود يومية |
| الإشعارات اليومية 8 صباحًا | GitHub Actions | مجاني |

> **حدود الخطة المجانية:** خادم Render ينام بعد 15 دقيقة بدون استخدام، وأول طلب بعدها يتأخر حوالي دقيقة.
> عند زيادة المستخدمين انقل الخادم إلى Google Cloud Run (منطقة الدمام `me-central2`) بدون تغيير الكود.

---

## 1) ارفع آخر التعديلات إلى GitHub
Render ينشر الخادم مباشرة من المستودع، فلازم تكون التعديلات مرفوعة:
```
git add -A
git commit -m "Prepare free deployment"
git push
```
المستودع باسم Saleh، فلازم تكون عندك صلاحية عليه، أو يربطه هو بحسابه في Render.

## 2) الخادم على Render
1. سجّل في [render.com](https://render.com) بحساب GitHub.
2. **New → Blueprint** واختر المستودع. Render يقرأ `render.yaml` تلقائيًا.
3. سيطلب القيم السرية:
   - `GEMINI_API_KEY`: نفس المفتاح الموجود في `backend/.env`.
   - `FIREBASE_CREDENTIALS_JSON`: افتح `backend/serviceAccountKey.json` والصق **محتواه كاملًا**.
   - `ALLOWED_ORIGINS`: `https://fatenai.web.app,https://fatenai.firebaseapp.com,https://fatan-2648a.web.app`
4. انتظر حتى ينتهي النشر، ثم افتح `https://<اسم-الخدمة>.onrender.com/health`. يجب أن يظهر `"status":"healthy"`.
5. من تبويب **Environment** انسخ قيمة `CRON_SECRET`، فستحتاجها في الخطوة 4.

## 3) الواجهة وقواعد الأمان على Firebase
1. أنشئ الملف `frontend\.env.production.local` وفيه سطر واحد:
   ```
   NEXT_PUBLIC_AGENT_BASE_URL=https://<اسم-الخدمة>.onrender.com
   ```
2. أول مرة فقط، سجّل الدخول لـ Firebase:
   ```
   npx firebase-tools login
   ```
3. شغّل **`DEPLOY_FRONTEND.bat`**. يبني الموقع وينشره، وينشر معه `firestore.rules`.
4. الموقع يعمل على `https://fatenai.web.app`.

لتحديث الموقع لاحقًا شغّل `DEPLOY_FRONTEND.bat` مرة أخرى. والخادم يتحدث تلقائيًا مع كل `git push`.

## 4) الإشعارات اليومية (GitHub Actions)
في المستودع على GitHub: **Settings → Secrets and variables → Actions → New repository secret**
- `BACKEND_URL` = `https://<اسم-الخدمة>.onrender.com`
- `CRON_SECRET` = القيمة التي نسختها من Render

للتجربة: تبويب **Actions → Daily notifications → Run workflow** (واختر `daily-notifications` أو `lecture-reminders`).

نفس الملف يشغّل كل 30 دقيقة (من الأحد إلى الخميس، 7 الصبح إلى 8:30 المساء) تذكير «محاضرة بعد ساعة».

## 5) إشعارات الجوال (Firebase Cloud Messaging)
1. Firebase Console ← ⚙️ **Project settings** ← تبويب **Cloud Messaging**.
2. تأكد أن **Firebase Cloud Messaging API (V1)** مفعّل (إذا مكتوب Disabled اضغط ⋮ ← Manage API in Google Cloud Console ← **Enable**).
3. في نفس الصفحة، تحت **Web configuration ← Web Push certificates** اضغط **Generate key pair**، وانسخ المفتاح (Key pair).
4. أضف سطراً ثانياً في `frontend\.env.production.local`:
   ```
   NEXT_PUBLIC_FIREBASE_VAPID_KEY=<المفتاح اللي نسخته>
   ```
5. شغّل `DEPLOY_FRONTEND.bat`. ما يحتاج تغيير في Render، لأن الخادم يرسل بنفس حساب الخدمة (`FIREBASE_CREDENTIALS_JSON`).
6. للتجربة: الملف الشخصي ← **الإشعارات على الجوال** ← **تفعيل الإشعارات** ← **إرسال إشعار تجريبي**.

> على الآيفون: الإشعارات تشتغل بس بعد **مشاركة ← إضافة إلى الشاشة الرئيسية** وفتح فطن من الأيقونة (iOS 16.4 أو أحدث).

---

## 6) لوحة الإدارة (/admin)
1. Render ← خدمة الخادم ← **Environment** ← أضف متغيراً:
   ```
   ADMIN_EMAILS=إيميلك@example.com
   ```
   (أكثر من مشرف: افصل بفاصلة). الإيميل يكون نفس إيميل الدخول لفطن، ولازم يكون **مُفعّلاً** (رابط التفعيل اللي يوصل بعد التسجيل).
2. احفظ — Render يعيد تشغيل الخادم.
3. ادخل فطن بنفس الإيميل ← الملف الشخصي ← **لوحة الإدارة** (الرابط يظهر للمشرف فقط).

الإيميل في Render وليس في الكود، فما يظهر في المستودع. أي حساب غيره يحصل على «هذي الصفحة لمشرف فطن فقط».

---

## 7) حد الذكاء الاصطناعي المشترك
حد Gemini المجاني للمشروع كله، وليس لكل طالب. لهذا يضع الخادم حداً عاماً لكل طلبات الذكاء الاصطناعي. الطلب الزائد ينتظر في الطابور حتى 20 ثانية، وبعدها يحصل الطالب على رسالة «فطن مزدحم الآن» بدل خطأ من Google.

القيم الافتراضية تشتغل بدون أي إعداد. لتغييرها: Render ← **Environment**:

| المتغير | الافتراضي | معناه |
|---|---|---|
| `AI_MAX_PER_MINUTE` | 30 | أقصى طلبات في الدقيقة. اجعله أقل قليلاً من حد الدقيقة (RPM) لمفتاحك في AI Studio. |
| `AI_MAX_PER_DAY` | 0 (بلا حد) | أقصى طلبات في اليوم. اجعله أقل قليلاً من الحد اليومي (RPD) في AI Studio. |
| `AI_MAX_CONCURRENT` | 12 | أقصى طلبات تجري في نفس اللحظة. |
| `AI_QUEUE_WAIT_SECONDS` | 20 | كم ينتظر الطلب في الطابور قبل رسالة الزحمة. |

لوحة الإدارة تعرض الاستهلاك: طلبات آخر دقيقة، وطلبات اليوم، وعدد الطلبات المرفوضة بسبب الزحمة. العدادات في ذاكرة الخادم، فتبدأ من الصفر بعد كل إعادة تشغيل.

---

## النشر الآلي من GitHub (اختياري)
ملف `.github/workflows/deploy.yml` ينشر الواجهة تلقائياً، فيصير المنشور مطابقاً للمستودع دائماً:

- بعد نجاح الفحوصات على `main` ← ينشر الموقع الحي.
- على كل Pull Request ← ينشر نسخة معاينة مؤقتة (7 أيام) ورابطها في ملخص التشغيل.

ما يشتغل إلا بعد إعداد لمرة واحدة، وقبلها يتخطى نفسه بدون أخطاء:

1. Firebase Console ← ⚙️ **Project settings** ← **Service accounts** ← **Generate new private key**. يفضّل حساب خدمة مستقل بصلاحية **Firebase Hosting Admin** فقط.
2. GitHub ← المستودع ← **Settings** ← **Secrets and variables** ← **Actions**:
   - تبويب **Secrets**: أضف `FIREBASE_SERVICE_ACCOUNT` والصق محتوى ملف JSON كاملاً.
   - تبويب **Variables**: أضف `NEXT_PUBLIC_AGENT_BASE_URL` (رابط الخادم)، واختيارياً `NEXT_PUBLIC_FIREBASE_VAPID_KEY`.

قواعد Firestore وفهارسه ما تُنشر من هنا. تبقى مع `DEPLOY_FRONTEND.bat` عمداً، حتى يكون تغيير القواعد قراراً مقصوداً.

---

## الرجوع للنسخة السابقة

إذا نزلت نسخة فيها مشكلة:

1. **الموقع:** Firebase Console ← Hosting ← سجل الإصدارات ← النسخة اللي قبلها ← Rollback. يرجع خلال دقيقة.
2. **الخادم:** Render ← الخدمة ← Deploys ← آخر نسخة سليمة ← Rollback.
3. بعدها ارجع عن التعديل نفسه في GitHub (Revert)، وإلا ينزل مرة ثانية مع أول نشر.

الموقع والخادم ينزلون كل واحد لحاله، فلدقايق ممكن موقع جديد يكلم خادم قديم: خل تغييرات الخادم تشتغل مع النسخة اللي قبلها.

## مشاكل شائعة
| المشكلة | الحل |
|---|---|
| `Failed to fetch` في الموقع المنشور | تأكد أن `NEXT_PUBLIC_AGENT_BASE_URL` صحيح، ثم أعد تشغيل `DEPLOY_FRONTEND.bat`. وأول طلب بعد نوم الخادم يأخذ دقيقة. |
| خطأ CORS في المتصفح | تأكد أن `ALLOWED_ORIGINS` على Render فيه رابط الموقع بالضبط، بدون `/` في آخره. |
| تسجيل الدخول بـ Google لا يعمل على نطاق جديد | Firebase Console ← Authentication ← Settings ← Authorized domains، وأضف النطاق. |
| "وصلت للحد اليومي" | الحد `DAILY_AI_CREDITS` (الافتراضي 60). غيّره من Render ← Environment. |
