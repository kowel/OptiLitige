// Format commun des dates avec heure, toujours à l'heure de Paris : « 06/11/2026 à 13:34 ».
export function dateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (isNaN(+d)) return '—';
  const day = d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });
  const time = d.toLocaleTimeString('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
  });
  return day + ' à ' + time;
}

/** Date seule, à l'heure de Paris : « 06/11/2026 » */
export function dateOnly(value) {
  if (!value) return '—';
  const d = new Date(value);
  return isNaN(+d) ? '—' : d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' });
}

/** Jours de calendrier (heure de Paris) écoulés depuis cette date : 0 aujourd'hui, 1 hier… */
export function daysSince(value, now = new Date()) {
  const d = new Date(value);
  if (isNaN(+d)) return null;
  const day = (x) => Date.parse(x.toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' }));
  return Math.max(0, Math.round((day(now) - day(d)) / 86400000));
}

/** Âge lisible : « aujourd'hui », « hier », « il y a 5 jours » */
export function ageText(days) {
  if (days === null || days === undefined) return '';
  return days === 0 ? 'aujourd’hui' : days === 1 ? 'hier' : 'il y a ' + days + ' jours';
}

// Date et fichier d'import d'un dossier. Les dossiers importés avant l'ajout du champ
// `importedAt` sont retrouvés grâce à leur ligne d'historique « Import depuis … ».
export function importInfo(record) {
  if (record?.importedAt) return { date: record.importedAt, file: record.importFile || '' };
  const line = (record?.history || []).find((h) => /^Import depuis /.test(String(h.text)));
  if (!line) return null;
  const file = String(line.text)
    .replace(/^Import depuis /, '')
    .replace(/ · statut repris : .*$/, '');
  return { date: line.date, file };
}
