# S9 Chat — mobile plan (Track B: mobile-citizen)

الحالة: **معتمدة من المالك (2026-12-09) بالتوصيات كما هي لـ Q1–Q12 (§10.1). P0–P2 منفّذة ومُلتزَمة (`a63a9ee`)؛ P3–P5 منفّذة على Jest + Prism (غير مُلتزَمة، 2026-12-09). P4-RT منفّذة ومتحقَّق منها على المحاكي مع Laravel وReverb الحقيقيين (2026-12-25، §12)؛ يبقى القبول المشترك على هاتف فعلي (`docs/progress-mobile.md`).**
التاريخ: 2026-12-09. النطاق: `apps/mobile-citizen` فقط (لا محادثة في `mobile-field` بحسب `SLICES.md`).
المتطلب: FR-025 (مع FR-009 لإخفاء الهوية، FR-010 للتتبع، NFR-007، NFR-011، NFR-022).

> اعتماد الخطة لا يعني بدء التنفيذ. كل مرحلة (بدءاً من P0) تبدأ بطلب صريح من المالك في جلسة تنفيذ.

---

## 1. الهدف والنطاق

### 1.1 الهدف

تمكين المواطن من محادثة نصية مع غرفة العمليات حول بلاغ يملكه (FR-025)، مع:

- قراءة سجل المحادثة (الأقدم أولاً) وإرسال رسائل جديدة.
- بقاء المواطن مجهولاً لدى المشغّل في البلاغ المخفي الهوية (H1، FR-009)، وإظهار ذلك للمواطن بشريط تنبيه.
- جعل المحادثة للقراءة فقط عند إغلاق البلاغ (D-18).
- الدخول من شاشة تتبع البلاغ ومن شاشة «تم إرسال SOS».

### 1.2 ضمن النطاق

| المحور | الوصف |
|---|---|
| طبقة API | `listMyReportChatMessages`، `sendMyReportChatMessage` عبر `@istigaba/api-client` و`@istigaba/api-types` فقط |
| طبقة البيانات | TanStack Query: تحميل، دمج بلا تكرار حسب `id`، جلب اللاحق بـ `after_id`، إرسال، معالجة الأخطاء |
| نقاط الدخول | زر «محادثة غرفة العمليات» في التتبع (تصميم 05) وفي «تم إرسال SOS» (تصميم 07) |
| الشاشة | التصميم 12 (`12-chat`) بالعربية والإنجليزية، RTL/LTR، فاتح/داكن |
| التحديث | وفق ما يسمح به العقد والقرارات السابقة فقط (§7 P4 و§10 Q1) |
| الاختبارات | Jest (وحدات، مكوّنات، تكامل، تدفق كامل) + اختبارات Prism اختيارية (`PRISM_URL`) |

### 1.3 خارج النطاق

- WebSocket/Realtime للمحادثة: محجوب على Track A (RT-G1..G5 من S6 + S9-G6). لا يُبنى ولا يُزيَّف.
- مؤشرات القراءة أو التسليم أو «يكتب الآن»: غير موجودة في العقد ولا في التصميم.
- إشعار يفتح المحادثة: `NotificationType` لا يحتوي نوع محادثة (D-22b). لا يُبنى.
- مرفقات في المحادثة: `SendChatMessageRequest` نصي فقط (`additionalProperties: false`).
- محادثة `mobile-field` و`web-ops` (الأخيرة Track A).
- أي تغيير على S6 أو S7 أو S8 أو بنودها المفتوحة.

---

## 2. الوضع الحالي للمستودع ونتيجة فحص CI

### 2.1 Git (2026-12-09)

| البند | النتيجة |
|---|---|
| الفرع | `main` |
| `git status` قبل الجلسة | نظيف |
| آخر commit محلي قبل السحب | `654e01b docs(progress-mobile): record S8 P4 and P5 ...` |
| `origin/main` | `7d73b3b docs(progress): record green CI for the S3 close-out [NFR-021]` |
| الفارق | 0 أمام، 19 خلف |
| السحب | `git pull --rebase origin main`: تقديم سريع (fast-forward) إلى `7d73b3b`، بلا تعارضات، بلا تغييرات محلية |

### 2.2 `/sync-track-a`

- الأساس السابق `6993f90` → `7d73b3b`، 18 commit ضمن المناطق المراقبة (عقد S3: إرسال multipart، تنزيل المرفقات، قواعد الاستعلام؛ `payload_too_large` في `api-client`؛ مفاتيح i18n لـ web-ops؛ قاعدة جديدة في `CLAUDE.md` §8 «لا توقيع AI في commits»).
- لا شيء يمس المحادثة. لا تعديل مطلوب في ملفات Track B: `payload_too_large` مغطى أصلاً في `packages/mobile-auth/src/errors.ts`، وتغيير `pnpm-lock.yaml` يخص `apps/web-ops` فقط (leaflet، lucide-react). لم يُشغَّل `pnpm install` (لا حاجة للتطبيقات المحمولة، وتجنباً لتثبيت حزم).
- الفحوصات بعد السحب: `typecheck` و`test` لـ mobile-citizen (534 ناجح، 43 متخطّى) وmobile-field (245 ناجح، 42 متخطّى)، و`@istigaba/ui` و`@istigaba/mobile-auth` و`@istigaba/api-client` و`@istigaba/i18n`، وESLint وPrettier على مسارات Track B: **كلها خضراء**.
- سُجّل الأساس الجديد `7d73b3b` (`node scripts/track-sync/cli.mjs mark`، ملف محلي داخل `.git/`).

### 2.3 CI (GitHub Actions، `ci.yml`، فرع `main`)

`gh` غير مثبت؛ قُرئت صفحة Actions العامة دون تسجيل دخول (السجلات التفصيلية تتطلب تسجيل الدخول).

| التشغيل | commit | النتيجة |
|---|---|---|
| #71 | `7d73b3b` (HEAD) | **ناجح** (كان قيد التشغيل أول الجلسة؛ أُعيد فحصه في نهايتها) |
| #70 | `5dae1f3` | ناجح |
| #65–#69 | commits S3 من Track A | فاشلة |
| #63، #64 | `docs(progress-mobile)` لـ S8 (`654e01b` وما قبله) | فاشلة |

سبب فشل #64 (من ملخص التشغيل): اختبار `tooling/brand-name.test.mjs` (NFR-022) وجد التهجئة الإنجليزية القديمة لاسم المنتج في `apps/mobile-citizen/design/INDEX.md:23`. أصلحه Track A في `2005b23`، و#70 نجح بعده.
**أثر ذلك على الخطة:** أي نص يُكتب تحت `apps/` أو `packages/` يجب ألا يحتوي التهجئة القديمة (لذلك يُشار إلى ملف التصميم في `INDEX.md` بـ «UI UX design PDF» فقط). `main` أخضر على HEAD (`7d73b3b`).

### 2.4 حالة الشرائح السابقة (بلا تغيير)

- S6: معلّقة عند P3؛ RT-G1..G5 وN-G7 مفتوحة. سياسة التحديث المعتمدة (Q4): **إعادة الجلب عند التركيز والعودة للواجهة، بلا polling مؤقت، وبلا مؤشر اتصال.**
- S7: P5b/P7/P8b مفتوحة؛ فجوات S7 مفتوحة.
- S8: P0–P5 منجزة على Jest + Prism فقط؛ Real API وفحوص المحاكي مفتوحة؛ S8-G1..G9 مفتوحة.
- لم يُفترض اكتمال أي بند لمجرد وروده في `docs/progress-mobile.md`.

### 2.5 بنية التطبيق ذات الصلة (فُحصت فعلياً)

