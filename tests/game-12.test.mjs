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

function loadGame12Logic() {
  const html = fs.readFileSync(path.join(ROOT, 'games', '12-arrange.html'), 'utf8');
  const match = /<script\s+id=["']mt-game-logic["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  assert.ok(match, 'games/12-arrange.html に #mt-game-logic スクリプトが見つかりません');
  const sandbox = {};
  vm.runInNewContext(match[1], sandbox, { filename: 'games/12-arrange.html#mt-game-logic' });
  assert.equal(typeof sandbox.createGame12Logic, 'function');
  return sandbox.createGame12Logic(MT);
}

const logic = loadGame12Logic();

test('game-12 progression and frequency-band separation follow music theory rules', () => {
  assert.equal(logic.LESSON_NN, '12');
  assert.equal(logic.KEY_ROOT, 'C');
  assert.equal(logic.TOTAL_BEATS, 8);
  assert.equal(logic.CHORDS.length, 4);
  assert.deepEqual(
    [...logic.CHORDS.map((c) => c.name)],
    ['Fmaj7', 'G7', 'Em7', 'Am']
  );

  for (let i = 0; i < logic.CHORDS.length; i++) {
    const ch = logic.CHORDS[i];
    const minChord = Math.min(...ch.chordMidis);
    const maxChord = Math.max(...ch.chordMidis);
    const minTop = Math.min(...ch.topMidis);
    const maxTop = Math.max(...ch.topMidis);

    assert.ok(ch.bassMidi >= 36 && ch.bassMidi <= 47, `bass out of C2-B2: ${ch.name}`);
    assert.ok(ch.bassMidi < minChord, `bass should sit below chord: ${ch.name}`);
    assert.ok(maxChord < minTop, `chord should sit below top: ${ch.name}`);
    assert.ok(minTop >= 72 && maxTop <= 83, `top should stay within C5-B5: ${ch.name}`);

    // LEAD_MELODY の全音が対応コードのコードトーンであること
    const chordPcs = new Set(
      ch.parsed.intervals.map((semi) => MT.theory.pc(ch.parsed.rootPc + semi))
    );
    const mel = logic.LEAD_MELODY[i];
    assert.ok(mel.length > 0);
    for (const note of mel) {
      assert.ok(note.m >= 72 && note.m <= 81, `lead note out of range: ${note.m}`);
      assert.ok(
        chordPcs.has(MT.theory.pc(note.m)),
        `lead note ${note.m} is not a chord tone of ${ch.name}`
      );
    }
  }
});

test('game-12 scenes are unique and easyPool scenes have unique ON/OFF signatures', () => {
  const fullSigs = new Set();
  const easyOnOffSigs = new Set();

  for (const sc of logic.SCENES) {
    const sig = logic.PART_IDS.map((pid) => sc.state[pid]).join('|');
    assert.equal(fullSigs.has(sig), false, `重複シーン: ${sc.id} (${sig})`);
    fullSigs.add(sig);

    if (sc.easyPool) {
      const onOffSig = logic.PART_IDS.map((pid) => (sc.state[pid] !== 'off' ? '1' : '0')).join('');
      assert.equal(
        easyOnOffSigs.has(onOffSig),
        false,
        `easyPool で ON/OFF が重複: ${sc.id} (${onOffSig})`
      );
      easyOnOffSigs.add(onOffSig);
    }
  }

  assert.ok(fullSigs.size >= 8);
  assert.ok(easyOnOffSigs.size >= 4);
});

test('game-12 makeDeck produces expected round mix for every difficulty', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const rng = MT.theory.makeRng(seed * 73);

    const easyDeck = logic.makeDeck('easy', logic.TOTAL_ROUNDS, rng);
    assert.equal(easyDeck.length, logic.TOTAL_ROUNDS);
    assert.equal(easyDeck.filter((d) => d.type === 'missing_part').length, 6);
    assert.equal(easyDeck.filter((d) => d.type === 'scene_mix').length, 4);

    const normalDeck = logic.makeDeck('normal', logic.TOTAL_ROUNDS, rng);
    assert.equal(normalDeck.length, logic.TOTAL_ROUNDS);
    assert.equal(normalDeck.filter((d) => d.type === 'missing_part').length, 4);
    assert.equal(normalDeck.filter((d) => d.type === 'section_quiz').length, 3);
    assert.equal(normalDeck.filter((d) => d.type === 'scene_mix').length, 3);

    const hardDeck = logic.makeDeck('hard', logic.TOTAL_ROUNDS, rng);
    assert.equal(hardDeck.length, logic.TOTAL_ROUNDS);
    assert.equal(hardDeck.filter((d) => d.type === 'missing_part').length, 3);
    assert.equal(hardDeck.filter((d) => d.type === 'pattern_quiz').length, 3);
    assert.equal(hardDeck.filter((d) => d.type === 'copy_mix').length, 4);
  }
});

