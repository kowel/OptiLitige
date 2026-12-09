// Fichier PDF de la fiche d'un dossier (bouton « Télécharger en PDF »), fabriqué dans le
// navigateur sans bibliothèque : même contenu et même présentation que la fiche imprimée
// (app/record-sheet.mjs, app/print-sheet.tsx). A4, plusieurs pages si besoin, logo et photos
// jointes compris (converties en JPEG par le navigateur).
import { fit, pdfString, rgb, textWidth, wrap } from './report-pdf.mjs';

const W = 595.28,
  H = 841.89,
  M = 40; // ≈ 14 mm, comme les marges d'impression
const INK = '#1d1d29',
  GREY = '#666666',
  SOFT = '#555555',
  RULE = '#cccccc',
  DOT = '#dddddd',
  ROW = '#e5e5e5';

// Lignes d'un texte libre : retours à la ligne gardés, mots trop longs coupés
function lines(text, size, width, bold = false) {
  const out = [];
  for (const para of String(text ?? '').split(/\r?\n/)) {
    const words = [];
    for (const w of para.split(/\s+/).filter(Boolean)) {
      if (textWidth(w, size, bold) <= width) words.push(w);
      else {
        let cut = '';
        for (const ch of w) {
          if (textWidth(cut + ch, size, bold) > width && cut) {
            words.push(cut);
            cut = '';
          }
          cut += ch;
        }
        if (cut) words.push(cut);
      }
    }
    const wrapped = words.length ? wrap(words.join(' '), size, width, bold) : [''];
    out.push(...wrapped);
  }
  return out;
}

/**
 * PDF de la fiche, sous forme d'octets.
 * @param {import('./record-sheet.mjs').RecordSheet} s fiche (recordSheet)
 * @param {{ logo?: { bytes: Uint8Array, w: number, h: number } | null,
 *           photos?: ({ name: string, bytes: Uint8Array, w: number, h: number } | null)[] }} images
 * @returns {Uint8Array}
 */
