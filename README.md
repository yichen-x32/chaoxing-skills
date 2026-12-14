# chaoxing-skills

面向 [DeepSeek Harness](https://github.com/deepseek-ai) 的学习通（超星）技能集合。通过已经登录学习通的真实 Edge 浏览器和 CDP（默认端口 `9422`）完成章节任务点、章节测验/作业重做以及正式考试流程。

> 本项目只自动化浏览器操作，不绕过验证码、人脸/活体认证，也不修改或伪造平台记录。请只用于你有权访问的课程，并遵守所在学校与平台的规定。

## 包含的技能

| 技能 | 用途 | 主要入口 |
| --- | --- | --- |
| [`chaoxing-chapter-sweep`](skills/chaoxing-chapter-sweep/SKILL.md) | 批量完成章节任务点、复查目录进度、处理 0 分/未作答的章节测验与作业 | `scripts/catalog.mjs`、`scripts/sweep.mjs`、`references/quiz-redo.md` |
| [`chaoxing-exam`](skills/chaoxing-exam/SKILL.md) | 正式考试：读取状态、导出整卷、按课程材料核对答案、填答、整卷预览、交卷与重考 | `scripts/exam.mjs`、`scripts/docs.mjs`、`scripts/cdp.mjs` |

章节测验/作业和正式考试是两套流程：前者用 `chaoxing-chapter-sweep`，后者用 `chaoxing-exam`，不要混用。

## 前置条件

- DeepSeek Harness，并启用可启动/选择 Edge 调试会话的 `chaoxing_*` 工具（`chaoxing_account` 等）；脚本只连接已打开的浏览器。
- Edge 已登录学习通，并以远程调试端口 `9422` 运行（可用 `chaoxing_account` 的 `start` / `login` 流程）。
- Node.js 22 或更新版本（脚本直接使用全局 `fetch` 与 `WebSocket`，无需安装 npm 依赖）。

## 安装

把需要的技能目录复制到 DeepSeek Harness 的用户技能目录 `~/.dsh/skills/`，然后重新加载/重启 DeepSeek Harness：

```powershell
git clone https://github.com/yichen-x32/chaoxing-skills.git
Copy-Item -Recurse -Force .\chaoxing-skills\skills\* "$env:USERPROFILE\.dsh\skills\"
```

也可以只复制其中一个技能目录。

## 快速开始

### 章节任务点与测验

先只读查看课程目录和完成进度，确认待办数量后再运行批量脚本：

```powershell
cd "$env:USERPROFILE\.dsh\skills\chaoxing-chapter-sweep"
node scripts/catalog.mjs <courseid> <clazzid> <cpi> [enc]
node scripts/sweep.mjs <courseid> <clazzid> <cpi> [enc] [dwellSec=2] [port=9422]
```

完成后再次运行 `catalog.mjs`，以页面上的“已完成任务点”和 DONE 行为准。测验/作业的重做步骤与注意事项见 [`references/quiz-redo.md`](skills/chaoxing-chapter-sweep/references/quiz-redo.md)；没有材料依据的题不要猜。

### 正式考试

进入考试需要手动完成人机滑块；交卷前务必先预览并核对整卷：

```powershell
cd "$env:USERPROFILE\.dsh\skills\chaoxing-exam"
node scripts/exam.mjs state
node scripts/exam.mjs collect exam_paper.json
node scripts/docs.mjs <courseid> <clazzid> <cpi> --from cx_catalog.txt --out docs.txt
node scripts/exam.mjs fill plan.json
node scripts/exam.mjs preview
node scripts/exam.mjs submit          # 不带 --yes 时只弹出确认框
```

`plan.json` 的格式为 `{"1":"D","2":"A","20":"ABCD"}`（键也可以是 qid）。脚本只负责动作，答案必须来自课程材料或用户提供的依据；拿不准的题不要硬选。详细规则、接口说明与排查表见 [`skills/chaoxing-exam/SKILL.md`](skills/chaoxing-exam/SKILL.md) 和 [`references/endpoints.md`](skills/chaoxing-exam/references/endpoints.md)。

## 目录结构

```text
skills/
├── chaoxing-chapter-sweep/
│   ├── SKILL.md
│   ├── references/
│   │   └── quiz-redo.md
│   └── scripts/
│       ├── catalog.mjs
│       └── sweep.mjs
└── chaoxing-exam/
    ├── SKILL.md
    ├── references/
    │   └── endpoints.md
    └── scripts/
        ├── cdp.mjs
        ├── docs.mjs
        └── exam.mjs
```

## 注意事项

- 脚本依赖学习通页面当前的 DOM、URL 和接口行为；平台改版后可能需要调整选择器或流程。
- 运行脚本产生的 `cx_sweep.log`、`exam_paper.json`、`preview_check.json`、`docs.txt` 等本地文件可能包含课程或题目信息，请勿随意提交到公开仓库（`.gitignore` 已覆盖常见产物）。
- 交卷、提交测验、重考可能是不可逆操作；首次使用时逐步检查输出，不要直接加 `--yes`。

## License

[MIT](LICENSE)
