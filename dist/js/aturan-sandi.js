export function validNewPassword(password) {
  return typeof password === 'string' && Array.from(password).length === 8 && password.trim().length > 0;
}