| العنصر | الحالة |
|---|---|
| `src/features/chat/index.ts` | موجود وفارغ (`export {}`) |
| `src/features/my-reports` | يصدّر `useMyReport`، `myReportsKeys`، `StatusBadge`، `shortId`، `useReportDates`، `ReportDetailScreen` |
| `ReportDetailScreen.tsx` | لا زر محادثة حالياً |
| `SosSentScreen.tsx` | تعليق صريح: زر المحادثة مخفي حتى S9 |
| `src/features/notifications/index.ts` | يصدّر `textDirection` (اتجاه النص الحر) |
| `src/lib/foregroundRefetch.ts` | `focusManager` + `AppState` (S6 Q4) |
| `src/lib/api.ts` | عميل `@istigaba/api-client` الوحيد |
| `packages/ui/src/icons.ts` | يحتوي `Send`، `EyeOff`، `ArrowLeft/Right`؛ **لا يحتوي `MessageSquare`** (أيقونة زر المحادثة في 05 و07) |
| i18n | `errors.report_closed` موجود (ar/en)؛ لا مفاتيح `mobile.chat.*` |
| `laravel-echo` / `pusher-js` | غير مثبتين (S6 Q2: موافقة مبدئية، التثبيت مؤجل) |
| Backend | `apps/api/app/Modules/Chat/routes.php` بلا مسارات: **لا backend للمحادثة** |

---

## 3. ملخص عمليات OpenAPI ومخططاتها

المصدر: `docs/api/openapi.yaml` (v1.0)، `REALTIME_EVENTS.md` §1 و§3.8، `STATE_TRANSITIONS.md` §1، `API_DESIGN_DECISIONS.md` (D-18، D-20، D-22b، D-27)، `apps/api/CLAUDE.md` (حدود المعدل).

### 3.1 قائمة الرسائل — `listMyReportChatMessages`

| البند | ما يثبته العقد |
|---|---|
| المسار | `GET /me/reports/{reportId}/chat-messages` |
| الصلاحية | Bearer JWT؛ الدور Citizen؛ `x-required-permissions: []`؛ الملكية: البلاغ للمستدعي، وإلا 404 |
| المعاملات | `reportId` (uuid، path)؛ `after_id` (int64، اختياري: «Return only messages with a greater id (reconnect catch-up)»)؛ `page` (≥1، افتراضي 1)؛ `per_page` (1..100، افتراضي 25، D-27) |
| الاستجابة 200 | `{ data: ChatMessageCitizen[], meta: PageMeta }`، **«Messages, oldest first»** |
| `PageMeta` | `page`، `per_page`، `total` (`unread_count` للإشعارات فقط) |
| الأخطاء | 400، 401، 403، 404، 500 (لا 422 ولا 429 موثقة للقائمة) |
| أمثلة | **لا يوجد أي example** |

`ChatMessageCitizen` (كل الحقول إلزامية):

| الحقل | النوع | ملاحظة |
|---|---|---|
| `id` | integer int64 | معرّف متزايد؛ أساس `after_id` ومنع التكرار |
| `report_id` | uuid | |
| `sender_role` | `citizen` \| `operations_room` | هوية المشغّل الشخصية لا تُعرض (D-20) |
| `is_mine` | boolean | |
| `message` | string | |
| `sent_at` | date-time | |

**الترتيب والتكرار والفقد:** الأقدم أولاً. العقد لا يحدد مفتاح الترتيب (`id` أم `sent_at`) ولا كيف يتفاعل `after_id` مع `page`/`per_page`، ولا معنى `meta.total` مع `after_id`، ولا طريقة مباشرة لجلب «آخر صفحة» أو ما قبل `id` معيّن. `REALTIME_EVENTS.md` §1: التسليم «at-least-once» وإعادة المزامنة عبر REST بـ `after_id`. ⇒ منع التكرار يتم بـ `id` على العميل، والفجوات تُسد بـ `after_id`. الغموض مسجّل في S9-G4.

### 3.2 إرسال رسالة — `sendMyReportChatMessage`

| البند | ما يثبته العقد |
|---|---|
| المسار | `POST /me/reports/{reportId}/chat-messages` |
| الصلاحية | مثل القائمة؛ `x-rate-limited: true` (30/دقيقة لكل مستخدم+بلاغ، `apps/api/CLAUDE.md`) |
| الطلب | `SendChatMessageRequest`: `{ message }`، `minLength: 1`، `maxLength: 4000` («proposal»، D-27)، `additionalProperties: false` |
| النجاح | 201 `ChatMessageCitizen` |
| الأخطاء | 400، 401، 403، 404، **409** (`report_closed`، D-18)، 422 (`validation_failed`)، 429 (`rate_limited` + `Retry-After`)، 500 |
| منع التكرار | **لا `Idempotency-Key`** في العملية (D-10 يذكر SOS والإنشاءات الحرجة فقط) |
| آثار جانبية | يصدر `chat.message.created`؛ لا صف إشعار (D-22b) |

غير محسوم في العقد: هل تُرفض رسالة من مسافات فقط (لا `pattern`)؛ وحدة عدّ الطول (code points أم UTF-16)؛ اسم حقل خطأ 422 (المتوقع `errors.message` بحسب نمط `{field: [messages]}` لكنه غير مثبت بمثال). ⇒ S9-G5. إعادة المحاولة بعد نتيجة غير مؤكدة قد تُنشئ رسالة مكررة ⇒ S9-G7 وQ3.

### 3.3 تحديث المحادثة

| الآلية | ما يدعمه العقد فعلياً |
|---|---|
| WebSocket | نعم تعاقدياً: `chat.message.created` (§3.8) على `private-report-chat.{reportId}` بإسقاط `ChatMessageCitizen` للمبلّغ. لكن §1 يذكر أيضاً `private-user.{userId}` «chat for the reporter» ⇒ أي قناة يشترك بها المواطن؟ (S9-G6). وفوق ذلك RT-G1..G5 (مصادقة القنوات، إعدادات Reverb، صيغة الحدث، الأنواع، انتهاء التوكن) بلا إجابة منذ S6 ⇒ **محجوب**. |
| SSE | غير موجود |
| Polling | **غير موثق**. `after_id` موصوف لـ «reconnect catch-up»؛ و`REALTIME_EVENTS.md` §5 ينص أن التسليم الحي للمحادثة ليس REST. وقرار S6 Q4 يمنع polling المؤقت. |
| جلب الجديد | `after_id` = أكبر `id` معروف |
| حالة القراءة | لا حقل ولا عملية ⇒ لا مؤشرات قراءة/تسليم |

### 3.4 حالة البلاغ

| البند | المصدر |
|---|---|
| الحالات | `ReportStatus`: `received`، `under_review`، `assigned`، `en_route`، `on_site`، `mission_completed`، `closed` |
| تسمح بالإرسال | الست الأولى (لا قيد في العقد غير الإغلاق) |
| تمنع الإرسال | `closed` فقط؛ نهائية (`STATE_TRANSITIONS.md` §1: «closed is terminal… no new chat message», D-18، D-28) |
| القراءة بعد الإغلاق | مسموحة: D-18 «Read-only»؛ القائمة لا تذكر أي قيد للإغلاق |
| مصدر الحقيقة | `getMyReport` (`CitizenReport.status`، `is_anonymous`، `report_type`، `close_reason`، `closed_at`). رسائل المحادثة لا تحمل حالة البلاغ. الإغلاق أثناء فتح الشاشة يُكتشف من 409 `report_closed` عند الإرسال أو من إعادة جلب البلاغ (والحدث `report.status_changed` لاحقاً عند فك حجب Realtime) |
| `mission_completed` | ليست مغلقة؛ الإرسال مسموح حتى يغلق المشغّل |

### 3.5 الأخطاء والصلاحيات

