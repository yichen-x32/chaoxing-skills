// 学习通目录快照（只读）
// 用法: node catalog.mjs <courseid> <clazzid> <cpi> [enc] [port=9422]
import fs from 'node:fs';

const [courseid, clazzid, cpi, enc = '', portArg = '9422'] = process.argv.slice(2);
const PORT = Number(portArg) || 9422;
if (!courseid || !clazzid || !cpi) {
  console.error('usage: node catalog.mjs <courseid> <clazzid> <cpi> [enc] [port]');
  process.exit(2);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const url = `https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/studentcourse?courseid=${courseid}&clazzid=${clazzid}&cpi=${cpi}${enc ? `&enc=${enc}` : ''}&pageHeader=1`;

const res = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
const target = await res.json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
await new Promise((r) => ws.addEventListener('open', r));
const send = (m, p = {}) => new Promise((resolve) => { const i = ++id; pend.set(i, resolve); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); return r.result && r.result.result ? r.result.result.value : null; };
await send('Page.enable'); await send('Runtime.enable');

for (let i = 0; i < 60; i++) { const n = await ev('document.querySelectorAll(".chapter_item").length'); if (n > 20) break; await sleep(400); }
await ev('(() => { var a = [...document.querySelectorAll("a,span,div")].find((e) => /展开全部章节/.test(e.innerText || "") && e.children.length === 0); if (a) a.click(); return 1; })()');
await sleep(800);

const head = await ev(`(() => { var e = document.querySelector('.bodyHead') || document.body; return String(e.innerText || '').replace(/\\s+/g, ' ').slice(0, 160); })()`);
const rows = await ev(`(() => {
  var out = [], ns = document.querySelectorAll('.chapter_item');
  for (var i = 0; i < ns.length; i++) {
    var n = ns[i];
    var raw = String(n.id || '');
    out.push({
      raw: raw,
      id: raw.replace(/^cur/, ''),
      done: !!n.querySelector('.catalog_task .catalog_state.icon_yiwanc'),
      pyi: (n.querySelector('.catalog_points_yi') || {}).innerText || '',
      title: String(n.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 50),
    });
  }
  return out;
})()`);

console.log('HEAD:', head);
console.log('URL:', url);
const pending = (rows || []).filter((r) => /^\d{6,}$/.test(r.id) && !r.done);
for (const r of rows || []) {
  const isNode = /^\d{6,}$/.test(r.id);
  console.log([r.id, r.done ? 'DONE' : 'OPEN', isNode ? '' : '(标题行)', r.pyi, r.title].join('\t'));
}
console.log(`nodes=${(rows || []).filter((r) => /^\d{6,}$/.test(r.id)).length} pending=${pending.length}`);
process.exit(0);
