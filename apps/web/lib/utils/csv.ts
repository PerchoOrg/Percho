/**
 * One cell of a CSV file. What an anonymous visitor typed is opened here in a
 * spreadsheet: a cell starting `=`, `+`, `-`, `@` (or a tab / CR) would run as
 * a formula. The leading apostrophe makes it text.
 */
export function csvEscape(v: string | null | undefined): string {
  if (v == null) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
