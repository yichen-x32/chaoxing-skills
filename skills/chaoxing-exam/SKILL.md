---
name: chaoxing-exam
description: 用真实 Edge 驱动超星学习通（mooc1.chaoxing.com）的正式考试：进入考试、导出整卷题目、按课程材料推答案、逐题填答、整卷复核、程序化交卷、必要时重考。用户说"帮我做学习通的考试""入馆教育考试""课程期末考试""重考这门考试""考试自动答题"等时使用。**不用于**章节测验/作业（那是 chaoxing-chapter-sweep 的 references/quiz-redo.md）。
---

# 学习通考试全流程（通用）

目标：在**不猜**的前提下把一份学习通正式考试答完并交卷。脚本只负责"动作"，答案必须来自课程材料或用户提供的依据。

配套：`chaoxing_account`（起浏览器/登录/列课程）+ 本 skill 的 `scripts/`。端口默认 9422。

## 铁律（每条都是真金白银换来的）

1. **`reVersionSubmitTestNew` 少一个 `tempSave=true` 就是正式交卷。** 手拼这个 POST 极容易把空白卷交上去（实战踩过：返回 `{"msg":"提交成功","consumeMinutes":5}`，卷子直接作废）。**永远不要手拼**，只用页面自带的 `getTheQuestionByStart` / `topreview` 导航，它自带暂存。
2. **一题一页，`start` 是 0 基。** `start=1` 是第 2 题。`getTheQuestionByStart(i,'0')` 是唯一可靠翻页；`getTheNextQuestion(1)` 在最后一题会跳到 `start=N` 得到「无效参数!」页并把你踢出考场——别在最后一题点「下一步」。
3. **入口和每次重考都有人机滑块（拼图）**，必须用户手动拖。提前告知，然后轮询 `location.href` 是否变成 `reVersionTestStartNew` 自动接手。
4. **很多卷子「考后不允许查看」**，交卷前必须在「整卷预览」页核对一遍答案（`exam.mjs preview` + `collect`），交完就再也看不到。
5. **答的可靠性来自材料，不是来自模型印象。** 先 `docs.mjs` 抓章节正文、`cdp.mjs --shot` 截馆藏图/表格类图片，逐题回原文；核不上的题标出来，别硬选。
6. **多选题的隐藏字段是 `answers<qid>`**（单数是 `answer<qid>`），选项 span 类是 `addMultipleChoice`（单选是 `addChoice`）。
7. **交卷按钮只在「整卷预览」页**：`a.completeBtn` 文本「交卷」→ `finalSubmit()`。答题页本身没有可见的交卷按钮，别在那找。
8. 交卷后 URL 变 `/exam-ans/exam/test/look?...`；`look` 页提示「未提交考试，请提交后再查看」= 还在作答中，不是失败。
9. 允许重考时，重考 = 结果页「重考」→ `examnotes?reset=true` → 勾「我已阅读并同意」→「进入考试」→ 滑块（again）。

## 流程

### 1. 定位考试
`chaoxing_account` → `start` / `login` / `wait_login` → `courses` 拿 `courseid / clazzid / cpi`。
考试入口页（`examnotes`）形如：
```
https://mooc1.chaoxing.com/exam-ans/exam/test/examcode/examnotes?courseId=<courseid>&classId=<clazzid>&examId=<tId>&cpi=<cpi>
```
「进入考试」按钮是 `#startBtn`（`preEnterExam()`）→ 确认弹层 `#tabIntoexam2` 的按钮（`enterExamCallBack()`）→ 滑块 `cx_slider_tip`「向右拖动滑块填充拼图」。**滑块这一步交给人。**

### 2. 进考场后先看状态
```powershell
node scripts/exam.mjs state
```
输出 `qids`（题号顺序，来自答题卡 `li[data-asq]`，不依赖 qid 连续）、`count`、`current`、`remain`、每题 `className`（`active`≈已答、`current`=当前）。

### 3. 导出整卷
```powershell
node scripts/exam.mjs collect exam_paper.json
```
逐题翻页 → 落盘 `{n, qid, stem, type, opts[{k,t}], sel, val}`。20 题约 40 秒。这一步会触发暂存（安全）。

