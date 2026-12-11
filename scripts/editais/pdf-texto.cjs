const fs = require('fs'),
  zlib = require('zlib');
const { pdfText } = require('./lib/pdftext-core.cjs');
const [inp, out] = process.argv.slice(2);
pdfText(new Uint8Array(fs.readFileSync(inp)), async b =>
  zlib.inflateSync(b, { finishFlush: zlib.constants.Z_SYNC_FLUSH })
).then(pages => {
  fs.writeFileSync(out, pages.map((p, i) => `[[p${i + 1}]]\n${p}`).join('\n'));
  console.log('páginas', pages.length, 'chars', pages.join('').length);
});
