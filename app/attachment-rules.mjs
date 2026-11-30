// Règles des pièces jointes, partagées par l'API (app/api/attachments/route.ts),
// l'écran (app/attachments.tsx) et les tests (tests/attachments.test.mjs).

// 100 Mo par fichier : limite du stockage Supabase (les fichiers y partent directement)
export const MAX_ATTACHMENT_BYTES = 100 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_RECORD = 30;
// Reprise de l'historique SharePoint (pièces jointes d'origine) : plus de fichiers par dossier
export const REPRISE_LIMITS = { maxBytes: MAX_ATTACHMENT_BYTES, maxCount: 200 };

// Extensions connues → type envoyé au navigateur. Le type déclaré par le navigateur de
// l'agent n'est jamais repris : seul le nom du fichier compte. Tout autre fichier (archive,
// page HTML, fichier sans extension…) est accepté mais enregistré et servi comme fichier à
// télécharger (application/octet-stream) : il ne s'ouvre jamais dans la page.
export const ATTACHMENT_TYPES = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  jfif: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  csv: 'text/csv',
  txt: 'text/plain',
  eml: 'message/rfc822',
  msg: 'application/vnd.ms-outlook',
  // Vidéos (colis filmé au déballage) : téléchargées, jamais lues dans la page
  mp4: 'video/mp4',
  mov: 'video/quicktime',
};
// Programmes et scripts : refusés (un fichier exécutable n'a rien à faire dans un litige)
export const BLOCKED_EXTENSIONS = new Set([
  'exe',
  'msi',
  'msp',
  'bat',
  'cmd',
  'com',
  'scr',
  'pif',
  'cpl',
  'msc',
  'dll',
  'sys',
  'drv',
  'ps1',
  'psm1',
  'psd1',
  'vbs',
  'vbe',
  'js',
  'jse',
  'mjs',
  'wsf',
  'wsh',
  'hta',
  'jar',
  'lnk',
  'reg',
  'inf',
  'sh',
  'apk',
  'app',
  'iso',
  'img',
  'vhd',
  'vhdx',
  'appx',
  'msix',
  'gadget',
]);
// Tous les fichiers peuvent être choisis (le contrôle se fait à l'envoi)
export const ACCEPT_ATTRIBUTE = undefined;

// Seules ces images s'affichent directement dans le navigateur ; le reste se télécharge.
const INLINE_TYPES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);

export function extensionOf(name) {
  const match = /\.([a-z0-9]+)$/i.exec(String(name || ''));
  return match ? match[1].toLowerCase() : '';
}

// Nettoie le nom d'origine : pas de chemin, pas de caractères de contrôle, 150 caractères.
export function cleanFileName(name) {
  const base = String(name || '')
    .split(/[\\/]/)
    .pop()
    .replace(/[\u0000-\u001f\u007f"<>|*?:]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base || base === '.' || base === '..') return '';
  if (base.length <= 150) return base;
  const ext = extensionOf(base);
  return base.slice(0, 150 - ext.length - 1) + '.' + ext;
}

// Renvoie un message d'erreur en français, ou '' si le fichier est accepté.
export function checkAttachment(
  { name, size },
  existingCount = 0,
  { maxBytes = MAX_ATTACHMENT_BYTES, maxCount = MAX_ATTACHMENTS_PER_RECORD } = {},
) {
  const clean = cleanFileName(name);
  if (!clean) return 'Nom de fichier invalide.';
  if (BLOCKED_EXTENSIONS.has(extensionOf(clean)))
    return 'Format non accepté : ' + clean + '. Les programmes et scripts sont refusés.';
  if (!Number.isFinite(size) || size <= 0) return 'Le fichier ' + clean + ' est vide.';
  if (size > maxBytes)
    return 'Le fichier ' + clean + ' dépasse ' + Math.round(maxBytes / 1024 / 1024) + ' Mo.';
  if (existingCount >= maxCount) return 'Ce dossier a déjà ' + maxCount + ' pièces jointes.';
  return '';
}

export function contentTypeOf(name) {
  return ATTACHMENT_TYPES[extensionOf(name)] || 'application/octet-stream';
}

export function isInline(contentType) {
  return INLINE_TYPES.has(contentType);
}

// En-tête Content-Disposition compatible avec les accents (RFC 6266 / 5987).
export function contentDisposition(name, inline) {
  const ascii = cleanFileName(name)
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/[\\"]/g, '_');
  return (
    (inline ? 'inline' : 'attachment') +
    '; filename="' +
    ascii +
    "\"; filename*=UTF-8''" +
    encodeURIComponent(cleanFileName(name))
  );
}

// Envoi direct, étape « confirm » : l'identifiant vient du navigateur. Il ne doit jamais désigner
// une pièce déjà rattachée au dossier, sinon le nettoyage d'un envoi refusé effacerait le fichier
// d'un autre agent (sans corbeille ni contrôle d'auteur). Renvoie '' si l'identifiant est libre.
export function confirmConflict(attachments, attachmentId) {
  return (attachments || []).some((a) => a && a.id === attachmentId)
    ? 'Pièce jointe déjà ajoutée.'
    : '';
}

// L'auteur d'une pièce jointe et les responsables peuvent la supprimer.
export function canDeleteAttachment(attachment, member) {
  return (
    !!attachment &&
    !!member &&
    (member.role === 'Admin' ||
      String(attachment.email || '').toLowerCase() === String(member.email || '').toLowerCase())
  );
}

export function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' o';
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' Ko';
  return (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' Mo';
}
