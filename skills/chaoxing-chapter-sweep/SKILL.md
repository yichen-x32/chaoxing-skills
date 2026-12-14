---
name: chaoxing-chapter-sweep
description: 用真实 Edge 浏览器批量把超星学习通课程的章节内容刷成"已完成"（目录打勾），并处理 0 分/未作答的章节测验与作业重做。用户说"刷课""完成某门课的章节内容/任务点""学习通打勾""任务点没完成""重做测验"等时使用；适用于任意课程、任意学科，不限于某一门课。
---

# 学习通章节批量刷课（通用）

目标：让课程目录里每个任务点行变成绿色对勾，并处理需要重做的测验。全程用 `chaoxing_*` 插件驱动的真实 Edge（CDP 端口 9422），不下载、不逆向接口。

## 铁律（先用三次踩坑换来的结论）

1. **直接打开卡片页不算完成。** `mooc1.chaoxing.com/mooc-ans/knowledge/cards?knowledgeid=…` 即使停留 170 秒也不会打勾——平台只在"从目录进入"的导航链路上上报。任何"批量打开 URL"的方案都会得到一堆 NO-SWITCH 假成功。
2. **`studentstudy?chapterId=<kid>` 直接拼 URL 会 enc 校验失败**（缺 enc 或 enc 过期）。必须从目录页点行。
3. **最快路径是学习页左侧目录**：点 `span.posCatalog_name`（onclick 走 `getTeacherAjax`），只切换内嵌卡片、URL 不变。**不能用 location.href 判断切换**，判据是内嵌 `/knowledge/cards` iframe 的 `knowledgeid` 参数变成目标 kid。实测每节点 2.2 秒，停留 2 秒即可打勾。
4. **标题行不是节点。** 目录里章节标题行 id 是 `1`/`2`/`3` 这类短数字，任务点行 id 才是 `cur<9位kid>`。只用 `/^\d{6,}$/` 的行计入 pending，否则会空跑。
5. `下一节` 按钮不换页，不能用。

## 流程

### 1. 拿到课程标识
`chaoxing_account` → `list` / `start` / `login` / `wait_login`，再 `courses` 取 `courseid`、`clazzid`、`cpi`、`enc`。enc 会变：每次从目录页 URL 上重新读，或直接跑脚本让它自己从跳转里取。

### 2. 先看目录（只读）
```powershell
node scripts/catalog.mjs <courseid> <clazzid> <cpi> [enc]
```
输出 `HEAD:` 行（含页面上的 `已完成任务点: X/Y`，这是唯一可信的进度口径）+ 每行 `id / DONE|OPEN / 标题`。确认 pending 数量与预期一致再动手。

### 3. 批量打勾
```powershell
node scripts/sweep.mjs <courseid> <clazzid> <cpi> [enc] [dwellSec=2] [port=9422]
```
脚本自己：开目录页 → 取 pending（过滤标题行）→ 点首行进学习页 → 逐个点左侧目录节点 → 用 cards iframe 的 `knowledgeid` 确认 → 停留 dwell 秒。日志写到 `cx_sweep.log`，每行 `node <kid> OK 2.2s`。100 个节点约 4 分钟，建议后台跑 + 定期 `Get-Content cx_sweep.log -Tail 10`。

### 4. 复检
再跑一次 `catalog.mjs`，对比 `HEAD` 的 `已完成任务点: X/Y` 与 DONE 行数。剩余 OPEN 行若全是章节标题行即完成。

### 5. 测验 0 分 / 未作答
见 `references/quiz-redo.md`：先读状态，`重做` → `retest()` → 新答题页 → 按显示字母勾选 → 提交 → 复核成绩。**代码判定不可靠，答题内容必须自己读材料推答案**，拿不准就不交。

## 排查表

| 现象 | 原因 | 处理 |
|---|---|---|
| 全部 `FAIL(card=)` 空 | 学习页还没加载完就开点 | 进学习页后等 `[id^=cur]` > 20 再循环 |
| 一半 NO-SWITCH | 用 URL 判断切换 | 改用 cards 帧 `knowledgeid` 判据 |
| `row-missing` | kid 不是任务点行 / 目录未展开 | 过滤 `^\d{6,}$`；点"展开全部章节"再试 |
| 打勾但分数 0 | 只看了内容没答题 | 走 references/quiz-redo.md |
| PowerShell 参数错位 | `node x.mjs a '' 8` 空字符串被丢弃 | 用哨兵值 `auto` 代替空串 |

## 边界：考试 ≠ 章节任务点

- **章节测验 / 作业**（任务点里的 `work`，0 分可重做）→ 本 skill 的 `references/quiz-redo.md`。
- **正式考试**（`examnotes` → `reVersionTestStartNew` 一题一页、有倒计时、有「交卷」）→ 用 `chaoxing-exam` skill，不要混用本 skill 的流程。
- 本 skill 的 `scripts/catalog.mjs` 输出的 `cx_catalog.txt`（`kid 状态 标题`）也是 `chaoxing-exam/scripts/docs.mjs --from` 的输入。

## 禁忌
- 不做人脸/活体绕过；页面出现实人认证立即停。
- 不在用户没要求的账号上跑；提交类动作（测验/作业）先给出答案与把握再交。
- 插件 `chaoxing_run` 对这些课程只会报 `quiz-already`，打勾仍须本 skill 驱动浏览器；插件 `points = Math.max(num,1)` 会把 0 待办算成 1，进度以页面 `已完成任务点` 为准。
