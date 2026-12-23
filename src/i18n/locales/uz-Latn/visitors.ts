// Visitors (Mehmonlar) feature strings — list, detail, and create/edit form.
// uz-Latn is the source of truth; the other three locales must expose the exact
// same key set (parity test). Reuses common.* (cancel/save/delete/…) instead of
// re-declaring shared button labels.
export default {
  // ── List screen ─────────────────────────────────────────────────────────────
  listTitle: 'Mehmonlar',
  searchPlaceholder: 'Ism, tashkilot yoki qabul qiluvchi...',
  nameFallback: 'Mehmon',
  statusActive: 'Aktiv',
  statusInactive: 'Nofaol',
  // Web v2 statistika plitkalari (filtr ham).
  statTotal: 'Jami mehmonlar',
  statActive: 'Faol ruxsatnoma',
  statToday: 'Bugun kelganlar',
  statNever: 'Hech kelmagan',
  emptySearch: 'Hech narsa topilmadi',
  emptyList: "Mehmonlar yo'q",

  // ── Detail screen ───────────────────────────────────────────────────────────
  detailTitle: 'Mehmon',
  notFoundHint: "Bu mehmon yozuvi topilmadi — u o'chirilgan yoki sizga ko'rinmaydi. Ro'yxatni yangilang.",
  permitActive: 'Aktiv ruxsat',
  cardNo: 'Karta: {{value}}',
  qrDownload: 'Yuklab olish',
  qrShare: 'Ulashish',
  qrShareMessage: '{{name}} — QR kod',
  invite: {
    title: "Taklifnomalar",
    add: "Taklifnoma yaratish",
    empty: "Taklifnoma yo‘q",
    emptyHint: "Mehmon turniketdan o‘tishi uchun taklifnoma yarating.",
    from: "Boshlanishi",
    until: "Tugashi",
    note: "Izoh",
    rangeError: "Tugash vaqti boshlanishidan keyin bo‘lsin",
    created: "Taklifnoma yaratildi",
    makeQr: "QR yaratish",
    showQr: "QR ko‘rsatish",
    qrMade: "QR kod yaratildi",
    qrTitle: "Kirish QR kodi",
    qrHint: "Mehmon bu kodni turniketda yoki qorovulga ko‘rsatadi.",
    accept: "Mehmonni qabul qildim",
    accepted: "Mehmon qabul qilindi",
    finish: "Mehmon chiqib ketdi",
    finished: "Tashrif yakunlandi",
    deleted: "Taklifnoma o‘chirildi",
    state_open: "Ochiq",
    state_accepted: "Qabul qilingan",
    state_finished: "Yakunlangan",
    state_expired: "Muddati o‘tgan",
  },

  // Detail info rows
  fieldPhone: 'Telefon',
  fieldTelegram: 'Telegram',
  fieldPin: 'JSHSHIR',
  hostSection: 'Qabul qiluvchi',
  fieldHost: 'Xodim',
  fieldHostPhone: 'Ichki raqam',
  fieldBranch: 'Filial',
  permitSection: 'Ruxsat muddati',
  fieldValidFrom: 'Boshlanishi',
  fieldValidUntil: 'Tugashi',
  fieldLastVisit: 'Oxirgi tashrif',
  fieldVisitCount: 'Tashriflar soni',

  // Delete confirmation
  deleteTitle: "O'chirish",
  deleteConfirm: "Mehmonni o'chirishni xohlaysizmi?",
  deleteConfirmAction: "Ha, o'chirish",
  deleteError: "O'chirishda xatolik",

  // ── Form screen ─────────────────────────────────────────────────────────────
  editTitle: 'Mehmonni tahrirlash',
  createTitle: 'Yangi mehmon',

  // Photo
  photoReplace: 'Rasmni almashtirish',
  photoUpload: 'Rasm yuklash',
  photoHint: "Rasm bo'lsa, terminal yuzni tanib kiritadi. Bo'lmasa — QR orqali.",
  photoPermTitle: 'Ruxsat kerak',
  photoPermMessage: 'Rasm tanlash uchun galereyaga ruxsat bering.',
  photoRejectedTitle: 'Rasm qabul qilinmadi',
  photoRejectedMessage: 'Terminal yuzni tanimadi. Boshqa rasm tanlang.',

  // Field labels
  labelName: 'F.I.SH',
  labelOrg: 'Tashkilot nomi',
  labelPosition: 'Lavozim',
  labelTelegram: 'Telegram',
  labelPhone: 'Telefon raqami',
  placeholderName: 'Azimov Jasur Shamsiyevich',
  placeholderOrg: "O'zbekiston Milliy Banki",
  placeholderPosition: 'Bosh mutaxassis',
  placeholderTelegram: 'jasur_azimov',
  placeholderPhone: '+998 90 123 45 67',

  // Date range
  dateGroupLabel: 'Kelish — Ketish vaqti',
  dateFrom: 'Kelish',
  dateUntil: 'Ketish',
  dateHint: "Ushbu muddatda mehmon kirish huquqiga ega bo'ladi.",
  fromPickerTitle: 'Kelish vaqti',
  untilPickerTitle: 'Ketish vaqti',

  // Validation / errors
  nameRequired: 'Ism-sharif kiritilishi shart',
  untilBeforeFrom: "Ketish vaqti kelish vaqtidan keyin bo'lishi kerak",
  dateUnbounded: 'Cheklanmagan',
  modeExternal: 'Tashqi mehmon',
  modeEmployee: 'Tizimdagi xodim',
  pickEmployee: 'Xodimni tanlang',
  pickEmployeeFirst: 'Avval tizimdagi xodimni tanlang',

  // Several guests in one go
  addExternal: "Yana tashqi mehmon",
  addEmployee: "Yana tizimdagi xodim",
  addHint: "Hammasi bir vaqtga yoziladi, har biriga alohida QR-kod beriladi.",
  addLimit: "Bir martada ko'pi bilan {{count}} ta mehmon qo'shiladi.",
  saveN: "{{count}} ta mehmonni saqlash",
  guestRemove: "Ro'yxatdan olib tashlash",
  createdTitle: "{{count}} ta mehmon qo'shildi",
  createdHint: "Har bir mehmonga o'zining QR-kodini yuboring.",
  qrMissing: "QR-kod hali tayyor emas",
  saveNoAnswer: "Serverdan javob kelmadi. Qayta saqlashdan oldin mehmon ro'yxatga tushgan-tushmaganini tekshiring.",
} as const;
