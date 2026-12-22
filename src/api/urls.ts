// Auth
// OnlyOffice document server (public host that serves the editor api.js)
import { Env } from '../config/env';

export const AUTH_LOGIN = 'auth/login';
export const USER_INFO = 'auth/me';
/** Self-hosted image CAPTCHA for the login form (backend core/captcha.py). */
export const AUTH_CAPTCHA = 'auth/captcha';
/** Public self-registration (web v2 `REGISTER`); open only when the administrator allows the typed form. */
export const AUTH_REGISTER = 'auth/register';
export const AUTH_REGISTER_OPTIONS = 'auth/register/options';
/** Own sign-ins (web v2 `ProfileSessions`). */
export const AUTH_SESSIONS = 'sessions';
export const AUTH_SESSION = (id: number) => `sessions/${id}`;

/** Revokes the server session (and its refresh token). Public — works with an expired access token. */
export const AUTH_LOGOUT = 'auth/logout';
/** Own password change — works for every account type (no employee row needed). */
export const AUTH_ME_PASSWORD = 'auth/me/password';
/** Own username: add or change it (PUT). */
export const AUTH_ME_LOGIN_NAME = 'auth/me/login-name';
export const AUTH_ME_ASKED = 'auth/me/asked';

// OneID (YaIT) SSO — mobile flow. SSO_LOGIN is opened in the system browser
// (not called via apiClient); SSO_EXCHANGE trades the one-time code for tokens.
export const SSO_LOGIN = 'sso/login';
export const SSO_EXCHANGE = 'sso/exchange';

// Face login (backend api/v1/face_login.py) — pre-login; the camera recognises
// the employee among everyone, no username/password.
export const FACE_STATUS = 'auth/face/status';
export const FACE_CHALLENGE = 'auth/face/challenge';
export const FACE_VERIFY = 'auth/face/verify';
export const FACE_ME = 'auth/face/me';

// Employee
export const EMPLOYEE_DETAIL = (id: number) => `employees/${id}`;

// Turnstile attendance
export const TURNSTILE_ATTENDANCE_EVENTS = 'turnstile-attendance-events';
// Turnstile locations (name/address/coords) — fallback catalog for the event
// map when the event's nested location ref carries no coordinates (older API).
export const LOCATIONS_LIST = 'locations';

// Time-tracking (Учёт времени) — read-only mobile surfaces.
// The "monthly tabel grid": one row per employee with an attendance.calendar
// {date -> status code} map. We request our own employee_id for "my tabel".
export const TURNSTILE_ATTENDANCE_NORMALIZED = 'turnstile-attendance-events/normalized';
// TODAY's branch roster by category (present/late/absent/leave/trip/day-off…) —
// the web employee dashboard's source. Branch-scoped, NOT narrowed to "own
// people" for a regular employee (unlike /normalized), so a plain employee
// sees their whole branch exactly like on the web.
// Headcount composition + data-quality counters (leaders / HR only; 403 for an ordinary employee).
export const DASHBOARD_ROSTER_COMPOSITION = 'dashboard/roster-composition';
export const DASHBOARD_EMPLOYEES_BY_CATEGORY = 'dashboard/employees-by-category';
// Navbatchilik (duty roster), read-only on mobile. /my is truly self-scoped;
// {pk}/members is the effective (dept-expanded) roster; work-schedule-days are
// the actual day/shift rows — branch-scoped server-side since backend `f9c79f0`
// but NOT self-scoped, so always pass our employee_id for a personal view.
export const NAVBATCHILIK_GROUPS = 'navbatchilik-groups';
export const NAVBATCHILIK_GROUPS_MY = 'navbatchilik-groups/my';
export const NAVBATCHILIK_GROUP_MEMBERS = (id: number) => `navbatchilik-groups/${id}/members`;
export const WORK_SCHEDULE_DAYS = 'work-schedule-days';
export const WORK_SCHEDULE_DAY_DETAIL = (id: number) => `work-schedule-days/${id}`;
// All group members' duty days in one request (backend feat/work-schedule-by-group).
export const WORK_SCHEDULE_DAYS_BY_GROUP = (groupId: number) => `work-schedule-days/group/${groupId}`;
// Same, for the OTHER navbatchilik mode: a whole department (department.has_navbatchilik).
// The department roster itself comes from EMPLOYEES_LIST?department_id=, mirroring
// the web NavbatchilikPage.
export const WORK_SCHEDULE_DAYS_BY_DEPARTMENT = (deptId: number) => `work-schedule-days/department/${deptId}`;
/** Member days taken by an order or a leave (the duty grid locks them). */
export const WORK_SCHEDULE_DAYS_DEPARTMENT_BLOCKED = (deptId: number) => `work-schedule-days/department/${deptId}/blocked`;
export const NAVBATCHILIK_GROUP_BLOCKED_DAYS = (id: number) => `navbatchilik-groups/${id}/blocked-days`;
// Holidays (Bayramlar) + duty-days (who works through the off-days) — two
// SEPARATE backend resources; both read-only on mobile (CRUD stays on web).
export const HOLIDAYS_LIST = 'holidays';
export const DUTY_DAYS_LIST = 'duty-days';

// LLM assistant. Owner-scoped sessions + streaming chat (SSE data: chunks).
// NOTE: no role gate server-side — visibility is a CLIENT rule (roles.ts
// 'assistant': stricter than web, see the plan note).
export const LLM_SESSIONS = 'llm/sessions';
export const LLM_SESSION_DETAIL = (id: number) => `llm/sessions/${id}`;
export const LLM_SESSION_MESSAGES = (id: number) => `llm/sessions/${id}/messages`;
export const LLM_SESSION_CHAT = (id: number) => `llm/sessions/${id}/chat`;
export const LLM_SESSION_CHAT_STREAM = (id: number) => `llm/sessions/${id}/chat/stream`;
export const LLM_LARGE_LIST = (listId: string) => `llm/large-lists/${listId}`;

// Work leaves (ruxsat so'rovlar)
export const WORK_LEAVES = 'work-leaves';
export const WORK_LEAVE_DETAIL = (id: number) => `work-leaves/${id}`;
export const WORK_LEAVE_SIGN = (id: number) => `work-leaves/${id}/sign`;
export const WORK_LEAVE_REJECT = (id: number) => `work-leaves/${id}/reject`;
/** Who a request of mine goes to (supervisor, else department head) — web v2 form. */
export const WORK_LEAVES_MY_APPROVERS = 'work-leaves/my-approvers';
/** Form limits the server enforces: `{ max_days_back, exempt }`. */
export const WORK_LEAVES_RULES = 'work-leaves/rules';
// Permanent transfers waiting for the receiving branch's HR.
export const WORK_LEAVES_TRANSFERS_INCOMING = 'work-leaves/transfers/incoming';
export const WORK_LEAVE_APPROVE_TRANSFER = (id: number) => `work-leaves/${id}/approve-transfer`;
export const WORK_LEAVE_REJECT_TRANSFER = (id: number) => `work-leaves/${id}/reject-transfer`;
/** Active entries of an HR-managed dictionary (e.g. `leave_request_reasons`). */
export const DICTIONARY_OPTIONS = (code: string) => `dictionaries/${code}/options`;
/** System settings (`{ values, schema }`); `values['nav.modules']` is the web v2 module matrix. */
export const SYSTEM_SETTINGS = 'system-settings';
/** Per-user UI settings (`{ value }`; `GET` answers `value: null` when nothing is saved). */
export const UI_SETTING = (key: string) => `ui-settings/${key}`;

// Davomat (tabel) kodlari — HR manbasi + filial shabloni «Kodlar» varag'i (backend 3de99d9).
export const TABEL_CODES = 'organization-branches/tabel-codes';

// News
// Kompaniya yangiliklari — uzgidro.uz saytidan (web v2 bilan bitta manba, 2026-09-24 qarori).
export const COMPANY_NEWS_PAGE = 'dashboard/company-news/page';

// Chairman tasks (Raisning kun tartibi — agenda). Calendar-style entries: no
// detail endpoint (the list carries everything). Manage = secretariat / admin.
export const CHAIRMAN_TASKS = 'chairman-tasks';
export const CHAIRMAN_TASK_DETAIL = (id: number) => `chairman-tasks/${id}`;

// Notifications
export const NOTIFICATIONS_LIST = 'notifications';
export const NOTIFICATION_READ = (id: number) => `notifications/${id}/read`;
export const NOTIFICATIONS_READ_ALL = 'notifications/read-all';
/** DELETE removes every notification already read. */
export const NOTIFICATIONS_DELETE_READ = 'notifications/read';
// Menyudagi QIZIL raqamlar: foydalanuvchining AMALINI kutayotgan hujjatlar soni
// bo'limlar kesimida ({letters, orders, support, projects, fleet, documents}).
// Backend 60s keshlaydi; web chap menyuda AYNAN shu manbadan foydalanadi.
export const MENU_BADGES = 'notifications/menu-badges';

