# 引き継ぎ：内容の充実と動画化（2027-01-02）

## 済み
- ミニゲームを廃止（games/・mt-game.js・関連テストを削除）
- 全14回の本文・スライドに具体例・図（assets/fig/、29枚）・練習問題（各5問、解答付き）を追加
- 読み上げ原稿 videos/script/NN.json と解説動画 videos/NN.mp4（全14本）

## 動画の作り直し
Git Bash で `bash tools/video/make.sh 01 03`（番号なしは全回）。
必要なもの：WSL の Docker（deck-shot）と ffmpeg、Windows の音声 Microsoft Haruka。
読み上げ速度は `TTS_RATE`（既定 4）。スライドを増減したら原稿の要素数も合わせる。

## 残り
- 音声の聞き取り確認（漢字の読み違いは原稿をかなに直して作り直す）
- GitHub への push・公開（未実施。動画の合計は約56MB。長さは約9分〜10分20秒）
