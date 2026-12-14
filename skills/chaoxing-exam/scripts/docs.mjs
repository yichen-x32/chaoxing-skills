// 抓学习通课程章节文档正文（取答案素材用）。
// 前提：Edge 已登录学习通并开着任意 mooc1.chaoxing.com 标签页（考试页/课程页都行）。
//
//   node docs.mjs <courseid> <clazzid> <cpi> <kid,kid,...>            # 抓指定节点的正文
//   node docs.mjs ... --from cx_catalog.txt                          # 抓目录文件里所有节点
//   node docs.mjs ... --grep 书包,开馆,带宽                              # 只打印命中关键词的上下文
//   node docs.mjs ... --out docs.txt                                 # 全量落盘
//
// 图片/表格不在正文里：用 cdp.mjs --nav 打开 knowledge/cards 页再 --shot 截图，然后自己看图（vision）。
import fs from 'node:fs';
import { connect } from './cdp.mjs';

const a = process.argv.slice(2);
const flag = (k, d = null) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const [courseid, clazzid, cpi, kidsArg] = a.filter((x) => !x.startsWith('--') && !['--from', '--grep', '--out'].includes(a[a.indexOf(x) - 1] || ''));
let kids = kidsArg && kidsArg !== '--from' ? kidsArg.split(',').map((s) => s.trim()).filter(Boolean) : [];
const from = flag('--from');
if (from) {
  kids = fs.readFileSync(from, 'utf8').split(/\r?\n/)
    .map((l) => (l.match(/^\s*(\d{6,})/) || [])[1]).filter(Boolean);
}
if (!courseid || !clazzid || !cpi || !kids.length) {
  console.log('usage: node docs.mjs <courseid> <clazzid> <cpi> <kid,...|"--from file"> [--grep a,b] [--out f.txt]');
  process.exit(1);
}

const c = await connect(process.env.CX_TAB || 'mooc1.chaoxing.com').catch((e) => {
  console.error('需要同源标签页：请先打开任意 mooc1.chaoxing.com 页面（考试页/课程页/章节页），或在 Edge 里登录学习通。\n' + e.message);
  process.exit(1);
});
const res = await c.ev(`(async () => {
  var ids = ${JSON.stringify(kids)};
  var out = {};
  for (var kid of ids) {
    var u = 'https://mooc1.chaoxing.com/knowledge/cards?clazzid=${clazzid}&courseid=${courseid}&knowledgeid=' + kid + '&num=0&ut=s&cpi=${cpi}&v=20160407-1';
    try {
      var r = await fetch(u, { credentials: 'include' });
      var t = await r.text();
      var d = new DOMParser().parseFromString(t, 'text/html');
      d.querySelectorAll('script,style').forEach(function (s) { s.remove(); });
      out[kid] = (d.body.innerText || '').replace(/\\s+/g, ' ').trim();
    } catch (e) { out[kid] = 'ERR:' + e.message; }
  }
  return out;
})()`);
c.close();
if (!res || res.__error) { console.log(JSON.stringify(res)); process.exit(1); }

const outFile = flag('--out');
if (outFile) fs.writeFileSync(outFile, Object.entries(res).map(([k, v]) => `### ${k}\n${v}\n`).join('\n'));

const kws = (flag('--grep') || '').split(',').filter(Boolean);
if (!kws.length) {
  for (const [k, v] of Object.entries(res)) console.log(`### ${k} (${v.length})\n${v.slice(0, 700)}\n`);
} else {
  for (const [k, v] of Object.entries(res)) {
    for (const kw of kws) {
      let i = v.indexOf(kw);
      while (i >= 0) {
        console.log(`[${k}] ${kw}: ...${v.slice(Math.max(0, i - 90), i + 120)}...`);
        i = v.indexOf(kw, i + kw.length);
      }
    }
  }
}