// Employees list
export const EMPLOYEES_LIST = 'employees';
export const EMPLOYEES_BIRTHDAYS = 'employees/birthdays';
export const EMPLOYEE_BIRTHDAY_GREETING = 'employees/me/birthday-greeting';
export const EMPLOYEE_BIRTHDAY_GREETING_SEEN = 'employees/me/birthday-greeting/seen';
export const EMPLOYEE_DOCUMENTS = (id: number) => `employees/${id}/documents`;
export const MANUAL_ATTENDANCE = 'manual-attendance';
export const MANUAL_ATTENDANCE_META = 'manual-attendance/meta';
export const MANUAL_ATTENDANCE_DETAIL = (id: number) => `manual-attendance/${id}`;
export const ATTENDANCE_LOCKS = 'attendance-locks';
// Credentials and turnstile push of one employee (web v2 EmployeesPage).
export const EMPLOYEE_SET_PASSWORD = (id: number) => `employees/${id}/set-password`;
export const EMPLOYEE_PASSWORD_EMAIL_STATUS = (id: number) => `employees/${id}/password-email-status`;
export const EMPLOYEE_SYNC_TURNSTILE = (id: number) => `employees/${id}/sync-turnstile`;
export const EMPLOYEES_TURNSTILE_UNSYNCED = 'employees/turnstile-unsynced';
// Inline phone edit from the phone directory.
export const EMPLOYEE_PHONES = (id: number) => `employees/${id}/phones`;
/** «Eng zukko xodimlar» — daily quiz (quiz.uge.uz) top ten via the API; Gidro and BFD only. */
export const DASHBOARD_QUIZ_TOP = 'dashboard/quiz-top';
// Company phone book — light, no PII, served to every role without scoping.
export const PHONE_DIRECTORY = 'employees/phone-directory';
// XODIM TANLAGICHLARI uchun yengil ro'yxat — BARCHA filiallar bo'yicha, PII'siz.
// `GET /employees` ATAYLAB filialga qamalgan (PII himoyasi, EMPL-01), shu bois
// nomzod BUTUN TASHKILOTDAN bo'lishi kerak bo'lgan formalar (loyiha a'zolari,
// mehmon "Tizimdagi xodim", hujjat ulashish) jimgina o'z filialiga qamalib
// qolardi. Xat kelishuvchilari / buyruq imzolovchilari / safar rahbariyati esa
// ATAYLAB filialga bog'liq — ular `EMPLOYEES_LIST` da qoladi.
export const EMPLOYEE_OPTIONS = 'employees/options';

// Departments / job positions — filter-chip catalogs for the employees list.
export const DEPARTMENTS_LIST = 'departments';
export const JOB_POSITIONS_LIST = 'job-positions';

// Push notifications
export const PUSH_TOKENS = 'push-tokens';
// Push diagnostics (2026-09-14): the caller's registered devices + a self-test send.
export const PUSH_TOKENS_ME = 'push-tokens/me';
export const PUSH_TOKENS_TEST = 'push-tokens/test';

// Visitors (Mehmonlar)
export const VISITORS_LIST = 'visitors';
/** KPP guest cars (web v2 `PARKING_VISITOR_REQUESTS`): approved + pending cars of the post. */
export const PARKING_VISITOR_REQUESTS = 'parking/visitor-requests';
export const PARKING_VISITOR_REQUEST_DECISION = (id: number, decision: 'approve' | 'reject') =>
  `parking/visitor-requests/${id}/${decision}`;
/** Barrier (ANPR) camera log (web v2 `PARKING_EVENTS`). */
export const PARKING_EVENTS = 'parking/events';
/** `{ total, active, today, never }` — the guest-book stat tiles (web v2). */
export const VISITORS_SUMMARY = 'visitors/summary';
/** Guest invitations with a QR pass (web v2 `invitations`). */
export const INVITATIONS = 'invitations';
export const INVITATION = (id: number) => `invitations/${id}`;
export const INVITATION_ACTION = (id: number, action: 'generate-qr' | 'accept' | 'finish') => `invitations/${id}/${action}`;
export const VISITOR_DETAIL = (id: number) => `visitors/${id}`;
export const EMPLOYEE_VALIDATE_PHOTO = 'employees/me/validate-photo';

// Projects (Loyihalar) — workspaces, columns, cards
export const WORKSPACES_LIST = 'workspaces';
export const WORKSPACE_DETAIL = (id: number) => `workspaces/${id}`;
export const WORKSPACE_MEMBER = (workspaceId: number, memberId: number) => `workspaces/${workspaceId}/members/${memberId}`;
export const COLUMNS_LIST = 'columns';
export const CARDS_LIST = 'cards';
export const CARD_COMPLETE = (id: number) => `cards/${id}/complete`;
export const CARD_UNCOMPLETE = (id: number) => `cards/${id}/uncomplete`;
export const CARD_DETAIL = (id: number) => `cards/${id}`;
export const CARD_REJECT = (id: number) => `cards/${id}/reject`;
export const CARD_COMMENTS = (id: number) => `cards/${id}/comments`;
export const CARD_MEMBER = (cardId: number, employeeId: number) => `cards/${cardId}/members/${employeeId}`;
export const CARD_LABEL = (cardId: number, labelId: number) => `cards/${cardId}/labels/${labelId}`;
export const CARD_ATTACHMENTS = (cardId: number) => `cards/${cardId}/attachments`;
export const CARD_ATTACHMENT = (attachmentId: number) => `cards/attachments/${attachmentId}`;
export const CARD_CHECKLIST = (cardId: number) => `cards/${cardId}/checklist`;
export const CARD_CHECKLIST_ITEM = (itemId: number) => `cards/checklist/${itemId}`;
export const COLUMN_DETAIL = (id: number) => `columns/${id}`;
export const LABELS_LIST = 'labels';

// Employee self update
export const EMPLOYEE_SELF_UPDATE = 'employees/me/self-update';

// Order act categories
export const ORDER_ACT_CATEGORIES = 'order-act-categories';
export const ORDER_ACT_CATEGORY_DEFAULTS = (id: number) => `order-act-categories/${id}/defaults`;
// KADR buyrug'i raqamining bandligi — forma YOZILAYOTGANDA tekshiriladi
// (devonxona qadami yo'q, raqamni KADR o'zi kiritadi). Declared before /{pk}
// server-side, so it never collides with the detail route.
export const ORDER_ACT_NUMBER_AVAILABILITY = 'order-acts/act-number/availability';
export const ORDER_ACT_DOCUMENTS = (id: number) => `order-acts/${id}/documents`;

// Letters (Xatlar)
export const LETTERS_LIST = 'letters';
export const LETTER_CREATE = 'letters';
export const LETTER_DETAIL = (id: number) => `letters/${id}`;
export const LETTER_SIGN = (id: number) => `letters/${id}/sign`;
export const LETTER_REJECT = (id: number) => `letters/${id}/reject`;
export const LETTER_EDITOR_CONFIG = (id: number) => `letters/${id}/editor-config`;
// Xatning BOSHQA hujjatlari uchun OnlyOffice konfiglari. Mobilда faqat ASOSIY
// hujjat ochilardi — guvohnoma (safar varaqasi), hisobot docx'i va ILOVA
// umuman ko'rib bo'lmasdi (webda uchalasi ham ochiladi).
export const LETTER_REPORT_EDITOR_CONFIG = (id: number) => `letters/${id}/report-editor-config`;
export const LETTER_GUVOHNOMA_EDITOR_CONFIG = (id: number) => `letters/${id}/guvohnoma-editor-config`;
export const LETTER_ATTACHMENT_EDITOR_CONFIG = (id: number) => `letters/${id}/attachment-editor-config`;
export const LETTER_UPLOAD_ATTACHMENT = (id: number) => `letters/${id}/upload-attachment`;
// Business-trip report stage (xizmat safari, OLD flow). submit-report takes a
// plain JSON body; upload-report is an optional single-file multipart; the
// employee may reset a submitted report back to management_approved.
export const LETTER_SUBMIT_REPORT = (id: number) => `letters/${id}/submit-report`;
export const LETTER_UPLOAD_REPORT = (id: number) => `letters/${id}/upload-report`;
export const LETTER_RESET_REPORT = (id: number) => `letters/${id}/reset-report`;

// The employee sends a trip draft into the flow (draft → pending).
export const LETTER_SUBMIT_TRIP = (id: number) => `letters/${id}/submit-trip`;
// Leadership approvals: approve-report + approve-guvohnoma. Gated on the server
// available_actions flags (the client cannot compute the trip_approver rights).
// ⚠️ `approve-trip` (eski flow_version 2 shoxi) backenddan OLIB TASHLANGAN
// (safar oqimi yagona) — u endi 404 beradi, shu bois mijozdan ham olib
// tashlandi. `available_actions.can_approve_trip` ham qaytarilmaydi.
// DEVONXONA ro'yxatga olgach RAHBAR tasdig'i: registered_pending_rahbar →
// management_approved (boshqa filial safari). Web'da bu tugma bor edi, mobilda
// yo'q — ya'ni rahbar safarni telefondan tasdiqlay olmasdi.
export const LETTER_APPROVE_TRIP_REGISTRATION = (id: number) =>
  `letters/${id}/approve-trip-registration`;
export const LETTER_APPROVE_REPORT = (id: number) => `letters/${id}/approve-report`;
export const LETTER_APPROVE_GUVOHNOMA = (id: number) => `letters/${id}/approve-guvohnoma`;

// Business-trip movements (kelish/ketish, read-only list) + return confirmation.
// confirm-return sets is_trip_confirmed which unblocks the report stage; its
// manage rights are branch-scoped (see isBranchHr).
export const LETTER_TRIP_MOVEMENTS = (id: number) => `letters/${id}/trip-movements`;
// Safar davridagi tabel + turniket eventlari (web TripAttendancePanel) —
// «keldi/ketdi» xulosasining ortidagi dalil.
export const LETTER_TRIP_ATTENDANCE = (id: number) => `letters/${id}/trip-attendance`;
// Safarga "mashina kerak" belgisi. Hujjat MATNIGA tegmaydi, shu bois safar
// yuborilgandan keyin ham ishlaydi (BFD rad etsa xodim qayta so'ray oladi).
export const LETTER_TRIP_VEHICLE = (id: number) => `letters/${id}/vehicle`;
export const LETTER_CONFIRM_RETURN = (id: number) => `letters/${id}/confirm-return`;
// XODIMNING O'ZI safarni yakunlashi (Face ID sharti serverda tekshiriladi).
export const LETTER_SELF_CONFIRM_RETURN = (id: number) => `letters/${id}/self-confirm-return`;
// KADR tasdiqlangan safarning KELGAN SANASINI tuzatadi (har qanday bosqichda).
export const LETTER_RETURN_DATE = (id: number) => `letters/${id}/return-date`;