test('game-12 every generated round has strictly one unique correct answer', () => {
  const diffs = ['easy', 'normal', 'hard'];
  for (const diff of diffs) {
    for (let seed = 1; seed <= 6; seed++) {
      const rng = MT.theory.makeRng(seed * 149 + diff.length);
      const deck = logic.makeDeck(diff, logic.TOTAL_ROUNDS, rng);

      for (let i = 0; i < deck.length; i++) {
        const round = logic.makeRound(i, rng, diff, deck[i]);
        assert.ok(round.prompt.length > 0);
        assert.ok(round.hintLines.length > 0);
        assert.ok(round.explain.length > 0);

        if (round.type === 'missing_part' || round.type === 'section_quiz' || round.type === 'pattern_quiz') {
          if (round.type === 'missing_part') {
            const offParts = logic.PART_IDS.filter((pid) => round.targetState[pid] === 'off');
            assert.deepEqual([...offParts], [round.answerValue]);
            assert.equal(round.options.length, 4);
          } else if (round.type === 'section_quiz') {
            assert.equal(round.options.length, 4);
          } else {
            assert.equal(round.options.length, 3);
          }

          const uniqVals = new Set(round.options.map((o) => o.value));
          assert.equal(uniqVals.size, round.options.length, '選択肢が重複しないこと');

          const winners = round.options.filter((o) => logic.judgeAnswer(round, o.value).ok);
          assert.equal(winners.length, 1, `diff=${diff} seed=${seed} q=${i} type=${round.type}`);
          assert.equal(winners[0].value, round.answerValue);
          assert.equal(round.options[round.answerIndex].value, round.answerValue);
        } else {
          // scene_mix / copy_mix: allowedPatterns の全組み合わせで正解が1つだけ
          assert.equal(logic.statesEqual(round.initialState, round.targetState), false);

          const dList = round.allowedPatterns.drums;
          const bList = round.allowedPatterns.bass;
          const cList = round.allowedPatterns.chord;
          const tList = round.allowedPatterns.top;

          let okCount = 0;
          for (const d of dList) {
            for (const b of bList) {
              for (const c of cList) {
                for (const t of tList) {
                  const res = logic.judgeAnswer(round, { drums: d, bass: b, chord: c, top: t });
                  if (res.ok) okCount += 1;
                }
              }
            }
          }
          assert.equal(okCount, 1, `mixer round must have exactly 1 answer: diff=${diff} q=${i}`);
        }
      }
    }
  }
});

test('game-12 buildEvents emits valid drum/note events and respects soloPart', () => {
  const validDrums = new Set(['kick', 'snare', 'hat', 'openhat', 'clap', 'rim']);
  const validInsts = new Set(['piano', 'epiano', 'synth', 'pad', 'bass', 'pluck', 'lead']);

  for (const sc of logic.SCENES) {
    const events = logic.buildEvents(sc.state);
    assert.ok(events.length > 0, `scene ${sc.id} should produce events`);
    for (const ev of events) {
      assert.ok(ev.beat >= 0 && ev.beat < logic.TOTAL_BEATS, `beat out of range: ${ev.beat}`);
      if (ev.drum) {
        assert.ok(validDrums.has(ev.drum), `unknown drum: ${ev.drum}`);
      }
      if (ev.notes) {
        assert.ok(validInsts.has(ev.inst), `unknown inst: ${ev.inst}`);
        assert.ok(Array.isArray(ev.notes) && ev.notes.length > 0);
        for (const m of ev.notes) {
          assert.ok(m >= 0 && m <= 127, `MIDI out of range: ${m}`);
        }
      }
    }
  }

  const chorus = logic.getScene('chorus').state;
  const drumsOnly = logic.buildEvents(chorus, { soloPart: 'drums' });
  assert.ok(drumsOnly.length > 0);
  assert.ok(drumsOnly.every((ev) => !!ev.drum && !ev.notes));

  const bassOnly = logic.buildEvents(chorus, { soloPart: 'bass' });
  assert.ok(bassOnly.length > 0);
  assert.ok(bassOnly.every((ev) => !ev.drum && ev.inst === 'bass'));

  const chordOnly = logic.buildEvents(chorus, { soloPart: 'chord' });
  assert.ok(chordOnly.length > 0);
  assert.ok(chordOnly.every((ev) => !ev.drum && ev.inst === 'piano'));

  const topOnly = logic.buildEvents(chorus, { soloPart: 'top' });
  assert.ok(topOnly.length > 0);
  assert.ok(topOnly.every((ev) => !ev.drum && ev.inst === 'lead'));

  assert.equal(logic.buildEvents(logic.emptyState()).length, 0);
});

test('game-12 judgeAnswer reports partial match count and standalone makeRound works', () => {
  const rng = MT.theory.makeRng(99);
  const standalone = logic.makeRound(0, rng, 'easy');
  assert.ok(logic.judgeAnswer(standalone, standalone.answerValue).ok);

  const mixRound = logic.makeRound(0, rng, 'normal', { type: 'scene_mix', sceneId: 'chorus' });
  const partial = logic.judgeAnswer(mixRound, {
    drums: 'full',
    bass: 'groove',
    chord: 'pad',
    top: 'off'
  });
  assert.equal(partial.ok, false);
  assert.equal(partial.matchCount, 2);
  assert.equal(partial.matches.drums, true);
  assert.equal(partial.matches.bass, true);
  assert.equal(partial.matches.chord, false);
  assert.equal(partial.matches.top, false);
});
