// Dependency-free readers for .xlsx, .zip and .csv, running in the browser (and in Node 22 for tests).
// Files are read in memory only; nothing is uploaded.

const td = new TextDecoder('utf-8');

// ---------------------------------------------------------------- ZIP
async function inflateRaw(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Returns Map(name -> async () => Uint8Array). Supports stored and deflated entries (no ZIP64, no encryption). */
export function unzip(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Not a valid ZIP/XLSX file.');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = new Map();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Corrupt ZIP directory.');
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = td.decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + elen + clen;
    if (name.endsWith('/')) continue;
    out.set(name, async () => {
      if (flags & 1) throw new Error('This file is password-protected. Remove the password in Excel and try again.');
      const lnlen = dv.getUint16(off + 26, true), lelen = dv.getUint16(off + 28, true);
      const data = u8.subarray(off + 30 + lnlen + lelen, off + 30 + lnlen + lelen + csize);
      if (method === 0) return data;
      if (method === 8) return inflateRaw(data);
      throw new Error(`Unsupported ZIP compression (${method}).`);
    });
  }
  return out;
}

// ---------------------------------------------------------------- XML helpers
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const unxml = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(c) ? String.fromCodePoint(c) : m; }
  return ENT[e] ?? m;
});
const attr = (tag, name) => { const m = tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`)); return m ? unxml(m[1]) : null; };
const textOf = (xml) => { let s = ''; const re = /<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g; let m; while ((m = re.exec(xml))) s += m[1]; return unxml(s); };
const colIndex = (ref) => { let n = 0; for (const ch of ref) { const c = ch.charCodeAt(0); if (c < 65 || c > 90) break; n = n * 26 + (c - 64); } return n - 1; };

function parseSheetXml(xml, shared) {
  const rows = [];
  const rowRe = /<(?:\w+:)?row\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?row>/g;
  const cellRe = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
  let rm, lastRow = 0;
  while ((rm = rowRe.exec(xml))) {
    const rnum = +attr(rm[1], 'r') || lastRow + 1; lastRow = rnum;
    const row = [];
    let cm, ci = -1;
    cellRe.lastIndex = 0;
    while ((cm = cellRe.exec(rm[2]))) {
      const a = cm[1], inner = cm[2] || '';
      const ref = attr(a, 'r'); ci = ref ? colIndex(ref) : ci + 1;
      const t = attr(a, 't');
      let v = null;
      const vm = inner.match(/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/);
      if (t === 's') v = vm ? shared[+vm[1]] ?? '' : '';
      else if (t === 'inlineStr') v = textOf(inner);
      else if (t === 'str' || t === 'e') v = vm ? unxml(vm[1]) : '';
      else if (t === 'b') v = vm ? vm[1] === '1' : null;
      else if (vm) { const n = Number(vm[1]); v = Number.isFinite(n) ? n : unxml(vm[1]); }
      if (v !== null && v !== '') row[ci] = v;
    }
    rows[rnum - 1] = row;
  }
  for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
  return rows;
}

/** Reads an .xlsx workbook: [{ name, rows: any[][] }]. Numbers stay numbers (dates arrive as Excel serials). */
export async function readXlsx(buf) {
  const z = unzip(buf);
  const get = async (n) => { const f = z.get(n); return f ? td.decode(await f()) : null; };
  const wb = await get('xl/workbook.xml');
  if (!wb) throw new Error('This does not look like an Excel .xlsx workbook.');
  const relsXml = (await get('xl/_rels/workbook.xml.rels')) || '';
  const rels = {};
  for (const m of relsXml.matchAll(/<Relationship\b([^>]*)\/?>/g)) rels[attr(m[1], 'Id')] = attr(m[1], 'Target');
  const sstXml = (await get('xl/sharedStrings.xml')) || '';
  const shared = [];
  for (const m of sstXml.matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)) shared.push(textOf(m[1].replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '')));
  const sheets = [];
  for (const m of wb.matchAll(/<(?:\w+:)?sheet\b([^>]*)\/?>/g)) {
    const name = attr(m[1], 'name');
    const rid = attr(m[1], 'r:id') || attr(m[1], 'id');
    let target = rels[rid] || '';
    target = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    target = target.replace(/\/[^/]+\/\.\.\//g, '/');
    const xml = await get(target);
    if (xml) sheets.push({ name, rows: parseSheetXml(xml, shared) });
  }
  return sheets;
}

// ---------------------------------------------------------------- CSV
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const first = text.slice(0, 5000).split(/\r?\n/).slice(0, 5).join('\n');
  const delims = [',', ';', '\t', '|', '^']; // '^': the TRACES Form 26AS text file
  const delim = delims.map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"' && cell === '') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((v) => v.trim()));
}

/** Decode text that may be UTF-8 or Windows-1252 (common for older accounting exports). */
export function decodeText(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  // Tally writes XML exports as UTF-16 (with or without a byte-order mark).
  if ((u8[0] === 0xff && u8[1] === 0xfe) || (u8.length > 3 && u8[1] === 0 && u8[3] === 0 && u8[0] !== 0)) return new TextDecoder('utf-16le').decode(u8).replace(/^\ufeff/, '');
  if ((u8[0] === 0xfe && u8[1] === 0xff) || (u8.length > 3 && u8[0] === 0 && u8[2] === 0 && u8[1] !== 0)) return new TextDecoder('utf-16be').decode(u8).replace(/^\ufeff/, '');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8).replace(/^\ufeff/, ''); } catch { return new TextDecoder('windows-1252').decode(u8); }
}

/**
 * Reads any supported file into { kind, sheets?, json? }.
 * kind: 'json' (GSTR-2B/2A/1 JSON), 'table' (xlsx/csv sheets), 'tallyxml' (Tally voucher export, as text).
 * A .zip may contain JSON (portal downloads) or spreadsheets; every entry is read.
 */
export async function readAny(name, buf) {
  const lower = name.toLowerCase();
  const u8 = new Uint8Array(buf);
  const isZip = u8[0] === 0x50 && u8[1] === 0x4b;
  const isOle = u8[0] === 0xd0 && u8[1] === 0xcf && u8[2] === 0x11 && u8[3] === 0xe0;
  if (isOle) throw new Error(`${name}: this is an old Excel 97-2003 (.xls) file. Open it in Excel and use File › Save As › Excel Workbook (.xlsx) or CSV, then try again.`);
  if (isZip) {
    const z = unzip(u8);
    if (z.has('xl/workbook.xml')) return [{ file: name, kind: 'table', sheets: await readXlsx(u8) }];
    const out = [];
    for (const [entry, read] of z) {
      if (/\.(json|xlsx|csv|xml|zip)$/i.test(entry) && !entry.startsWith('__MACOSX')) out.push(...await readAny(entry.split('/').pop(), await read()));
    }
    if (!out.length) throw new Error(`${name}: the ZIP file contains no JSON, XLSX, CSV or Tally XML files.`);
    return out;
  }
  const text = decodeText(u8);
  const t = text.trimStart();
  if (lower.endsWith('.json') || t.startsWith('{') || t.startsWith('[')) {
    try { return [{ file: name, kind: 'json', json: JSON.parse(t) }]; } catch { throw new Error(`${name}: the JSON could not be read. Download it again from the GST portal.`); }
  }
  if (t.startsWith('<')) {
    if (/<ENVELOPE[\s>]/i.test(t.slice(0, 4000))) return [{ file: name, kind: 'tallyxml', text: t }];
    throw new Error(`${name}: this XML file is not a Tally export. In Tally, export the Day Book or register as XML (Data Interchange), or use Excel.`);
  }
  if (/\.(csv|txt|tsv)$/i.test(lower) || /[,;\t^]/.test(t.slice(0, 2000))) return [{ file: name, kind: 'table', sheets: [{ name: name.replace(/\.[^.]+$/, ''), rows: parseCsv(text) }] }];
  throw new Error(`${name}: unsupported file. Use the GST portal JSON or Excel (.xlsx), and an .xlsx, .csv or Tally XML register.`);
}