// Devonxona "Tasdiqlash": a stamped bildirgi/ariza/xizmat safari sits at
// pending_registration (auto number+seal) until the chancellery confirms it.
// confirm-registration finalizes it (agreement → registered, trip →
// management_approved); the devonxona may edit the auto number/date. The
// availability endpoint (declared BEFORE /{pk} server-side) live-checks whether a
// registration number is free in the branch. exclude_id = the letter's own id.
// BILDIRGI/ARIZA kelishuv oqimi. Bu hujjatlar IMZOLANMAYDI — backend
// `/sign` ga 400 `use_agreement_flow` qaytaradi; kelishuvchi agree/disagree
// qiladi (izoh MAJBURIY), muallif esa qoralamani kelishuvga yuboradi va
// hammasi kelishgach devonxonaga jo'natadi.
export const LETTER_AGREE = (id: number) => `letters/${id}/agree`;
export const LETTER_DISAGREE = (id: number) => `letters/${id}/disagree`;
export const LETTER_SUBMIT_AGREEMENT = (id: number) => `letters/${id}/submit-agreement`;
export const LETTER_SEND_TO_REGISTRY = (id: number) => `letters/${id}/send-to-registry`;
export const LETTER_CONFIRM_REGISTRATION = (id: number) => `letters/${id}/confirm-registration`;
// DEVONXONA hujjatni yaratuvchiga QAYTARADI (sabab MAJBURIY) — ISTALGAN
// bosqichda: muhr/ro'yxat bekor bo'ladi, status 'returned'. Mobilда bu amal
// yo'q edi, ya'ni devonxona telefondan hujjatni qaytara olmasdi.
export const LETTER_RETURN = (id: number) => `letters/${id}/return`;
// DEVONXONA safar HISOBOTINI qaytaradi (report_submitted → report_returned).
export const LETTER_RETURN_REPORT = (id: number) => `letters/${id}/return-report`;
// KADR xizmat safarini BEKOR qiladi (sabab ixtiyoriy).
export const LETTER_CANCEL_TRIP = (id: number) => `letters/${id}/cancel-trip`;
// SAFARNI UZAYTIRISH: KADR yangi qaytish sanasini so'raydi (status →
// extension_review), rahbariyat esa tasdiqlaydi yoki rad etadi. Mobilда butun
// oqim yo'q edi — so'rov shu bosqichda tiqilib qolardi.
// ASOS BUYRUQ (guvohnomadagi "Asos:" qatori) — KADR raqam+sanani kiritadi,
// guvohnoma qayta yaratiladi. Bosqich cheklovi YO'Q (raqam ko'pincha safar
// yakunlangach ma'lum bo'ladi). Mobilда qiymat ko'rinardi-yu, KIRITIB
// bo'lmasdi.
export const LETTER_BASIS_DECREE = (id: number) => `letters/${id}/basis-decree`;
export const LETTER_EXTEND_TRIP = (id: number) => `letters/${id}/extend-trip`;
export const LETTER_APPROVE_EXTENSION = (id: number) => `letters/${id}/approve-extension`;
export const LETTER_REJECT_EXTENSION = (id: number) => `letters/${id}/reject-extension`;
export const LETTER_REGISTERED_NUMBER_AVAILABILITY = 'letters/registered-number/availability';
export const LETTER_DEFAULTS_PREFILL = 'letter-defaults/prefill';

// TRANSPORT (avtopark). `vehicles/access` returns `requester_branch_ids` — the
// branches whose staff may ask for a car on a trip. The trip form shows the
// "Mashina kerak" block only for those branches, exactly like the web
// (AddLetterDrawer.jsx:176-206); the request itself rides on the letter
// create/update payload as `vehicle_needed` + `vehicle_note`.
export const VEHICLE_ACCESS = 'vehicles/access';

// Organization branches
export const ORGANIZATION_BRANCHES = 'organization-branches';
export const ORGANIZATION_BRANCH_LEADERS = (id: number) => `organization-branches/${id}/leaders`;

// Order acts (Buyruqlar / decrees)
export const ORDER_ACTS = 'order-acts';
export const ORDER_ACT_DETAIL = (id: number) => `order-acts/${id}`;
export const ORDER_ACT_DECREE_APPROVE = (id: number) => `order-acts/${id}/decree/approve`;
export const ORDER_ACT_DECREE_REJECT = (id: number) => `order-acts/${id}/decree/reject`;
export const ORDER_ACT_DECREE_RESUBMIT = (id: number) => `order-acts/${id}/decree/resubmit`;
// Yaratuvchi kelishilgan buyruqni RAHBARIYATGA yuboradi. Yo'l `send-to-leadership`
// (backend api/v1/order_act.py) — mijozda `forward-to-leadership` deb yozilgan
// edi va tugma har safar 404 bilan yiqilardi.
export const ORDER_ACT_DECREE_FORWARD = (id: number) => `order-acts/${id}/decree/send-to-leadership`;
// YARATUVCHI qoralamani OQIMGA yuboradi: draft → pending_submitter (kirituvchi
// boshqa odam bo'lsa) yoki pending_approval. Mijozda umuman yo'q edi — mobilda
// yaratilgan buyruq DRAFTда abadiy qolib ketardi (web'da "Yuborish" tugmasi bor).
export const ORDER_ACT_DECREE_SUBMIT = (id: number) => `order-acts/${id}/decree/submit`;
// KIRITUVCHI shaxs (submitter) buyruqni tasdiqlaydi: pending_submitter →
// pending_approval / approved. Mijozda umuman yo'q edi — buyruq mobilда
// shu bosqichda tiqilib qolardi.
export const ORDER_ACT_DECREE_CONFIRM_SUBMISSION = (id: number) =>
  `order-acts/${id}/decree/confirm-submission`;
export const ORDER_ACT_DECREE_REGISTER = (id: number) => `order-acts/${id}/decree/register`;
// Buyruqni QO'LLASH (KADR): `confirmed` -> `applied`. Shu chaqiruvda ta'til /
// ko'chirish / ishdan bo'shatish yozuvi yaratiladi — usiz oqim tugamaydi.
export const ORDER_ACT_DECREE_APPLY = (id: number) => `order-acts/${id}/decree/apply`;
// Kelishuvchi O'ZINING ro'yxatdan chiqarilishiga rozilik/rad javobi.
// Rozilik oxirgi kelishuvchidan kelsa buyruq BUTUNLAY o'chishi mumkin
// (backend `{deleted: true}` qaytaradi).
export const ORDER_ACT_DECREE_REMOVAL_CONFIRM = (id: number) =>
  `order-acts/${id}/decree/removal/confirm`;
export const ORDER_ACT_DECREE_REMOVAL_REJECT = (id: number) =>
  `order-acts/${id}/decree/removal/reject`;
// Ilova hujjatini o'chirish (yaratuvchi/kadr).
export const ORDER_ACT_DOCUMENT_DELETE = (id: number, docId: number) =>
  `order-acts/${id}/documents/${docId}`;
export const ORDER_ACT_DECREE_ACKNOWLEDGE = (id: number) => `order-acts/${id}/decree/acknowledge`;
export const ORDER_ACT_DECREE_ASSIGN_FAMILIARIZERS = (id: number) =>
  `order-acts/${id}/decree/assign-familiarizers`;
export const ORDER_ACT_EDITOR_CONFIG = (id: number) => `order-acts/${id}/editor-config`;
// Buyruq IZOHLARI (ko'ra oladigan har kim yozadi; status o'zgarmaydi) va MATN
// TAHRIRI TARIXI. Ikkalasi ham webda ko'rinadi, mobilда umuman yo'q edi —
// kelishuv yozishmasi va "matn qachon/kim tomonidan o'zgardi" ko'rinmasdi.
export const ORDER_ACT_COMMENTS = (id: number) => `order-acts/${id}/comments`;
export const ORDER_ACT_HISTORY = (id: number) => `order-acts/${id}/history`;

// Documents (Hujjatlar): files/folders storage. Folders are flat and embed their
// files[]; root (folder-less) files are fetched with ?folder_id=0. The
// editor-config route ignores any `mode` and decides view/edit server-side.
export const FOLDERS_LIST = 'folders';
export const FILES_LIST = 'files';
export const FILE_EDITOR_CONFIG = (id: number) => `files/${id}/editor-config`;
export const FILE_UPLOAD = 'files/upload';
export const FILE_ITEM = (id: number) => `files/${id}`;
export const FILE_SHARE_LINK = (id: number) => `files/${id}/share-link`;
export const FOLDER_ITEM = (id: number) => `folders/${id}`;

// KPI — the Verifix-style scorecard module (kpi/*). NOT the dashboard's
// attendance-analytics "employee-kpi" endpoints — those are an unrelated system.
// my-scorecard without employee_id = the caller's own card; the gauge percent
// is computed on the BACKEND (Σ M-facts − Σ L-facts, clamped ≥0) — never
// recompute it client-side. Verifix task flow: a task is created with an
// optional score; set-grade edits the score; set-status moves it through the
// per-branch status catalog (task-statuses). Permissions come from entry.my_access.
export const KPI_MY_SCORECARD = 'kpi/my-scorecard';
export const KPI_MY_TEAM = 'kpi/my-team';
export const KPI_ENTRY_DETAIL = (id: number) => `kpi/entries/${id}`;
export const KPI_TASKS = 'kpi/tasks';
export const KPI_TASK_DETAIL = (id: number) => `kpi/tasks/${id}`;
export const KPI_TASK_SET_STATUS = (id: number) => `kpi/tasks/${id}/set-status`;
export const KPI_TASK_SET_GRADE = (id: number) => `kpi/tasks/${id}/set-grade`;
export const KPI_TASK_STATUSES = 'kpi/task-statuses';
export const KPI_TASK_SUBMIT = (id: number) => `kpi/tasks/${id}/submit`;
export const KPI_TASK_REVIEW = (id: number) => `kpi/tasks/${id}/review`;
export const KPI_ENTRIES = 'kpi/entries';
export const KPI_ENTRY_STATUS = (id: number) => `kpi/entries/${id}/status`;
export const KPI_ENTRIES_BULK_STATUS = 'kpi/entries/bulk-status';
export const KPI_MY_PERMISSIONS = 'kpi/my-permissions';
export const KPI_DASHBOARD_ME = 'kpi/dashboard/me';
export const KPI_DASHBOARD_MANAGER = 'kpi/dashboard/manager';
export const KPI_BONUSES = 'kpi/bonuses';

