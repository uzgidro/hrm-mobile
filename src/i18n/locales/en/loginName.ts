// The short username (`users.login_name`): the reminder after sign-in and the
// profile row. All four locales expose the same key set (parity test).
export default {
  label: "Username",
  hint: "4–32 characters, Latin letters and digits only. For example: {{example}}",
  promptTitle: "Add a username",
  text: "You can sign in with this name too. Your password stays the same.",
  textEmail: "You can sign in with this short name instead of your email ({{email}}). Your password stays the same.",
  add: "Add",
  later: "Later",
  laterHint: "You can also add it later in your profile.",
  notSet: "Not added",
  saved: "Username saved",
} as const;
