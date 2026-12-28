export function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return ~crc >>> 0;
}

// Static demo and account pages both run without a bundler. A workbook is a
// ZIP of XML parts. Use the ZIP "store" method so no compression API is needed.
function zip(parts) {
  const encoder = new TextEncoder(), files = [], directory = [];
  let offset = 0, directorySize = 0;
  for (const [path, xml] of Object.entries(parts)) {
    const name = encoder.encode(path), data = encoder.encode(xml);
    // The local header and central directory share the fields from version through name length.
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(12, 33, true); // DOS date, 1 Jan 1980
    local.setUint32(14, crc32(data), true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    new Uint8Array(entry.buffer, 6, 26).set(new Uint8Array(local.buffer, 4));
    entry.setUint32(42, offset, true);
    files.push(local, name, data);
    directory.push(entry, name);
    offset += local.byteLength + name.length + data.length;
    directorySize += entry.byteLength + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, Object.keys(parts).length, true);
  end.setUint16(10, Object.keys(parts).length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...files, ...directory, end], {
    type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
}

const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const types = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const relationships = entries => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${entries.map(([kind, path], i) =>
  `<Relationship Id="rId${i+1}" Type="${rel}/${kind}" Target="${path}"/>`).join('')}</Relationships>`;

// Keep user content literal, including values starting with =, +, - or @.
// Excel interprets _xHHHH_ as its own escape even inside an inline string.
function cell(value, style) {
  if (typeof value === 'number') return `<c s="${style}"><v>${value}</v></c>`;
  const text = String(value ?? '').toWellFormed().replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
    .replace(/_x[0-9a-f]{4}_/gi, token => '_x005F_' + token.slice(1))
    .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  return `<c s="${style}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
}

function worksheet({columns, widths, rows}) {
  const cols = widths.map((width,i) => `<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`).join('');
  const data = [columns,...rows].map((row,i) =>
    `<row r="${i+1}"${i ? '' : ' ht="24" customHeight="1"'}>${row.map(value=>cell(value, i ? 0 : 1)).join('')}</row>`).join('');
  return `<worksheet xmlns="${main}">
    <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
    <cols>${cols}</cols><sheetData>${data}</sheetData>
    <autoFilter ref="A1:${String.fromCharCode(64+columns.length)}${rows.length+1}"/>
  </worksheet>`;
}

export function progressWorkbook(sheets) {
  const names = sheets.map((sheet,i) => `<sheet name="${sheet.name}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('');
  const paths = sheets.map((_,i) => `worksheets/sheet${i+1}.xml`);
  return zip({
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="${types}.sheet.main+xml"/>
      <Override PartName="/xl/styles.xml" ContentType="${types}.styles+xml"/>
      ${paths.map(path=>`<Override PartName="/xl/${path}" ContentType="${types}.worksheet+xml"/>`).join('')}
    </Types>`,
    '_rels/.rels': relationships([['officeDocument','xl/workbook.xml']]),
    'xl/workbook.xml': `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${names}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': relationships([...paths.map(path=>['worksheet',path]), ['styles','styles.xml']]),
    'xl/styles.xml': `<styleSheet xmlns="${main}">
      <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
      <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF343B46"/></patternFill></fill></fills>
      <borders count="1"><border/></borders>
      <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
      <cellXfs count="2">
        <xf xfId="0" fontId="0" fillId="0" borderId="0" numFmtId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
        <xf xfId="0" fontId="1" fillId="2" borderId="0" numFmtId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
      </cellXfs>
      <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
    </styleSheet>`,
    ...Object.fromEntries(paths.map((path,i)=>['xl/'+path, worksheet(sheets[i])]))
  });
}