// Corporate KPI («Korporativ KPI») — company/branch indicators evaluated per quarter
// (plan / fact / percent). Rights come from the grid answer (can_plan/can_fact/can_status
// per row); `access` only decides whether the module opens at all.
export const KPI_CORPORATE_ACCESS = 'kpi/corporate/access';
export const KPI_CORPORATE_GRID = 'kpi/corporate/grid';
export const KPI_CORPORATE_VALUES = 'kpi/corporate/values';
export const KPI_CORPORATE_STATUS = 'kpi/corporate/status';
export const KPI_CORPORATE_VALUES_DELETE = 'kpi/corporate/values/delete';
export const KPI_CORPORATE_VALUES_COPY = 'kpi/corporate/values/copy';
export const KPI_CORPORATE_HISTORY = 'kpi/corporate/history';
export const KPI_CORPORATE_EXPORT = 'kpi/corporate/export';
export const KPI_CORPORATE_INDICATORS = 'kpi/corporate/indicators';
export const KPI_CORPORATE_INDICATOR = (id: number) => `kpi/corporate/indicators/${id}`;
// Stakeholders belong to ONE KPI (indicator x branch x year x quarter), not to the indicator type.
export const KPI_CORPORATE_VALUES_STAKEHOLDERS = 'kpi/corporate/values/stakeholders';

// Support tickets (Texnik yordam / АКТ helpdesk). Create is multipart (optional
// image/video attachments). Employees create + see their own; AKT specialists
// take/done; the creator rates/reopens.
export const SUPPORT_TICKETS = 'support-tickets';
/** Inbox folder counts `{ all, new, taken, done, unread, can_create }` (web v2). */
export const SUPPORT_TICKETS_SUMMARY = 'support-tickets/summary';
export const SUPPORT_TICKET_DETAIL = (id: number) => `support-tickets/${id}`;
export const SUPPORT_TICKET_RATE = (id: number) => `support-tickets/${id}/rate`;
export const SUPPORT_TICKET_REOPEN = (id: number) => `support-tickets/${id}/reopen`;
// AKT NAVBATI (2026-09-13): the specialist takes an open ticket (assignee =
// me, in_progress) and marks it done. Web SupportTicketsPage had both; the
// app only had the employee side (create / rate / reopen / chat).
export const SUPPORT_TICKET_TAKE = (id: number) => `support-tickets/${id}/take`;
export const SUPPORT_TICKET_DONE = (id: number) => `support-tickets/${id}/done`;
// Ticket ichidagi YOZISHMA (AKT ↔ murojaatchi) va o'qilgan belgisi.
export const SUPPORT_TICKET_MESSAGES = (id: number) => `support-tickets/${id}/messages`;
export const SUPPORT_TICKET_READ = (id: number) => `support-tickets/${id}/read`;

// ── Turniket / HikCentral monitoringi (AKT, admin, master-admin) ────────────
export const HIK_MONITORING_SUMMARY = 'hik-monitoring/summary';
export const HIK_MONITORING_DEVICES = 'hik-monitoring/devices';
export const ONLYOFFICE_SERVER_URL = Env.onlyOfficeUrl;

// ── v3 bosh sahifa (web v2 nocturne boardlari bilan bir xil manbalar) ─────────
// Kunlik taxta: server tomonda xodim bo'yicha yig'ilgan kirish/chiqish + lenta.
export const TURNSTILE_DAY_BOARD = 'turnstile-attendance-events/day-board';
export const DASHBOARD_EMPLOYEE_COUNT = 'dashboard/employee-count';
export const DASHBOARD_TILE_STATS = 'dashboard/tile-stats';
export const DASHBOARD_BOARD = 'dashboard/board';
export const DASHBOARD_AGE_STATS = 'dashboard/age-stats';
export const DASHBOARD_NATIONALITY_STATS = 'dashboard/nationality-stats';
export const DASHBOARD_JOB_POSITION_STATS = 'dashboard/job-position-stats';
export const DASHBOARD_OVERDUE_TASKS = 'dashboard/overdue-tasks';
// Mehmonlarning turniket o'tishlari (KPP posti, monitoring) — v2 VISITOR_TURNSTILE_ATTENDANCE.
export const VISITOR_TURNSTILE_ATTENDANCE = 'turnstile-attendance-events/visitors';
// Monitoring (web v2 MonitoringPage manbalari).
export const DASHBOARD_MAIN = 'dashboard/main';
export const DASHBOARD_LATE_EMPLOYEES = 'dashboard/late-employees';
export const DASHBOARD_LATE_EMPLOYEES_FREQUENT = 'dashboard/late-employees/frequent';
// Vaqtinchalik buyruqlar (kadr kiritadigan ta'til/kasallik… — v2 TempOrdersPage).
export const WORK_LEAVES_HR_LIST = 'work-leaves/hr-list';
export const WORK_LEAVES_HR_CREATE = 'work-leaves/hr-create';
export const WORK_LEAVES_PART_TIME_EMPLOYEES = 'work-leaves/part-time-employees';
// Ijro intizomi — topshiriqlar va muddatlar (web v2 IjroPage).
export const TASKS_OVERDUE = 'tasks-overdue';
// Topshiriqlar xronologiyasi — a main job with a tree of jobs (web v2 /topshiriqlar-xronologiyasi).
export const TASK_CHRONOLOGY = 'task-chronology';
export const TASK_CHRONOLOGY_ITEM = (id: number) => `task-chronology/${id}`;
export const CHRONO_STEP = (id: number) => `task-chronology/steps/${id}`;
export const CHRONO_EXTENSION = (id: number) => `task-chronology/extension-requests/${id}`;
export const CHRONO_FILE_VIEWER_CONFIG = (id: number) => `task-chronology/attachments/${id}/viewer-config`;

// ── W4 Xodimlar ──────────────────────────────────────────────────────────────
export const REGISTRATION_ME = 'registrations/me';
export const MODULE_RESPONSIBLES = 'module-responsibles';
export const MODULE_RESPONSIBLE = (id: number) => `module-responsibles/${id}`;
export const EMPLOYEES_QUALITY = 'employees/quality';
export const STAFF_POSITIONS = 'staff-positions';
export const STAFF_POSITIONS_SUMMARY = 'staff-positions/summary';
export const STAFF_POSITIONS_ISSUES = 'staff-positions/issues';
export const STAFF_POSITION = (id: number) => `staff-positions/${id}`;
export const STAFF_POSITION_CHANGES = (id: number) => `staff-positions/${id}/changes`;
export const STAFF_POSITION_CLOSE = (id: number) => `staff-positions/${id}/close`;
export const STAFF_POSITION_REOPEN = (id: number) => `staff-positions/${id}/reopen`;
export const HIERARCHIES = 'hierarchies';
export const DEPARTMENT = (id: number) => `departments/${id}`;
export const DEPARTMENT_CLOSE = (id: number) => `departments/${id}/close`;
export const DEPARTMENT_REOPEN = (id: number) => `departments/${id}/reopen`;
export const JOB_POSITION = (id: number) => `job-positions/${id}`;

// ── W5 Ish va rivojlanish ──
export const VIDEO_GUIDES = 'video-guides';
export const SERVICE_REQUESTS = 'service-requests';
export const SERVICE_REQUESTS_MY = 'service-requests/my';
export const SERVICE_REQUESTS_CATALOG = 'service-requests/catalog';
export const SERVICE_REQUEST = (id: number) => `service-requests/${id}`;
export const SERVICE_REQUEST_CANCEL = (id: number) => `service-requests/${id}/cancel`;
export const SERVICE_REQUEST_STATUS = (id: number) => `service-requests/${id}/status`;
export const WORK_PLANS = 'work-plans';
export const WORK_PLANS_SUMMARY = 'work-plans/summary';
export const WORK_PLAN = (id: number) => `work-plans/${id}`;
export const TRAININGS = 'trainings';
export const TRAININGS_SUMMARY = 'trainings/summary';
export const TRAINING = (id: number) => `trainings/${id}`;
export const LEARNING_META = 'learning/meta';
export const LEARNING_MY = 'learning/my';
export const LEARNING_COURSES = 'learning/courses';
export const LEARNING_ENROLLMENT = (id: number) => `learning/enrollments/${id}`;
// Learning center builder + player (backend 2026-11-17). Sections, curriculum,
// cover, view and quiz exist only on the new API — callers degrade on 404/405.
export const LEARNING_COURSE = (id: number) => `learning/courses/${id}`;
export const LEARNING_COURSE_ENROLL = (id: number) => `learning/courses/${id}/enroll`;
export const LEARNING_COURSE_ASSIGN = (id: number) => `learning/courses/${id}/assign`;
export const LEARNING_COURSE_ENROLLMENTS = (id: number) => `learning/courses/${id}/enrollments`;
export const LEARNING_COURSE_COVER = (id: number) => `learning/courses/${id}/cover`;
export const LEARNING_COURSE_SECTIONS = (id: number) => `learning/courses/${id}/sections`;
export const LEARNING_COURSE_CURRICULUM = (id: number) => `learning/courses/${id}/curriculum`;
export const LEARNING_COURSE_LESSONS = (id: number) => `learning/courses/${id}/lessons`;
export const LEARNING_COURSE_QUESTIONS = (id: number) => `learning/courses/${id}/questions`;
export const LEARNING_SECTION = (id: number) => `learning/sections/${id}`;
export const LEARNING_LESSON = (id: number) => `learning/lessons/${id}`;
export const LEARNING_QUESTION = (id: number) => `learning/questions/${id}`;
export const LEARNING_LESSON_VIEW = (enrollmentId: number, lessonId: number) =>
  `learning/enrollments/${enrollmentId}/lessons/${lessonId}/view`;
