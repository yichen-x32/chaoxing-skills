// 学习通（超星）考试页通用驱动。前提：Edge 已通过 chaoxing_account(start) 打开，标签页停在考试答题页。
//
//   node exam.mjs state
//   node exam.mjs collect [out.json]         # 遍历全卷，导出题干/选项/当前选择
//   node exam.mjs fill <plan.json>           # plan: {"1":"D","2":"A",...,"20":"ABCD"} 或 {"<qid>":"D"}
//   node exam.mjs preview                    # 跳到「整卷预览」页（可人工复核 + 交卷按钮在这里）
//   node exam.mjs submit --yes               # 在预览页点「交卷」并点「确定」（不带 --yes 只弹确认框）
//
// 铁律：绝不手拼 reVersionSubmitTestNew 的 POST。少一个 tempSave=true 就是交卷。本脚本只用页面自带导航。
import fs from 'node:fs';
import { connect } from './cdp.mjs';

const SUB = process.env.CX_TAB || 'reVersionTestStartNew';
const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const cmd = process.argv[2];

const c = await connect(SUB).catch(() => connect('exam/preview')).catch(() => {
  console.error('没找到考试页。请确认 Edge 已打开（chaoxing_account start）且当前标签停在答题页 reVersionTestStartNew 或整卷预览页 exam/preview。');
  process.exit(2);
});

const curQid = () => c.ev(`(function(){var li=document.querySelector('.questionLi');return li?li.getAttribute('data'):null})()`);

async function qidList() {
  // 答题卡里的 li[data-asq] 就是全卷题号顺序，不依赖 qid 连续性
  return c.ev(`Array.prototype.map.call(document.querySelectorAll('#rightHeight li[data-asq], .Marking_right_280 li[data-asq]'), function(e){return e.getAttribute('data-asq');})`);
}

async function gotoIndex(i, qid, tries = 3) {
  for (let t = 0; t < tries; t++) {
    await c.ev(`getTheQuestionByStart(${i},'0')`);
    for (let k = 0; k < 40; k++) {
      await c.sleep(250);
      if ((await curQid()) === qid) return true;
    }
  }
  return false;
}

if (cmd === 'state') {
  const qids = await qidList();
  console.log(JSON.stringify({
    url: await c.url(),
    qids,
    count: qids.length,
    current: await curQid(),
    remain: await c.ev(`(function(){var e=document.querySelector('.time, #confirmTime, [class*=remain]');return e?e.innerText.trim().slice(0,12):null})()`),
    card: await c.ev(`Array.prototype.map.call(document.querySelectorAll('#rightHeight li[data-asq], .Marking_right_280 li[data-asq]'), function(e){return e.className.trim()||'-';})`),
  }, null, 1));
} else if (cmd === 'collect') {
  const qids = await qidList();
  const out = [];
  for (let i = 0; i < qids.length; i++) {
    const qid = qids[i];
    if ((await curQid()) !== qid && !(await gotoIndex(i, qid))) { out.push({ n: i + 1, qid, err: 'nav-fail' }); continue; }
    const info = await c.ev(`(function(){
      var li=document.querySelector('.questionLi[data="'+'${qid}'+'"]')||document.querySelector('.questionLi');
      if(!li) return null;
      var stem=(li.querySelector('h3.mark_name')||{}).innerText||'';
      var type=/多选/.test(stem)?'multi':(/判断/.test(stem)?'judge':'single');
      var opts=Array.prototype.map.call(li.querySelectorAll('.answerBg'),function(b){var s=b.querySelector('span');return {k:s?s.getAttribute('data'):null,t:(b.querySelector('.answer_p')||{innerText:''}).innerText.replace(/\\s+/g,' ').trim()};});
      var sel=Array.prototype.map.call(li.querySelectorAll('.answerBg span'),function(s){return /check|selected|current/i.test(s.className)?s.getAttribute('data'):null;}).filter(Boolean);
      var inp=li.querySelector('input[name="answer'+li.getAttribute('data')+'"], input[name="answers'+li.getAttribute('data')+'"]');
      return {qid:li.getAttribute('data'), stem:stem.replace(/\\s+/g,' ').trim(), type:type, opts:opts, sel:sel.length?sel:(inp&&inp.value?inp.value.split(''):[]), val:inp?inp.value:null};
    })()`);
    out.push(Object.assign({ n: i + 1 }, info || { err: 'read-fail' }));
  }
  const file = arg(3) || 'exam_paper.json';
  fs.writeFileSync(file, JSON.stringify(out, null, 1));
  console.log('collected ' + out.length + ' -> ' + file);
  console.log(out.map((q) => `${q.n}. [${q.type || '?'}] ${String(q.stem || q.err).slice(0, 40)} sel=${(q.sel || []).join('') || '-'}`).join('\n'));
} else if (cmd === 'fill') {
  const planFile = process.argv[3];
  const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
  const qids = await qidList();
  const log = [];
  for (let i = 0; i < qids.length; i++) {
    const qid = qids[i];
    const raw = plan[qid] !== undefined ? plan[qid] : plan[String(i + 1)];
    if (raw === undefined) { log.push(`${i + 1}: skip`); continue; }
    const letters = Array.isArray(raw) ? raw : String(raw).toUpperCase().split('');
    if ((await curQid()) !== qid && !(await gotoIndex(i, qid))) { log.push(`${i + 1}: nav-fail`); continue; }
    const r = await c.ev(`(function(){
      var qid='${qid}', ls=${JSON.stringify(letters)};
      var li=document.querySelector('.questionLi[data="'+qid+'"]');
      if(!li) return 'no-li';
      var done=[];
      ls.forEach(function(L){
        var s=li.querySelector('span.addChoice[data="'+L+'"]')||li.querySelector('span.addMultipleChoice[data="'+L+'"]');
        if(!s) return;
        var bg=s.closest('.answerBg');
        var on=/check|selected/i.test(s.className);
        if(!on){ bg.click(); done.push(L); } else done.push(L+'(already)');
      });
      var inp=li.querySelector('input[name="answer'+qid+'"], input[name="answers'+qid+'"]');
      return {clicked:done, val:inp?inp.value:null};
    })()`);
    log.push(`${i + 1}: ${letters.join('')} -> ${JSON.stringify(r)}`);
    await c.sleep(250);
  }
  console.log(log.join('\n'));
} else if (cmd === 'preview') {
  const v = await c.ev(`(function(){ if(typeof topreview!=='function') return 'no-fn'; topreview(); return 'ok'; })()`);
  console.log(v);
} else if (cmd === 'submit') {
  const c2 = await connect('exam/preview');
  const click = await c2.ev(`(function(){
    var a=Array.prototype.filter.call(document.querySelectorAll('a.completeBtn'),function(e){return (e.innerText||'').trim()==='交卷';});
    if(!a.length) return 'no-submit-btn';
    a[0].click(); return 'opened-confirm';
  })()`);
  console.log(click);
  if (process.argv.includes('--yes')) {
    await c2.sleep(1500);
    const ok = await c2.ev(`(function(){
      var t=Array.prototype.filter.call(document.querySelectorAll('div,button,a,span'),function(e){var x=(e.innerText||'').trim();var r=e.getBoundingClientRect();return x==='确定'&&r.width>0;});
      if(!t.length) return 'no-confirm-btn';
      t[t.length-1].click(); return 'confirmed';
    })()`);
    console.log(ok);
    await c2.sleep(5000);
    console.log('url ' + (await c2.url()));
  }
} else {
  console.log('usage: state | collect [out.json] | fill <plan.json> | preview | submit [--yes]');
}
c.close();
process.exit(0);
