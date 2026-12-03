# 台词的语音：现在是占位音频，公开上线前必须替换

训练时吉祥物说的台词（`apps/web/src/core/cheer.ts` 里的 `LINES`）各有一个音频文件，
放在 `apps/web/public/voice/<音色>/` 下，会随站点一起发布。

现在的 mp3 由免费的在线语音服务（edge-tts，音色 `zh-CN-XiaoyiNeural`）合成，**没有商用授权**，
只能用于内测。公开上线前要换成有商用授权的音频（商业语音服务）或真人录音。

- 文件名是「台词类别-序号」，序号从 1 起，和 `LINES` 一一对应。例如 `streak-1.mp3` 是连对台词的第一句。
- 换音色：新建一个以音色命名的文件夹，按同样的文件名放全部 mp3，再改 `apps/web/src/core/voice.ts` 里的 `VOICE`。
- 台词改了要重新生成对应的文件；新增或删掉一句，文件也要跟着增减。用 edge-tts 逐句合成的命令是：

  ```
  edge-tts --voice zh-CN-XiaoyiNeural --text "台词" --write-media 类别-序号.mp3
  ```

  （没有 edge-tts 时，把 `edge-tts` 换成 `uvx edge-tts`。）

对应的决定见 [ADR-0008](adr/0008-cheering-mascot-and-sound-in-games.md)。
