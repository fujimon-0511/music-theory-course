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
  assert.ok(/<script\s+src=["']\.\.\/assets\/mt-game\.js["']\s*><\/script>/i.test(html), 'mt-game.js の読み込みが必要です');
  assert.ok(!/T\.noteName\s*\(/.test(html), '存在しない T.noteName は使わないこと');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/14-final.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/14-final.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame14Logic, 'function');
  return sandbox.createGame14Logic(MT);
}

const logic = loadGame14Logic();

test('game-14 stages and progression presets resolve cleanly in every difficulty key', () => {
  assert.equal(logic.LESSON_NN, '14');
  assert.equal(logic.TOTAL_BARS, 8);
  assert.equal(logic.MAX_SCORE, 10);
  assert.equal(logic.STAGES.length, 6);
  assert.equal(logic.STAGES[logic.STAGES.length - 1].boss, true);
  assert.ok(logic.STAGES[logic.STAGES.length - 1].hp, 'ボスステージは HP ゲージ方式');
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

test('game-14 default starter song leaves guided tasks and reaches 10/10 when completed', () => {
  for (const diff of ['easy', 'normal', 'hard']) {
    const song = logic.createDefaultSong(diff);
    assert.equal(song.melody.length, 8);
    assert.equal(song.lyrics.length, 8);
    const res = logic.evaluateSong(song);
    assert.equal(res.max, 10);
    assert.equal(res.checks.length, 10);
    assert.ok(res.score >= 4 && res.score <= 6, `starter score=${res.score} は未完成部分がある`);

    song.title = '朝焼けのホーム';
    song.melody = logic.boostChorusPeak(song);
    song.lyrics = [...logic.LYRIC_PRESETS[0].lines];
    song.arrange.verseSubtract = true;
    const done = logic.evaluateSong(song);
    assert.equal(done.score, 10, `完成後のスコアが 10/10 にならない: ${JSON.stringify(done.checks.filter((c) => !c.ok))}`);
  }
});

test('game-14 autoGenerateMelody achieves 10/10 across all keys', () => {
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

  const s1 = makePerfect();
  s1.title = '   ';
  assert.equal(findCheck(logic.evaluateSong(s1), 'concept').ok, false);
  const s1b = makePerfect();
  s1b.bpm = 75;
  assert.equal(findCheck(logic.evaluateSong(s1b), 'concept').ok, false);

  const s2 = makePerfect();
  s2.chorusProgId = s2.verseProgId;
  assert.equal(findCheck(logic.evaluateSong(s2), 'chords').ok, false);

  const s3 = makePerfect();
  s3.melody[0][1] = 61; // C#4 はキー C の外
  assert.equal(findCheck(logic.evaluateSong(s3), 'in-key').ok, false);

  const s4 = makePerfect();
  s4.melody = s4.melody.map((bar, i) => {
    const chords = logic.getSongChords(s4);
    const scale = logic.getKeyScaleMidis('C', 60, 72);
    const nonCt = scale.find((m) => !chords[i].pcMap[MT.theory.pc(m)]);
    return [nonCt, bar[1], nonCt, bar[3]];
  });
  assert.equal(findCheck(logic.evaluateSong(s4), 'chord-tone').ok, false);

  const s6 = makePerfect();
  s6.melody[0][2] = 76;
  assert.equal(findCheck(logic.evaluateSong(s6), 'peak').ok, false);

  const s7 = makePerfect();
  s7.melody = s7.melody.map((bar) => [bar[0], bar[1], bar[2], bar[2]]);
  assert.equal(findCheck(logic.evaluateSong(s7), 'rest').ok, false);

  const s8 = makePerfect();
  s8.lyrics[2] = 'あいうえおかきくけ'; // 9モーラ
  assert.equal(findCheck(logic.evaluateSong(s8), 'mora').ok, false);

  const s9 = makePerfect();
  s9.lyrics = ['あさ', 'ひる', 'よる', 'つき', 'きみへいく', 'つきがしずむ', 'まどべのつき', 'よるのきし'];
  assert.equal(findCheck(logic.evaluateSong(s9), 'rhyme').ok, false);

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

test('game-14 buildSequenceEvents supports full mix and backing-only track', () => {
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

  song.arrange.drum = '8beat';
  const fullEv = logic.buildSequenceEvents(song, { fromBar: 0, toBar: 8, includeMelody: true });
  const backingEv = logic.buildSequenceEvents(song, { fromBar: 0, toBar: 8, includeMelody: false });
  assert.ok(fullEv.length > backingEv.length, 'メロディ抜き伴奏はイベント数が少ない');

  const verseEv = logic.buildSequenceEvents(song, { fromBar: 0, toBar: 4 });
  const chorusEv = logic.buildSequenceEvents(song, { fromBar: 4, toBar: 8 });
  assert.ok(chorusEv.length > verseEv.length, `chorus=${chorusEv.length} > verse=${verseEv.length}`);
});

test('game-14 quantizeMidi quantizes AudioContext time with offset and bar range', () => {
  const q = logic.quantizeMidi(67, 10.30, 10, 120, 0.01);
  assert.deepEqual({ ...q }, { midi: 67, beat: 1, bar: 0, slot: 1 });

  const boundary = logic.quantizeMidi(130, 11.01, 10, 120, 0);
  assert.deepEqual({ ...boundary }, { midi: 127, beat: 2, bar: 0, slot: 2 });

  const chorusQ = logic.quantizeMidi(72, 10.50, 10, 120, 0, { fromBar: 4, bars: 4 });
  assert.deepEqual({ ...chorusQ }, { midi: 72, beat: 17, bar: 4, slot: 1 });
});

test('game-14 performance lanes and notes map composed melody pitches to A-K scale lanes', () => {
  const lanesC = logic.buildPerformanceLanes('C');
  assert.equal(lanesC.length, 8);
  assert.deepEqual([...lanesC.map((l) => l.key)], ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK']);
  assert.deepEqual([...lanesC.map((l) => l.midi)], [60, 62, 64, 65, 67, 69, 71, 72]);

  const lanesF = logic.buildPerformanceLanes('F');
  assert.deepEqual([...lanesF.map((l) => l.label)], ['F', 'G', 'A', 'B♭', 'C', 'D', 'E', 'F↑']);

  assert.equal(logic.midiToLaneIndex(60, 'C'), 0); // C4 -> A
  assert.equal(logic.midiToLaneIndex(64, 'C'), 2); // E4 -> D
  assert.equal(logic.midiToLaneIndex(67, 'C'), 4); // G4 -> G
  assert.equal(logic.midiToLaneIndex(72, 'C'), 7); // C5 -> K

  const song = logic.createDefaultSong('easy');
  song.key = 'C';
  song.bpm = 120;
  song.melody = [
    [60, 62, 64, null], [65, 67, 69, null], [71, 72, 67, null], [64, 62, 60, null],
    [65, 69, 72, null], [67, 71, 74, null], [64, 67, 71, null], [69, 64, 60, null]
  ];
  const fullNotes = logic.makePerformanceNotes(song, 5, false);
  assert.equal(fullNotes.length, 24);
  assert.deepEqual([...fullNotes.slice(0, 4).map((n) => n.lane)], [0, 1, 2, 3]);
  assert.deepEqual([...fullNotes.slice(0, 4).map((n) => n.keyLabel)], ['A', 'S', 'D', 'F']);
  assert.equal(fullNotes[0].t, 5);
  assert.equal(fullNotes[3].t, 7); // bar 1 beat 0 = beat 4 = +2.0s at BPM 120

  const quickNotes = logic.makePerformanceNotes(song, 2, true);
  assert.equal(quickNotes.length, 8);
  assert.ok(Math.abs(quickNotes[1].t - 2.34) < 1e-6);
});

test('game-14 music theory checks: degrees, chord tones, scales, and intervals', () => {
  assert.equal(MT.theory.degreeToChord('C', 'IVM7'), 'Fmaj7');
  assert.equal(MT.theory.degreeToChord('G', 'V7'), 'D7');
  assert.equal(MT.theory.degreeToChord('C', '♭VII'), 'Bb');
  assert.deepEqual([...MT.theory.chordNotes('Fmaj7', { octave: 4 })], [65, 69, 72, 76]);
  assert.deepEqual([...MT.theory.scaleNoteNames('Bb', 'major')], ['Bb', 'C', 'D', 'Eb', 'F', 'G', 'A']);
  assert.equal(MT.theory.intervalName(7).ja, '完全5度');
  assert.equal(MT.theory.moraCount('きゃっと'), 3);
});
