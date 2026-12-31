// Mike’s PDF line reader, used only to suggest education and projects locally.
import {openPdf} from '../restore-pdf.mjs';

// Gaps before a right-aligned date or second column should survive extraction.
export function pdfLines(items) {
  const lines = [];
  for (const item of items) {
    if (!item.str) continue;
    const [, , , , x, y] = item.transform;
    let line = lines.at(-1);
    if (!line || Math.abs(line.y - y) > Math.max(2, (item.height || 0) * 0.35)) lines.push(line = {y, end: x, text: ''});
    else if (x - line.end > 12) line.text += '\t';
    else if (x - line.end > 1 && !/\s$/.test(line.text) && !/^\s/.test(item.str)) line.text += ' ';
    line.text += item.str;
    line.end = x + (item.width || 0);
  }
  return lines.map(line => line.text.trimEnd()).filter(line => line.trim());
}

export async function readResumePdf(file,load=openPdf) {
  if (file.size > 5*1024*1024) throw Error('PDF exceeds 5 MB');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0,5)) !== '%PDF-') throw Error('Invalid PDF');
  const task = await load(bytes,'PDF reader unavailable');
  try {
    const doc = await task.promise, lines = [];
    if (doc.numPages > 12) throw Error('PDF exceeds 12 pages');
    let remaining = 100000;
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      try {
        const {items} = await page.getTextContent();
        remaining -= items.reduce((sum,item)=>sum+(item.str?.length || 0),0);
        if (remaining < 0) throw Error('Too much résumé text');
        lines.push(...pdfLines(items));
      } finally { page.cleanup(); }
    }
    if (!lines.length) throw Error('No selectable text');
    return lines.join('\n');
  } finally { await task.destroy(); }
}
