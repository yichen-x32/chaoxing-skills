# 学习通考试页 · 接口与 DOM 细节（实测）

## URL 与跳转

| 阶段 | URL |
|---|---|
| 考试须知 | `/exam-ans/exam/test/examcode/examnotes?courseId=&classId=&examId=&cpi=` |
| 答题（一题一页） | `/exam-ans/exam/test/reVersionTestStartNew?courseId=&classId=&tId=&id=&p=1&tag=1&start=<0基>&enc=&cpi=&openc=&newMooc=true` |
| 整卷预览（交卷入口） | `/exam-ans/mooc2/exam/preview?courseId=&classId=&start=&cpi=&examRelationId=<tId>&examRelationAnswerId=<relationId>&newMooc=true&openc=&enc=` |
| 交卷结果 | `/exam-ans/exam/test/look?courseId=&classId=&examId=&examAnswerId=<relationId>&cpi=` |

- `id` / `examRelationAnswerId` = 本次作答关系 id（一题一页 URL 里的 `id`），重考后会换新值。
- `enc` 是一次性票据，页面自己每次导航都会刷新；**旧 enc 复用 → `无权限访问!`**。
- 用 `start` 超出范围（如 `start=20`）→ `无效参数!`，并离开考场页。

## 临时保存 vs 交卷（同一个接口）

```
POST /exam-ans/exam/test/reVersionSubmitTestNew
     ?classId=&courseId=&cpi=&testPaperId=<tId>&testUserRelationId=<relationId>
     &tempSave=true&version=1&view=json
body: #submitTest 表单序列化（含 answer<qid> / answers<qid>）
Hdr : X-Requested-With: XMLHttpRequest
```

- `tempSave=true` → 暂存，返回 `{"msg":"提交成功","realRemainTime":N,"data":"lastUpdateTime|remainTime|enc"}`。
- **缺 `tempSave`（或 `tempSave=false`）→ 正式交卷**，返回 `{"msg":"提交成功","consumeMinutes":N}`，卷子定案。
- 因此：取 enc 的临时保存脚本风险极高，**改用页面 `getTheQuestionByStart` 导航**（它内部就是带 `tempSave=true` 的保存）。

## 题目 DOM

```html
<div class="questionLi whiteDiv" data="882041122">      <!-- data = qid -->
  <h3 class="mark_name">1. (单选题, 5.0 分) 题干…</h3>
  <ul class="stem_answer">
    <li class="clearfix answerBg singleoption" onclick="addChoice(this)">
      <span data="A" qid="882041122" class="addChoice choice882041122 num_option fl">A</span>
      <div class="fl answer_p">选项文本</div>
    </li>
  </ul>
  <input type="hidden" name="answer882041122" value=""><!-- 单选 -->
</div>
```

- 多选：`onclick="addMultipleChoice(this)"`、span 类 `addMultipleChoice ... num_option_dx`、隐藏字段 **`answers<qid>`**（值如 `ABCD`）、选中后 span 多一个 `check_answer_dx`。
- 答题卡：`#rightHeight li[data-asq]`（或 `.Marking_right_280 li[data-asq]`），`class` 含 `active`=已作答、`current`=当前题；`onclick="getTheQuestionByStart(i,'0')"`。
- 题型判定：看题干文本里 `(单选题` / `(多选题` / `(判断题`。

## 关键函数

| 函数 | 作用 |
|---|---|
| `getTheQuestionByStart(i,'0')` | 翻到第 i+1 题（0 基），内部先暂存 |
| `getTheQuestionByStart(i,'1')` | 同上但保留？实测用 `'0'` 即可 |
| `getTheNextQuestion(1 / -1)` | 下一题 / 上一题；最后一题的「下一步」= `topreview()` |
| `topreview()` | 进整卷预览页（交卷按钮在这一页） |
| `finalSubmit()` | 预览页「交卷」→ 弹「确认交卷？」→ 点蓝色「确定」 |
| `checkSubmitButton()` | 交卷前置校验，返回 true/false（有未保存题会 toast 并 false）|

## 表单里值得注意的隐藏字段

`paperId`（卷 id）、`testPaperId`（=tId）、`testUserRelationId`、`examCreateUserId`、`enc`、`start`、`questionId`、`remainTime`、`encRemainTime`、`encLastUpdateTime`、`tempSave`、`openc`、`cpi`、`monitorStatus/monitorOp`（监考开关，正常 0/-1）。

## 课程材料

```
GET /knowledge/cards?clazzid=&courseid=&knowledgeid=<kid>&num=0&ut=s&cpi=&v=20160407-1
```
去掉 `script/style` 后 `body.innerText` 即正文。注意：mooc1 主机可用，`mooc2-ans` 主机对同样路径 404；图片走 `p.ananas.chaoxing.com`（直连 403、页面内 fetch CORS 被拦 → 用截图）。
