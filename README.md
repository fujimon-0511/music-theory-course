# 作曲・編曲のための音楽理論講座

楽譜が読めない初心者〜DTM を始めたばかりの人向けの、全14回の音楽理論講座です。各回が **「スライド（試聴つき）＋くわしい本文＋解説動画」** のセットになっており、耳と目で確認しながら学べます。

**ゴール**：自分で **8〜16 小節の曲**（コード・メロディ・歌詞・簡単なアレンジ）を作れるようになること。

## 使い方

- **開くだけ・ビルド不要**：リポジトリ直下の [`index.html`](index.html) をダブルクリックして、ブラウザで開いて使えます。
- **Web 公開にも対応**：素の HTML・CSS・JavaScript だけでできているため、GitHub Pages でもそのまま動きます。
- 進め方：`index.html` の各回の「▶ スライドで学ぶ」から始めます。`←`/`→`・`Space`・スワイプ・ボタンでめくれ、くわしくは「📖 本文」、解説動画は `videos/NN.mp4`（作り直しは `tools/` のスクリプト）から見られます。

### 音が出ないときの確認点

- パソコンやスマホ本体の音量・消音（ミュート）設定を確認する
- スマホの場合は、マナーモード（サイレントモード）を解除する
- ブラウザのタブがミュートになっていないか確認する
- ブラウザの仕様上、最初にボタン（再生ボタンなど）を押したときから音が有効になります
- 音量はブラウザや端末側で調整してください（音が出ない環境でも、画面のヒントや図・本文だけで学べます）

## 全14回の一覧

| 回 | テーマ | スライド・本文・動画 |
|---|---|---|
| 01 | 音名・鍵盤・オクターブ | [スライド](slides/01-notes.html)・[本文](lessons/01-notes.html)・[動画](videos/01.mp4) |
| 02 | リズム・拍子・BPM | [スライド](slides/02-rhythm.html)・[本文](lessons/02-rhythm.html)・[動画](videos/02.mp4) |
| 03 | 音程（インターバル） | [スライド](slides/03-intervals.html)・[本文](lessons/03-intervals.html)・[動画](videos/03.mp4) |
| 04 | スケールとキー | [スライド](slides/04-scales.html)・[本文](lessons/04-scales.html)・[動画](videos/04.mp4) |
| 05 | コード（三和音・セブンス） | [スライド](slides/05-chords.html)・[本文](lessons/05-chords.html)・[動画](videos/05.mp4) |
| 06 | ダイアトニックコードと度数 | [スライド](slides/06-diatonic.html)・[本文](lessons/06-diatonic.html)・[動画](videos/06.mp4) |
| 07 | 定番コード進行 | [スライド](slides/07-progressions.html)・[本文](lessons/07-progressions.html)・[動画](videos/07.mp4) |
| 08 | 借用和音・セカンダリードミナント・転調 | [スライド](slides/08-borrowed.html)・[本文](lessons/08-borrowed.html)・[動画](videos/08.mp4) |
| 09 | メロディ作り | [スライド](slides/09-melody.html)・[本文](lessons/09-melody.html)・[動画](videos/09.mp4) |
| 10 | 作詞と譜割り | [スライド](slides/10-lyrics.html)・[本文](lessons/10-lyrics.html)・[動画](videos/10.mp4) |
| 11 | 曲の構成 | [スライド](slides/11-structure.html)・[本文](lessons/11-structure.html)・[動画](videos/11.mp4) |
| 12 | 編曲の基本 | [スライド](slides/12-arrange.html)・[本文](lessons/12-arrange.html)・[動画](videos/12.mp4) |
| 13 | ジャンル別アレンジ | [スライド](slides/13-genres.html)・[本文](lessons/13-genres.html)・[動画](videos/13.mp4) |
| 14 | まとめ：1曲を作る | [スライド](slides/14-final.html)・[本文](lessons/14-final.html)・[動画](videos/14.mp4) |

## 進み具合の保存

- 読了状態とスライドの閲覧位置は、**お使いのブラウザの `localStorage`（キー：`mtc-progress-v1`、スライドの見た位置 `mtc-slides-v1`）だけ** に保存されます。
- スライドを最後まで見ると本文の読了と同じ扱いになります。
- 外部サーバーへの送信は一切ありません。
- ブラウザのサイトデータを削除した場合や、別のブラウザ・端末で開いた場合は引き継がれません。
- **リセット方法**：`index.html` 下部の「進み具合をリセット」を押し、確認画面で「はい、リセットする」を押します（元に戻せません）。

## ファイル構成

```text
music-theory-course/
  index.html              トップページ（一覧・読了進み具合・リセット）
  README.md               この説明ファイル
  LICENSE                 ライセンス（CC BY 4.0）
  assets/
    common.css            共通のスタイル
    mt-core.js            共通ライブラリ（理論計算・音声合成・進み具合・UI）
    mt-slides.js          スライドの部品（めくり・試聴・進み具合）
  slides/
    NN-slug.html          各回のスライド（1回1ファイル）
  lessons/
    NN-slug.md            各回の本文の原本（Markdown）
    NN-slug.html          生成された本文ページ（手で直さない）
  videos/
    NN.mp4                各回の解説動画（作り直しは tools/ のスクリプト）
  tools/
    build-lessons.mjs     lessons/*.md から HTML を作るスクリプト
    check.mjs             構文・リンク・禁止事項・整合性のチェッカー
  tests/
    core.test.mjs         mt-core.js の理論関数・読了管理テスト
    slides.test.mjs       スライドの形と部品のテスト
```

## 開発者向け

必要な環境：**Node.js 20 以上**（外部パッケージ・ビルドツールは不要です）。

1. 本文を直すときは `lessons/*.md` を編集します（`lessons/*.html` は自動生成物なので直接編集しません）。
2. HTML を再生成します。

```sh
node tools/build-lessons.mjs
```

3. 次のコマンドで動作確認します。

```sh
node tools/check.mjs
node --test tests/
```

生成した `lessons/*.html` もリポジトリにコミットしてください。また、`file://` でそのまま開けるよう、ブラウザ側の JS では外部通信（`fetch` 等）・外部 CDN・ES モジュール（`import`）を使わない設計です。

## ライセンス

この講座の文章・コードは **CC BY 4.0**（Creative Commons Attribution 4.0 International）で提供します。詳しくは [`LICENSE`](LICENSE) をご覧ください。

## 注意

- 本文・例題・例の歌詞はすべて独自書き下ろしです。
- 実在の楽曲の歌詞・メロディ・譜面は含んでいません。