export function recordPdf(s, { logo = null, photos = [] } = {}) {
  const pages = [];
  let ops = [];
  let y = M;
  const Y = (v) => (H - v).toFixed(2);
  const newPage = () => {
    ops = [];
    pages.push(ops);
    y = M;
  };
  newPage();
  // Saut de page si la hauteur demandée ne tient plus
  const room = (h) => {
    if (y + h > H - M - 14) newPage();
  };
  const text = (x, yy, str, { size = 10.5, bold = false, color = INK, align = 'left' } = {}) => {
    const w = textWidth(str, size, bold);
    const left = align === 'right' ? x - w : x;
    ops.push(
      'BT /' +
        (bold ? 'F2' : 'F1') +
        ' ' +
        size +
        ' Tf ' +
        rgb(color) +
        ' rg ' +
        left.toFixed(2) +
        ' ' +
        Y(yy) +
        ' Td ' +
        pdfString(str) +
        ' Tj ET',
    );
  };
  const line = (x1, x2, yy, color, width = 0.6, dotted = false) =>
    ops.push(
      (dotted ? '[1 1.5] 0 d ' : '') +
        width +
        ' w ' +
        rgb(color) +
        ' RG ' +
        x1.toFixed(2) +
        ' ' +
        Y(yy) +
        ' m ' +
        x2.toFixed(2) +
        ' ' +
        Y(yy) +
        ' l S' +
        (dotted ? ' [] 0 d' : ''),
    );
  const image = (name, x, top, w, h) =>
    ops.push(
      'q ' +
        w.toFixed(2) +
        ' 0 0 ' +
        h.toFixed(2) +
        ' ' +
        x.toFixed(2) +
        ' ' +
        Y(top + h) +
        ' cm /' +
        name +
        ' Do Q',
    );
  const h2 = (title, x = M, width = W - 2 * M) => {
    room(40);
    y += 14;
    text(x, y + 9, title, { size: 11, bold: true });
    y += 13;
    line(x, x + width, y, RULE, 0.8);
    y += 6;
  };
  const paragraph = (str, { size = 10.5, color = INK, x = M, width = W - 2 * M } = {}) => {
    for (const l of lines(str, size, width)) {
      room(size + 4);
      y += size + 3.5;
      text(x, y - 3, l, { size, color });
    }
  };

  // En-tête : logo, référence, édition
  const xobjects = [];
  if (logo) {
    const lh = 16,
      lw = (logo.w / logo.h) * lh;
    xobjects.push({ ...logo, name: 'Logo' });
    image('Logo', M, y, lw, lh);
  }
  text(M, y + 30, 'OptiLitige · Fiche dossier', { size: 9, color: SOFT });
  text(W - M, y + 12, s.ref, { size: 13, bold: true, align: 'right' });
  text(W - M, y + 26, s.edited, { size: 8.5, color: SOFT, align: 'right' });
  y += 38;
  line(M, W - M, y, INK, 2);
  y += 12;

  // Titre et statut
  for (const l of lines(s.title, 16, W - 2 * M, true)) {
    y += 20;
    text(M, y - 4, l, { size: 16, bold: true });
  }
  y += 16;
  const st = 'Statut : ';
  text(M, y, st, { size: 10.5, color: '#444444' });
  let x = M + textWidth(st, 10.5);
  text(x, y, s.status.status, { size: 10.5, bold: true });
  x += textWidth(s.status.status, 10.5, true);
  text(x, y, s.status.rest, { size: 10.5, color: '#444444' });
  y += 6;

  // Grille : deux colonnes de blocs
  const gap = 22,
    cw = (W - 2 * M - gap) / 2;
  for (let i = 0; i < s.groups.length; i += 2) {
    const pair = s.groups.slice(i, i + 2);
    // Hauteur de chaque bloc, pour garder la paire sur une même page
    const block = (g) => {
      const rowsH = g.rows.map(([label, value]) => {
        const vl = lines(value, 10.5, cw - textWidth(label, 10.5) - 10, true);
        return Math.max(1, vl.length) * 14 + 4;
      });
      return { rowsH, h: 33 + rowsH.reduce((a, b) => a + b, 0) };
    };
    const sizes = pair.map(block);
    room(Math.max(...sizes.map((b) => b.h)));
    const top = y;
    let bottom = y;
    pair.forEach((g, j) => {
      const gx = M + j * (cw + gap);
      let gy = top + 14;
      text(gx, gy + 9, g.title, { size: 11, bold: true });
      gy += 13;
      line(gx, gx + cw, gy, RULE, 0.8);
      gy += 6;
      g.rows.forEach(([label, value], k) => {
        const lw = textWidth(label, 10.5);
        const vl = lines(value, 10.5, cw - lw - 10, true);
        text(gx, gy + 12, label, { size: 10.5, color: GREY });
        vl.forEach((l, n) =>
          text(gx + cw, gy + 12 + n * 14, l, { size: 10.5, bold: true, align: 'right' }),
        );
        gy += sizes[j].rowsH[k];
        line(gx, gx + cw, gy, DOT, 0.6, true);
      });
      bottom = Math.max(bottom, gy);
    });
    y = bottom;
  }

  // Description
  if (s.description) {
    h2('Description du signalement');
    paragraph(s.description);
  }

  // Tableau (avoirs, chronologie) : 1re colonne sur une ligne, les autres coupées
  const table = (rows, widths) => {
    const total = W - 2 * M;
    for (const cells of rows) {
      const cols = cells.map((c, i) =>
        i === 0 ? [fit(c, 9, widths[0] * total - 8)] : lines(c, 9, widths[i] * total - 8),
      );
      const h = Math.max(...cols.map((c) => c.length)) * 12 + 6;
      room(h);
      let cx = M;
      cols.forEach((c, i) => {
        c.forEach((l, n) =>
          text(cx + 4, y + 12 + n * 12, l, { size: 9, color: i === 0 ? SOFT : INK }),
        );
        cx += widths[i] * total;
      });
      y += h;
      line(M, W - M, y, ROW, 0.6);
    }
  };
  if (s.credits.length) {
    h2('Avoirs');
    table(
      s.credits.map((c) => c.cells),
      [0.2, 0.5, 0.14, 0.16],
    );
  }

  // Échanges
  const entry = ({ head, meta, text: body }) => {
    room(40);
    y += 5;
    if (head) {
      for (const l of lines(head, 10.5, W - 2 * M, true)) {
        y += 14;
        text(M, y - 3, l, { size: 10.5, bold: true });
      }
    }
    for (const l of lines(meta, 8.5, W - 2 * M)) {
      room(12);
      y += 12;
      text(M, y - 2, l, { size: 8.5, color: GREY });
    }
    if (body) paragraph(body);
    y += 5;
    line(M, W - M, y, DOT, 0.6, true);
  };
  if (s.transport.length) {
    h2('Échanges avec le transporteur');
    s.transport.forEach(entry);
  }
  if (s.comments.length) {
    h2('Échanges internes');
    s.comments.forEach((c) => entry({ meta: c.meta, text: c.text }));
  }

  h2('Chronologie');
  table(s.history, [0.2, 0.6, 0.2]);

  // Pièces jointes : liste, puis photos deux par ligne
  if (s.files.length) {
    h2('Pièces jointes (' + s.files.length + ')');
    for (const f of s.files) {
      lines(f.line, 9, W - 2 * M - 16).forEach((l, n) => {
        room(13);
        y += 13;
        if (!n) text(M + 4, y - 2, '•', { size: 9 });
        text(M + 16, y - 2, l, { size: 9 });
      });
    }
    const shown = photos
      .map((p, i) => (p ? { ...p, id: 'Ph' + i } : null))
      .filter((p) => p && p.w && p.h);
    const pw = (W - 2 * M - 10) / 2,
      maxH = 255; // ≈ 90 mm
    for (let i = 0; i < shown.length; i += 2) {
      const pair = shown.slice(i, i + 2);
      const dims = pair.map((p) => {
        const scale = Math.min(pw / p.w, maxH / p.h);
        return { w: p.w * scale, h: p.h * scale };
      });
      const rowH = Math.max(...dims.map((d) => d.h)) + 16;
      room(rowH + 10);
      y += 10;
      pair.forEach((p, j) => {
        const px = M + j * (pw + 10);
        xobjects.push({ ...p, name: p.id });
        image(p.id, px, y, dims[j].w, dims[j].h);
        ops.push(
          '0.6 w ' +
            rgb(DOT) +
            ' RG ' +
            px.toFixed(2) +
            ' ' +
            Y(y + dims[j].h) +
            ' ' +
            dims[j].w.toFixed(2) +
            ' ' +
            dims[j].h.toFixed(2) +
            ' re S',
        );
        text(px, y + dims[j].h + 11, fit(p.name, 8, pw), { size: 8, color: GREY });
      });
      y += rowH;
    }
  }

  // Pied de page : référence et numéro de page
  pages.forEach((p, i) => {
    ops = p;
    text(M, H - M + 6, s.ref + ' · ' + s.title.slice(0, 70), { size: 7.5, color: '#999999' });
    text(W - M, H - M + 6, 'Page ' + (i + 1) + ' / ' + pages.length, {
      size: 7.5,
      color: '#999999',
      align: 'right',
    });
  });

  // Assemblage : catalogue, pages, polices, images, contenus
  const objects = [];
  const add = (o) => objects.push(o) && objects.length;
  const catalog = add(null);
  const pagesObj = add(null);
  const font1 = add(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  );
  const font2 = add(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  );
  const imgRefs = xobjects.map((img) => {
    const bin = Array.from(img.bytes, (b) => String.fromCharCode(b)).join('');
    const n = add(
      '<< /Type /XObject /Subtype /Image /Width ' +
        img.w +
        ' /Height ' +
        img.h +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
        img.bytes.length +
        ' >>\nstream\n' +
        bin +
        '\nendstream',
    );
    return '/' + img.name + ' ' + n + ' 0 R';
  });
  const resources =
    '<< /Font << /F1 ' +
    font1 +
    ' 0 R /F2 ' +
    font2 +
    ' 0 R >>' +
    (imgRefs.length ? ' /XObject << ' + imgRefs.join(' ') + ' >>' : '') +
    ' >>';
  const kids = pages.map((p) => {
    const content = p.join('\n');
    const c = add('<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream');
    return add(
      '<< /Type /Page /Parent ' +
        pagesObj +
        ' 0 R /MediaBox [0 0 ' +
        W +
        ' ' +
        H +
        '] /Resources ' +
        resources +
        ' /Contents ' +
        c +
        ' 0 R >>',
    );
  });
  objects[catalog - 1] = '<< /Type /Catalog /Pages ' + pagesObj + ' 0 R >>';
  objects[pagesObj - 1] =
    '<< /Type /Pages /Kids [' +
    kids.map((k) => k + ' 0 R').join(' ') +
    '] /Count ' +
    kids.length +
    ' >>';
  const info = add(
    '<< /Title ' + pdfString(s.ref + ' - ' + s.title) + ' /Producer (OptiLitige) >>',
  );

  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offsets = [];
  objects.forEach((o, i) => {
    offsets.push(out.length);
    out += i + 1 + ' 0 obj\n' + o + '\nendobj\n';
  });
  const xref = out.length;
  out +=
    'xref\n0 ' +
    (objects.length + 1) +
    '\n0000000000 65535 f \n' +
    offsets.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('') +
    'trailer\n<< /Size ' +
    (objects.length + 1) +
    ' /Root ' +
    catalog +
    ' 0 R /Info ' +
    info +
    ' 0 R >>\nstartxref\n' +
    xref +
    '\n%%EOF\n';
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}

// Image → JPEG (navigateur) : fond blanc, 1600 px au plus ; invert pour le logo blanc
export async function jpegFromUrl(url, { invert = false, max = 1600 } = {}) {
  try {
    const res = await fetch(url, { credentials: 'same-origin' });
    if (!res.ok) return null;
    const bmp = await createImageBitmap(await res.blob());
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale)),
      h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (invert) ctx.filter = 'invert(1)';
    ctx.drawImage(bmp, 0, 0, w, h);
    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
    if (!blob) return null;
    return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h };
  } catch {
    return null; // photo illisible : le PDF se fait sans elle
  }
}