| الحالة | الكود | السلوك المخطط في التطبيق |
|---|---|---|
| غير مصادق | 401 `unauthenticated` | `api-client` يجدد التوكن ويعيد المحاولة؛ عند الفشل خروج الجلسة الحالي |
| دور خاطئ | 403 `forbidden` | رسالة `errors:forbidden` |
| بلاغ غير موجود/ليس للمستدعي | 404 `not_found` | حالة «البلاغ غير موجود» + رجوع (بلا كشف) |
| طلب مشوّه | 400 `malformed_request` | `errors:malformed_request` (لا يحدث من واجهة سليمة) |
| بلاغ مغلق | 409 `report_closed` | تعطيل الكتابة، إبقاء النص في الحقل، إعادة جلب البلاغ، `errors:report_closed` |
| رسالة غير صالحة | 422 `validation_failed` | خطأ تحت الحقل (`errors.message`) إن وُجد، وإلا رسالة عامة |
| تجاوز المعدل | 429 `rate_limited` | تعطيل الإرسال `retryAfterSeconds` ثانية مع رسالة |
| خادم | 500 `internal_error` | رسالة + إعادة محاولة يدوية |
| شبكة | `network_error` (عميل) | نتيجة غير مؤكدة للإرسال ⇒ Q3 |
| غير معروف | `unknown_error` | `errors:unknown_error` |

جميع الأكواد موجودة أصلاً في `API_ERROR_CODES` وفي `packages/i18n` (`errors.*`). لا حاجة لأكواد جديدة.

### 3.6 توافق العقد مع التصميم

| عنصر في التصميم 12 | الحقل في العقد | الحالة |
|---|---|---|
| «غرفة العمليات» | نص ثابت (i18n) | متاح |
| نوع البلاغ («بلاغ نشاط مشبوه») | `CitizenReport.report_type.name` | متاح (صيغة «بلاغ {النوع}» = Q8) |
| `#7D1C2B8E` | مشتق من `id` بـ `shortId` الموجود | متاح |
| شارة الحالة («قيد المراجعة») | `CitizenReport.status` + `StatusBadge` | متاح |
| شريط إخفاء الهوية | `CitizenReport.is_anonymous` | متاح |
| فاصل «اليوم» | مشتق من `sent_at` (`formatDay`) | متاح |
| جهة الفقاعة | `is_mine` (و`sender_role` للتسمية الصوتية) | متاح |
| الوقت 18:07 | `sent_at` (`formatTime`) | متاح |
| حقل «اكتب رسالتك» + زر إرسال | `SendChatMessageRequest.message` | متاح |
| مؤشرات قراءة | — | غير موجود في العقد ولا التصميم: لا يُعرض |
| حالة الإغلاق/الفراغ/التحميل/الخطأ | — | لا صفحة تصميم (no design, needs review) |

حقول متاحة غير مستخدمة في الواجهة: `report_id` (للتحقق فقط من مطابقة المسار)، `sender_role` (للتسمية الصوتية فقط)، `meta.total` (للترقيم).
لا يحتاج التصميم أي حقل غير موجود في العقد.

### 3.7 مصفوفة الوظائف ↔ العقد

| الوظيفة | العملية / المخطط | ما يثبته العقد | الجاهزية التعاقدية | Prism | Real API |
|---|---|---|---|---|---|
| جلب الرسائل | `listMyReportChatMessages` / `ChatMessageCitizen` | Endpoint + ترقيم + `after_id` | متاح | قيم مولّدة من المخطط فقط (§4) | غير موجود (S9-G1) |
| إرسال رسالة | `sendMyReportChatMessage` / `SendChatMessageRequest` | 1..4000، 409/422/429 | متاح | لم يُجرَّب (كتابة) | غير موجود |
| جلب الجديد | `after_id` | للالتقاط بعد إعادة الاتصال | متاح كآلية جلب؛ **غير موثق كـ polling** | يتجاهل `after_id` | غير موجود |
| التحديث اللحظي | `chat.message.created` | حدث WebSocket | محجوب (RT-G1..G5، S9-G6) | لا يمكن | غير موجود |
| حالة القراءة | — | لا شيء | غير متاح | — | — |
| منع الإرسال بعد الإغلاق | `ReportStatus.closed` + 409 `report_closed` | واضح | متاح | لا مثال `closed` ولا `report_closed` (S9-G3، S9-G8) | غير موجود |
| إخفاء الهوية | `CitizenReport.is_anonymous` | واضح | متاح | مثال `anonymous` فقط | S3 منجز للبلاغ نفسه |
| إشعار يفتح المحادثة | — | لا نوع إشعار للمحادثة (D-22b) | غير متاح | — | — |

---

## 4. نتائج فحص Prism (قراءة فقط)

تشغيل مؤقت لـ `pnpm mock:api` (`127.0.0.1:4010`، `--errors`) ثم إيقافه. طلبات GET فقط؛ **لم يُرسل أي POST**.

| الطلب | النتيجة | الملاحظة |
|---|---|---|
| `GET /me/reports/{id}/chat-messages` | 200 | لا أمثلة ⇒ قيم مولّدة: `id = -9007199254740991`، `report_id` ≠ معرف المسار، `message: "string"`، `meta.page = 0`، `per_page = 0`، و`unread_count` حاضر |
| نفسه مع `after_id=5&page=1&per_page=50` | 200 | الاستجابة نفسها: Prism يتجاهل `after_id` |
| بلا `Authorization` | 401 `unauthenticated` | مطابق للعقد |
| `Prefer: code=404` / `403` / `400` | 404 `not_found` / 403 `forbidden` / 400 `malformed_request` | مطابقة؛ رسالة 400 عامة («Request body is not valid JSON.») حتى لأخطاء الاستعلام |
| `per_page=101`، `after_id=abc`، `reportId` غير uuid | 400 `malformed_request` | تحقق Prism من المعاملات |
| `GET /me/reports/{id}` | 200 مثال `anonymous` (`status: received`، `is_anonymous: true`) | لا مثال `closed` ولا غير مجهول ولا SOS |

**لم يُتحقق منه وسببه:**

- `sendMyReportChatMessage` (201، 409 `report_closed`، 422، 429): عملية كتابة؛ ممنوعة في هذه الجلسة. تُختبر في P0/P1 بعد الموافقة (Prism لا يحفظ بيانات، لكن القرار للمالك). مثال 409 الوحيد في `Conflict` هو `invalid_state_transition`، فـ Prism **لن يعيد** `report_closed` (S9-G3).
- منطق الدمج و`after_id`: Prism ثابت ولا يحاكي التسلسل؛ يُختبر في Jest بتركيبات مطابقة للعقد.
- **نجاح Prism لا يثبت عمل Backend:** لا مسارات للمحادثة في Laravel.

---

## 5. جرد التصاميم وحالة تصديرها

المصدر: «UI UX design PDF» لدى المالك (32 صفحة: العربية 1–16، الإنجليزية 17–32)، عُرضت الصفحات بـ Windows PDF renderer بدقة 1x (488 × 1055).

| الاستخدام | صفحة PDF (ar / en) | ملف المستودع | الحالة |
|---|---|---|---|
| شاشة المحادثة | 15 / 31 | `12-chat.ar.png` / `12-chat.en.png` | **صُدّرت في هذه الجلسة** (488 × 1055)، وأُضيف الصف 12 في `INDEX.md` |
| تتبع البلاغ (زر المحادثة) | **12 / 28** | `05-report-tracking.ar.png` (384 × 732) / `.en.png` (362 × 728) | موجودة؛ تحتوي زر المحادثة؛ دقة أقل (لقطات بإطار) لكنها مقروءة وكاملة |
| تأكيد SOS (زر المحادثة) | **5 / 21** | `07-sos-sent.ar.png` / `.en.png` (488 × 1055) | موجودة ومطابقة بصرياً للتصيير الجديد |

**تصحيح ترقيم:** التكليف ذكر 5/21 للتتبع و12/28 لـ SOS؛ الفحص الفعلي يُظهر العكس (5/21 = «تم إرسال SOS»، 12/28 = «تتبع البلاغ»). اعتمدت الخطة المحتوى الفعلي (Q11).

نمط التسمية المعتمد: `<NN>-<slug>.<ar|en>.png`؛ الرقم التالي كان 12 ⇒ `12-chat`.

**مقارنة العربية والإنجليزية (التصميم 12):**