export const LEARNING_LESSON_COMPLETE = (enrollmentId: number, lessonId: number) =>
  `learning/enrollments/${enrollmentId}/lessons/${lessonId}/complete`;
export const LEARNING_LESSON_QUIZ = (enrollmentId: number, lessonId: number) =>
  `learning/enrollments/${enrollmentId}/lessons/${lessonId}/quiz`;
export const LEARNING_TEST = (enrollmentId: number) => `learning/enrollments/${enrollmentId}/test`;
export const INSPECTIONS = 'inspections';
export const INSPECTION = (id: number) => `inspections/${id}`;
// Sog'liq ko'rigi (hamshira, smena oldidan). `access` — can_check + nurse_branch_ids.
export const HEALTH_CHECKS = 'health-checks';
export const HEALTH_CHECKS_ACCESS = 'health-checks/access';
export const HEALTH_CHECKS_ROSTER = 'health-checks/roster';
export const HEALTH_CHECKS_BULK = 'health-checks/bulk-grade';
export const HEALTH_CHECKS_EXPIRING = 'health-checks/expiring';
export const HEALTH_CHECKS_RENEW = 'health-checks/renew';
export const HEALTH_CHECK = (id: number) => `health-checks/${id}`;
// Zoom — kompaniyaning umumiy litsenziyasi jadvali. `start` / `start-url` / `host-key`
// faqat mutatsiya bilan so'raladi va hech qachon keshlanmaydi (parolsiz host havolasi).
export const ZOOM_MEETINGS = 'zoom-meetings';
export const ZOOM_CONFIG = 'zoom-meetings/config';
export const ZOOM_LIVE = 'zoom-meetings/live';
export const ZOOM_AVAILABILITY = 'zoom-meetings/availability';
export const ZOOM_MEETING = (id: number) => `zoom-meetings/${id}`;
export const ZOOM_MEETING_APPROVE = (id: number) => `zoom-meetings/${id}/approve`;
export const ZOOM_MEETING_REJECT = (id: number) => `zoom-meetings/${id}/reject`;
export const ZOOM_MEETING_START = (id: number) => `zoom-meetings/${id}/start`;
export const ZOOM_MEETING_START_URL = (id: number) => `zoom-meetings/${id}/start-url`;
export const ZOOM_MEETING_HOST_KEY = (id: number) => `zoom-meetings/${id}/host-key`;
// Tibbiy ko'rik — butun tashkilot bo'yicha davriy ko'riklar reyestri (router `require_medical_enabled`).
// Filial — FILTR, cheklov emas. Eksport, ommaviy ko'rik, doktor/mutaxassislik boshqaruvi — web'da.
export const MEDICAL_EMPLOYEES = 'medical/employees';
export const MEDICAL_EMPLOYEE = (id: number) => `medical/employees/${id}`;
export const MEDICAL_SPECIALTIES = 'medical/specialties';
export const MEDICAL_CHECKUPS = 'medical/checkups';
export const MEDICAL_DICTATION = 'medical/dictation';
export const SANATORIUM_DICTATION = 'sanatorium/dictation';
export const MEDICAL_CHECKUP = (id: number) => `medical/checkups/${id}`;
export const MEDICAL_CHECKUP_FILES = (id: number) => `medical/checkups/${id}/files`;
export const MEDICAL_FILE = (id: number) => `medical/files/${id}`;
export const MEDICAL_ANNUAL_INDEX = 'medical/annual-index';
// Branch requests for a medical exam (HR sends, the clinic desk answers) + the campaigns the desk may pick.
export const MEDICAL_REQUESTS = 'medical/requests';
export const MEDICAL_REQUEST_ACTION = (id: number, action: 'accept' | 'reject' | 'cancel') => `medical/requests/${id}/${action}`;
export const MEDICAL_CAMPAIGNS = 'medical/campaigns';
// Reception desk (search / today / check-in).
export const MEDICAL_RECEPTION_SEARCH = 'medical/reception/search';
export const MEDICAL_RECEPTION_TODAY = 'medical/reception/today';
export const MEDICAL_RECEPTION_CHECK_IN = 'medical/reception/check-in';
// Head doctor: the pile, one visit and the decisions on it.
export const MEDICAL_HEAD_QUEUE = 'medical/head/queue';
export const MEDICAL_VISIT = (id: number) => `medical/visits/${id}`;
export const MEDICAL_VISIT_ACTION = (id: number, action: 'finalize' | 'send-back' | 'reopen') => `medical/visits/${id}/${action}`;
export const MEDICAL_STATION_SKIP = (stationId: number) => `medical/visit-stations/${stationId}/skip`;
// Hisobotlar — web v2 hisobot dvigateli (katalog serverda rol bo'yicha hal qilinadi; `run`
// JSON jadval qaytaradi, drill ham shu yo'l bilan) va ReportsPage'ning tayyor statistikasi.
export const REPORTS_CATALOG = 'reports/catalog';
export const REPORT_RUN = (code: string) => `reports/${code}/run`;
export const REPORT_OPTIONS = (code: string, param: string) => `reports/${code}/options/${param}`;
export const SERVICE_REQUEST_STATISTICS = 'service-requests/statistics';
export const DASHBOARD_DEPARTMENTS_EMPLOYEE_COUNT = 'dashboard/departments-employee-count';
export const DASHBOARD_KPI_MONTHLY_AVERAGE = 'dashboard/kpi-monthly-average';
export const DASHBOARD_CARDS_SUMMARY = 'dashboard/cards-summary';
export const DASHBOARD_TASK_EXECUTION_ATTENDANCE = 'dashboard/task-execution-attendance';
// Avtopark (web v2 VehiclesPage + VehicleProfilePage). Huquq — `vehicles/access` (yuqorida) va
// so'rov qatorining `can_*` bayroqlari. Xarita/GPS trek/kunlik tarix — web'da (native xarita yo'q).
export const VEHICLES = 'vehicles';
export const VEHICLE = (id: number) => `vehicles/${id}`;
export const VEHICLE_TRIPS = (id: number) => `vehicles/${id}/trips`;
export const VEHICLE_LIVE = (id: number) => `vehicles/${id}/live`;
export const VEHICLE_DRIVERS = 'vehicles/drivers';
export const VEHICLE_GPS_UNITS = 'vehicles/gps-units';
export const VEHICLE_REQUESTS = 'vehicles/requests';
export const VEHICLE_REQUEST_RESPOND = (id: number) => `vehicles/requests/${id}/respond`;
export const VEHICLE_REQUEST_APPROVE = (id: number) => `vehicles/requests/${id}/approve`;
export const VEHICLE_REQUEST_FINALIZE = (id: number) => `vehicles/requests/${id}/finalize`;
export const VEHICLE_FUEL_TYPES = 'vehicles/fuel-types';
export const VEHICLE_FUEL_TYPE = (id: number) => `vehicles/fuel-types/${id}`;
export const VEHICLE_FUEL_TYPE_APPROVE = (id: number) => `vehicles/fuel-types/${id}/approve`;
export const VEHICLE_FUEL_LOGS = 'vehicles/fuel-logs';
export const VEHICLE_VISITS = 'vehicles/visits';
export const VEHICLE_DRIVER_SCOPES = 'vehicles/driver-scopes';
export const VEHICLE_DRIVER_SCOPE = (id: number) => `vehicles/driver-scopes/${id}`;
// Tizim holati (web v2 SystemHealthPage + SystemOpsPanel) — faqat sayt master-admini
// (`_require_master_admin`). Avariya/tiklash rejimida ham `system/ops/*` ochiq qoladi.
export const SYSTEM_OPS_STATE = 'system/ops/state';
export const SYSTEM_OPS_DIAGNOSTICS = 'system/ops/diagnostics';
export const SYSTEM_OPS_INCIDENTS = 'system/ops/incidents';
export const SYSTEM_OPS_SHUTDOWN = 'system/ops/shutdown';
export const SYSTEM_OPS_RECOVERY_ENTER = 'system/ops/recovery/enter';
export const SYSTEM_OPS_RECOVERY_RUN = 'system/ops/recovery/run';
export const SYSTEM_OPS_RESUME = 'system/ops/resume';
// LMS integratsiyasi (web v2 LmsPage) — faqat sayt master-admini. API kalit HECH QACHON qaytmaydi
// (`has_api_key`); saqlashda bo'sh kalit = eskisi qoladi.
export const LMS_SETTINGS = 'lms/settings';
export const LMS_TEST = 'lms/test';
export const LMS_SYNC = 'lms/sync';
export const LMS_LOGS = 'lms/logs';
// Audit jurnali (web v2 AuditLogPage) — faqat o'qish. Ro'yxat server sahifalangan; `stats` toifalar
// soni (toifa filtrisiz); `online` — hozir tizimdagilar (Redis). Excel eksport — web'da.
export const AUDIT_LOGS = 'audit-logs';
export const AUDIT_LOGS_STATS = 'audit-logs/stats';
export const AUDIT_LOGS_ONLINE = 'audit-logs/online';
export const AUDIT_LOGS_ONLINE_HISTORY = 'audit-logs/online/history';
// Foydalanuvchilar (web v2 UsersPage): xodim hisoblari (`employees` + activate/deactivate), administrator
// hisoblari va kiosk (post) hisoblari — ikkalasi faqat admin/master-admin. «Parol yuborish» — server
// bir martalik parolni POCHTAGA jo'natadi, javobda parol YO'Q.
export const ADMINS = 'admins';
export const ADMIN = (id: number) => `admins/${id}`;
export const ADMIN_SEND_PASSWORD = (id: number) => `admins/${id}/send-password-email`;
export const EMPLOYEE_ACTIVATE = (id: number) => `employees/${id}/activate`;
export const EMPLOYEE_DEACTIVATE = (id: number) => `employees/${id}/deactivate`;
export const MULTI_MODAL_USERS = 'multi-modal-users';
export const MULTI_MODAL_USER = (id: number) => `multi-modal-users/${id}`;
export const MULTI_MODAL_USER_SEND_PASSWORD = (id: number) => `multi-modal-users/${id}/send-password-email`;
// Ro'yxatdan o'tish arizalari (web v2 RegistrationsPage) — `require_system_admin` (admin hisobi,
// master-admin, AKT xodimi; filial doirasi serverda). Holat filtri faqat pending|approved|rejected.
export const REGISTRATIONS = 'registrations';
export const REGISTRATION_APPROVE = (id: number) => `registrations/${id}/approve`;
export const REGISTRATION_REJECT = (id: number) => `registrations/${id}/reject`;
// Talent reserve, the department head's side only.
export const TALENT_ACCESS = 'talent-reserve/access';
export const TALENT_MY_REFERRALS = 'talent-reserve/referrals/my';
export const TALENT_REFERRAL_DECISION = (id: number) => `talent-reserve/referrals/${id}/decision`;
export const TALENT_CANDIDATE = (userId: number) => `talent-reserve/${userId}`;
// Filiallar va manzillar (web v2 BranchesPage). Ro'yxat har qanday xodimga ochiq; yaratish/o'chirish —
// `require_roles("admin","master-admin")`, tahrir — filial egaligi; «Hik'ga yuborish» navbatga qo'yiladi.
// Manzillar — `require_system_admin`, AKT xodimi o'z filiali doirasida (server majburlaydi).
export const ORGANIZATION_BRANCH = (id: number) => `organization-branches/${id}`;
export const ORGANIZATION_BRANCH_SYNC_HIK = (id: number) => `organization-branches/${id}/sync-employees-to-hik`;
// Tabel sozlamalari (web v2 TabelSettingsPage). Yozuvlar — filial egaligi (`assert_branch_admin`);
// rahbar qo'shish/o'chirish — global rollar yoki filialning direktor / AKT rahbari (`admin_roles_only`).
// Rahbarni o'chirishda `?role=` — faqat o'sha rol olinadi (xodimda bir necha rol bo'lishi mumkin).
export const ORGANIZATION_BRANCH_LEADER = (id: number, employeeId: number) =>
  `organization-branches/${id}/leaders/${employeeId}`;
