# 华声 HuaVoice
基于 [CHIMERA](https://github.com/jamesondh/chimera-vocal-synth) 的中文物理人声合成器。无需音频样本、神经语音模型或 GPU，复用 Rust/WASM 声道引擎。

## 开发状态
初始预览版：WASM 与静态网页构建已通过，普通话规划测试通过；浏览器实际试听仍待验证。
- 人类模式入口、中文主导航、AI 快速导入（HVF JSON 校验、文件打开、提示词、演唱调度）。
- 原始普通话歌词、拼音和词典保留；新增实验性汉字/带数字声调拼音朗读、四声及轻声曲线；已通过 WASM 编译与规划测试，尚未试听或完成母语者校准，不保证自然度和准确度。暂不支持朗读中英文混排。
- 动物入口已隐藏，底层动物代码和插件保留以免破坏 ABI。
- MCP 首版为本地 stdio：获取能力、格式、校验和保存文件；不连接浏览器、不自动播放。
- 全界面汉化、精确曲谱编辑、音频分析和 MCP 实时控制为后续工作。

## 构建
安装 Rust（wasm32-unknown-unknown）与 Bun：
```sh
rustup target add wasm32-unknown-unknown
bun install --frozen-lockfile
bun run dev
```
浏览器 AudioWorklet 需要 localhost 或 HTTPS。原始源码说明见 [上游 README](docs/upstream-readme.md)。

## MCP
Node.js 18+，无需 npm 依赖：
```sh
node mcp/server.mjs
```
客户端配置 command 为 node、args 为绝对路径 /path/to/huavoice/mcp/server.mjs；可通过 HUAVOICE_PROJECT_DIR 指定文件输出目录，默认 out/hvf。工具返回的 HVF 文件可在网页快速导入。
```sh
node --test tests/hvf.test.mjs
```

## HVF
统一导入协议说明见 [docs/hvf.md](docs/hvf.md)。AI 应根据提供的素材输出合法 JSON，不得猜测不确定的旋律。

## 来源和协议
上游快照：ee2eb0281ac72d1f1dda711ede810908f28b05dc。
保留原 MIT LICENSE 及第三方词典、字体、模型许可证。本项目独立开发，不代表上游作者。原 CI 模板放在 docs/upstream-ci，未启用上游发布流程。
