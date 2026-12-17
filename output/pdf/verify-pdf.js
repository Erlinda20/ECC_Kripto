const fs = require('node:fs');
const file = 'output/pdf/Laporan-FP-Kriptografi-ECC.pdf';
const data = fs.readFileSync(file);
const text = data.toString('latin1');
const pageCount = text.split('/Type /Page /Parent').length - 1;
const drawnText = [...text.matchAll(/<([0-9A-F]+)> Tj/g)].map(m => Buffer.from(m[1], 'hex').toString('ascii')).join(' ').replace(/\s+/g,' ');
const required = ['Abstrak','1. Pendahuluan','2. Dasar Teori','3. Analisis Kebutuhan','4. Desain Sistem','5. Implementasi','6. Analisis Keamanan','7. Pengujian','8. Kesimpulan','Lampiran A','LULUS - shared secret yang dihitung','AES-GCM menolak dekripsi'];
const missing = required.filter(label => !drawnText.includes(label));
const xrefAt = Number(text.slice(text.lastIndexOf('startxref') + 9).trim().split(/\s+/)[0]);
const xref = text.slice(xrefAt);
const entries = xref.split('\n').slice(3).filter(line => /^\d{10} 00000 n /.test(line));
let badOffsets = 0;
for (const line of entries) {
  const offset = Number(line.slice(0, 10));
  if (!text.slice(offset).startsWith(`${entries.indexOf(line) + 1} 0 obj`)) badOffsets++;
}
console.log(JSON.stringify({file, bytes:data.length, pdfHeader:text.startsWith('%PDF-1.4'), pageCount, eof:text.trimEnd().endsWith('%%EOF'), xrefPresent:text.slice(xrefAt).startsWith('xref'), badOffsets, missingContent:missing}, null, 2));