### 4. 定答案（人工/模型，必须有出处）
```powershell
node scripts/docs.mjs <courseid> <clazzid> <cpi> --from cx_catalog.txt --out docs.txt
node scripts/docs.mjs <courseid> <clazzid> <cpi> 422983257,478864039 --grep 逾期,预约,书包,开馆
node scripts/cdp.mjs "chaoxing.com" --nav "https://mooc1.chaoxing.com/knowledge/cards?clazzid=<clazzid>&courseid=<courseid>&knowledgeid=<kid>&num=0&ut=s&cpi=<cpi>&v=20160407-1" --shot layout.png
```
- 正文能抓到就用 `docs.mjs`；**版面图/表格（馆藏布局、开放时间表、数据库列表）只能截图后看图**：`p.ananas.chaoxing.com` 的图直连 403、页面内 fetch 被 CORS 拦，截图是唯一稳定路径。
- 目录 id 用 `chaoxing-chapter-sweep/scripts/catalog.mjs` 生成 `cx_catalog.txt`。
- 每条答案写进 plan 时标注依据（原文哪一句/哪张图）。**证据弱于"原文直接对应"的单选/多选，显式告诉用户风险。**

### 5. 填答
plan 文件：`{"1":"D","2":"A",...,"20":"ABCD"}`（键可以是题号或 qid，值字母串）
```powershell
node scripts/exam.mjs fill plan.json
```
脚本按 qid 翻到对应题 → 点 `span[data=<L>]` 的 `.answerBg` → 回读隐藏字段校验；已勾选的选项不会重复点（避免多选反选）。

### 6. 复核
```powershell
node scripts/exam.mjs preview     # 跳预览页（此页 tab URL 含 exam/preview）
node scripts/exam.mjs collect preview_check.json   # 在预览页再跑一次 collect，对比 sel
```
预览页会渲染全卷且标出所选，答题卡 `1..N` 淡蓝=已答。

### 7. 交卷
```powershell
node scripts/exam.mjs submit            # 只弹「确认交卷？」
node scripts/exam.mjs submit --yes      # 弹框并点「确定」，随后打印最终 URL
```
交卷成功后页面变「交卷成功」，记录领取/提交时间、用时、`本试卷考后不允许查看`、`允许重考 N 次，已重考 M 次`。**交卷是不可逆动作：plan 没核对完不要加 `--yes`。**

## 排查表

| 现象 | 原因 | 处理 |
|---|---|---|
| `{"msg":"限时提交：考试N分钟内不允许提交"}` | 距开考太近就 POST 交卷 | 等过限制再交；别用 POST 探路 |
| 交完发现是空白卷 | 手拼了 `reVersionSubmitTestNew` 且没带 `tempSave` | 立刻重考；记住铁律 1 |
| `无权限访问!` | 用旧 `enc` 直接 GET 答题页 | 从 `examnotes` 重新进，别复用 URL |
| `无效参数!` | 最后一题点了「下一步」(`start=N`) | 用「整卷预览」页交卷 |
| `look` 页说「未提交考试」 | 还没正式交卷 | 正常，回答题页继续 |
| 选项点了没变色 | 点到 `<li>` 而不是 `.answerBg`，或 span 类不匹配（多选是 `addMultipleChoice`） | 按 span `data` 定位再 `.click()` 祖先 `.answerBg` |
| 多选题隐藏值空 | 查错了字段名 | 多选是 `answers<qid>` |
| 预览页没有交卷按钮 | 停留在答题页而非预览页 | 先 `topreview()`，tab URL 变成 `exam/preview` |
| `TypeError: Failed to fetch`（`docs.mjs`/页面内 fetch） | 当前标签不是 `mooc1.chaoxing.com` 同源页 | 先导航到 `mooc1.chaoxing.com` 任意页；可用 `CX_TAB=` 指定 |
| `没找到考试页。`（exit 2） | 没有标签停在答题页/预览页，或浏览器没起 | `chaoxing_account start`→登录→进考场；别用 `/json/new` 造标签（会踢掉 Edge） |

## 脚本自身注意
- **成熟度**：`state` / `docs.mjs` 已实测；`collect` / `fill` / `preview` / `submit` 由 2026-12-13 那次真实考试（20 题、重考一次、100 分流程）的实战脚本改写而来，逻辑一致但未在活卷上再跑一遍——首次使用时逐步看输出，别一次性 `submit --yes`。
- `scripts/cdp.mjs` 的 CLI 判定必须用 `pathToFileURL`（Windows 上 `'file://'+path` 恒不等，会静默退出）。
- `docs.mjs` 必须在 **mooc1 同源**标签页上跑，否则页面内 `fetch` 直接 `Failed to fetch`。
- 联调/测试时别用 CDP `/json/new` 新建标签，曾导致 Edge 整个退出；要新页就让用户开或用现有标签 `--nav`。

## 禁忌
- 不做人脸/活体/实人认证绕过；出现即停并告知用户。
- 不替用户决定"猜"：没有材料依据的题必须报给用户，由用户拍板。
- 交卷、重考这类不可逆动作，先复述将要发生什么再执行。
- 不要修改、删除考试记录，不要伪造提交。
