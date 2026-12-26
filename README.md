# Anyview Coding Workbench (`anyview-view`)

面向 `anyview-agent`（`ai-analysis`）的精简在线编程与 AI Agent 联调前端，内置**本地编译运行沙箱与 Agent 代理服务**，无需启动整套 Java 微服务即可开箱体验：

- **题目练习区**：内置 4 道典型编程题（`900001`–`900003` 与 `ai-analysis/resources/tutoring_questions.json` 精确对齐，`900004` 用于触发 Tier 2 混合 RAG），支持一键切换「典型错误代码」与「通过代码」；
- **多语言本地编译与评测**：支持 **Python 3 / C (GCC) / C++ 17 (G++) / Java** 本地编译、运行、超时检测（TLE）、样例比对与自定义 `stdin` 调试，直接生成标准 `SandboxFeedback` 与 `failed_cases`；
- **提交后 AI 诊断（`POST /api/v1/homework-reviews`）**：完整展示 5 字段苏格拉底式诊断结果，以及 `X-Diagnosis-Tier`、`X-Diagnosis-Cache`、`X-Diagnosis-Degraded`、L1→L3 递进与考试模式拦截；
- **主动问答学习助手（`POST /api/v1/tutoring/chat`）**：支持点击代码行号选中追问、附带当前代码/报错上下文、多轮记忆、`queue / interrupt / merge` 并发模式切换与防泄题/考试模式测试。

---

## 快速启动

### 1. 启动 `ai-analysis` 后端（默认端口 `8000`）
在你的 `anyview-agent/ai-analysis` 目录中：
```bash
uvicorn app.main:app --port 8000
```

### 2. 安装并启动本前端（同时启动本地编译运行代理 `3001` + 前端 `5173`）
```bash
npm install
npm run dev
```
启动后访问 `http://localhost:5173`。

### 可选环境变量
```bash
# 指定 ai-analysis 地址（默认 http://127.0.0.1:8000，也可在页面右上角设置弹窗中动态修改）
AI_ANALYSIS_URL=http://127.0.0.1:8000
# 如 ai-analysis 配置了 INTERNAL_TOKEN，填入一致的值
AI_INTERNAL_TOKEN=
# 本地编译运行代理端口（默认 3001）
RUNNER_PORT=3001
```
