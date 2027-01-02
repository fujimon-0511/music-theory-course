import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const MT = require('../assets/mt-core.js');
const MTS = require('../assets/mt-slides.js');
const T = MT.theory;
const L = MTS.logic;

const SEQ_DRUMS = new Set(['kick', 'snare', 'hat', 'openhat', 'clap', 'rim']);

test('MTS.logic.clampIndex clamps slide index within bounds', () => {
  assert.equal(L.clampIndex(0, 10), 0);
  assert.equal(L.clampIndex(4, 10), 4);
  assert.equal(L.clampIndex(-3, 10), 0);
  assert.equal(L.clampIndex(99, 10), 9);
  assert.equal(L.clampIndex(NaN, 10), 0);
  assert.equal(L.clampIndex(3, 0), 0);
  assert.equal(L.clampIndex(2.8, 10), 2);
});

test('MTS.logic.parseHash parses 1-based slide hash into 0-based index', () => {
  assert.equal(L.parseHash('#5'), 4);
  assert.equal(L.parseHash('#1'), 0);
  assert.equal(L.parseHash('5'), 4);
  assert.equal(L.parseHash('#99', 20), 19);
  assert.equal(L.parseHash('#0'), null);
  assert.equal(L.parseHash('#-1'), null);
  assert.equal(L.parseHash(''), null);
  assert.equal(L.parseHash('#abc'), null);
  assert.equal(L.parseHash(null), null);
});

test('MTS.logic.swipeDir distinguishes horizontal swipes from vertical scroll', () => {
  assert.equal(L.swipeDir(-80, 10), 1);
  assert.equal(L.swipeDir(80, -10), -1);
  assert.equal(L.swipeDir(-20, 0), 0);
  assert.equal(L.swipeDir(-60, 80), 0);
  assert.equal(L.swipeDir(50, 50), 0);
  assert.equal(L.swipeDir(NaN, 0), 0);
});

function extractSlides(html) {
  const sections = [];
  const re = /<section\b[^>]*class\s*=\s*["'][^"']*\bmts-slide\b[^"']*["'][^>]*>([\s\S]*?)<\/section>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    sections.push(m[1]);
  }
  return sections;
}

function extractAttrValues(html, attrName) {
  const values = [];
  const re = new RegExp(`\\b${attrName}\\s*=\\s*["']([^"']*)["']`, 'gi');
  let m;
  while ((m = re.exec(html)) !== null) {
    values.push(m[1]);
  }
  return values;
}

function canParseNoteOrChord(token) {
  return T.noteToMidi(token) !== null || T.parseChord(token) !== null;
}

