// 通用 CDP 小工具：连上已开的 Edge（默认 9422）某个标签页，做 eval / 截图 / 导航。
// 作为模块：import { connect } from './cdp.mjs'
// 作为 CLI：node cdp.mjs <tabUrlSubstr> [--eval file|expr] [--nav url] [--shot out.png]
const PORT = Number(process.env.CX_PORT || 9422);

export async function connect(sub, port = PORT) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const tab = list.find((t) => t.type === 'page' && t.url.includes(sub));
  if (!tab) throw new Error(`tab not found: ${sub}`);
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  let id = 0;
  const pend = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  });
  await new Promise((r) => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise((res) => {
    const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params }));
  });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    const ex = r.result && r.result.exceptionDetails;
    if (ex) return { __error: (ex.exception && ex.exception.description) || ex.text };
    return r.result ? r.result.result.value : null;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const nav = async (url, waitMs = 4000) => { await send('Page.navigate', { url }); await sleep(waitMs); };
  const shot = async (file) => {
    const fs = await import('node:fs');
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
    return file;
  };
  const url = async () => (await send('Runtime.evaluate', { expression: 'location.href', returnByValue: true })).result.result.value;
  return { send, ev, nav, shot, sleep, url, close: () => ws.close() };
}

const isMain = process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href;
if (isMain) {
  const fs = await import('node:fs');
  const sub = process.argv[2] || '';
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const c = await connect(sub);
  if (arg('--nav')) await c.nav(arg('--nav'), Number(arg('--wait') || 4000));
  const e = arg('--eval');
  if (e) {
    const code = fs.existsSync(e) ? fs.readFileSync(e, 'utf8') : e;
    const v = await c.ev(code);
    console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 1));
  }
  if (arg('--shot')) console.log('shot ' + (await c.shot(arg('--shot'))));
  c.close();
  process.exit(0);
}
