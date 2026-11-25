export function creds(role: 'ADMIN' | 'DOCTOR' | 'STAFF') {
  const email = process.env[`${role}_EMAIL`];
  const password = process.env[`${role}_PASSWORD`];
  return email && password ? { email, password } : null;
}