test('all slides/*.html satisfy static checks', () => {
  const slidesDir = path.join(ROOT, 'slides');
  assert.ok(fs.existsSync(slidesDir), 'slides/ ディレクトリが存在しません');

  const files = fs.readdirSync(slidesDir)
    .filter((f) => f.endsWith('.html') && !f.startsWith('_'))
    .sort();
  assert.ok(files.length >= 1, 'slides/*.html が1件以上必要です');

  const lessonByFile = new Map(MT.LESSONS.map((ls) => [`${ls.nn}-${ls.slug}.html`, ls]));

  for (const file of files) {
    const filePath = path.join(slidesDir, file);
    const html = fs.readFileSync(filePath, 'utf8');
    const lesson = lessonByFile.get(file);

    assert.ok(lesson, `${file}: MT.LESSONS に登録されたファイル名ではありません`);
    assert.match(
      html,
      new RegExp(`<main\\b[^>]*class\\s*=\\s*["'][^"']*\\bmts-deck\\b[^"']*["'][^>]*data-nn\\s*=\\s*["']${lesson.nn}["']`, 'i'),
      `${file}: .mts-deck に data-nn="${lesson.nn}" がありません`
    );

    // 必須アセット読み込み
    assert.ok(html.includes('../assets/common.css'), `${file}: common.css の読み込みがありません`);
    assert.ok(html.includes('../assets/mt-core.js'), `${file}: mt-core.js の読み込みがありません`);
    assert.ok(html.includes('../assets/mt-slides.js'), `${file}: mt-slides.js の読み込みがありません`);

    // 禁止事項
    assert.ok(!/<script\b[^>]*\btype\s*=\s*["']?module["']?[^>]*>/i.test(html), `${file}: ES モジュールは禁止です`);
    assert.ok(!/https?:\/\//i.test(html), `${file}: 外部 URL が含まれています`);
    assert.ok(!/\bfetch\s*\(/i.test(html), `${file}: fetch() が含まれています`);

    // スライド枚数（15〜35枚）
    const slides = extractSlides(html);
    assert.ok(
      slides.length >= 15 && slides.length <= 35,
      `${file}: スライド枚数が ${slides.length} 枚です（15〜35枚が必要）`
    );

    // 表紙スライドに解説動画へのリンク
    const firstSlide = slides[0];
    const videoHref = `../videos/${lesson.nn}.mp4`;
    assert.ok(firstSlide.includes(`href="${videoHref}"`), `${file}: 表紙スライドに ${videoHref} へのリンクがありません`);

    // ゲームへのリンクが残っていないこと
    assert.ok(!html.includes('../games/'), `${file}: 廃止された ../games/ へのリンクが残っています`);

    // 最終スライドに本文へのリンク
    const lastSlide = slides[slides.length - 1];
    const lessonHref = `../lessons/${lesson.nn}-${lesson.slug}.html`;
    assert.ok(lastSlide.includes(`href="${lessonHref}"`), `${file}: 最終スライドに ${lessonHref} へのリンクがありません`);

    // data-mt-play / data-mt-arp / data-mt-keys / data-mt-hint
    for (const attr of ['data-mt-play', 'data-mt-arp', 'data-mt-keys', 'data-mt-hint']) {
      for (const val of extractAttrValues(html, attr)) {
        const tokens = val.split(/[\s,]+/).filter(Boolean);
        assert.ok(tokens.length > 0, `${file}: ${attr} が空です`);
        for (const tok of tokens) {
          assert.ok(canParseNoteOrChord(tok), `${file}: ${attr} の "${tok}" が解釈できません`);
        }
      }
    }

    // data-mt-prog
    for (const val of extractAttrValues(html, 'data-mt-prog')) {
      const chords = val.split(/[\s→,]+/).filter((t) => t && t !== '->');
      assert.ok(chords.length > 0, `${file}: data-mt-prog が空です`);
      for (const ch of chords) {
        assert.ok(T.parseChord(ch) !== null, `${file}: data-mt-prog のコード "${ch}" が解釈できません`);
      }
    }

    // data-mt-seq
    for (const val of extractAttrValues(html, 'data-mt-seq')) {
      const tokens = val.split(/[\s,]+/).filter(Boolean);
      assert.ok(tokens.length > 0, `${file}: data-mt-seq が空です`);
      for (const tok of tokens) {
        const colon = tok.indexOf(':');
        const item = colon >= 0 ? tok.slice(0, colon) : tok;
        const lenStr = colon >= 0 ? tok.slice(colon + 1) : '1';
        let len;
        const frac = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(lenStr);
        if (frac) {
          const den = Number(frac[2]);
          len = den > 0 ? Number(frac[1]) / den : NaN;
        } else {
          len = Number(lenStr);
        }
        assert.ok(Number.isFinite(len) && len > 0, `${file}: data-mt-seq "${tok}" の拍数が不正です`);
        const voices = item.split('+').filter(Boolean);
        assert.ok(voices.length > 0, `${file}: data-mt-seq "${tok}" の音が空です`);
        for (const voice of voices) {
          const lower = voice.toLowerCase();
          if (lower === 'r' || lower === 'rest' || SEQ_DRUMS.has(lower)) continue;
          assert.ok(T.noteToMidi(voice) !== null, `${file}: data-mt-seq "${tok}" の音 "${voice}" が解釈できません`);
        }
      }
    }
  }
});