export const ORGANIZATION_BRANCH_TABEL_TEMPLATE = (id: number) => `organization-branches/${id}/tabel-template`;
// Tabel blanki konstruktori (2026-11-17): ustunlar katalogi, xlsx namuna (saqlamaydi) va filial shabloni sifatida yaratish.
// Eski server bu yo'llarni bilmaydi (`{pk}` marshruti 422 qaytaradi) — konstruktor faqat katalog o'qilsa ko'rinadi.
export const ORGANIZATION_BRANCH_TABEL_TEMPLATE_COLUMNS = 'organization-branches/tabel-template-columns';
export const ORGANIZATION_BRANCH_TABEL_TEMPLATE_SAMPLE = 'organization-branches/tabel-template-sample';
export const ORGANIZATION_BRANCH_TABEL_TEMPLATE_BUILD = (id: number) =>
  `organization-branches/${id}/tabel-template/build`;
export const ORGANIZATION_BRANCH_LOGO = (id: number) => `organization-branches/${id}/logo`;
export const ORGANIZATION_BRANCH_DOC_TEMPLATE = (id: number, docType: string) =>
  `organization-branches/${id}/document-template/${docType}`;
// Filial devonxonasi keyingi hujjatga beradigan ro'yxat raqami — faqat ko'rish, hech narsa band qilinmaydi.
export const LETTER_NEXT_REG_NUMBER = 'letters/next-registration-number';
export const LOCATION = (id: number) => `locations/${id}`;
// Turniketlar (web v2 TurnstilesPage). Ro'yxat har qanday xodimga ochiq va `event_token` /
// `rtsp_stream_url` ni QAYTARMAYDI; yozish, eshiklar, ISAPI terminallari — `require_system_admin`
// (AKT xodimi o'z filiali doirasida). HikCentral to'liq sinxroni (`hik-sync` POST) — faqat global admin.
// ISAPI terminal paroli hech qaysi javobda yo'q.
export const TURNSTILES = 'turnstiles';
export const TURNSTILE = (id: number) => `turnstiles/${id}`;
export const TURNSTILE_DOORS = 'turnstile-doors';
export const TURNSTILE_DOOR = (id: number) => `turnstile-doors/${id}`;
export const ISAPI_DEVICES = 'isapi-devices';
export const ISAPI_DEVICE_CREDENTIALS = (id: number) => `isapi-devices/${id}/credentials`;
export const ISAPI_DEVICE_TEST = (id: number) => `isapi-devices/${id}/test`;
export const ISAPI_DEVICE_POLL = (id: number) => `isapi-devices/${id}/poll`;
export const ISAPI_DEVICE_SYNC_EMPLOYEES = (id: number) => `isapi-devices/${id}/sync-employees`;
export const ISAPI_DEVICE_UNKNOWN_USERS = (id: number) => `isapi-devices/${id}/unknown-users`;
export const HIK_SYNC_ACCESS_LISTS = 'hik-sync/access-lists';
export const HIK_SYNC_DEVICES = 'hik-sync/devices';
export const HIK_SYNC_DOORS = 'hik-sync/doors';
// Qo'shimcha maydonlar (web v2 CustomFieldsPage, TZ 4.2.6): guruh (kartochkadagi bo'lim) va ichidagi
// maydonlar. Ta'rif o'qish — logingan har kim; yaratish/tahrir/o'chirish — `require_structure_manager`
// (master-admin, admin hisobi, kadr). Guruh/maydon o'chirilsa unga kiritilgan qiymatlar ham o'chadi.
export const CUSTOM_FIELDS_META = 'custom-fields/meta';
export const CUSTOM_FIELD_GROUPS = 'custom-fields/groups';
export const CUSTOM_FIELD_GROUP = (id: number) => `custom-fields/groups/${id}`;
export const CUSTOM_FIELDS = 'custom-fields/fields';
export const CUSTOM_FIELD = (id: number) => `custom-fields/fields/${id}`;
// Ma'lumotnomalar (web v2 DictionariesPage, TZ 4.2.5): o'qish — barcha rollar; yozish —
// `require_structure_manager`. Tashqi manbali (filiallar, bo'limlar, lavozimlar) va tizim (o'zgarmas)
// ma'lumotnomalari faqat o'qiladi. Yozuv o'chirilishidan oldin `usage` — qayerda ishlatilyapti.
export const DICTIONARIES = 'dictionaries';
export const DICTIONARIES_SYNC = 'dictionaries/sync-catalog';
export const DICTIONARY_ENTRIES = (code: string) => `dictionaries/${code}/entries`;
export const DICTIONARY_ENTRY = (id: number) => `dictionaries/entries/${id}`;
export const DICTIONARY_ENTRY_USAGE = (id: number) => `dictionaries/entries/${id}/usage`;

// Ruxsat so'rovini qayta ochish (Verifix «reset») — v2 useLeaveMutations.reopen.
export const WORK_LEAVE_REOPEN = (id: number) => `work-leaves/${id}/reopen`;
// «Mening jamoam» — rahbarning odamlari va kun holati (v2 MyTeamPage, server my_team).
export const EMPLOYEES_MY_TEAM = 'employees/my-team';

// Telefondan «Keldim / Ketdim» — kadr qo'ygan xizmat safaridagi xodim (backend 2026-10-06,
// mob1checkin2trip3). Belgi davomatga virtual «Mobil ilova» qurilmasidagi hodisa bo'lib tushadi.
export const MOBILE_CHECKINS = 'mobile-checkins';
export const MOBILE_CHECKINS_ME = 'mobile-checkins/me';
export const MOBILE_CHECKINS_ME_STATUS = 'mobile-checkins/me/status';
export const MOBILE_CHECKIN_DETAIL = (id: number) => `mobile-checkins/${id}`;
export const MOBILE_CHECKIN_CANCEL = (id: number) => `mobile-checkins/${id}/cancel`;
// Kadr: bir nechta xodimga bir xil sana oralig'ida xizmat safari (vaqtinchalik buyruq).
export const WORK_LEAVES_HR_BULK_CREATE = 'work-leaves/hr-bulk-create';

// Tibbiy ko'rik (davriy tibbiy ko'rik kuni) — xodimning o'z yo'llari (modul darvozasidan tashqari)
// va shifokor ish joyi (`/medical/*`). Qarang: features/medicalExam.
export const MEDICAL_ME_QR = 'employees/me/medical-qr';
export const MEDICAL_ME_VISIT = 'employees/me/medical-visit';
export const MEDICAL_ME_QUEUE_JOIN = 'employees/me/medical-queue/join';
export const MEDICAL_ME_CHECKUPS = 'employees/me/medical-checkups';
export const MEDICAL_QR_RESOLVE = 'medical/qr/resolve';
export const MEDICAL_QUEUE = 'medical/queue';
/** People the calling doctor has received (staff and invited doctors alike). */
export const MEDICAL_MY_PATIENTS = 'medical/my-patients';
export const MEDICAL_STATION_STATUS = (stationId: number) => `medical/visit-stations/${stationId}/status`;

