// Extrator mínimo de texto de PDF: objetos (inclusive em ObjStm), FlateDecode, fontes com ToUnicode.
// inflate(bytes: Uint8Array) => Promise<Uint8Array>. Devolve um array com o texto de cada página.
async function pdfText(bytes, inflate) {
  const latin = u8 => {
    let s = '';
    for (let i = 0; i < u8.length; i += 8192)
      s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
    return s;
  };
  const src = latin(bytes);
  const objs = new Map(); // num -> { dict, stream?: Uint8Array }
  const re = /(\d+)\s+0\s+obj\b/g;
  let m;
  while ((m = re.exec(src))) {
    const start = m.index + m[0].length;
    const end = src.indexOf('endobj', start);
    if (end < 0) break;
    const body = src.slice(start, end);
    const si = body.search(/stream\r?\n/);
    if (si >= 0 && /^\s*<</.test(body)) {
      const dict = body.slice(0, si);
      const off = start + si + body.slice(si).match(/stream\r?\n/)[0].length;
      const lenM = dict.match(/\/Length\s+(\d+)(\s+0\s+R)?/);
      let len = lenM && !lenM[2] ? Number(lenM[1]) : -1;
      if (len < 0) len = src.indexOf('endstream', off) - off;
      objs.set(Number(m[1]), { dict, raw: bytes.subarray(off, off + len) });
    } else objs.set(Number(m[1]), { dict: body });
    re.lastIndex = end;
  }
  const decode = async o => {
    if (o.data !== undefined) return o.data;
    let d = o.raw;
    if (/\/FlateDecode/.test(o.dict)) {
      try {
        d = await inflate(d);
      } catch {
        d = new Uint8Array();
      }
    }
    return (o.data = latin(d));
  };
  // Objetos comprimidos em ObjStm.
  for (const o of [...objs.values()]) {
    if (!o.raw || !/\/Type\s*\/ObjStm/.test(o.dict)) continue;
    const s = await decode(o);
    const n = Number(o.dict.match(/\/N\s+(\d+)/)[1]),
      first = Number(o.dict.match(/\/First\s+(\d+)/)[1]);
    const nums = s.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < n; i++) {
      const a = first + nums[2 * i + 1],
        b = i + 1 < n ? first + nums[2 * i + 3] : s.length;
      if (!objs.has(nums[2 * i])) objs.set(nums[2 * i], { dict: s.slice(a, b) });
    }
  }
  const ref = (dict, key) => {
    const r = dict.match(new RegExp('/' + key + '\\s+(\\d+)\\s+0\\s+R'));
    return r ? Number(r[1]) : null;
  };
  const inlineOrRef = (dict, key) => {
    const r = ref(dict, key);
    if (r != null) return objs.get(r)?.dict || '';
    const i = dict.indexOf('/' + key);
    if (i < 0) return '';
    let depth = 0,
      j = dict.indexOf('<<', i);
    for (let k = j; k < dict.length; k++) {
      if (dict.startsWith('<<', k)) {
        depth++;
        k++;
      } else if (dict.startsWith('>>', k)) {
        depth--;
        k++;
        if (!depth) return dict.slice(j, k + 1);
      }
    }
    return '';
  };
  const hexToStr = h => {
    let s = '';
    for (let i = 0; i + 3 < h.length + 1; i += 4)
      s += String.fromCodePoint(parseInt(h.slice(i, i + 4), 16) || 32);
    return s;
  };
  const cmapCache = new Map();
  async function fontInfo(fontNum) {
    if (cmapCache.has(fontNum)) return cmapCache.get(fontNum);
    const fd = objs.get(fontNum)?.dict || '';
    const info = { twoByte: /Identity-H|Type0/.test(fd), map: null };
    const tu = ref(fd, 'ToUnicode');
    if (tu != null && objs.get(tu)?.raw) {
      const cm = await decode(objs.get(tu));
      const map = new Map();
      for (const blk of cm.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
        for (const p of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g))
          map.set(parseInt(p[1], 16), hexToStr(p[2]));
      for (const blk of cm.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
        for (const p of blk[1].matchAll(
          /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<([0-9a-fA-F]+)>|\[([^\]]*)\])/g
        )) {
          const lo = parseInt(p[1], 16),
            hi = parseInt(p[2], 16);
          if (p[4]) {
            const base = parseInt(p[4], 16);
            for (let c = lo; c <= hi; c++) {
              const v = base + c - lo;
              if (v <= 0x10ffff) map.set(c, String.fromCodePoint(v));
            }
          } else {
            const arr = [...p[5].matchAll(/<([0-9a-fA-F]+)>/g)];
            arr.forEach((a, k) => map.set(lo + k, hexToStr(a[1])));
          }
        }
      info.map = map;
    }
    cmapCache.set(fontNum, info);
    return info;
  }
  const W1252 = {
    0x80: '€',
    0x91: '‘',
    0x92: '’',
    0x93: '“',
    0x94: '”',
    0x95: '•',
    0x96: '–',
    0x97: '—',
  };
  function showString(codes, info) {
    let out = '';
    if (info?.twoByte) {
      for (let i = 0; i + 1 < codes.length; i += 2) {
        const c = (codes[i] << 8) | codes[i + 1];
        out += info.map?.get(c) ?? '';
      }
    } else for (const c of codes) out += info?.map?.get(c) ?? W1252[c] ?? String.fromCharCode(c);
    return out;
  }
  function parseLiteral(s, i) {
    // s[i] === '('
    const codes = [];
    let depth = 1;
    i++;
    while (i < s.length && depth) {
      let c = s.charCodeAt(i);
      if (c === 92) {
        // \
        const n = s[i + 1];
        if (/[0-7]/.test(n)) {
          const oct = s.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)[0];
          codes.push(parseInt(oct, 8));
          i += 1 + oct.length;
          continue;
        }
        const esc = { n: 10, r: 13, t: 9, b: 8, f: 12 }[n];
        if (n === '\r' || n === '\n') {
          i += 2;
          continue;
        }
        codes.push(esc ?? n.charCodeAt(0));
        i += 2;
        continue;
      }
      if (c === 40) depth++;
      else if (c === 41) {
        depth--;
        if (!depth) break;
      }
      codes.push(c);
      i++;
    }
    return [codes, i + 1];
  }
  const pages = [];
  const pageObjs = [...objs.entries()]
    .filter(([, o]) => /\/Type\s*\/Page(?![s\w])/.test(o.dict))
    .map(([n]) => n);
  // ordem das páginas pela árvore /Kids
  const ordered = [];
  const seen = new Set();
  const walk = n => {
    if (seen.has(n)) return;
    seen.add(n);
    const d = objs.get(n)?.dict || '';
    if (/\/Type\s*\/Page(?![s\w])/.test(d)) {
      ordered.push(n);
      return;
    }
    const kids = d.match(/\/Kids\s*\[([^\]]*)\]/);
    if (kids) for (const k of kids[1].matchAll(/(\d+)\s+0\s+R/g)) walk(Number(k[1]));
  };
  const root = [...objs.entries()].find(
    ([, o]) => /\/Type\s*\/Pages/.test(o.dict) && !/\/Parent/.test(o.dict)
  );
  if (root) walk(root[0]);
  for (const pn of ordered.length ? ordered : pageObjs) {
    const pd = objs.get(pn).dict;
    let res = inlineOrRef(pd, 'Resources');
    if (!res) {
      let par = ref(pd, 'Parent');
      while (par != null && !res) {
        const d = objs.get(par)?.dict || '';
        res = inlineOrRef(d, 'Resources');
        par = ref(d, 'Parent');
      }
    }
    const fontDict = inlineOrRef(res, 'Font');
    const fonts = {};
    for (const f of fontDict.matchAll(/\/([^\s\/<>\[\]]+)\s+(\d+)\s+0\s+R/g))
      fonts[f[1]] = Number(f[2]);
    const cRefs = [];
    const cm = pd.match(/\/Contents\s*(\[([^\]]*)\]|(\d+)\s+0\s+R)/);
    if (cm) {
      if (cm[3]) cRefs.push(Number(cm[3]));
      else for (const r of cm[2].matchAll(/(\d+)\s+0\s+R/g)) cRefs.push(Number(r[1]));
    }
    let content = '';
    for (const r of cRefs) if (objs.get(r)?.raw) content += (await decode(objs.get(r))) + '\n';
    let text = '',
      info = null,
      i = 0,
      lastY = null;
    const stack = [];
    while (i < content.length) {
      const ch = content[i];
      if (ch === '(') {
        const [codes, ni] = parseLiteral(content, i);
        stack.push({ codes });
        i = ni;
        continue;
      }
      if (ch === '<' && content[i + 1] !== '<') {
        const e = content.indexOf('>', i);
        const h = content.slice(i + 1, e).replace(/\s+/g, '');
        const codes = [];
        for (let k = 0; k < h.length; k += 2)
          codes.push(parseInt(h.slice(k, k + 2).padEnd(2, '0'), 16));
        stack.push({ codes });
        i = e + 1;
        continue;
      }
      if (ch === '[') {
        stack.push('[');
        i++;
        continue;
      }
      if (ch === ']') {
        const arr = [];
        while (stack.length && stack[stack.length - 1] !== '[') arr.unshift(stack.pop());
        stack.pop();
        stack.push({ arr });
        i++;
        continue;
      }
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      const tok = content.slice(i).match(/^[^\s\[\]\(\)<>\/]+|^\/[^\s\[\]\(\)<>\/]*|^<<|^>>/);
      if (!tok) {
        i++;
        continue;
      }
      const t = tok[0];
      i += t.length;
      if (t === 'Tf') {
        const name = stack[stack.length - 2];
        info =
          typeof name === 'string' && name.startsWith('/')
            ? await fontInfo(fonts[name.slice(1)])
            : null;
        stack.length = 0;
      } else if (t === 'Tj' || t === "'" || t === '"') {
        const s = stack.pop();
        if (t !== 'Tj') text += '\n';
        if (s?.codes) text += showString(s.codes, info);
        stack.length = 0;
      } else if (t === 'TJ') {
        const s = stack.pop();
        for (const it of s?.arr || []) {
          if (it?.codes) text += showString(it.codes, info);
          else if (typeof it === 'string' && Number(it) < -700) text += ' ';
        }
        stack.length = 0;
      } else if (t === 'Td' || t === 'TD') {
        const y = Number(stack[stack.length - 1]);
        if (y) text += y < 0 ? '\n' : ' ';
        else text += ' ';
        stack.length = 0;
      } else if (t === 'Tm') {
        const y = Number(stack[stack.length - 1]);
        if (lastY !== null && Math.abs(y - lastY) > 1) text += '\n';
        else text += ' ';
        lastY = y;
        stack.length = 0;
      } else if (t === 'T*') {
        text += '\n';
        stack.length = 0;
      } else if (t === 'ET') {
        text += ' ';
        stack.length = 0;
      } else if (/^[a-zA-Z*]+$/.test(t) && !/^(true|false|null)$/.test(t)) stack.length = 0;
      else stack.push(t);
    }
    pages.push(text.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n'));
  }
  return pages;
}
if (typeof module !== 'undefined') module.exports = { pdfText };
