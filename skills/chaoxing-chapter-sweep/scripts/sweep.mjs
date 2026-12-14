// 学习通章节点批量打勾（通用）
// 用法: node sweep.mjs <courseid> <clazzid> <cpi> [enc] [dwellSec=2] [port=9422]
// 前置: Edge 已由 chaoxing_account 启动并已登录。
// 原理: 从目录点行进入学习页，再逐个点左侧目录 span.posCatalog_name（内部 getTeacherAjax），
//       用内嵌 /knowledge/cards iframe 的 knowledgeid 是否切到目标作为成功判据（URL 不变，不能看 location）。
import fs from 'node:fs';

const [courseid, clazzid, cpi, enc = '', dwellArg = '2', portArg = '9422'] = process.argv.slice(2);
const PORT = Number(portArg) || 9422;
const dwell = Math.max(0, Number(dwellArg));
if (!courseid || !clazzid || !cpi) {
  console.error('usage: node sweep.mjs <courseid> <clazzid> <cpi> [enc] [dwellSec] [port]');
  process.exit(2);
}
const LOG = 'cx_sweep.log';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (s) => { const line = `[${new Date().toLocaleTimeString('zh-CN', { hour12: false })}] ${s}`; console.log(line); try { fs.appendFileSync(LOG, line + '\n'); } catch {} };

const catUrl = `https://mooc2-ans.chaoxing.com/mooc2-ans/mycourse/studentcourse?courseid=${courseid}&clazzid=${clazzid}&cpi=${cpi}${enc ? `&enc=${enc}` : ''}&pageHeader=1`;
const res = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(catUrl)}`, { method: 'PUT' });
const target = await res.json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0; const pend = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
await new Promise((r) => ws.addEventListener('open', r));
const send = (m, p = {}) => new Promise((resolve) => { const i = ++id; pend.set(i, resolve); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); return r.result && r.result.result ? r.result.result.value : null; };
await send('Page.enable'); await send('Runtime.enable');

// 1) 目录
for (let i = 0; i < 60; i++) { const n = await ev('document.querySelectorAll(".chapter_item").length'); if (n > 20) break; await sleep(400); }
await ev('(() => { var a = [...document.querySelectorAll("a,span,div")].find((e) => /展开全部章节/.test(e.innerText || "") && e.children.length === 0); if (a) a.click(); return 1; })()');
await sleep(600);
const rows = await ev(`(() => {
  var out = [], ns = document.querySelectorAll('.chapter_item');
  for (var i = 0; i < ns.length; i++) {
    var n = ns[i];
    out.push({ id: String(n.id || '').replace(/^cur/, ''), done: !!n.querySelector('.catalog_task .catalog_state.icon_yiwanc') });
  }
  return out;
})()`);
const pending = (rows || []).filter((r) => /^\d{6,}$/.test(r.id) && !r.done).map((r) => r.id);
const head = await ev(`(() => { var e = document.querySelector('.bodyHead') || document.body; return String(e.innerText || '').replace(/\\s+/g, ' ').slice(0, 120); })()`);
log('HEAD ' + head);
log('pending=' + pending.length);
if (!pending.length) { console.log('没有待完成节点'); process.exit(0); }

// 2) 进入学习页
await ev(`(() => { var r = document.getElementById('cur${pending[0]}'); var a = r && (r.querySelector('a.clicktitle') || r.querySelector('a')); if (a) a.click(); return 1; })()`);
for (let i = 0; i < 60; i++) { const n = await ev('document.querySelectorAll("[id^=cur]").length'); if (n > 20) break; await sleep(300); }
await sleep(2000);

const CARD_KID = `(() => {
  var out = '';
  function w(x, d) {
    if (!x || d > 3) return;
    var doc = null; try { doc = x.document; } catch (e) { return; }
    if (!doc) return;
    var h = ''; try { h = String(x.location.href); } catch (e) {}
    if (h.indexOf('/knowledge/cards') >= 0) { var m = /knowledgeid=(\\d+)/.exec(h); if (m) out = m[1]; }
    var fs = []; try { fs = doc.querySelectorAll('iframe'); } catch (e) {}
    for (var i = 0; i < fs.length; i++) w(fs[i].contentWindow, d + 1);
  }
  w(window, 0);
  return out;
})()`;

// 3) 逐个节点
let okN = 0, failN = 0;
for (const kid of pending) {
  const t0 = Date.now();
  const click = await ev(`(() => {
    var row = document.getElementById('cur${kid}');
    if (!row) return 'row-missing';
    var s = row.querySelector('span.posCatalog_name') || row.querySelector('.posCatalog_name');
    if (!s) return 'span-missing';
    s.click();
    return 'clicked';
  })()`);
  let got = '';
  for (let i = 0; i < 40; i++) { got = String(await ev(CARD_KID) || ''); if (got === kid) break; await sleep(200); }
  const ok = got === kid;
  if (ok) { await sleep(dwell * 1000); okN++; } else { failN++; }
  log(`node ${kid} ${ok ? 'OK' : 'FAIL(' + click + ',card=' + got + ')'} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
log(`SWEEP END ok=${okN} fail=${failN} pendingWas=${pending.length}`);
console.log('完成。请再跑一次 catalog.mjs 复核 HEAD 的「已完成任务点」。');
process.exit(0);
