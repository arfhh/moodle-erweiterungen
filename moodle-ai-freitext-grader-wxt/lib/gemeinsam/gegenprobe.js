/* Moodle AI Freitext Grader — Adresse fuer die Gegenprobe nach dem Speichern.
 *
 * Die Bewertungsseite steht oft auf dem Filter „Zu bewerten" (grade=needsgrading).
 * Nach dem Speichern ist dort nichts mehr zu bewerten, die Seite ist leer und die
 * Gegenprobe fand kein Formular. Deshalb prueft sie immer mit „Alle" und mit
 * mindestens 100 Versuchen je Seite.
 *
 * © 2026 T. Henken & A. Spielhoff — MIT-Lizenz
 */
export function gegenprobeUrl(href) {
  const u = new URL(href);
  u.searchParams.set('grade', 'all');
  const ps = parseInt(u.searchParams.get('pagesize'), 10);
  if (!(ps >= 100)) u.searchParams.set('pagesize', '100');
  return u.href;
}
