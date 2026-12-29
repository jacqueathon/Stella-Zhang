// Turns a PDF or Word résumé into plain text on the student's device. The file itself is
// never uploaded. Reuses the readers already in the project.
import {docxText} from '../company-docx.mjs';
import {openPdf} from '../restore-pdf.mjs';

export const maxResumeBytes = 5 * 1024 * 1024;
const unreadable = 'That PDF could not be read. If it is password protected, save an unlocked copy, or upload the Word file.';

// Rebuilds lines from positioned text. A wide gap, such as before a right-aligned date, becomes a tab.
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

async function pdfText(bytes) {
  const task = await openPdf(bytes, 'The PDF reader did not load. Reload the page, or upload the Word file.');
  try {
    const doc = await task.promise, lines = [];
    if (doc.numPages > 12) throw new Error('too long');
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      lines.push(...pdfLines((await page.getTextContent()).items));
      page.cleanup();
    }
    return lines.join('\n');
  } catch (error) {
    throw new Error(error.message === 'too long' ? 'That PDF has more than 12 pages. Upload your resume only.' : unreadable);
  } finally { await task.destroy(); }
}

export async function readResume(file) {
  if (file.size > maxResumeBytes) throw new Error('That file is larger than 5 MB. Upload a smaller copy.');
  if (!/\.(pdf|docx)$/i.test(file.name)) throw new Error('Upload your resume as a PDF or Word (.docx) file.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  if (pdf) return pdfText(bytes);
  try { return await docxText(bytes, {headers: true}); }
  catch { throw new Error('That file could not be opened. Save it again as a PDF or Word (.docx) file and retry.'); }
}
