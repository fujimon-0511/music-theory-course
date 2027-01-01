import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MT = require(path.join(ROOT, 'assets', 'mt-core.js'));

function loadGame14Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '14-final.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/14-final.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/14-final.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame14Logic, 'function');
  return sandbox.createGame14Logic(MT);
}

const logic = loadGame14Logic();

test('game-14 constants and progression presets resolve cleanly in every difficulty key', () => {
  assert.equal(logic.LESSON_NN, '14');
  assert.equal(logic.TOTAL_BARS, 8);
  assert.equal(logic.MAX_SCORE, 10);
  assert.equal(logic.DIFFICULTIES.length, 3);
  assert.ok(logic.GENRES.length >= 7);

  for (const diff of logic.DIFFICULTIES) {
    const progs = logic.getAvailableProgs(diff.id);
    assert.ok(progs.length >= 5, `diff=${diff.id} は5種以上の進行を持つ`);
    for (const key of diff.keys) {
      for (const prog of progs) {
        assert.equal(prog.degrees.length, 4, `${prog.id} は4小節構成`);
        for (const deg of prog.degrees) {
          const cname = MT.theory.degreeToChord(key, deg);
          assert.ok(cname, `key=${key} deg=${deg} が解決できない`);
          const notes = MT.theory.chordNotes(cname, { octave: 4 });
          assert.ok(notes.length >= 3, `${cname} の構成音が不足`);
        }
      }
    }
  }
});

test('game-14 calcDurationSec computes 4/4 duration accurately', () => {
  assert.equal(logic.calcDurationSec(120, 8), 16);
  assert.equal(logic.calcDurationSec(60, 8), 32);
  assert.ok(Math.abs(logic.calcDurationSec(100, 8) - 19.2) < 1e-6);
  assert.equal(logic.calcDurationSec(160, 4), 6);
});

test('game-14 default starter song leaves guided tasks to complete', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const song = logic.createDefaultSong(diff);
    assert.equal(song.melody.length, 8);
    assert.equal(song.lyrics.length, 8);
    const res = logic.evaluateSong(song);
    assert.equal(res.max, 10);
    assert.equal(res.checks.length, 10);
    assert.ok(res.score >= 4 && res.score <= 6, `starter score=${res.score} は未完成部分がある`);

    // ステップごとの修正で 10/10 に到達できること
    song.title = '朝焼けのホーム';
    song.melody = logic.boostChorusPeak(song);
    song.lyrics = [...logic.LYRIC_PRESETS[0].lines];
    song.arrange.verseSubtract = true;
    const done = logic.evaluateSong(song);
    assert.equal(done.score, 10, `完成後のスコアが 10/10 にならない: ${JSON.stringify(done.checks.filter((c) => !c.ok))}`);
  }
});

test('game-14 autoGenerateMelody achieves in-key, chord-tone, motif, peak, and rest checks across keys', () => {
  const keys = ['C', 'G', 'F', 'D', 'Bb', 'Eb'];
  for (const key of keys) {
    const song = logic.createDefaultSong('hard');
    song.title = 'テスト曲';
    song.key = key;
    song.lyrics = [...logic.LYRIC_PRESETS[1].lines];
    song.arrange.verseSubtract = true;
    song.melody = logic.autoGenerateMelody(song, { flatPeak: false });

    const res = logic.evaluateSong(song);
    assert.equal(res.score, 10, `key=${key} failed: ${JSON.stringify(res.checks.filter((c) => !c.ok))}`);
  }
});

