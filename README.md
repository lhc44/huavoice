# 华声 HuaVoice
基于 [CHIMERA](https://github.com/jamesondh/chimera-vocal-synth) 的中文物理人声合成器。无需音频样本、神经语音模型或 GPU，复用 Rust/WASM 声道引擎。

## 开发状态
V6 实验预览：新增 V5 男女童声源配置、V6 自研普通话音节时序与词组韵律控制。首次访问默认女声朗读及 V6，之前保存的模型选择不覆盖；可在普通话模型下拉菜单或实验室切换。
- 人类模式入口、中文主导航、AI 快速导入（HVF JSON 校验、文件打开、提示词、演唱调度）。
- 原始普通话歌词、拼音和词典保留；普通话朗读使用上游 PR #226 的音素时长、声调及混合文本路由；#221 和 #233 调整舌面音和翘舌音。仍需母语者试听，不保证真人级自然度。
- 动物入口已隐藏，底层动物代码和插件保留以免破坏 ABI。
- V2 移除 MCP 服务，保留 HVF 文件格式。
- 深度汉化（部分图表与曲调名称仍为英文）、精确曲谱编辑及发音自然度持续完善。

## 构建
安装 Rust（wasm32-unknown-unknown）与 Bun：
```sh
rustup target add wasm32-unknown-unknown
bun install --frozen-lockfile
bun run dev
```
浏览器 AudioWorklet 需要 localhost 或 HTTPS。原始源码说明见 [上游 README](docs/upstream-readme.md)。

## AI 快速导入
复制提示词，与视频、音频或乐谱一起发给支持该素材的 AI，再将返回的 HVF JSON 粘贴导入，点击立即试听。可以导出 HVF 文件。V2 已移除独立 MCP 服务，网页保持纯静态。

## HVF
统一导入协议说明见 [docs/hvf.md](docs/hvf.md)。AI 应根据提供的素材输出合法 JSON，不得猜测不确定的旋律。

## 来源和协议
上游快照：ee2eb0281ac72d1f1dda711ede810908f28b05dc。
保留原 MIT LICENSE 及第三方词典、字体、模型许可证。本项目独立开发，不代表上游作者。原 CI 模板放在 docs/upstream-ci，未启用上游发布流程。

## 上游贡献
感谢 eust-w 的 [#226](https://github.com/jamesondh/chimera-vocal-synth/pull/226)、[#221](https://github.com/jamesondh/chimera-vocal-synth/pull/221)、[#233](https://github.com/jamesondh/chimera-vocal-synth/pull/233)。仅移植 Web 引擎相关补丁；原 PR 的 CLI 改动与 golden 快照未整合。发音实验室可切换 V2 / V3 / V4。V3 修改韵律，V4 叠加四个普通话开音节单元音的独立声道目标；其他语言、演唱仍走既有引擎。

## V3 / V4 声学研发
详见 [普通话声学标定与复现实验](docs/mandarin-calibration.md)。

## V5 / V6 中文朗读
详见 [中文朗读控制层与声源实验](docs/mandarin-natural.md)。

## V7 翘舌与演唱对照
在普通话实验室试听 V6/V7 的“知、吃、诗、陈实、城市”。演唱模式有独立保存的引擎选择，支持原版、V4/V5/V6/V7 的中文整曲与 HVF 中文曲谱播放，保留原曲音符和节拍。详见 [V7 说明](docs/mandarin-v7.md)。

## Mandarin 1.0 · 精准普通话
最终核心引擎候选（内部 profile v8）。保留 V7，对普通话复合韵母、鼻音、舌侧音/舌面音释放和保守的词汇读音规则做专项优化。411 基础音节 × 5 个合成声调 × 3 声线共 6165 组规划检查通过；《送别》18 组完整曲谱规划通过，并完成 1.0 女声整曲实际 WASM 渲染。详见 [最终引擎说明](docs/mandarin-1.0.md)。

## P4 产品完善
Mandarin 1.0 核心冻结；主画布五套按需皮肤、统一音视频录制、选段导出、离线 WAV、五类创作导入提示词。详见 [P4 产品说明](docs/product-p4.md)。

## P4.2 导入作品库与舒适音色
五类 AI 提示词详细说明物理合成与 HVF 机制；导入后在工作台本地保存完整作品、试听、录制及导出。默认 1.0 舒适音色保留原音节时序与演唱曲谱，历史音色留作对照。详见 [P4.2 技术说明](docs/mandarin-comfort.md)。
