// Attendance feature: the team dashboard (TeamScreen) and the day-detail
// breakdown (AttendanceDetailScreen). Reuses common.* for shared labels
// (common.all → "Barchasi") instead of re-declaring them here.
//
// `status.*` keys are keyed by the API status CODE (pending, approved, …) — the
// codes stay as keys (web parity: never translate enum values), only the labels
// are localized. Several codes map to the same label (pending/yuborildi, etc.).
export default {
  title: 'Davomat',
  teamTitle: 'Xodimlar',
  onlySubordinates: "Faqat bo'ysunuvchilar",
  onlySubordinatesTeam: "Faqat bo'ysunuvchilar ko'rsatilmoqda",

  // Detail screen — status sections
  section: {
    present: 'Keldi',
    late: 'Kechikkan',
    onLeave: 'Boshqa sabab',
    absent: 'Kelmagan',
  },
  sectionEmpty: {
    present: "Kelgan xodim yo'q",
  },

  // Donut legend labels (lowercase, shown under counts)
  legend: {
    present: 'keldi',
    late: 'kechikkan',
    absent: 'kelmagan',
    onLeave: 'boshqa sabab',
    onLeaveTeam: 'boshqa sabab',
  },
  clearFilter: 'tozalash uchun bosing',
  searchPlaceholder: "Xodim, lavozim yoki bo'lim…",
  scopeBranch: "Butun filial",
  scopeDepartment: "Mening bo'limim",
  tabMine: "Mening tabelim",
  tabTeam: "Jamoa",
  tabLive: "Keldi-ketdi",
  tabStaff: "Xodimlar",
  showAll: "Barchasini ko'rsatish",
  allEmployees: 'Barcha xodimlar',

  // Leave-type fallbacks (when the record has no explicit type)
  leaveFallback: 'Ruxsat',
  requestFallback: "So'rov",

  // Team dashboard cards
  details: 'Tafsilotlar',
  requestsTitle: "So'rovlar",
  noRequests: "So'rovlar yo'q",
  createRequest: "So'rov yaratish",
  noEmployees: "Xodimlar yo'q",
  birthdaysTitle: "Tug'ilgan kunlar",
  birthdayToday: 'Bugun!',

  // Work-leave request statuses (keyed by API code — codes are NOT translated)
  status: {
    pending: 'Kutilmoqda',
    approved: 'Tasdiqlangan',
    rejected: 'Rad etildi',
  },

  // Kun tanlash va dam olishdagilar (v2 MyTeamPage / DashboardPage — hisobga kirmaydi)
  today: 'Bugun',
  prevDay: 'Oldingi kun',
  nextDay: 'Keyingi kun',
  dayOffTitle: 'Dam olishda',
  dayOffCount_one: '{{count}} kishi dam olishda',
  dayOffCount_other: '{{count}} kishi dam olishda',
  manual: {
    open: 'Davomatni tuzatish',
    title: 'Davomatni qo‘lda tuzatish',
    warning: 'Tuzatish turniket ma’lumoti ustidan qo‘llanadi. Turniket yozuvlari o‘chirilmaydi, tuzatishni istalgan vaqtda bekor qilish mumkin.',
    locked: '{{from}} – {{to}} davri yopilgan, bu kunni o‘zgartirib bo‘lmaydi',
    date: 'Sana',
    replaces: 'Bu kunga tuzatish bor, saqlasangiz almashtiriladi',
    dayType: 'Kun turi',
    checkIn: 'Kelish vaqti',
    checkOut: 'Ketish vaqti',
    comment: 'Izoh',
    commentPlaceholder: 'Masalan: kasallik varaqasi, 12-son buyruq',
    reason: {
      turnstile: 'Texnik nosozlik (turniket ishlamadi)',
      trip: 'Xizmat safari',
      event: 'Tadbir / majlis',
      power: 'Elektr uzilishi',
      sick: 'Kasallik varaqasi',
    },
    existing: 'Kiritilgan tuzatishlar',
    none: 'Bu xodimga hali tuzatish kiritilmagan.',
    saved: 'Davomat tuzatildi',
    removed: 'Tuzatish olib tashlandi',
    removeTitle: 'Tuzatishni bekor qilish',
    removeConfirm: '{{date}}: turniket ma’lumoti qaytariladi.',
    error: {
      time: 'Kelish va ketish vaqtini SS:DD ko‘rinishida kiriting',
      order: 'Ketish vaqti kelish vaqtidan keyin bo‘lishi kerak',
      future: 'Kelajak sanaga tuzatish kiritib bo‘lmaydi',
    },
  },
} as const;