// ── Sanatorium («Energetiklar sihatgohi») staff API ──
export const SANATORIUM_DASHBOARD = 'sanatorium/dashboard';
export const SANATORIUM_AVAILABILITY = 'sanatorium/availability';
export const SANATORIUM_STAYS = 'sanatorium/stays';
export const SANATORIUM_STAY_CHECK_IN = (id: number) => `sanatorium/stays/${id}/check-in`;
export const SANATORIUM_STAY_CHECK_OUT = (id: number) => `sanatorium/stays/${id}/check-out`;
export const SANATORIUM_STAY_EARLY_LEAVE = (id: number) => `sanatorium/stays/${id}/early-leave`;
export const SANATORIUM_STAY_UNDO = (id: number) => `sanatorium/stays/${id}/undo`;
export const SANATORIUM_GUESTS = 'sanatorium/guests';
export const SANATORIUM_GUEST = (id: number) => `sanatorium/guests/${id}`;
export const SANATORIUM_QR_RESOLVE = 'sanatorium/qr/resolve';
export const SANATORIUM_REQUESTS = 'sanatorium/requests';
export const SANATORIUM_REQUEST_ACCEPT = (id: number) => `sanatorium/requests/${id}/accept`;
export const SANATORIUM_REQUEST_REJECT = (id: number) => `sanatorium/requests/${id}/reject`;
export const SANATORIUM_APPOINTMENTS = 'sanatorium/appointments';
export const SANATORIUM_APPOINTMENT_FINISH = (id: number) => `sanatorium/appointments/${id}/finish`;
export const SANATORIUM_APPOINTMENT_DRAFT = (id: number) => `sanatorium/appointments/${id}/draft`;
export const SANATORIUM_VISIT_DRAFTS = 'sanatorium/visit-drafts';
export const SANATORIUM_APPOINTMENT_REFERRALS = (id: number) => `sanatorium/appointments/${id}/referrals`;
export const SANATORIUM_APPOINTMENT_CALL = (id: number) => `sanatorium/appointments/${id}/call`;
export const SANATORIUM_APPOINTMENT_POSTPONE = (id: number) => `sanatorium/appointments/${id}/postpone`;
export const SANATORIUM_APPOINTMENT_START = (id: number) => `sanatorium/appointments/${id}/start`;
export const SANATORIUM_APPOINTMENT_RESTORE = (id: number) => `sanatorium/appointments/${id}/restore`;
export const SANATORIUM_APPOINTMENTS_MISSED = 'sanatorium/appointments/missed';
export const SANATORIUM_QUEUE_BOARD = 'sanatorium/queue-board';
export const SANATORIUM_QUEUE_SCREENS = 'sanatorium/queue-board/screens';
export const SANATORIUM_QUEUE_SCREEN = (id: number) => `sanatorium/queue-board/screens/${id}`;
export const SANATORIUM_QUEUE_SCREEN_LINK = (id: number) => `sanatorium/queue-board/screens/${id}/link`;
export const SANATORIUM_TREATMENT_LINE = (kind: 'course' | 'session', id: number, action: 'call' | 'postpone' | 'restore') => `sanatorium/treatments/${kind}/${id}/${action}`;
export const SANATORIUM_TREATMENTS_MISSED = 'sanatorium/treatments/missed';
export const SANATORIUM_MY_PROCEDURES = 'sanatorium/my-procedures';
export const SANATORIUM_MY_PROCEDURE = (id: number) => `sanatorium/my-procedures/${id}`;
export const SANATORIUM_MY_PHRASES = 'sanatorium/my-phrases';
export const SANATORIUM_MY_PHRASE = (id: number) => `sanatorium/my-phrases/${id}`;
export const SANATORIUM_MY_PHRASE_USE = (id: number) => `sanatorium/my-phrases/${id}/use`;
export const SANATORIUM_PROCEDURES_BULK = 'sanatorium/procedures/bulk';
export const SANATORIUM_PROCEDURES_SCAN = 'sanatorium/procedures/scan';
export const SANATORIUM_PROCEDURE_TICK = (id: number) => `sanatorium/procedures/${id}/tick`;
export const SANATORIUM_PROCEDURES_ASSIGN = 'sanatorium/procedures/assign';
export const SANATORIUM_PROCEDURES_ASSIGN_CHECK = 'sanatorium/procedures/assign/check';
export const SANATORIUM_PROCEDURES_DOCTOR_DAY = 'sanatorium/procedures/doctor-day';
export const SANATORIUM_STAFF_LINK = 'sanatorium/telegram/staff-link';
export const SANATORIUM_MENU_COPY = 'sanatorium/menu/copy';
export const SANATORIUM_GUEST_LAST_STAY = (id: number) => `sanatorium/guests/${id}/last-stay`;
export const SANATORIUM_WEEKLY_SUMMARY = 'sanatorium/weekly-summary';
export const SANATORIUM_GUEST_MEDICAL_HISTORY = (id: number) => `sanatorium/guests/${id}/medical-history`;
export const SANATORIUM_STAY_ANAMNESIS = (id: number) => `sanatorium/stays/${id}/anamnesis`;
export const SANATORIUM_STAY_CONCLUSION = (id: number) => `sanatorium/stays/${id}/conclusion`;
export const SANATORIUM_CONCLUSIONS = 'sanatorium/conclusions';
export const SANATORIUM_PROCEDURE_NAMES = 'sanatorium/procedure-names';
export const SANATORIUM_GUIDE = 'sanatorium/guide';
export const SANATORIUM_STAY_CARE_PATH = (id: number) => `sanatorium/stays/${id}/care-path`;
export const SANATORIUM_APPOINTMENT_REFER = (id: number) => `sanatorium/appointments/${id}/refer`;
export const SANATORIUM_APPOINTMENT_NOTIFIED = (id: number) => `sanatorium/appointments/${id}/nurse-notified`;
export const SANATORIUM_PROCEDURES = 'sanatorium/procedures';
export const SANATORIUM_PROCEDURE = (id: number) => `sanatorium/procedures/${id}`;
export const SANATORIUM_SPECIALTIES = 'sanatorium/specialties';
export const SANATORIUM_STAFF = 'sanatorium/staff';
export const SANATORIUM_MENU = 'sanatorium/menu';
export const SANATORIUM_KITCHEN_COUNTS = 'sanatorium/kitchen/counts';
export const SANATORIUM_KITCHEN_DAY = 'sanatorium/kitchen/day';
export const SANATORIUM_SETTINGS = 'sanatorium/settings';
export const SANATORIUM_SPECIALTY = (id: number) => `sanatorium/specialties/${id}`;
export const SANATORIUM_STAFF_ONE = (id: number) => `sanatorium/staff/${id}`;
export const SANATORIUM_STAFF_CANDIDATES = 'sanatorium/staff/candidates';
export const SANATORIUM_ROOMS = 'sanatorium/rooms';
export const SANATORIUM_ROOM = (id: number) => `sanatorium/rooms/${id}`;
export const SANATORIUM_GUEST_CREDENTIALS = (id: number) => `sanatorium/guests/${id}/credentials`;
export const SANATORIUM_GUEST_MERGE = (id: number) => `sanatorium/guests/${id}/merge`;
export const SANATORIUM_FAMILIES = 'sanatorium/families';
export const SANATORIUM_FAMILY = (id: number) => `sanatorium/families/${id}`;
export const SANATORIUM_FAMILY_MEMBERS = (id: number) => `sanatorium/families/${id}/members`;
export const SANATORIUM_FAMILY_MEMBER = (id: number, guestId: number) => `sanatorium/families/${id}/members/${guestId}`;
export const SANATORIUM_STAY = (id: number) => `sanatorium/stays/${id}`;
export const SANATORIUM_STAY_CANCEL = (id: number) => `sanatorium/stays/${id}/cancel`;
export const SANATORIUM_STAY_PAYMENT = (id: number) => `sanatorium/stays/${id}/payment`;
export const SANATORIUM_APPOINTMENT = (id: number) => `sanatorium/appointments/${id}`;
export const SANATORIUM_GUEST_QR = (id: number) => `sanatorium/guests/${id}/qr.png`;

// ── «Dam olish kunlari tabeli» (rest-day work tabel) ──
export const WEEKEND_TABEL = 'weekend-tabel';
export const WEEKEND_TABEL_ENTRY = 'weekend-tabel/entry';
export const WEEKEND_TABEL_ASSIGN = 'weekend-tabel/assign';
export const WEEKEND_TABEL_ORDERS = 'weekend-tabel/orders';
export const WEEKEND_TABEL_IMPORT = 'weekend-tabel/import';
export const WEEKEND_TABEL_EXPORT = 'weekend-tabel/export';
export const SANATORIUM_ROOM_PHOTOS = (id: number) => `sanatorium/rooms/${id}/photos`;
export const SANATORIUM_ROOM_PHOTO = (id: number, photoId: number) => `sanatorium/rooms/${id}/photos/${photoId}`;
export const SANATORIUM_ROOM_PHOTO_ORDER = (id: number) => `sanatorium/rooms/${id}/photos/order`;
export const SANATORIUM_PUBLIC_ROOMS = 'sanatorium/public/rooms';

