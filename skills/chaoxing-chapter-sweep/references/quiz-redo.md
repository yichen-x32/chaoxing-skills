# 章节测验 / 作业：读状态、重做、作答、提交

打勾打完了但测验 0 分，通常是**答题本身**没对，而不是没打勾。学习通每个任务点最多做两次，所以 0 分时页面会显示 `重做 还可以重做1次`——这是可用的第二次机会。

## 1. 读状态（只读，先看清楚再动手）

打开卡片页，递归进 work 帧读文本：

```
https://mooc1.chaoxing.com/mooc-ans/knowledge/cards?clazzid=<clazzid>&courseid=<courseid>&knowledgeid=<kid>&num=<num>&ut=s&cpi=<cpi>&v=20
```

帧层级：top → cards iframe → work iframe → `doHomeWorkNew` / `selectWorkQuestionYiPiYue`。最多递归 3–4 层。

文本里会出现三种形态之一：
- `已完成 本次成绩：0 最终成绩：0 重做 还可以重做1次` → 需要重做
- `已完成 本次成绩：4 最终成绩：4` → 已满分，别动
- 待完成、有选项表单 → 从未作答

## 2. 触发重做

`重做` 不是链接，是带内联事件的 span：

```js
// <span onclick="$('.mask').css('display','block');$('#redoWin').show();">重做</span>
el.click();                                  // 弹 #redoWin
document.querySelector('#redoWin .redoBtn, #redoWin a.btn, #redoWin span.btn')?.click();  // 点「确定」→ retest()
```

`retest()` 实际请求：

```js
$.ajax({ type: 'get', url: _HOST_CP2_ + '/work/retest',
  data: { courseId, classId, workId, workAnswerId, knowledgeid, jobid, enc, cpi },
  success: (d) => { if (d.status) location.href = d.url; else alert(d.msg); } });
```

成功后跳 `mooc-ans/work/doHomeWorkNew?...&workAnswerId=<new>`，状态变「待完成」。

## 3. 作答（三个必须注意的坑）

1. **`input[value]` 不是字母。** 实测一套题 order/val 映射为 `A→D, B→B, C→F, D→A, E→E, F→C`。按 li 里**显示的字母**找元素，绝不能按 `value` 反推。
2. **只点 `input.click()`，不要再点 li 或父节点。** 父节点上的 jQuery handler 会二次取反：实测把选中的全清空、还误勾了一个没选的选项。
3. 提交按钮是 `a.workBtnIndex` 里文本为「提交」的元素，点它内部的 span 有时无效但请求已发出；出现 `#confirmSubWin` 就点其中的「确定」。

提交后页面会变成 `selectWorkQuestionYiPiYue`（批阅页），复查文本出现 `本次成绩：N 最终成绩：N` 才算成功。

## 4. 答案从哪来

**不要让代码猜，也不要让模型凭印象答。** 材料就在题干里（大段时政原文、教材摘录），正确选项基本是原文的复述；错误项通常是**张冠李戴**（把发言人 A 的话安到 B 头上、把记者会的话说成演讲内容）。

做法：逐项回原文核对主语、场合、时间、数字。核对不了的选项不要选。多选漏选和错选通常都是 0 分，所以没把握的题宁可先不交、把材料和可疑点列给用户。

## 5. 复核

重跑 `catalog.mjs`，看 HEAD 的 `已完成任务点: X/Y` 是否变成全绿；同时确认该行 `done`。如果分数仍是 0 且 `还可以重做` 次数用完，这门课的这个任务点只能等老师重开，不要尝试绕过。
