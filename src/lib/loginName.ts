// The username (`users.login_name`) — the same rule as the server's
// `UserService.normalize_login_name`: 4–32 Latin letters and digits with at
// least one letter, kept lower-case. The server stays the authority.
export const LOGIN_NAME_MAX = 32;
export const LOGIN_NAME_EXAMPLE = 'aziz2026';

/** Drops every other character while the person types. */
export const cleanLoginName = (v: string) =>
  v.replace(/[^A-Za-z0-9]/g, '').slice(0, LOGIN_NAME_MAX).toLowerCase();

export const isLoginNameValid = (v: string) => /^(?=.*[a-z])[a-z0-9]{4,32}$/.test(v);
