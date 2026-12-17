// The short username (`users.login_name`): the reminder after sign-in and the
// profile row. All four locales expose the same key set (parity test).
export default {
  label: "Foydalanuvchi nomi",
  hint: "4–32 ta belgi, faqat lotin harflari va raqamlar. Masalan: {{example}}",
  promptTitle: "Foydalanuvchi nomini qo'shing",
  text: "Shu nom bilan ham tizimga kira olasiz. Parolingiz o'zgarmaydi.",
  textEmail: "Tizimga pochta ({{email}}) o'rniga shu qisqa nom bilan ham kira olasiz. Parolingiz o'zgarmaydi.",
  add: "Qo'shish",
  later: "Keyinroq",
  laterHint: "Keyinroq «Profil» bo'limida ham qo'sha olasiz.",
  notSet: "Qo'shilmagan",
  saved: "Foydalanuvchi nomi saqlandi",
} as const;