// ── Sanatorium sections, part 1 (switches, journey, location, territory, info, broadcasts,
// waitlist, housekeeping, transfers) ──
export const SANATORIUM_FEATURES = 'sanatorium/features';
export const SANATORIUM_JOURNEY_STAGES = 'sanatorium/journey/stages';
export const SANATORIUM_JOURNEY_STAGE = (id: number) => `sanatorium/journey/stages/${id}`;
export const SANATORIUM_JOURNEY_STAGES_ORDER = 'sanatorium/journey/stages/order';
export const SANATORIUM_JOURNEY_SETTINGS = 'sanatorium/journey/settings';
export const SANATORIUM_JOURNEY_BOARD = 'sanatorium/journey/board';
export const SANATORIUM_JOURNEY_STAY = (stayId: number) => `sanatorium/journey/stays/${stayId}`;
export const SANATORIUM_JOURNEY_STAY_STAGE = (stayId: number) => `sanatorium/journey/stays/${stayId}/stage`;
export const SANATORIUM_LOCATION = 'sanatorium/location';
export const SANATORIUM_TERRITORY = 'sanatorium/territory';
export const SANATORIUM_TERRITORY_PLAN = 'sanatorium/territory/plan';
export const SANATORIUM_TERRITORY_POIS = 'sanatorium/territory/pois';
export const SANATORIUM_TERRITORY_POI = (id: number) => `sanatorium/territory/pois/${id}`;
export const SANATORIUM_TERRITORY_POIS_ORDER = 'sanatorium/territory/pois/order';
export const SANATORIUM_INFO_SECTIONS = 'sanatorium/sections';
export const SANATORIUM_INFO_SECTION = (id: number) => `sanatorium/sections/${id}`;
export const SANATORIUM_INFO_SECTIONS_ORDER = 'sanatorium/sections/order';
export const SANATORIUM_INFO_SECTION_PHOTO = (id: number) => `sanatorium/sections/${id}/photo`;
export const SANATORIUM_BROADCASTS = 'sanatorium/broadcasts';
export const SANATORIUM_BROADCAST_AUDIENCES = 'sanatorium/broadcasts/audiences';
export const SANATORIUM_BROADCAST_PHOTO = 'sanatorium/broadcasts/photo';
export const SANATORIUM_BROADCAST = (id: number) => `sanatorium/broadcasts/${id}`;
export const SANATORIUM_WAITLIST = 'sanatorium/waitlist';
export const SANATORIUM_WAITLIST_ITEM = (id: number) => `sanatorium/waitlist/${id}`;
export const SANATORIUM_WAITLIST_CONVERT = (id: number) => `sanatorium/waitlist/${id}/convert`;
export const SANATORIUM_WAITLIST_CANCEL = (id: number) => `sanatorium/waitlist/${id}/cancel`;
export const SANATORIUM_HK_BOARD = 'sanatorium/housekeeping/board';
export const SANATORIUM_HK_MY_TASKS = 'sanatorium/housekeeping/my-tasks';
export const SANATORIUM_HK_TASKS = 'sanatorium/housekeeping/tasks';
export const SANATORIUM_HK_TASK = (id: number) => `sanatorium/housekeeping/tasks/${id}`;
export const SANATORIUM_HK_TASK_START = (id: number) => `sanatorium/housekeeping/tasks/${id}/start`;
export const SANATORIUM_HK_TASK_DONE = (id: number) => `sanatorium/housekeeping/tasks/${id}/done`;
export const SANATORIUM_HK_SETTINGS = 'sanatorium/housekeeping/settings';
export const SANATORIUM_ROOM_HK_STATUS = (id: number) => `sanatorium/rooms/${id}/hk-status`;
export const SANATORIUM_TRANSFERS = 'sanatorium/transfers';
export const SANATORIUM_TRANSFER_VEHICLES = 'sanatorium/transfers/vehicles';
export const SANATORIUM_TRANSFER = (id: number) => `sanatorium/transfers/${id}`;

// ── Sanatorium sections: packages, seasons, quote, paid services, organizations, documents,
// procedure schedule, diet, feedback, analytics ──
export const SANATORIUM_PACKAGES = 'sanatorium/packages';
export const SANATORIUM_PACKAGE = (id: number) => `sanatorium/packages/${id}`;
export const SANATORIUM_PACKAGES_REORDER = 'sanatorium/packages/reorder';
export const SANATORIUM_PACKAGE_PHOTO = (id: number) => `sanatorium/packages/${id}/photo`;
export const SANATORIUM_SEASONS = 'sanatorium/seasons';
export const SANATORIUM_SEASON = (id: number) => `sanatorium/seasons/${id}`;
export const SANATORIUM_QUOTE = 'sanatorium/quote';
export const SANATORIUM_SERVICES = 'sanatorium/services';
export const SANATORIUM_SERVICE = (id: number) => `sanatorium/services/${id}`;
export const SANATORIUM_SERVICES_REORDER = 'sanatorium/services/reorder';
export const SANATORIUM_SERVICE_PHOTO = (id: number) => `sanatorium/services/${id}/photo`;
export const SANATORIUM_SERVICE_SLOTS = (id: number) => `sanatorium/services/${id}/slots`;
export const SANATORIUM_SERVICE_ORDERS = 'sanatorium/service-orders';
export const SANATORIUM_SERVICE_ORDER = (id: number) => `sanatorium/service-orders/${id}`;
export const SANATORIUM_ORGANIZATIONS = 'sanatorium/organizations';
export const SANATORIUM_ORGANIZATION = (id: number) => `sanatorium/organizations/${id}`;
export const SANATORIUM_ORG_INVOICE = (id: number) => `sanatorium/organizations/${id}/invoice`;
export const SANATORIUM_ORG_INVOICE_FILE = (id: number) => `sanatorium/organizations/${id}/invoice/file`;
export const SANATORIUM_DOC_TEMPLATES = 'sanatorium/documents/templates';
export const SANATORIUM_DOC_TEMPLATE = (kind: string) => `sanatorium/documents/templates/${kind}`;
export const SANATORIUM_DOC_TEMPLATE_DOWNLOAD = (kind: string) => `sanatorium/documents/templates/${kind}/download`;
export const SANATORIUM_STAY_DOCUMENT = (id: number, kind: string) => `sanatorium/stays/${id}/documents/${kind}`;
export const SANATORIUM_PROCEDURE_ROOMS = 'sanatorium/procedure-rooms';
export const SANATORIUM_PROCEDURE_ROOM = (id: number) => `sanatorium/procedure-rooms/${id}`;
export const SANATORIUM_PROCEDURE_SCHEDULE = (procedureId: number) => `sanatorium/procedures/${procedureId}/schedule`;
export const SANATORIUM_SESSION_BOARD = 'sanatorium/procedure-sessions/board';
export const SANATORIUM_PROCEDURE_SESSION = (id: number) => `sanatorium/procedure-sessions/${id}`;
export const SANATORIUM_SESSION_CANCEL = (id: number) => `sanatorium/procedure-sessions/${id}/cancel`;
export const SANATORIUM_SESSION_MARK = (id: number) => `sanatorium/procedure-sessions/${id}/mark`;
export const SANATORIUM_DIETS = 'sanatorium/diets';
export const SANATORIUM_DIET = (id: number) => `sanatorium/diets/${id}`;
export const SANATORIUM_STAY_DIET = (id: number) => `sanatorium/stays/${id}/diet`;
export const SANATORIUM_KITCHEN_DIET_DAY = 'sanatorium/kitchen/diet-day';
export const SANATORIUM_KITCHEN_DIET_COUNTS = 'sanatorium/kitchen/diet-counts';
export const SANATORIUM_FEEDBACK = 'sanatorium/feedback';
export const SANATORIUM_FEEDBACK_SUMMARY = 'sanatorium/feedback/summary';
export const SANATORIUM_FEEDBACK_MINE = 'sanatorium/feedback/mine';
export const SANATORIUM_ANALYTICS = 'sanatorium/analytics';
export const SANATORIUM_ANALYTICS_EXPORT = 'sanatorium/analytics/export';
export const SANATORIUM_MANAGEMENT = 'sanatorium/management';
export const SANATORIUM_MANAGEMENT_EXPORT = 'sanatorium/management/export';
export const SANATORIUM_ME = 'sanatorium/me';

// ── Sanatorium simplification (2026-11-25): work queue, arrival wizard, route sheet, short actions ──
export const SANATORIUM_TODAY = 'sanatorium/today';
export const SANATORIUM_ARRIVAL_OPTIONS = 'sanatorium/arrivals/options';
export const SANATORIUM_ARRIVALS = 'sanatorium/arrivals';
export const SANATORIUM_STAY_EARLY_PREVIEW = (id: number) => `sanatorium/stays/${id}/early-leave/preview`;
export const SANATORIUM_STAY_ROUTE_SHEET = (id: number) => `sanatorium/stays/${id}/route-sheet`;
export const SANATORIUM_STAY_EXTEND = (id: number) => `sanatorium/stays/${id}/extend`;
export const SANATORIUM_STAY_MOVE = (id: number) => `sanatorium/stays/${id}/move`;
export const SANATORIUM_STAY_PAYMENTS = (id: number) => `sanatorium/stays/${id}/payments`;
export const SANATORIUM_STAY_NO_SHOW = (id: number) => `sanatorium/stays/${id}/no-show`;
export const SANATORIUM_STAYS_GROUP_CHECK_IN = 'sanatorium/stays/group-check-in';
export const SANATORIUM_STAYS_GROUP_CHECK_OUT = 'sanatorium/stays/group-check-out';
export const SANATORIUM_STAY_START_EXAM = (id: number) => `sanatorium/stays/${id}/start-exam`;
export const SANATORIUM_SETUP_STATUS = 'sanatorium/setup-status';
export const SANATORIUM_MY_GUESTS = 'sanatorium/my-guests';
export const SANATORIUM_DOCTOR_SLOTS = (staffId: number) => `sanatorium/doctors/${staffId}/slots`;