test('game-14 checklist detects each rule violation accurately', () => {
  function makePerfect() {
    const s = logic.createDefaultSong('easy');
    s.title = 'テストのうた';
    s.melody = logic.autoGenerateMelody(s, { flatPeak: false });
    s.lyrics = [...logic.LYRIC_PRESETS[0].lines];
    s.arrange.verseSubtract = true;
    return s;
  }

  function findCheck(res, id) {
    return res.checks.find((c) => c.id === id);
  }

  assert.equal(logic.evaluateSong(makePerfect()).score, 10);

  // 1. concept: 空タイトル / BPM範囲外
  const s1 = makePerfect();
  s1.title = '   ';
  assert.equal(findCheck(logic.evaluateSong(s1), 'concept').ok, false);
  const s1b = makePerfect();
  s1b.bpm = 75; // 王道J-POP 目安 105-140 外
  assert.equal(findCheck(logic.evaluateSong(s1b), 'concept').ok, false);

  // 2. chords: 前半と後半が同じ進行
  const s2 = makePerfect();
  s2.chorusProgId = s2.verseProgId;
  assert.equal(findCheck(logic.evaluateSong(s2), 'chords').ok, false);

  // 3. in-key: キー C に C#4 (61) が混入
  const s3 = makePerfect();
  s3.melody[0][1] = 61;
  assert.equal(findCheck(logic.evaluateSong(s3), 'in-key').ok, false);

  // 4. chord-tone: 強拍をすべてノンコードトーンにする
  const s4 = makePerfect();
  s4.melody = s4.melody.map((bar, i) => {
    const chords = logic.getSongChords(s4);
    const scale = logic.getKeyScaleMidis('C', 60, 72);
    const nonCt = scale.find((m) => !chords[i].pcMap[MT.theory.pc(m)]);
    return [nonCt, bar[1], nonCt, bar[3]];
  });
  assert.equal(findCheck(logic.evaluateSong(s4), 'chord-tone').ok, false);

  // 6. peak: 前半に高い音を置く
  const s6 = makePerfect();
  s6.melody[0][2] = 76; // E5
  assert.equal(findCheck(logic.evaluateSong(s6), 'peak').ok, false);

  // 7. rest: 休符ゼロ
  const s7 = makePerfect();
  s7.melody = s7.melody.map((bar) => [bar[0], bar[1], bar[2], bar[2]]);
  assert.equal(findCheck(logic.evaluateSong(s7), 'rest').ok, false);

  // 8. mora: 9モーラでオーバー
  const s8 = makePerfect();
  s8.lyrics[2] = 'あいうえおかきくけ'; // 9モーラ
  assert.equal(findCheck(logic.evaluateSong(s8), 'mora').ok, false);

  // 9. rhyme: 韻も開いた母音もない（サビの末尾2モーラがすべて異なり、最高音小節・最終小節とも「い・う」終わり）
  const s9 = makePerfect();
  s9.lyrics = ['あさ', 'ひる', 'よる', 'つき', 'きみへいく', 'つきがしずむ', 'まどべのつき', 'よるのきし'];
  assert.equal(findCheck(logic.evaluateSong(s9), 'rhyme').ok, false);

  // 10. arrange: ドラムなし / 引き算OFF
  const s10 = makePerfect();
  s10.arrange.drum = 'none';
  assert.equal(findCheck(logic.evaluateSong(s10), 'arrange').ok, false);
  const s10b = makePerfect();
  s10b.arrange.verseSubtract = false;
  assert.equal(findCheck(logic.evaluateSong(s10b), 'arrange').ok, false);
});

test('game-14 lyric analysis and presets use 5-mora original lines and detect rhymes', () => {
  for (const preset of logic.LYRIC_PRESETS) {
    assert.equal(preset.lines.length, 8);
    const info = logic.analyzeLyrics([...preset.lines]);
    assert.equal(info.allFilled, true);
    assert.equal(info.allFit, true);
    assert.ok(info.rhymePair, `preset=${preset.id} は韻ペアを持つ`);
    for (const bar of info.perBar) {
      assert.equal(bar.count, 5, `${preset.id} bar=${bar.bar + 1} (${bar.text}) は5モーラ`);
    }
  }

  assert.deepEqual([...logic.getMoraVowels('きゃっと')], ['a', 'o']);
  assert.deepEqual([...logic.getMoraVowels('すてーじ')], ['u', 'e', 'e', 'i']);
  assert.deepEqual([...logic.getMoraVowels('シャシン')], ['a', 'i']);
});

test('game-14 buildSequenceEvents produces valid MT.audio.playSequence events', () => {
  const validDrums = new Set(['kick', 'snare', 'hat', 'openhat', 'clap', 'rim']);
  const validInsts = new Set(['piano', 'epiano', 'synth', 'pad', 'bass', 'pluck', 'lead']);

  const song = logic.createDefaultSong('easy');
  song.title = '再生テスト';
  song.melody = logic.autoGenerateMelody(song, { flatPeak: false });
  song.arrange.verseSubtract = true;

  for (const drum of logic.DRUM_OPTIONS.map((d) => d.id)) {
    song.arrange.drum = drum;
    const events = logic.buildSequenceEvents(song, { fromBar: 0, toBar: 8 });
    assert.ok(events.length > 0);
    for (const ev of events) {
      assert.ok(ev.beat >= 0 && ev.beat < 32, `beat out of range: ${ev.beat}`);
      if (ev.drum) assert.ok(validDrums.has(ev.drum), `invalid drum: ${ev.drum}`);
      if (ev.notes) {
        assert.ok(ev.len > 0);
        if (ev.inst) assert.ok(validInsts.has(ev.inst), `invalid inst: ${ev.inst}`);
        for (const m of ev.notes) {
          assert.ok(Number.isInteger(m) && m >= 0 && m <= 127, `invalid midi: ${m}`);
        }
      }
    }
  }

  // 前半引き算ON時は前半(0..4)より後半(4..8)のイベント密度が高いこと
  song.arrange.drum = '8beat';
  const verseEv = logic.buildSequenceEvents(song, { fromBar: 0, toBar: 4 });
  const chorusEv = logic.buildSequenceEvents(song, { fromBar: 4, toBar: 8 });
  assert.ok(chorusEv.length > verseEv.length, `chorus=${chorusEv.length} > verse=${verseEv.length}`);
});

test('game-14 formatSongSummary includes key details', () => {
  const song = logic.createDefaultSong('easy');
  song.title = '朝焼けのホーム';
  song.lyrics = [...logic.LYRIC_PRESETS[0].lines];
  const res = logic.evaluateSong(song);
  const text = logic.formatSongSummary(song, res);
  assert.ok(text.includes('朝焼けのホーム'));
  assert.ok(text.includes('BPM：120'));
  assert.ok(text.includes('16.0'));
  assert.ok(text.includes(`${res.score} / 10`));
});
