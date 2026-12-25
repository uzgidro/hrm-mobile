// Employees feature strings — the list (EmployeesListScreen), the profile
// detail (EmployeeDetailScreen) and the per-employee attendance calendar
// (EmployeeCalendarScreen). uz-Latn is the source of truth; the other three
// locales must expose the exact same key set (parity test).
//
// Web-parity note: gender/marital-status VALUES arrive from the API as domain
// codes (1/2, single/married/…). The codes stay as keys — only the display
// labels are localized. Reuses common.* where a label already exists there.
export default {
  // ── List screen ─────────────────────────────────────────────────────────────
  listTitle: 'Xodimlar',
  subordinatesTitle: "Bo'ysunuvchilar",
  searchPlaceholder: "Ism, lavozim, bo'lim...",
  filterAllDepartments: 'Barcha bo\'limlar',
  filterAllPositions: 'Barcha lavozimlar',
  notFound: 'Topilmadi',
  empty: "Xodimlar yo'q",
  accessTitle: 'Xodimlar',

  // ── Detail screen ───────────────────────────────────────────────────────────
  detailTitle: "Ma'lumotnoma",
  detailNotFound: "Ma'lumot topilmadi",
  noEmployeeCard: "Bu hisobda xodim kartasi yo'q",
  noEmployeeCardHint: "Ma'lumotnoma xodimlar uchun — administrator va post hisoblarida shaxsiy karta bo'lmaydi.",
  razryadOwn: 'shaxsiy',
  razryadFromTitle: 'lavozim bo‘yicha',
  attendance: 'Davomat',
  presentToDate: 'hozirgi kungacha',

  // Gender (keyed by API numeric code — codes are NOT translated)
  gender: {
    1: 'Erkak',
    2: 'Ayol',
  },
  // Marital status (keyed by API code — codes are NOT translated)
  marital: {
    single: 'Turmush qurmagan',
    married: 'Turmush qurgan',
    divorced: 'Ajrashgan',
    widowed: 'Beva',
  },
  // Short weekday labels for the "working days" row (keyed by dayjs day() index)
  dayShort: {
    0: 'Du',
    1: 'Se',
    2: 'Chor',
    3: 'Pay',
    4: 'Ju',
    5: 'Sha',
    6: 'Ya',
  },

  // Detail section titles
  section: {
    personal: "Shaxsiy ma'lumotlar",
    contact: "Kontakt ma'lumotlari",
    work: "Ish ma'lumotlari",
    documents: 'Hujjatlar',
    experience: 'Mehnat tajribasi',
    education: "Ta'lim",
  },
  // Detail info-row labels
  field: {
    birthDate: "Tug'ilgan sana",
    gender: 'Jinsi',
    nationality: 'Millati',
    marital: 'Oilaviy holati',
    address: 'Manzil',
    phone: 'Telefon',
    internalPhone: 'Ichki telefon',
    email: 'Email',
    department: "Bo'lim",
    position: 'Lavozim',
    razryad: 'Razryad',
    hireDate: 'Ishga kirgan sana',
    workHours: 'Ish soati',
    lunch: 'Tushlik',
    workDays: 'Ish kunlari',
    supervisor: 'Rahbar',
    pinfl: 'PINFL',
    inn: 'INN',
    passport: 'Pasport',
    passportIssuedBy: 'Pasport berilgan joy',
    jshshir: 'JSHSHIR',
    pensionAccount: 'Pensiya hisob raqami',
  },

  // ── Calendar screen ─────────────────────────────────────────────────────────
  entry: 'kirish',
  exit: 'chiqish',
  scheduleTitle: 'Ish jadvali',
  workDay: 'ish kuni',
  break: 'tanaffus',
  logTitle: 'Qaydnoma',
  logEmpty: "Ro'yxat bo'sh",
  monthlyStats: 'Oylik statistika',
  missed: 'kelinmadi',
  remaining: 'qoldi',
  hours_one: '{{count}} soat',
  hours_other: '{{count}} soat',
  perPlan: 'rejaga muvofiq',
  documents: {
    title: 'Xodim hujjatlari',
    empty: 'Skan yuklanmagan',
    add: 'Skan yuklash',
    open: 'Ochish',
    openFailed: 'Faylni ochib bo‘lmadi',
    uploaded: 'Skan yuklandi',
    cameraDenied: 'Kameraga ruxsat berilmagan',
    pickFailed: 'Faylni tanlab bo‘lmadi',
    hint: 'PDF yoki rasm, 20 MB gacha',
    takePhoto: 'Suratga olish',
    chooseFile: 'Fayl tanlash',
    kind: {
      passport: 'Pasport',
      diploma: 'Diplom',
      certificate: 'Sertifikat',
      military: 'Harbiy hujjat',
      other: 'Boshqa',
    },
  },
  account: {
    password: 'Parolni yangilash',
    passwordQuestion: '{{name}} parolini yangilaysizmi?',
    passwordExplain: 'Tizim 8 belgili murakkab parol yaratadi. Eski parol darhol ishlamay qoladi.',
    mailTo: 'Yangi parol shu pochtaga yuboriladi: {{email}}',
    currentPassword: 'Joriy parolingiz',
    passwordConfirm: 'Ha, yangilash',
    passwordError: 'Parol yangilanmadi',
    newPassword: '{{name}} uchun yangi parol',
    copy: 'Nusxalash',
    copied: 'Parol nusxalandi',
    copyFailed: 'Nusxalab bo‘lmadi',
    issuedHint: 'Parol shu oynada faqat bir marta ko‘rinadi. Xodim birinchi kirishda uni o‘zi almashtiradi.',
    mail: {
      noEmail: 'Xodimning pochtasi kiritilmagan, yangi parolni xodimga o‘zingiz yetkazing',
      notQueued: 'Xat navbatga qo‘yilmadi, parolni xodimga o‘zingiz yetkazing',
      sent: 'Yangi parol {{email}} pochtasiga yuborildi',
      failed: 'Xat yuborilmadi, parolni xodimga o‘zingiz yetkazing',
      superseded: 'Parol yana yangilangani uchun bu xat bekor qilindi',
      unknown: 'Xat holati aniqlanmadi, parolni xodimga o‘zingiz yetkazing',
      sending: 'Xat {{email}} pochtasiga yuborilmoqda…',
    },
    turnstileSend: 'Turniketga yuborish',
    turnstileTitle: 'Turniketga qayta yuborish',
    turnstileConfirm: '{{name}} turniketga qaytadan yoziladi: yuz va kirish ruxsati yangidan yuboriladi.',
    turnstileDone: '{{name}} turniketga yuborildi',
    turnstileError: 'Turniketga yuborilmadi',
    unsyncedTitle: 'Turniketga yozilmagan xodimlar',
    unsyncedHint: 'Rasmi bor, lekin turniketga hali yozilmagan faol xodimlar.',
    unsyncedEmpty: 'Turniketga yozilmagan xodim yo‘q',
    unsyncedShown: '{{total}} tadan {{shown}} tasi ko‘rsatilgan',
    unsyncedSend: 'Yuborish',
    noPinfl: 'JShShIR yo‘q',
  },
} as const;
