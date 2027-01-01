/* mt-slides.js - 作曲・編曲のための音楽理論講座 スライドビューア (UMD) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MTS = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STORAGE_KEY = 'mtc-slides-v1';
  var SEQ_DRUMS = { kick: 1, snare: 1, hat: 1, openhat: 1, clap: 1, rim: 1 };
  var memoryStore = {};
  var activeSeq = null;

  /* =========================================================
   * 純粋ロジック（node テスト対象）
   * ========================================================= */
  function clampIndex(index, total) {
    var count = Math.floor(Number(total));
    if (!isFinite(count) || count <= 0) return 0;
    var idx = Number(index);
    if (!isFinite(idx)) return 0;
    idx = Math.floor(idx);
    if (idx < 0) return 0;
    if (idx >= count) return count - 1;
    return idx;
  }

  function parseHash(hash, total) {
    if (typeof hash !== 'string') return null;
    var cleaned = hash.trim().replace(/^#/, '');
    if (!/^[1-9]\d*$/.test(cleaned)) return null;
    var idx = parseInt(cleaned, 10) - 1;
    if (total !== undefined && isFinite(Number(total)) && Number(total) > 0) {
      return clampIndex(idx, total);
    }
    return idx;
  }

  function swipeDir(dx, dy, threshold) {
    var x = Number(dx);
    var y = Number(dy);
    var min = threshold === undefined ? 40 : Number(threshold);
    if (!isFinite(x) || !isFinite(y) || !isFinite(min)) return 0;
    if (Math.abs(x) < min) return 0;
    if (Math.abs(x) <= Math.abs(y) * 1.2) return 0;
    return x < 0 ? 1 : -1;
  }

  var logic = {
    clampIndex: clampIndex,
    parseHash: parseHash,
    swipeDir: swipeDir
  };

  /* =========================================================
   * 閲覧位置の保存（localStorage + メモリフォールバック）
   * ========================================================= */
  function loadPositions() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        var raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
        return {};
      }
    } catch (e) {}
    var copy = {};
    for (var k in memoryStore) {
      if (Object.prototype.hasOwnProperty.call(memoryStore, k)) {
        copy[k] = memoryStore[k];
      }
    }
    return copy;
  }

  function savePosition(nn, slideNumber) {
    if (!nn) return;
    var map = loadPositions();
    map[nn] = slideNumber;
    memoryStore = map;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
      }
    } catch (e) {}
  }

  /* =========================================================
   * 音声停止・音名パース（build-lessons.mjs と同一仕様）
   * ========================================================= */
  function getMT() {
    if (typeof window !== 'undefined' && window.MT) return window.MT;
    return null;
  }

  function stopAudio() {
    if (activeSeq) {
      try { activeSeq.stop(); } catch (e) {}
      activeSeq = null;
    }
    var MT = getMT();
    if (MT && MT.audio && typeof MT.audio.stopAll === 'function') {
      MT.audio.stopAll();
    }
  }

  function parseNotesSpec(spec, MT) {
    if (!spec || !MT || !MT.theory) return [];
    var tokens = String(spec).split(/[\s,]+/).filter(Boolean);
    var midis = [];
    for (var i = 0; i < tokens.length; i++) {
      var m = MT.theory.noteToMidi(tokens[i]);
      if (m !== null) {
        midis.push(m);
      } else {
        var cn = MT.theory.chordNotes(tokens[i], { octave: 4 });
        for (var j = 0; j < cn.length; j++) midis.push(cn[j]);
      }
    }
    return midis;
  }

  function parseMidiBound(raw, fallback, MT) {
    if (raw === null || raw === undefined || String(raw).trim() === '') return fallback;
    var s = String(raw).trim();
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    if (MT && MT.theory) {
      var m = MT.theory.noteToMidi(s);
      if (m !== null) return m;
    }
    return fallback;
  }

  function initKeyboards(deck, MT) {
    if (!MT || !MT.ui || typeof MT.ui.keyboard !== 'function') return;
    var els = deck.querySelectorAll('.mts-keys');
    for (var i = 0; i < els.length; i++) {
      var box = els[i];
      var from = parseMidiBound(box.getAttribute('data-from'), 60, MT);
      var to = parseMidiBound(box.getAttribute('data-to'), 72, MT);
      if (from > to) {
        var tmp = from;
        from = to;
        to = tmp;
      }
      var labels = box.getAttribute('data-labels') || 'name';
      var kb = MT.ui.keyboard(box, {
        from: from,
        to: to,
        labels: labels,
        playSound: true
      });
      var activeSpec = box.getAttribute('data-mt-keys');
      if (activeSpec) {
        var activeMidis = parseNotesSpec(activeSpec, MT);
        if (activeMidis.length) kb.highlight(activeMidis, 'is-active');
      }
      var hintSpec = box.getAttribute('data-mt-hint');
      if (hintSpec) {
        var hintMidis = parseNotesSpec(hintSpec, MT);
        if (hintMidis.length) kb.highlight(hintMidis, 'is-hint');
      }
    }
  }

  function initAudioButtons(deck, MT) {
    if (!MT || !MT.audio || !MT.theory) return;

    var playBtns = deck.querySelectorAll('[data-mt-play]');
    for (var p = 0; p < playBtns.length; p++) {
      playBtns[p].addEventListener('click', function () {
        MT.audio.unlock();
        stopAudio();
        var midis = parseNotesSpec(this.getAttribute('data-mt-play') || '', MT);
        if (midis.length === 1) MT.audio.playNote(midis[0], { dur: 0.7, inst: 'piano' });
        else if (midis.length > 1) MT.audio.playChord(midis, { dur: 1.0, inst: 'piano' });
      });
    }

    var arpBtns = deck.querySelectorAll('[data-mt-arp]');
    for (var a = 0; a < arpBtns.length; a++) {
      arpBtns[a].addEventListener('click', function () {
        MT.audio.unlock();
        stopAudio();
        var midis = parseNotesSpec(this.getAttribute('data-mt-arp') || '', MT);
        if (midis.length) MT.audio.playArp(midis, { step: 0.22, dur: 0.55, inst: 'piano' });
      });
    }

    var progBtns = deck.querySelectorAll('[data-mt-prog]');
    for (var g = 0; g < progBtns.length; g++) {
      progBtns[g].addEventListener('click', function () {
        MT.audio.unlock();
        stopAudio();
        var raw = this.getAttribute('data-mt-prog') || '';
        var bpm = Number(this.getAttribute('data-mt-bpm')) || 90;
        var chords = raw.split(/[\s→,]+/).filter(function (t) { return t && t !== '->'; });
        var events = [];
        var prevBass = null;
        for (var c = 0; c < chords.length; c++) {
          var notes = MT.theory.chordNotes(chords[c], { octave: 4 });
          if (!notes.length) continue;
          var beat = c * 2;
          events.push({ beat: beat, notes: notes, len: 1.9, inst: 'piano', vel: 0.75 });
          var parsed = MT.theory.parseChord(chords[c]);
          if (parsed) {
            var bassPc = parsed.bass !== null ? parsed.bassPc : parsed.rootPc;
            var bassMidi = 36 + bassPc;
            if (prevBass !== null) {
              var candidates = [bassMidi - 12, bassMidi + 12];
              for (var k = 0; k < candidates.length; k++) {
                var cm = candidates[k];
                if (cm >= 28 && cm <= 52 && Math.abs(cm - prevBass) < Math.abs(bassMidi - prevBass)) {
                  bassMidi = cm;
                }
              }
            }
            prevBass = bassMidi;
            events.push({ beat: beat, notes: [bassMidi], len: 1.9, inst: 'bass', vel: 0.65 });
          }
        }
        if (events.length) activeSeq = MT.audio.playSequence(events, { bpm: bpm });
      });
    }

    var seqBtns = deck.querySelectorAll('[data-mt-seq]');
    for (var s = 0; s < seqBtns.length; s++) {
      seqBtns[s].addEventListener('click', function () {
        MT.audio.unlock();
        stopAudio();
        var raw = this.getAttribute('data-mt-seq') || '';
        var bpm = Number(this.getAttribute('data-mt-bpm')) || 90;
        var secPerBeat = 60 / bpm;
        var tokens = raw.split(/[\s,]+/).filter(Boolean);
        var curBeat = 0;
        var startOffset = 0.03;
        for (var i = 0; i < tokens.length; i++) {
          var tok = tokens[i];
          var colon = tok.indexOf(':');
          var item = colon >= 0 ? tok.slice(0, colon) : tok;
          var lenStr = colon >= 0 ? tok.slice(colon + 1) : '1';
          var len;
          var frac = /^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(lenStr);
          if (frac) {
            var den = Number(frac[2]);
            len = den > 0 ? Number(frac[1]) / den : NaN;
          } else {
            len = Number(lenStr);
          }
          if (!isFinite(len) || len <= 0) continue;

          var when = startOffset + curBeat * secPerBeat;
          var dur = Math.max(0.04, len * secPerBeat * 0.9);
          var voices = item.split('+').filter(Boolean);
          var noteMidis = [];
          for (var v = 0; v < voices.length; v++) {
            var voice = voices[v];
            var lower = voice.toLowerCase();
            if (lower === 'r' || lower === 'rest') {
              continue;
            } else if (Object.prototype.hasOwnProperty.call(SEQ_DRUMS, lower)) {
              MT.audio.drum(lower, { when: when, vel: 0.85 });
            } else {
              var midi = MT.theory.noteToMidi(voice);
              if (midi !== null) noteMidis.push(midi);
            }
          }
          if (noteMidis.length > 0) {
            var vel = 0.8 / Math.sqrt(Math.max(1, noteMidis.length * 0.75));
            for (var n = 0; n < noteMidis.length; n++) {
              MT.audio.playNote(noteMidis[n], { when: when, dur: dur, vel: vel, inst: 'piano' });
            }
          }
          curBeat += len;
        }
      });
    }
  }

  function initQuizzes(deck) {
    var quizzes = deck.querySelectorAll('.mts-quiz');
    for (var i = 0; i < quizzes.length; i++) {
      (function (quiz) {
        var answer = quiz.querySelector('.mts-answer');
        if (!answer) return;
        var btn = quiz.querySelector('.mts-quiz__btn');
        if (!btn) {
          btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mt-btn mt-btn--secondary mt-btn--small mts-quiz__btn';
          btn.textContent = '答えを見る';
          answer.parentNode.insertBefore(btn, answer);
        }
        answer.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
        btn.addEventListener('click', function () {
          var willShow = answer.hidden;
          answer.hidden = !willShow;
          btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
          btn.textContent = willShow ? '答えを隠す' : '答えを見る';
        });
      })(quizzes[i]);
    }
  }

  function makeButton(cls, text, ariaLabel) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = cls;
    btn.textContent = text;
    if (ariaLabel) btn.setAttribute('aria-label', ariaLabel);
    return btn;
  }

  function ensureHeader(nn, MT) {
    if (document.querySelector('.mt-header')) return;
    if (nn && MT && MT.ui && typeof MT.ui.header === 'function') {
      MT.ui.header(nn, { mode: 'slides' });
      return;
    }
    var hdr = document.createElement('header');
    hdr.className = 'mt-header';
    var inner = document.createElement('div');
    inner.className = 'mt-header__inner';
    var home = document.createElement('a');
    home.className = 'mt-header__home';
    home.href = '../index.html';
    home.textContent = '← トップ';
    inner.appendChild(home);
    hdr.appendChild(inner);
    var holder = document.getElementById('mt-header');
    if (holder) {
      holder.innerHTML = '';
      holder.appendChild(hdr);
    } else {
      document.body.insertBefore(hdr, document.body.firstChild);
    }
  }

  function isInteractiveTarget(node) {
    if (!node || typeof node.closest !== 'function') return false;
    return !!node.closest(
      'button, a, input, select, textarea, label, .mt-kbd, .mts-keys, .mts-quiz, [data-mt-play], [data-mt-arp], [data-mt-prog], [data-mt-seq]'
    );
  }

  /* =========================================================
   * 初期化
   * ========================================================= */
  function init(rootEl) {
    if (typeof document === 'undefined') return null;
    var deck = rootEl || document.querySelector('.mts-deck');
    if (!deck || deck.getAttribute('data-mts-init') === '1') return null;
    deck.setAttribute('data-mts-init', '1');
    document.body.classList.add('mts-body');

    var MT = getMT();
    var nn = deck.getAttribute('data-nn') || '';
    ensureHeader(nn, MT);

    var slides = Array.prototype.slice.call(deck.querySelectorAll('.mts-slide'));
    var total = slides.length;
    if (total === 0) return null;

    // 続きからバナー
    var resumeBar = document.createElement('div');
    resumeBar.className = 'mts-resume';
    resumeBar.hidden = true;
    var resumeBtn = makeButton('mt-btn mt-btn--primary mt-btn--small', '', '');
    var resumeClose = makeButton('mt-btn mt-btn--ghost mt-btn--small mts-resume__close', '×', '閉じる');
    resumeBar.appendChild(resumeBtn);
    resumeBar.appendChild(resumeClose);

    // ステージに全スライドを移動
    var stage = document.createElement('div');
    stage.className = 'mts-stage';
    for (var i = 0; i < total; i++) {
      stage.appendChild(slides[i]);
    }

    // 下部コントロール
    var controls = document.createElement('footer');
    controls.className = 'mts-controls';

    var progressWrap = document.createElement('div');
    progressWrap.className = 'mts-progress';
    progressWrap.setAttribute('role', 'progressbar');
    progressWrap.setAttribute('aria-valuemin', '1');
    progressWrap.setAttribute('aria-valuemax', String(total));
    var progressBar = document.createElement('div');
    progressBar.className = 'mts-progress__bar';
    progressWrap.appendChild(progressBar);

    var nav = document.createElement('div');
    nav.className = 'mts-nav';
    var prevBtn = makeButton('mt-btn mt-btn--secondary mts-nav-btn', '← 前へ', '前のスライドへ');
    var counter = document.createElement('span');
    counter.className = 'mts-counter';
    counter.setAttribute('aria-live', 'polite');
    var nextBtn = makeButton('mt-btn mt-btn--primary mts-nav-btn', '次へ →', '次のスライドへ');
    nav.appendChild(prevBtn);
    nav.appendChild(counter);
    nav.appendChild(nextBtn);

    controls.appendChild(progressWrap);
    controls.appendChild(nav);

    deck.innerHTML = '';
    deck.appendChild(resumeBar);
    deck.appendChild(stage);
    deck.appendChild(controls);

    initKeyboards(deck, MT);
    initAudioButtons(deck, MT);
    initQuizzes(deck);

    var current = 0;
    var readMarked = false;
    var justSwipedAt = 0;

    function maybeMarkRead() {
      if (readMarked || !nn || !MT || !MT.progress || typeof MT.progress.markRead !== 'function') return;
      readMarked = true;
      var res = MT.progress.markRead(nn);
      var xpNodes = document.querySelectorAll('[data-mt-xp]');
      if (MT.progress.levelInfo && MT.progress.get) {
        var info = MT.progress.levelInfo(MT.progress.get().xp);
        for (var x = 0; x < xpNodes.length; x++) {
          xpNodes[x].textContent = 'Lv.' + info.level + ' · ' + info.xp + ' XP';
        }
      }
      if (MT.ui) {
        if (res && res.gainedXp > 0 && typeof MT.ui.toast === 'function') {
          MT.ui.toast('スライドを読了しました！ +' + res.gainedXp + ' XP');
        }
        if (res && Array.isArray(res.newBadges) && typeof MT.ui.badgeToast === 'function') {
          for (var b = 0; b < res.newBadges.length; b++) MT.ui.badgeToast(res.newBadges[b]);
        }
      }
    }

    function show(index, opts) {
      opts = opts || {};
      var nextIdx = clampIndex(index, total);
      stopAudio();
      current = nextIdx;

      for (var k = 0; k < total; k++) {
        var active = k === current;
        slides[k].classList.toggle('is-active', active);
        slides[k].setAttribute('aria-hidden', active ? 'false' : 'true');
        if (active) slides[k].scrollTop = 0;
      }

      counter.textContent = (current + 1) + ' / ' + total;
      prevBtn.disabled = current <= 0;
      nextBtn.disabled = current >= total - 1;
      var pct = Math.round(((current + 1) / total) * 100);
      progressBar.style.width = pct + '%';
      progressWrap.setAttribute('aria-valuenow', String(current + 1));

      if (opts.updateHash !== false) {
        try {
          if (typeof history !== 'undefined' && typeof history.replaceState === 'function') {
            history.replaceState(null, '', '#' + (current + 1));
          }
        } catch (e) {}
      }

      if (opts.save !== false) {
        resumeBar.hidden = true;
        savePosition(nn, current + 1);
      }

      if (current === total - 1) {
        maybeMarkRead();
      }
    }

    function go(index) {
      show(index, { save: true, updateHash: true });
    }

    prevBtn.addEventListener('click', function () {
      if (current > 0) go(current - 1);
    });
    nextBtn.addEventListener('click', function () {
      if (current < total - 1) go(current + 1);
    });

    // 初期表示（ハッシュ優先、なければ1枚目＋続きからボタン）
    var hashIdx = parseHash(typeof location !== 'undefined' ? location.hash : '', total);
    if (hashIdx !== null) {
      show(hashIdx, { save: false, updateHash: false });
    } else {
      show(0, { save: false, updateHash: false });
      if (nn) {
        var saved = loadPositions();
        var savedNum = Number(saved[nn]);
        if (isFinite(savedNum) && savedNum >= 2 && savedNum <= total) {
          resumeBtn.textContent = '続きから（' + Math.floor(savedNum) + '枚目）';
          resumeBar.hidden = false;
          resumeBtn.addEventListener('click', function () {
            go(Math.floor(savedNum) - 1);
          });
          resumeClose.addEventListener('click', function () {
            resumeBar.hidden = true;
          });
        }
      }
    }

    // キーボード操作
    document.addEventListener('keydown', function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var target = ev.target;
      var tag = target && target.tagName ? target.tagName.toUpperCase() : '';
      var inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A';
      if (inField) return;

      if (ev.key === 'ArrowRight' || ev.key === 'PageDown') {
        ev.preventDefault();
        if (current < total - 1) go(current + 1);
      } else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') {
        ev.preventDefault();
        if (current > 0) go(current - 1);
      } else if (ev.key === 'Home') {
        ev.preventDefault();
        go(0);
      } else if (ev.key === 'End') {
        ev.preventDefault();
        go(total - 1);
      } else if (ev.key === ' ' || ev.code === 'Space') {
        ev.preventDefault();
        if (ev.shiftKey) {
          if (current > 0) go(current - 1);
        } else {
          if (current < total - 1) go(current + 1);
        }
      }
    });

    // 画面左右端タップ
    stage.addEventListener('click', function (ev) {
      if (Date.now() - justSwipedAt < 350) return;
      if (isInteractiveTarget(ev.target)) return;
      if (typeof window !== 'undefined' && typeof window.getSelection === 'function') {
        var sel = window.getSelection();
        if (sel && String(sel).length > 0) return;
      }
      var rect = stage.getBoundingClientRect();
      if (!rect.width) return;
      var ratio = (ev.clientX - rect.left) / rect.width;
      if (ratio <= 0.16 && current > 0) go(current - 1);
      else if (ratio >= 0.84 && current < total - 1) go(current + 1);
    });

    // 横スワイプ
    var touchStartX = null;
    var touchStartY = null;
    var touchBlocked = false;
    stage.addEventListener('touchstart', function (ev) {
      if (ev.touches.length !== 1) {
        touchStartX = null;
        return;
      }
      touchBlocked = isInteractiveTarget(ev.target) && !!ev.target.closest('.mt-kbd, .mts-keys');
      touchStartX = ev.touches[0].clientX;
      touchStartY = ev.touches[0].clientY;
    }, { passive: true });

    stage.addEventListener('touchend', function (ev) {
      if (touchStartX === null || touchBlocked || ev.changedTouches.length !== 1) {
        touchStartX = null;
        return;
      }
      var dx = ev.changedTouches[0].clientX - touchStartX;
      var dy = ev.changedTouches[0].clientY - touchStartY;
      touchStartX = null;
      var dir = swipeDir(dx, dy);
      if (dir !== 0) {
        justSwipedAt = Date.now();
        go(current + dir);
      }
    }, { passive: true });

    // ブラウザのハッシュ変化に追従
    if (typeof window !== 'undefined') {
      window.addEventListener('hashchange', function () {
        var hIdx = parseHash(location.hash, total);
        if (hIdx !== null && hIdx !== current) {
          show(hIdx, { save: true, updateHash: false });
        }
      });
    }

    return {
      go: go,
      next: function () { if (current < total - 1) go(current + 1); },
      prev: function () { if (current > 0) go(current - 1); },
      current: function () { return current; },
      total: total,
      stopAudio: stopAudio
    };
  }

  if (typeof document !== 'undefined') {
    var autoRun = function () {
      if (document.querySelector('.mts-deck')) init();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', autoRun);
    } else {
      autoRun();
    }
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    logic: logic,
    init: init,
    stopAudio: stopAudio
  };
});