- العربية RTL: سهم الرجوع والعنوان يميناً، شارة الحالة يساراً؛ فقاعات غرفة العمليات (بطاقة بحد) على **اليمين** (بداية السطر)، فقاعات المواطن (داكنة) على **اليسار**؛ زر الإرسال يسار الحقل؛ الوقت في الزاوية السفلية لجهة النهاية.
- الإنجليزية LTR: انعكاس كامل (غرفة العمليات يساراً، المواطن يميناً، زر الإرسال يميناً).
- نص الشريط: «هويتك مخفية في هذا البلاغ. تظهر لغرفة العمليات كـ «مبلّغ مجهول».» / «Your identity is hidden on this report. The operations room sees you as "Anonymous Reporter".» — والاسم يطابق `display_name` لدى المشغّل (`ChatMessageOperations`).
- المعرف `#7D1C2B8E` يبقى LTR معزولاً في السياق العربي (كما في S7 P8a).
- الإنجليزية تلتف لسطرين في الترويسة («Suspicious activity report · #7D1C2B8E»): يجب أن يلتف النص ولا يُقص.

**P0:** لا تصدير إضافي مطلوب. إعادة تصدير `05-report-tracking` بدقة 1x من 12/28 اختيارية وتستبدل ملفات موجودة ⇒ Q9.

---

## 6. جدول المراحل

| المرحلة | الهدف | يعتمد على | قابل للتنفيذ محلياً الآن | محجوب على Track A |
|---|---|---|---|---|
| P0 | الأساس: تصاميم، API module، أنواع، أخطاء، مخطط Zod، تركيبات، أيقونة، مفاتيح i18n، اختبار Prism | الموافقة | نعم | لا |
| P1 | طبقة البيانات: قائمة، ترقيم، دمج، إرسال، أخطاء | P0 | نعم (Jest + Prism) | التحقق الحي (S9-G1) |
| P2 | نقاط الدخول من التتبع وSOS + المسار + حماية المعرف | P1 (الحد الأدنى: المسار) | نعم | لا |
| P3 | واجهة المحادثة وفق التصميم 12 | P1، P2 | نعم | لا |
| P4 | التحديث والاعتمادية واختبارات التكامل | P3، Q1 | نعم (بدون مؤقت إلا بموافقة Q1) | Realtime (P4-RT) |
| P5 | جاهزية التدفق الكامل وتسليم Real API | P4 | نعم (Jest + Prism) | Real API |

P5 مستقلة عن P4 لأن قائمة تحقق Real API وتسخير التدفق الكامل ومراجعة المحاكي ar/en فاتح/داكن عمل مستقل بمعايير قبول خاصة (كما في S8)، وليست مرحلة شكلية.

**P4-RT (ليست جزءاً من إنجاز S9 المحلي):** الاشتراك في قناة المحادثة واستقبال `chat.message.created`. تبدأ فقط بعد RT-G1..G5 وS9-G6 وبعد S6 P4 (عميل Realtime المشترك في `packages/mobile-auth`، S6 Q6) وتثبيت الحزم (S6 Q2).

---

## 7. تفاصيل المراحل

### P0 — Foundation, Contracts & Design

**الهدف:** كل ما تحتاجه المراحل اللاحقة دون أي شاشة.

**الملفات المتوقعة:**

- `apps/mobile-citizen/design/12-chat.{ar,en}.png`، `design/INDEX.md` (**أُنجز في جلسة التخطيط**).
- `src/features/chat/api/chat.api.ts`: `chatApi.list(reportId, query)`، `chatApi.send(reportId, body)` عبر `api.request` المكتوب بأنواع `operations['listMyReportChatMessages']` و`['sendMyReportChatMessage']`.
- `src/features/chat/types.ts` (أو داخل `chat.api.ts`): `ChatMessage = Schema<'ChatMessageCitizen'>`، `SendChatMessageBody = Schema<'SendChatMessageRequest'>`، `ChatPage`.
- `src/features/chat/schemas/message.schema.ts`: Zod — نص بعد القص غير فارغ، الحد الأقصى 4000 (وحدة العدّ حسب S9-G5/Q5).
- `src/features/chat/errors.ts`: `toChatSendError(error)` ⇒ `{ kind: 'closed' | 'rate_limited' | 'validation' | 'not_found' | 'forbidden' | 'uncertain' | 'final', key, retryAfterSeconds?, fieldError? }` باستخدام `isApiErrorCode` و`toApiError` (نمط `sos/errors.ts`).
- `src/features/chat/index.ts`: السطح العام.
- `packages/ui/src/icons.ts`: إضافة `MessageSquare` (Track B، بلا تبعية جديدة: من `lucide-react-native` المثبت).
- `packages/i18n/src/locales/{ar,en}.ts`: مفاتيح جديدة فقط تحت `mobile.chat.*` (العنوان، `typeReport`، الشريط، اليوم/أمس، الحقل، زر الإرسال وتسمياته، حالات الفراغ/التحميل/الخطأ/الإغلاق، زر الدخول، تسميات الوصول `fromOperations`/`fromYou`، العداد، «رسائل جديدة»).
- `test/fixtures.tsx` أو `test/chat-fixtures.ts`: رسائل مطابقة للعقد (الدوران، `id` متزايد، أيام مختلفة).
- `test/chat.prism.test.ts` (اختياري بـ `PRISM_URL`).

**المهام:**

1. توثيق العمليات (هذا الملف §3).
2. API module + أنواع + أخطاء + مخطط.
3. تركيبات Jest تمثل: محادثة فارغة، محادثة بالدورين، صفحة ثانية، `after_id` يعيد رسالة مكررة، رسالة 4000 حرف، رسالة عربية/إنجليزية مختلطة.
4. استراتيجية Prism: GET للقائمة (200، 401، 403، 404، 400) وPOST للإرسال (201 و422 و429 و409 العام) **في مرحلة التنفيذ بعد الموافقة**؛ أي تحقق من القيم (مثل `report_id`) يُعطَّل على Prism لأن القيم مولّدة.
5. تسجيل الاعتماديات على Track A (§8).

**معايير القبول:**

- `chatApi` لا يستخدم إلا `@istigaba/api-client`؛ الأنواع من `@istigaba/api-types` فقط؛ لا `fetch` ولا Axios مباشر.
- `toChatSendError` يغطي كل حالة في §3.5 ويعيد `errors:unknown_error` للكود غير المعروف.
- المخطط يرفض الفارغ والمسافات فقط وما فوق الحد، ويقبل 1 و4000.
- `MessageSquare` مُصدّرة من `@istigaba/ui`.
- لا مفتاح i18n موجود عُدّل أو أُعيد ترتيبه.

**الاختبارات:** `test/chat-api.test.ts` (المسارات، الطرق، الجسم `{message}` فقط، تمرير `after_id`/`page`/`per_page`)، `test/chat-errors.test.ts`، `test/chat-schema.test.ts`، `test/chat-i18n.test.ts` (تطابق مفاتيح ar/en)، `test/chat.prism.test.ts`. أسماء الاختبارات تحمل `FR-025` (و`NFR-011` للـ429، `NFR-022` للـ i18n).

**الاعتماديات:** لا شيء محجوب. S9-G5 يؤثر فقط على وحدة عدّ الطول (قرار مؤقت Q5).

**DoD:** الاختبارات خضراء؛ `typecheck` وESLint وPrettier لـ mobile-citizen وpackages/ui وi18n؛ لا ملف Track A معدّل؛ `docs/progress-mobile.md` محدّث.

---

### P1 — API & Conversation Data Layer

**الهدف:** hooks تعرض محادثة مرتبة بلا تكرار، وإرسالاً بمعالجة أخطاء صريحة.

**الملفات المتوقعة:**

- `src/features/chat/hooks/chatKeys.ts`: `chatKeys.thread(reportId)`.
- `src/features/chat/hooks/useChatMessages.ts`
- `src/features/chat/hooks/useSendChatMessage.ts`
- `src/features/chat/hooks/useChatReport.ts`: غلاف لـ `useMyReport` (من `my-reports/index.ts`) يعيد `canSend = status !== 'closed'`.
- `src/features/chat/thread.ts`: دوال نقية `mergeMessages(existing, incoming)` (اتحاد حسب `id`، ترتيب تصاعدي حسب `id`)، `maxId(messages)`، `lastPageFor(total, perPage)`.

**المهام:**

1. **التحميل الأول** (مقترح، يُثبَّت بعد S9-G4): طلب `page=1&per_page=100`؛ إن كان `meta.total ≤ 100` فهذه كل المحادثة؛ وإلا طلب الصفحة الأخيرة `ceil(total/100)` لعرض الأحدث، وتحميل الصفحات الأقدم عند التمرير للأعلى (`useInfiniteQuery` بترقيم عكسي).
2. **جلب الجديد:** `after_id = maxId` ثم دمج؛ تكرار الطلب حتى تعيد صفحة أقل من `per_page` (إن كان `after_id` يُرقَّم — S9-G4).
3. **الإرسال:** `useMutation` بلا إعادة تلقائية (`retry: 0`)؛ عند 201 دمج الرسالة المعادة في الكاش؛ ثم التقاط `after_id` لجلب ما قد يكون وصل من غرفة العمليات.
4. **409 `report_closed`:** إبطال `myReportsKeys.detail(reportId)`؛ `canSend` يصبح false بعد إعادة الجلب؛ النص يبقى في الحقل.
5. **429:** حالة `cooldownUntil` محلية (state في المكوّن، ليست بيانات خادم) من `retryAfterSeconds`.
6. **عدم تطابق `report_id`:** تجاهل أي رسالة `report_id` فيها ≠ المسار (دفاعي؛ معطّل في اختبارات Prism).
7. **الخصوصية:** لا `console.log` لنص الرسائل؛ البيانات في كاش TanStack بالذاكرة فقط؛ لا AsyncStorage ولا Zustand لبيانات المحادثة.

**معايير القبول:**

- رسالة تصل مرتين (من الإرسال ثم من `after_id`) تظهر مرة واحدة.
- الترتيب دائماً تصاعدي حسب `id` مهما كان ترتيب الوصول.
- محادثة فارغة ⇒ `data = []` دون خطأ.
- 404 على القائمة أو البلاغ ⇒ حالة «غير موجود» (لا إعادة محاولة تلقائية).
- لا تُعاد أي عملية POST تلقائياً.

**الاختبارات:** `test/chat-thread.test.ts` (دمج، ترتيب، تكرار، `lastPageFor`)، `test/chat-data.test.tsx` (hooks مع `api` مُحاكى: تحميل، صفحات، `after_id`، إرسال 201/409/422/429/500/شبكة، عدم إعادة POST)، وامتداد `test/chat.prism.test.ts`.

**الاعتماديات:** S9-G4 (دلالة الترقيم مع «الأقدم أولاً» و`after_id`)؛ حتى الإجابة تُطبَّق الاستراتيجية أعلاه وتُوسم «Proposed».

**DoD:** كما في P0 + كل الحالات أعلاه مغطاة باختبارات `FR-025`.

---

### P2 — Conversation Entry Points

**الهدف:** فتح المحادثة من التتبع ومن تأكيد SOS بمعرّف بلاغ صالح.

**الملفات المتوقعة:**

- `app/chat/[reportId].tsx` (مسار رفيع يعرض `ChatScreen`؛ Q2).
- `src/features/my-reports/screens/ReportDetailScreen.tsx`: زر أسفل الشاشة «محادثة غرفة العمليات» (تصميم 05) عند تحميل البلاغ؛ يظهر أيضاً للبلاغ المغلق (قراءة فقط، Q7).
- `src/features/sos/screens/SosSentScreen.tsx`: زر أساسي «محادثة غرفة العمليات» فوق «تتبع حالة البلاغ» (تصميم 07)، وتحديث التعليق «chat button (S9)».
- `src/features/chat/index.ts`: تصدير `ChatScreen` و`chatHref(reportId)`.
- `test/chat-entry.test.tsx`.

**المهام:**

1. `router.push({ pathname: '/chat/[reportId]', params: { reportId } })` من الشاشتين.
2. في `ChatScreen`: التحقق من `reportId` (موجود + صيغة UUID)؛ وإلا حالة «لا يمكن فتح المحادثة» + رجوع، **بلا أي طلب API**.
3. الرجوع: `router.back()` يعيد إلى الشاشة المصدر (التتبع أو SOS) دون تغيير سلوك الرجوع الحالي فيهما (SOS ما زال `dismissTo('/')` لزر الرجوع الخاص به).
4. الإشعارات: لا نوع محادثة (`NotificationType`: `status_update`، `assignment`، `closure`، `geographic_alert`؛ D-22b) ⇒ **لا نقطة دخول من الإشعارات**. المسار الحالي «إشعار ⇒ تتبع البلاغ ⇒ زر المحادثة» يكفي.

**معايير القبول:**

- الضغط على الزر في 05 و07 يفتح `/chat/<id>` بالمعرّف نفسه.
- المعرف المفقود أو غير الصالح لا يرسل طلباً ويعرض حالة واضحة.
- اختبارات SOS والتتبع الحالية تبقى خضراء دون تعديل سلوكها.
- الزر بأيقونة + نص (لا أيقونة وحدها)، `accessibilityRole="button"`.

**الاختبارات:** `test/chat-entry.test.tsx` (`FR-025`، `FR-010`، `FR-006`)؛ تشغيل `sos-sent-screen.test.tsx` و`my-reports.test.tsx` الموجودين كاختبارات انحدار.

**الاعتماديات:** لا شيء محجوب.

**DoD:** كما سبق + مقارنة مع 05 و07 (ar/en).

**ملاحظة تنفيذ (2026-12-09):** لم يُصدَّر `chatHref` من `chat/index.ts`: ميزة `chat` تستورد `my-reports` (`useMyReport`، `myReportsKeys`)، فاستيراد `my-reports` من `chat` يصنع دورة استيراد (Metro يحذّر منها). الشاشتان تستدعيان `router.push({ pathname: '/chat/[reportId]', params: { reportId } })` مباشرة (مسار مكتوب الأنواع). `ChatScreen` في P2 هيكل فقط (تحقق المعرّف + حالات التحميل/غير موجود/الخطأ)؛ واجهة التصميم 12 في P3.

---

### P3 — Conversation UI

**الهدف:** شاشة التصميم 12 كاملة بالحالات غير المصممة.

**الملفات المتوقعة:** `src/features/chat/screens/ChatScreen.tsx`، `components/ChatHeader.tsx`، `components/AnonymityBanner.tsx`، `components/MessageBubble.tsx`، `components/DaySeparator.tsx`، `components/MessageList.tsx`، `components/ChatComposer.tsx`، `components/ClosedNotice.tsx`، `test/chat-screen.test.tsx`، `test/chat-composer.test.tsx`.

**المهام والسلوك:**

1. **الترويسة:** «غرفة العمليات»، تحتها «بلاغ {النوع} · ‎#XXXXXXXX» (يلتف ولا يُقص)، و`StatusBadge` (نص + نقطة، لا لون وحده). الرجوع بـ `BackHeader` الموجود أو بنمطه.
2. **شريط إخفاء الهوية:** فقط إن `is_anonymous === true`؛ أيقونة `EyeOff` + النص؛ ألوان من الرموز الدلالية (التصميم يستخدم سطحاً داكناً: يُختار رمز `inverse`/ما يقابله من `DESIGN_TOKENS.md`، يُراجع في الوضع الداكن).
3. **الفقاعات:** `is_mine` ⇒ جهة النهاية، سطح `primary`، نص `primary-foreground`؛ غير ذلك ⇒ جهة البداية، `card` بحد. الوقت `formatTime(sent_at)` معزول LTR. اتجاه النص الحر عبر `textDirection` (من `notifications/index.ts`). نص عادي فقط (لا روابط/Markdown). تسمية وصول: «غرفة العمليات، 18:07: …» / «أنت، 18:08: …» حسب `sender_role`.
4. **فواصل الأيام:** «اليوم» / «أمس» / تاريخ، من `sent_at` بتوقيت الجهاز.
5. **القائمة:** `FlatList` مقلوبة (`inverted`) لتبقى أحدث رسالة أسفل الشاشة؛ عند الفتح تظهر الأحدث؛ تحميل الأقدم عند الوصول لأعلى القائمة؛ عند وصول رسالة جديدة: تمرير تلقائي فقط إن كان المستخدم قرب الأسفل، وإلا زر صغير «رسائل جديدة» (Q6، no design).
6. **حقل الكتابة:** متعدد الأسطر بحد ارتفاع؛ `maxLength` وفق Q5؛ عداد يظهر قرب الحد فقط (Q5)؛ زر الإرسال: معطّل إن كان النص فارغاً/مسافات، أو أثناء الإرسال (مؤشر)، أو أثناء تبريد 429، أو إن كان البلاغ مغلقاً.
7. **البلاغ المغلق:** الحقل والزر معطلان (أو مستبدلان بـ `ClosedNotice`: «هذا البلاغ مغلق. يمكنك قراءة المحادثة فقط.» — no design)، والرسائل السابقة ظاهرة.
8. **الحالات:** تحميل (نص/مؤشر)، فراغ («لا رسائل بعد. اكتب رسالتك لغرفة العمليات.»)، خطأ تحميل + «إعادة المحاولة»، غير موجود، فشل إرسال (Q3).
9. **لوحة المفاتيح:** `KeyboardAvoidingView` (iOS) / `softwareKeyboardLayoutMode` الحالي (Android) بحيث يبقى الحقل ظاهراً.
10. **الوصول وRTL:** خصائص منطقية (`ms-*`، `ps-*`، `text-start`، `self-start/end`)؛ أحجام لمس ≥ 44؛ الأزرار بتسميات؛ لا مؤشرات قراءة/تسليم.

**معايير القبول (أمثلة صحيحة):**

- عند فتح محادثة بلاغ مغلق تظهر الرسائل السابقة، ويكون حقل الكتابة وزر الإرسال معطلين وفق `status = closed` الفعلي.
- في العربية تظهر رسائل غرفة العمليات على اليمين ورسائل المواطن على اليسار، والعكس في الإنجليزية، مطابقةً للصفحتين 15/31.
- شريط الهوية يظهر فقط لـ `is_anonymous: true`.
- رسالة من 4000 حرف تُرسل؛ 4001 لا يمكن إدخالها/إرسالها؛ المسافات فقط لا تُرسل.
- لا تظهر أي علامة قراءة أو تسليم.

**الاختبارات:** `test/chat-screen.test.tsx` (الترويسة، الشريط، الجهات في ar/en، الفواصل، الحالات الخمس، المغلق)، `test/chat-composer.test.tsx` (الحدود، المسافات، حالات الزر، 429، 409، 422 تحت الحقل). أسماء بـ `FR-025`، `FR-009`، `NFR-022`.

**الاعتماديات:** Q3، Q5، Q6، Q8 (قرارات واجهة)؛ لا محجوب.

**DoD:** كما سبق + مقارنة لقطة المحاكي مع `12-chat` (ar/en، فاتح/داكن) وقائمة الفروق؛ الحالات غير المصممة موسومة «no design, needs review».

---

### P4 — Refresh, Reliability & Integration Tests

**الهدف:** تحديث موثوق للمحادثة ضمن ما يسمح به العقد والقرارات، دون اختراع آلية.

**القيد الحاكم:** العقد لا يوثق polling؛ `after_id` للالتقاط؛ والتسليم الحي WebSocket محجوب؛ وقرار S6 Q4 «لا polling مؤقت». لذلك:

**الخيار الافتراضي (يطبَّق ما لم يقرر المالك غير ذلك في Q1):** لا مؤقت. يُجلب الجديد بـ `after_id` عند:

1. فتح الشاشة.
2. عودة التطبيق للواجهة وعودة التركيز للشاشة (`useRefetchOnForeground` + `useFocusEffect`).
3. السحب للتحديث.
4. بعد كل إرسال ناجح.
5. بعد استعادة الشبكة إن كان الطلب السابق فشل بـ `network_error` (بلا مكتبة جديدة: عند المحاولة التالية للمستخدم أو التركيز؛ `@react-native-community/netinfo` غير مثبت).

**الخيار البديل (فقط بموافقة صريحة Q1 + تأكيد Track A لـ S9-G4):** polling بـ `after_id` كل N ثانية (مقترح 15) أثناء تركيز الشاشة والتطبيق في الواجهة فقط؛ يتوقف عند المغادرة/الخلفية/الإغلاق؛ لا طلبات متداخلة (`refetchInterval` مع تخطي إن كان طلب جارياً)؛ يتوقف عند 401/403/404.

**مهام مشتركة:**

- منع التكرار عند الدمج (P1).
- الشبكة المنقطعة: رسالة خطأ غير معطِّلة، بقاء الرسائل المعروضة، إعادة المحاولة يدوياً.
- الإغلاق أثناء فتح الشاشة: 409 عند الإرسال أو `status = closed` بعد إعادة جلب البلاغ ⇒ تعطيل فوري للكتابة مع إبقاء القائمة.
- موضع التمرير: الجلب لا يقفز بالمستخدم إن كان يقرأ رسائل أقدم.
- **P4-RT (محجوب):** يُوثَّق فقط؛ لا كود.

**معايير القبول:**

- لا يوجد أي مؤقت أو `setInterval`/`refetchInterval` في الخيار الافتراضي (اختبار يتحقق).
- لا طلب أثناء وجود التطبيق في الخلفية.
- رسالة جديدة من غرفة العمليات تظهر بعد التركيز/العودة/السحب دون تكرار.
- بلاغ يُغلق أثناء فتح الشاشة ⇒ تعطيل الكتابة بعد 409 أو إعادة الجلب، مع بقاء الرسائل.

**الاختبارات:** `test/chat-refresh.test.tsx` (المحفزات، عدم وجود مؤقت، الخلفية، الشبكة، الإغلاق أثناء الفتح، الحدود 1/4000/4001، أخطاء API 400/403/404/422/429/500 واستجابة غير متوقعة كـ `data` غير مصفوفة ⇒ `unknown_error`).

**الاعتماديات:** Q1؛ S9-G4؛ RT-G1..G5 وS9-G6 لـ P4-RT فقط.

**DoD:** كما سبق + توثيق القرار المطبق في `progress-mobile.md`.

---

### P5 — End-to-End Readiness & Real API Handoff

**الهدف:** إثبات التدفق كاملاً محلياً، وتجهيز التحقق الحي مع Track A دون ادعائه.

**الملفات المتوقعة:** `test/chat-flow.test.tsx` (+ harness على نمط `ai-flow-harness.tsx`)، `test/chat-flow.prism.test.tsx`، `test/chat-privacy.test.tsx`.

**المهام:**

1. تدفقات Jest: التتبع ⇒ المحادثة ⇒ إرسال ⇒ ظهور الرسالة ⇒ تركيز ⇒ ظهور رد غرفة العمليات؛ SOS المرسل ⇒ المحادثة؛ بلاغ مغلق ⇒ قراءة فقط؛ بلاغ مجهول ⇒ الشريط؛ ar وen.
2. تدفق Prism: GET + POST (بعد الموافقة) بالقيم المولّدة، دون تحقق من محتوى القيم.
3. الخصوصية: لا عرض لأي هوية للمشغّل (فقط «غرفة العمليات»)؛ لا تسجيل لنص الرسائل؛ لا تخزين دائم.
4. مراجعة المحاكي Android ar/en فاتح/داكن مقابل 05 و07 و12.
5. قائمة تحقق Real API (§11) وإرسالها لـ Track A.

**معايير القبول:** كل التدفقات خضراء؛ قائمة الفروق مع التصميم موثقة؛ لا ادعاء بتكامل Real API.

**الاختبارات:** كما أعلاه، بأسماء `FR-025`، `FR-009`، `FR-010`، `FR-006`، `NFR-011`، `NFR-022`.

**الاعتماديات:** Real API ⇒ S9-G1 وتشغيل Track A للـ backend.

**DoD:** DoD الجذر §7 لـ Track B؛ `progress-mobile.md` بجدول جاهزية (محلي / Real).

---

## 8. مصفوفة الاعتماديات بين S9 وTrack A

| المعرّف | الموضوع | ما ينقص | الحالة | يحجب | الطلب من Track A |
|---|---|---|---|---|---|
| S9-G1 | Backend المحادثة | `Modules/Chat/routes.php` بلا مسارات | **Missing** | Real API (P5) | تنفيذ العمليتين + `CONTRACT_NOTES_TRACK_B.md` بجدول Contract/Backend/Tested |
| S9-G2 | أمثلة Prism | لا examples لعمليتي المحادثة؛ Prism يولّد `id` سالباً و`report_id` مختلفاً و`meta.page = 0` | **Missing** | جودة اختبارات Prism (لا يحجب Jest) | أمثلة مسماة: `thread` (الدوران، يومان)، `empty`، `afterId`، وإرسال 201 |
| S9-G3 | 409 `report_closed` | مثال `Conflict` الوحيد `invalid_state_transition` | **Missing** | تجربة الإغلاق على Prism | مثال مسمى `reportClosed` على `sendMyReportChatMessage` |
| S9-G4 | دلالة الترقيم | «الأقدم أولاً» + `page` بلا طريقة لجلب الأحدث؛ تفاعل `after_id` مع `page`/`per_page` ومعنى `meta.total`؛ مفتاح الترتيب | **Needs Confirmation** | تثبيت استراتيجية P1 | تأكيد كتابي (أو `before_id`/ترتيب عكسي إن رأى Track A ذلك، كتغيير عقد بموافقة) |
| S9-G5 | قواعد الرسالة | وحدة عدّ 4000؛ رفض المسافات فقط؛ اسم حقل 422 | **Needs Confirmation** | تفاصيل P0/P3 | تأكيد + مثال 422 |
| S9-G6 | قناة Realtime للمواطن | §1 يذكر `private-user.{id}` و`private-report-chat.{id}` للمبلّغ | **Needs Confirmation** | P4-RT | تحديد القناة والإسقاط |
| S9-G7 | منع تكرار الإرسال | لا `Idempotency-Key` | **Needs Confirmation** | سلوك إعادة المحاولة (Q3) | تأكيد أن التكرار عند إعادة يدوية مقبول، أو اقتراح تغيير عقد |
| S9-G8 | تركيبات البلاغ | `getMyReport` له مثال `anonymous` (`received`) فقط | **Missing** | مراجعة المغلق/غير المجهول/SOS على Prism | أمثلة `closed`، `identified`، `sos` |
| RT-G1..G5 | Realtime (من S6) | مصادقة القنوات، Reverb، صيغة الحدث، الأنواع، انتهاء التوكن | مفتوحة منذ S6 | P4-RT | بلا تغيير |

كل ما سبق طلبات؛ لا تعديل على `openapi.yaml` أو أي ملف Track A من Track B.

---

## 9. مصفوفة الاختبارات

| المرحلة | Unit | Component | Integration | E2E Flow | Prism Contract |
|---|---|---|---|---|---|
| P0 | `chat-api`، `chat-errors`، `chat-schema`، `chat-i18n` | — | — | — | `chat.prism` (GET؛ POST بعد الموافقة) |
| P1 | `chat-thread` | — | `chat-data` (hooks + api مُحاكى) | — | `chat.prism` (ترقيم، 400/401/403/404) |
| P2 | — | `chat-entry` | انحدار SOS والتتبع | — | — |
| P3 | — | `chat-screen`، `chat-composer` | — | — | — |
| P4 | — | — | `chat-refresh` | — | — |
| P5 | — | `chat-privacy` | — | `chat-flow` | `chat-flow.prism` |

| القدرة | محلياً الآن (Jest/Prism) | يحتاج تحديث عقد/تركيبات Track A | مؤجل لـ Real API |
|---|---|---|---|
| جلب ودمج وترقيم | Jest كامل؛ Prism شكلياً | S9-G2، S9-G4 | السلوك الحقيقي لـ `after_id` |
| الإرسال 201/422/429 | Jest؛ Prism (بعد الموافقة) | S9-G5 | حد 30/دقيقة الفعلي |
| 409 `report_closed` | Jest | S9-G3 (لـ Prism) | الإغلاق الحقيقي من web-ops |
| البلاغ المغلق/المجهول | Jest؛ Prism للمجهول فقط | S9-G8 | — |
| التحديث بلا مؤقت | Jest | — | — |
| Realtime | لا | RT-G1..G5، S9-G6 | نعم |

---

## 10. الأسئلة المفتوحة والقرارات المطلوبة

| # | السؤال | التوصية |
|---|---|---|
| Q1 | التحديث دون Realtime: هل يبقى قرار S6 Q4 (لا مؤقت) للمحادثة، أم يُستثنى polling بـ `after_id` أثناء فتح الشاشة؟ | **إبقاء Q4: لا مؤقت** (إعادة جلب عند الفتح/التركيز/العودة/السحب/بعد الإرسال). مع التنبيه أن المحادثة لن تكون «لحظية» حتى P4-RT |
| Q2 | مسار الشاشة | `app/chat/[reportId].tsx` (يتجنب تداخل `reports/[id].tsx` مع مجلد `reports/[id]/`) |
| Q3 | فشل الإرسال غير المؤكد (شبكة/500) | لا إعادة تلقائية؛ إبقاء النص في الحقل؛ جلب `after_id` قبل السماح بإعادة الإرسال؛ لا فقاعة «معلّقة» متفائلة (لا معرّف عميل في العقد لمطابقتها) |
| Q4 | قص المسافات | منع المسافات فقط؛ إرسال النص بعد قص الطرفين |
| Q5 | عدّ الطول والعداد | العدّ بـ code points (`Array.from`) حتى إجابة S9-G5؛ عداد يظهر بعد 3800 |
| Q6 | رسالة جديدة أثناء قراءة الأقدم | عدم التمرير + زر صغير «رسائل جديدة» (no design) |
| Q7 | زر المحادثة لبلاغ مغلق في التتبع | يظهر (قراءة فقط، D-18) |
| Q8 | سطر النوع في الترويسة | قالب `mobile.chat.typeReport`: «بلاغ {{type}}» / «{{type}} report» كما في التصميم |
| Q9 | إعادة تصدير `05-report-tracking` بدقة 1x من 12/28 | اختياري؛ لا حاجة للتنفيذ (الحالية مقروءة) — يستبدل ملفات موجودة فيحتاج موافقة |
| Q10 | إعادة استخدام `ai-draft/ChatBubble` | لا؛ مكونات مستقلة في `chat` (السلوك مختلف ولا اقتران بين الميزات) |
| Q11 | ترقيم صفحات PDF في التكليف كان معكوساً (5/21 = SOS، 12/28 = التتبع) | تأكيد المحتوى الفعلي |
| Q12 | اختبار POST على Prism في مرحلة التنفيذ (Prism لا يحفظ) | السماح به من P0 |

### 10.1 القرارات المعتمدة (المالك، 2026-12-09: «Approve as recommended»)

| # | القرار المعتمد |
|---|---|
| Q1 | يبقى قرار S6 Q4 للمحادثة: **لا polling ولا مؤقت**. الجلب بـ `after_id` عند الفتح والتركيز والعودة للواجهة والسحب للتحديث وبعد الإرسال. الخيار البديل في P4 لا يُنفَّذ. المحادثة ليست لحظية حتى P4-RT |
| Q2 | المسار `app/chat/[reportId].tsx` |
| Q3 | لا إعادة تلقائية للإرسال؛ يبقى النص في الحقل؛ جلب `after_id` قبل السماح بإعادة الإرسال؛ لا فقاعة «معلّقة» متفائلة |
| Q4 | منع الرسالة المكوّنة من مسافات فقط؛ الإرسال بعد قص الطرفين |
| Q5 | العدّ بـ code points (`Array.from`) حتى إجابة S9-G5؛ العداد يظهر بعد 3800 |
| Q6 | لا تمرير تلقائي أثناء قراءة الأقدم؛ زر صغير «رسائل جديدة» (no design, needs review) |
| Q7 | زر المحادثة يظهر في التتبع للبلاغ المغلق أيضاً (قراءة فقط) |
| Q8 | قالب `mobile.chat.typeReport`: «بلاغ {{type}}» / «{{type}} report» |
| Q9 | لا إعادة تصدير لـ `05-report-tracking` |
| Q10 | مكونات مستقلة في `chat`؛ لا إعادة استخدام لـ `ai-draft/ChatBubble` |
| Q11 | المعتمد هو المحتوى الفعلي: PDF 5/21 = «تم إرسال SOS» (`07`)، 12/28 = «تتبع البلاغ» (`05`) |
| Q12 | اختبار POST على Prism مسموح من P0 (Prism لا يحفظ بيانات) |

الاعتماديات على Track A (S9-G1..G8، RT-G1..G5) تبقى مفتوحة؛ الاعتماد لا يغيّرها.

---

## 11. قائمة تحقق جاهزية Real API

> نُفّذت في 2026-12-25 على Laravel وPostgreSQL وReverb وعامل `broadcasts` محلياً ببلاغات تجريبية. دور المشغّل نُفّذ عبر REST وليس من واجهة web-ops. تجديد التوكن بعد 401 مغطى في Jest فقط.

تُنفذ فقط بعد أن يعلن Track A جاهزية S9 في `CONTRACT_NOTES_TRACK_B.md` ويشغّل المطوّر Laravel محلياً. لا تبديل لهدف API إلا بقرار المطوّر (`docs/engineering/API_ENVIRONMENTS.md`).

- [x] `CONTRACT_NOTES_TRACK_B.md` يضع العمليتين في «Backend: Done» مع اختبارات Pest.
- [x] `/sync-track-a` بعد سحب الإصدار المسمى؛ لا انحراف في الأنواع.
- [x] إجابات S9-G4 وS9-G5 وS9-G7 مدموجة في الخطة والكود.
- [x] GET بلاغ يملكه المواطن: ترتيب «الأقدم أولاً» و`meta.total` صحيحان؛ `after_id` يعيد الأحدث فقط.
- [x] GET بلاغ لمواطن آخر ⇒ 404؛ دور آخر ⇒ 403؛ بلا توكن ⇒ 401 ثم تجديد.
- [x] POST ⇒ 201 بـ `is_mine: true`، `sender_role: citizen`؛ يظهر في web-ops للمشغّل.
- [x] رسالة من المشغّل (web-ops) ⇒ تظهر للمواطن بـ `operations_room` بعد التركيز/العودة، دون اسم المشغّل (D-20).
- [x] بلاغ مجهول: المشغّل يرى «Anonymous Reporter» فقط (فحص مشترك مع Track A لـ H1 على REST).
- [x] إغلاق البلاغ من web-ops أثناء فتح المحادثة ⇒ POST يعيد 409 `report_closed` مترجماً؛ الكتابة تتعطل؛ القراءة مستمرة.
- [x] 422: فارغ/مسافات/4001 حرف (عربي وإيموجي) ⇒ خطأ الحقل المتوقع.
- [x] 429 بعد 30 رسالة/دقيقة ⇒ `Retry-After` يحترم.
- [x] `Accept-Language: ar|en` ⇒ رسائل الخطأ مترجمة.
- [x] لا نص رسائل في سجلات التطبيق.
- [x] Realtime (P4-RT): §12.

---

## 12. P4-RT: التنفيذ والنتائج (2026-12-25)

أجاب Track A عن S9-G1..G8 في `docs/api/CONTRACT_NOTES_TRACK_B.md` §S9 (الإصدار `2682e29`)، وRT-G1..G5 مغلقة منذ S6. ما يلي يحل محل ما كان «Proposed» أو «محجوب» أعلاه.

| البند | القرار المطبَّق |
|---|---|
| S9-G4 | المؤشر `cursor` منفصل عن أكبر `id` معروف، ولا يتقدم إلا بقراءة GET أمامية ناجحة. **خطأ أُصلح:** كان `after_id` يؤخذ من أكبر رسالة معروضة، فكان إرسال المواطن (42) يتجاوز رسالة مشغّل لم تصل (41) وتضيع. |
| S9-G4 | إشارة تصل أثناء قراءة جارية تضيف قراءة لاحقة واحدة (`catchUp`)، مهما كثرت الإشارات. |
| S9-G5 | العدّ بـ code points مؤكد؛ رفض محرف NUL محلياً. لا إعادة تلقائية لقراءة ردّت 429؛ القراءة الناتجة عن إشارة تنتظر `Retry-After` مرة واحدة. |
| S9-G6 | الانضمام إلى `private-report-chat.{id}` على اتصال التطبيق نفسه (`joinReportChat` في `packages/mobile-auth`)، والشاشة في التركيز فقط. المغادرة عند فقد التركيز أو تغيير البلاغ أو الخلفية أو الخروج أو رفض الوصول. الحمولة لا تغادر العميل. |
| S9-G6 | 403/404 يحذف الرسائل من الذاكرة. انتهاء الجلسة (وليس الخروج فقط) يمسح بيانات الخادم من ذاكرة تطبيق المواطن. |
| S9-G7 | بلا تغيير: لا إعادة إرسال تلقائية. |
| D-18 | الإغلاق يصل عبر `report.status_changed` الحالي، فتتعطل الكتابة ويبقى النص والمحادثة. |

**الاختبارات:** `packages/mobile-auth/test/realtime.test.ts`، `apps/mobile-citizen/test/chat-realtime.test.tsx`، وإضافات في `chat-data` و`chat-schema` و`chat.prism` و`chat-flow.prism` (الأمثلة المسماة S9-G2 وG3).

**المتبقي:** القبول المشترك على هاتف فعلي مع web-ops (Track A). لا عمل برمجي معروف متبقٍّ لـ Track B في S9.

---

## 13. مراجعة Track A: إكمال G5 وG6 (2026-12-27)

| البند | القرار المطبَّق |
|---|---|
| S9-G6 | 403/404 من **أي** طلب محادثة (قراءة أمامية أو صفحة أقدم أو إرسال) يحذف الرسائل بالمسار نفسه (`hooks/chatAccess.ts`): تُلغى القراءة الجارية أولاً فلا يعيد ردّها المتأخر شيئاً، ثم تختفي المحادثة وحقل الكتابة وتُغادَر القناة. رفض متأخر من جلسة منتهية لا يمس الجلسة التالية. 409 والأخطاء العابرة وعدم إعادة الإرسال بلا تغيير. |
| S9-G6 | الوصول المفقود يبقى مفقوداً حتى تنجح قراءة. **خطأ أُصلح:** أثناء إعادة القراءة كانت الشاشة تعود إلى القناة فتُرفض وتقرأ من جديد في حلقة. |
| S9-G5 | الإشارات المجتمعة تحصل على قراءة مؤجلة واحدة بعد `Retry-After`؛ إن رُفضت أيضاً يتوقف الجلب حتى إشارة جديدة. إشارة أثناء الانتظار تشارك القراءة نفسها. مغادرة القناة (شاشة أخرى، الخلفية، انتهاء الجلسة، فقد الوصول) أو إغلاق الشاشة تلغي القراءة المنتظرة. |

النص المكتوب في الحقل لا يبقى بعد 403/404 على الإرسال، لأن الحقل نفسه يختفي.
