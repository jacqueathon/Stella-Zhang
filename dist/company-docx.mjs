// Reads and writes simple Word files in the browser. Nothing leaves the device.
import {inflate, isZip, zipEntries} from './zip.mjs';

const table = Uint32Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = bytes => { let c = 0xffffffff; for (const b of bytes) c = table[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const xml = value => String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);

function zipStore(files) {
  const parts = [], central = [], encoder = new TextEncoder();
  let offset = 0;
  const pack = (size, fields) => { const view = new DataView(new ArrayBuffer(size)); let at = 0; for (const [bytes, value] of fields) { bytes === 4 ? view.setUint32(at, value, true) : view.setUint16(at, value, true); at += bytes; } return new Uint8Array(view.buffer); };
  for (const [path, content] of files) {
    const name = encoder.encode(path), data = encoder.encode(content), sum = crc32(data);
    const common = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, sum], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
    parts.push(pack(30, [[4, 0x04034b50], ...common]), name, data);
    central.push(pack(46, [[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((sum, part) => sum + part.length, 0);
  const all = [...parts, ...central, pack(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0]])];
  const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of all) { out.set(part, at); at += part.length; }
  return out;
}

const run = (value, {bold = false, size = 20} = {}) => String(value).split('\t').map(part =>
  `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>${bold ? '<w:b/>' : ''}<w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${xml(part)}</w:t></w:r>`)
  .join('<w:r><w:tab/></w:r>');
const paragraph = (value, style = '', options) => `<w:p><w:pPr>${style}</w:pPr>${run(value, options)}</w:p>`;
const tight = '<w:spacing w:before="0" w:after="0"/>';

// resume: the structure from parseResume.
export function resumeDocx(resume) {
  const body = resume.header.map((line, index) => paragraph(line, `${tight}<w:jc w:val="center"/>`, index ? {} : {bold: true, size: 30}));
  for (const section of resume.sections) {
    body.push(paragraph(section.title, '<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="444444"/></w:pBdr><w:spacing w:before="140" w:after="40"/>', {bold: true, size: 22}));
    section.entries.forEach((entry, index) => {
      entry.lines.forEach((line, at) => body.push(paragraph(line, `${entry.bullets.length ? '<w:keepNext/>' : ''}<w:tabs><w:tab w:val="right" w:pos="10656"/></w:tabs><w:spacing w:before="${index && !at && entry.bullets.length ? 80 : 0}" w:after="0"/>`, {bold: !at && entry.bullets.length > 0})));
      for (const bullet of entry.bullets) body.push(paragraph(`•\t${bullet}`, `<w:tabs><w:tab w:val="left" w:pos="284"/></w:tabs>${tight}<w:ind w:left="284" w:hanging="284"/>`));
    });
  }
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zipStore([
    ['[Content_Types].xml', `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`],
    ['_rels/.rels', `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
    ['word/document.xml', `${head}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="720" w:right="792" w:bottom="720" w:left="792" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>`],
  ]);
}

const entities = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};
const plain = value => value.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, code) => code[0] !== '#' ? entities[code] ?? all
  : String.fromCodePoint(Math.min(0x10ffff, code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1)))));

export async function readResumeFile(name, bytes) {
  if (/\.pdf$/i.test(name)) throw new Error('PDF files cannot be read here. Open the PDF, select all, copy, and paste the text.');
  if (!isZip(bytes)) {
    if (!/\.(txt|md)$/i.test(name)) throw new Error('Add a Word (.docx) or text file, or paste the text.');
    return new TextDecoder('utf-8').decode(bytes);
  }
  return docxText(bytes);
}

// The words in a Word file, one paragraph per line. headers: also read page headers, where
// many résumés keep the name and contact details.
export async function docxText(bytes, {headers = false} = {}) {
  const entries = zipEntries(bytes), main = entries.find(item => item.name === 'word/document.xml');
  if (!main) throw new Error('That file is not a Word document this page can read. Paste the text instead.');
  const parts = [...(headers ? entries.filter(item => /^word\/header\d*\.xml$/.test(item.name)).slice(0, 6) : []), main];
  if (parts.some(entry => entry.us > 20e6)) throw new Error('That file is not a Word document this page can read. Paste the text instead.');
  const texts = [];
  for (const entry of parts) texts.push(await partText(bytes, entry));
  return texts.filter(Boolean).join('\n');
}

async function partText(bytes, entry) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = entry.lho + 30 + view.getUint16(entry.lho + 26, true) + view.getUint16(entry.lho + 28, true), raw = bytes.subarray(start, start + entry.cs);
  const source = new TextDecoder('utf-8').decode(entry.method === 0 ? raw : await inflate(raw, 'deflate-raw', entry.us + 1024));
  return [...source.replace(/<mc:Fallback>.*?<\/mc:Fallback>/gs, '').matchAll(/<w:p[ >].*?<\/w:p>/gs)].map(([block]) => {
    const words = [...block.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(tab|br)\/>/g)].map(m => m[2] === 'tab' ? '\t' : m[2] ? '\n' : plain(m[1])).join('');
    return /<w:numPr>/.test(block) && words.trim() ? `• ${words}` : words;
  }).join('\n');
}
