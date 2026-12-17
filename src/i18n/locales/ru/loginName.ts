// The short username (`users.login_name`): the reminder after sign-in and the
// profile row. All four locales expose the same key set (parity test).
export default {
  label: "Имя пользователя",
  hint: "4–32 символа, только латинские буквы и цифры. Например: {{example}}",
  promptTitle: "Добавьте имя пользователя",
  text: "С этим именем тоже можно входить в систему. Пароль не изменится.",
  textEmail: "Вместо почты ({{email}}) для входа можно использовать это короткое имя. Пароль не изменится.",
  add: "Добавить",
  later: "Позже",
  laterHint: "Добавить его можно и позже в разделе «Профиль».",
  notSet: "Не добавлено",
  saved: "Имя пользователя сохранено",
} as const;
