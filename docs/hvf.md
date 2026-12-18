# HVF 1.0
统一 JSON 对象：version "1.0"，language "zh-CN"，voice "male" / "female" / "child"。
- speech：text（最多 1000 字符）、rate（0.5–1.8，默认 1）、pitchHz（可选，70–400）。使用实验性普通话朗读；支持汉字、带数字声调拼音，支持混合文本路由（数字及非中文词可能按英语读）。
- sing：title、bpm（30–240）、notes（1–500 个，最长 300 秒），每个音符 midi（24–96，整数；0 为休止），beats（0.125–16），lyric（一个音节，可用 "~" 延长上一音节），可选带数字声调的 pinyin 覆盖。
- 单声部，固定 BPM。尚不支持自动音频分析、伴奏、复音和变速。
- 浏览器使用 src/huavoice/hvf.mjs；音素级校验在 WASM 播放时执行。
