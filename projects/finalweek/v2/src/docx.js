// docx.js — 纯前端读取 .docx 并抽成题目，零依赖。
// .docx 本质是 zip，正文在 word/document.xml；这里手写最小 zip 解析 + raw inflate，
// 优先用浏览器 DecompressionStream，老 WebView 回退到自带 inflate。

function findEOCD(u8) {
  for (let i = u8.length - 22; i >= 0 && i >= u8.length - 22 - 65535; i--) {
    if (u8[i] === 0x50 && u8[i + 1] === 0x4b && u8[i + 2] === 0x05 && u8[i + 3] === 0x06) return i;
  }
  return -1;
}

const u16 = (u8, i) => u8[i] | (u8[i + 1] << 8);
const u32 = (u8, i) => (u8[i] | (u8[i + 1] << 8) | (u8[i + 2] << 16) | (u8[i + 3] << 24)) >>> 0;

// ---------------------------------------------------------------- inflate
const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

function inflateRaw(data) {
  let pos = 0, bitBuf = 0, bitCnt = 0;
  const out = [];
  const getBit = () => {
    if (!bitCnt) { bitBuf = data[pos++] || 0; bitCnt = 8; }
    const b = bitBuf & 1; bitBuf >>= 1; bitCnt--;
    return b;
  };
  const getBits = (n) => { let v = 0; for (let i = 0; i < n; i++) v |= getBit() << i; return v; };

  function build(lengths) {
    let max = 0;
    for (const l of lengths) if (l > max) max = l;
    const count = new Array(max + 1).fill(0);
    for (const l of lengths) if (l) count[l]++;
    const next = new Array(max + 1).fill(0);
    let code = 0;
    for (let b = 1; b <= max; b++) { code = (code + count[b - 1]) << 1; next[b] = code; }
    const table = new Map();
    for (let n = 0; n < lengths.length; n++) {
      const l = lengths[n];
      if (l) table.set((l << 16) | next[l]++, n);
    }
    return { table, max };
  }
  function decode(h) {
    let code = 0;
    for (let len = 1; len <= h.max; len++) {
      code = (code << 1) | getBit();
      const sym = h.table.get((len << 16) | code);
      if (sym !== undefined) return sym;
    }
    throw new Error('docx：压缩数据损坏');
  }

  let final = 0;
  do {
    final = getBit();
    const type = getBits(2);
    if (type === 0) {
      bitCnt = 0; bitBuf = 0;
      const len = data[pos] | (data[pos + 1] << 8); pos += 4;
      for (let i = 0; i < len; i++) out.push(data[pos++]);
    } else if (type === 1 || type === 2) {
      let lit, dist;
      if (type === 1) {
        const l = new Array(288).fill(0);
        for (let i = 0; i <= 143; i++) l[i] = 8;
        for (let i = 144; i <= 255; i++) l[i] = 9;
        for (let i = 256; i <= 279; i++) l[i] = 7;
        for (let i = 280; i <= 287; i++) l[i] = 8;
        lit = build(l);
        dist = build(new Array(30).fill(5));
      } else {
        const hlit = getBits(5) + 257, hdist = getBits(5) + 1, hclen = getBits(4) + 4;
        const cl = new Array(19).fill(0);
        for (let i = 0; i < hclen; i++) cl[CL_ORDER[i]] = getBits(3);
        const clh = build(cl);
        const lens = [];
        while (lens.length < hlit + hdist) {
          const sym = decode(clh);
          if (sym < 16) lens.push(sym);
          else if (sym === 16) { const rep = getBits(2) + 3, prev = lens[lens.length - 1] || 0; for (let i = 0; i < rep; i++) lens.push(prev); }
          else if (sym === 17) { const rep = getBits(3) + 3; for (let i = 0; i < rep; i++) lens.push(0); }
          else { const rep = getBits(7) + 11; for (let i = 0; i < rep; i++) lens.push(0); }
        }
        lit = build(lens.slice(0, hlit));
        dist = build(lens.slice(hlit));
      }
      for (;;) {
        const sym = decode(lit);
        if (sym < 256) out.push(sym);
        else if (sym === 256) break;
        else {
          if (!dist.max) throw new Error('docx：压缩数据损坏');
          const L = LEN_BASE[sym - 257] + getBits(LEN_EXTRA[sym - 257]);
          const ds = decode(dist);
          const D = DIST_BASE[ds] + getBits(DIST_EXTRA[ds]);
          for (let i = 0; i < L; i++) out.push(out[out.length - D]);
        }
      }
    } else {
      throw new Error('docx：压缩数据损坏');
    }
  } while (!final);

  return Uint8Array.from(out);
}

async function inflate(raw) {
  if (typeof DecompressionStream === 'function') {
    try {
      const ds = new DecompressionStream('deflate-raw');
      const ab = await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer();
      return new Uint8Array(ab);
    } catch (e) { /* 回退 */ }
  }
  return inflateRaw(raw);
}

