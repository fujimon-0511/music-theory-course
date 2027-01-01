# 作曲・編曲のための音楽理論講座

楽譜が読めない初心者〜DTM を始めたばかりの人向けの、全14回の音楽理論講座です。各回が **「本文（試聴つき）＋ブラウザのミニゲーム」** のセットになっており、耳と手を使いながら学べます。

**ゴール**：自分で **8〜16 小節の曲**（コード・メロディ・歌詞・簡単なアレンジ）を作れるようになること。

## 使い方

- **開くだけ・ビルド不要**：リポジトリ直下の [`index.html`](index.html) をダブルクリックして、ブラウザで開いて使えます。
- **Web 公開にも対応**：素の HTML・CSS・JavaScript だけでできているため、GitHub Pages でもそのまま動きます。
- 進め方：`index.html` から各回の「本文を読む」またはミニゲームを開きます。本文の再生ボタンで音を聴き、最後にミニゲームで練習します。

### 音が出ないときの確認点

- パソコンやスマホ本体の音量・消音（ミュート）設定を確認する
- スマホの場合は、マナーモード（サイレントモード）を解除する
- ブラウザのタブがミュートになっていないか確認する
- ブラウザの仕様上、最初にボタン（再生ボタンやゲームの「スタート」）を押したときから音が有効になります
- 音量はブラウザや端末側で調整してください（音が出ない環境でも、画面のヒントや表示だけで遊べます）

## 全14回の一覧

| 回 | テーマ | 本文 | ゲーム |
|---|---|---|---|
| 01 | 音名・鍵盤・オクターブ | [本文](lessons/01-notes.html) | [鍵盤ハンター](games/01-notes.html) |
| 02 | リズム・拍子・BPM | [本文](lessons/02-rhythm.html) | [リズムタップ](games/02-rhythm.html) |
| 03 | 音程（インターバル） | [本文](lessons/03-intervals.html) | [音程スナイパー](games/03-intervals.html) |
| 04 | スケールとキー | [本文](lessons/04-scales.html) | [スケールビルダー](games/04-scales.html) |
| 05 | コード（三和音・セブンス） | [本文](lessons/05-chords.html) | [コードクラフト](games/05-chords.html) |
| 06 | ダイアトニックコードと度数 | [本文](lessons/06-diatonic.html) | [度数カードバトル](games/06-diatonic.html) |
| 07 | 定番コード進行 | [本文](lessons/07-progressions.html) | [進行あてクイズ](games/07-progressions.html) |
| 08 | 借用和音・セカンダリードミナント・転調 | [本文](lessons/08-borrowed.html) | [借りものコードをさがせ](games/08-borrowed.html) |
| 09 | メロディ作り | [本文](lessons/09-melody.html) | [コードトーン・ラン](games/09-melody.html) |
| 10 | 作詞と譜割り | [本文](lessons/10-lyrics.html) | [譜割りパズル](games/10-lyrics.html) |
| 11 | 曲の構成 | [本文](lessons/11-structure.html) | [構成ビルダー](games/11-structure.html) |
| 12 | 編曲の基本 | [本文](lessons/12-arrange.html) | [バンドミキサー](games/12-arrange.html) |
| 13 | ジャンル別アレンジ | [本文](lessons/13-genres.html) | [ジャンル当てDJ](games/13-genres.html) |
| 14 | まとめ：1曲を作る | [本文](lessons/14-final.html) | [8小節メーカー](games/14-final.html) |

## 進み具合の保存

- 読了状態・ベストスコア・XP・バッジは、**お使いのブラウザの `localStorage`（キー：`mtc-progress-v1`）だけ** に保存されます。
- 外部サーバーへの送信は一切ありません。
- ブラウザのサイトデータを削除した場合や、別のブラウザ・端末で開いた場合は引き継がれません。
- **リセット方法**：`index.html` 下部の「進み具合をリセット」を押し、確認画面で「はい、リセットする」を押します（元に戻せません）。

## ファイル構成

```text
music-theory-course/
  index.html              トップページ（一覧・XP・レベル・バッジ・リセット）
  README.md               この説明ファイル
  LICENSE                 ライセンス（CC BY 4.0）
  assets/
    common.css            共通のスタイル
    mt-core.js            共通ライブラリ（理論計算・音声合成・進み具合・UI）
  lessons/
    NN-slug.md            各回の本文の原本（Markdown）
    NN-slug.html          生成された本文ページ（手で直さない）
  games/
    NN-slug.html          各回のミニゲーム（1回1ファイル）
  tools/
    build-lessons.mjs     lessons/*.md から HTML を作るスクリプト
    check.mjs             構文・リンク・禁止事項・整合性のチェッカー
  tests/
    core.test.mjs         mt-core.js の理論関数テスト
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

この講座の文章・コード・ミニゲームは **CC BY 4.0**（Creative Commons Attribution 4.0 International）で提供します。詳しくは [`LICENSE`](LICENSE) をご覧ください。

## 注意

- 本文・例題・例の歌詞・ミニゲームはすべて独自書き下ろしです。
- 実在の楽曲の歌詞・メロディ・譜面は含んでいません。