// ---------------------------------------------------------------- zip → xml
export async function docxXml(arrayBuffer) {
  const u8 = new Uint8Array(arrayBuffer);
  const eocd = findEOCD(u8);
  if (eocd < 0) throw new Error('不是有效的 docx 文件（找不到 zip 目录）');
  const count = u16(u8, eocd + 10);
  let off = u32(u8, eocd + 16);
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (off + 46 > u8.length || u32(u8, off) !== 0x02014b50) break;
    const method = u16(u8, off + 10);
    const compSize = u32(u8, off + 20);
    const nameLen = u16(u8, off + 28);
    const extraLen = u16(u8, off + 30);
    const cmtLen = u16(u8, off + 32);
    const localOff = u32(u8, off + 42);
    const name = new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nameLen));
    entries.set(name, { method, compSize, localOff });
    off += 46 + nameLen + extraLen + cmtLen;
  }
  const e = entries.get('word/document.xml');
  if (!e) throw new Error('docx 里没有正文（word/document.xml）');
  const lh = e.localOff;
  if (u32(u8, lh) !== 0x04034b50) throw new Error('docx：文件头损坏');
  const start = lh + 30 + u16(u8, lh + 26) + u16(u8, lh + 28);
  const raw = u8.subarray(start, start + e.compSize);
  let bytes;
  if (e.method === 0) bytes = raw;
  else if (e.method === 8) bytes = await inflate(raw);
  else throw new Error('docx：不支持的压缩方式');
  return new TextDecoder('utf-8').decode(bytes);
}

/** 取段落文本，一段一行。 */
export function xmlToLines(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('docx 正文解析失败');
  const ps = doc.getElementsByTagName('w:p');
  const lines = [];
  for (let i = 0; i < ps.length; i++) {
    let s = '';
    const nodes = ps[i].getElementsByTagName('*');
    for (let j = 0; j < nodes.length; j++) {
      const n = nodes[j];
      const tag = n.localName || n.nodeName;
      if (tag === 't') s += n.textContent;
      else if (tag === 'tab') s += ' ';
      else if (tag === 'br') s += '\n';
    }
    for (const part of s.replace(/\u00a0/g, ' ').split('\n')) {
      const t = part.trim();
      if (t) lines.push(t);
    }
  }
  return lines;
}

export async function readDocx(file) {
  return xmlToLines(await docxXml(await file.arrayBuffer()));
}

// ---------------------------------------------------------------- 文本 → 题目
const RE_Q = /^\s*(?:第\s*)?(\d+)\s*(?:题)?\s*[.、．)）:：]\s*(.*)$/;
const RE_OPT = /^\s*[（(]?([A-Ha-h])[）)]?\s*[.、．)）:：]?\s*(.+)$/;
const RE_ANS = /^\s*(?:正确)?(?:答案|answer|ans)\s*[:：]?\s*([A-Ha-h])/i;
const RE_EXP = /^\s*(?:解析|解答|说明|explanation)\s*[:：]?\s*(.*)$/i;

export function parseBankText(text) {
  const lines = String(text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const questions = [], issues = [];
  let cur = null, field = 'stem';

  const finish = () => {
    if (!cur) return;
    const stem = cur.stem.trim();
    const options = cur.options.map((s) => s.trim()).filter(Boolean);
    if (!stem) issues.push({ num: cur.num, reason: '题干为空', raw: cur.raw });
    else if (options.length < 2) issues.push({ num: cur.num, reason: '少于 2 个选项', raw: cur.raw });
    else if (cur.answer == null) issues.push({ num: cur.num, reason: '没有找到「答案：X」', raw: cur.raw });
    else if (cur.answer >= options.length) issues.push({ num: cur.num, reason: '答案超过选项数', raw: cur.raw });
    else {
      questions.push({
        num: cur.num, stem, options, answer: cur.answer,
        explanation: cur.explanation.trim(),
        multi: cur.multi, multiLine: cur.multiLine,
      });
    }
    cur = null;
  };

  for (const line of lines) {
    if (cur) {
      let m = RE_ANS.exec(line);
      if (m) {
        const all = line.match(/[A-Ha-h]/g) || [];
        cur.answer = m[1].toUpperCase().charCodeAt(0) - 65;
        cur.multi = all.length > 1;
        cur.multiLine = cur.multi ? line : '';
        field = 'answer';
        continue;
      }
      m = RE_EXP.exec(line);
      if (m) { cur.explanation = m[1] || ''; field = 'explanation'; continue; }
      m = RE_OPT.exec(line);
      if (m && (field !== 'explanation' || (m[1].toUpperCase().charCodeAt(0) - 65) === cur.options.length)) {
        cur.options.push(m[2]); field = 'option'; continue;
      }
    }
    const qm = RE_Q.exec(line);
    if (qm) {
      finish();
      cur = { num: qm[1], stem: qm[2] || '', options: [], answer: null, explanation: '', multi: false, multiLine: '', raw: [] };
      cur.raw.push(line);
      field = 'stem';
      continue;
    }
    if (cur) {
      cur.raw.push(line);
      if (field === 'stem') cur.stem += (cur.stem ? '\n' : '') + line;
      else if (field === 'option') cur.options[cur.options.length - 1] += '\n' + line;
      else if (field === 'explanation') cur.explanation += '\n' + line;
    } else {
      issues.push({ num: '?', reason: '不属于任何题目的行', raw: line });
    }
  }
  finish();
  return { questions, issues, lines: lines.length };
}
