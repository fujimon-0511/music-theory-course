// tools/build-lessons.mjs - lessons/*.md → lessons/*.html（依存パッケージなし・Node 20）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LESSONS_DIR = path.join(ROOT, 'lessons');
const MT = require(path.join(ROOT, 'assets', 'mt-core.js'));

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  return escapeHtml(str);
}

function sanitizeUrl(url) {
  const trimmed = String(url).trim();
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return '#';
  return trimmed;
}

function renderSpecialToken(raw, lessonMeta) {
  const text = raw.trim();

  const playMatch = /^play\s*:\s*(.+)$/i.exec(text);
  if (playMatch) {
    const spec = playMatch[1].trim();
    return `<span class="mt-play-inline"><button type="button" class="mt-play-btn" data-mt-play="${escapeAttr(spec)}">▶ 再生：${escapeHtml(MT.theory.pretty(spec))}</button></span>`;
  }

  const arpMatch = /^arp\s*:\s*(.+)$/i.exec(text);
  if (arpMatch) {
    const spec = arpMatch[1].trim();
    return `<span class="mt-play-inline"><button type="button" class="mt-arp-btn" data-mt-arp="${escapeAttr(spec)}">♪ 順番に聴く：${escapeHtml(MT.theory.pretty(spec))}</button></span>`;
  }

  const progMatch = /^prog\s*:\s*(.+)$/i.exec(text);
  if (progMatch) {
    const body = progMatch[1];
    const parts = body.split('|');
    const chords = parts[0].trim();
    let bpm = 90;
    for (let i = 1; i < parts.length; i++) {
      const bm = /bpm\s*=\s*(\d+)/i.exec(parts[i]);
      if (bm) bpm = Math.max(40, Math.min(220, parseInt(bm[1], 10)));
    }
    const label = MT.theory.pretty(chords);
    return `<span class="mt-play-inline"><button type="button" class="mt-prog-btn" data-mt-prog="${escapeAttr(chords)}" data-mt-bpm="${bpm}">♫ 進行を聴く（BPM ${bpm}）：${escapeHtml(label)}</button></span>`;
  }

  const seqMatch = /^seq\s*:\s*(.+)$/i.exec(text);
  if (seqMatch) {
    const body = seqMatch[1];
    const parts = body.split('|');
    const seq = parts[0].trim();
    let bpm = 90;
    for (let i = 1; i < parts.length; i++) {
      const bm = /bpm\s*=\s*(\d+)/i.exec(parts[i]);
      if (bm) bpm = Math.max(40, Math.min(220, parseInt(bm[1], 10)));
    }
    const label = MT.theory.pretty(seq);
    return `<span class="mt-play-inline"><button type="button" class="mt-play-btn mt-seq-btn" data-mt-seq="${escapeAttr(seq)}" data-mt-bpm="${bpm}">♪ リズムを聴く（BPM ${bpm}）</button></span>`;
  }

  return escapeHtml(`[[${raw}]]`);
}

function renderInline(src, lessonMeta) {
  const placeholders = [];
  function stash(html) {
    const idx = placeholders.length;
    placeholders.push(html);
    return `\u0000MT${idx}\u0000`;
  }

  // 1) コードスパンを保護
  let s = src.replace(/`([^`]+)`/g, (_, code) => {
    return stash(`<code>${escapeHtml(code)}</code>`);
  });

  // 2) 特別記法 [[...]] を保護
  s = s.replace(/\[\[([^\]]+)\]\]/g, (_, inner) => {
    return stash(renderSpecialToken(inner, lessonMeta));
  });

  // 3) 残りの HTML を完全にエスケープ
  s = escapeHtml(s);

  // 4) 画像 ![alt](url)（リンク記法より先に処理）
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, url) => {
    const safe = escapeAttr(sanitizeUrl(url));
    return stash(`<img class="mt-fig" src="${safe}" alt="${alt}" loading="lazy">`);
  });

  // 5) リンク [text](url)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    const safe = escapeAttr(sanitizeUrl(url));
    return `<a href="${safe}">${label}</a>`;
  });

  // 6) 太字 **text**
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  // 7) プレースホルダを復元
  s = s.replace(/\u0000MT(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] ?? '');

  return s;
}

function isTableSeparator(line) {
  return /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(line);
}

function splitTableRow(line) {
  let t = line.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|')) t = t.slice(0, -1);
  return t.split('|').map((c) => c.trim());
}

function slugifyHeading(text, used) {
  const clean = text.replace(/<[^>]+>/g, '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^\w\u3040-\u30ff\u4e00-\u9faf-]/g, '');
  let base = clean || 'section';
  let id = base;
  let n = 2;
  while (used.has(id)) {
    id = `${base}-${n++}`;
  }
  used.add(id);
  return id;
}

function parseMarkdown(md, lessonMeta, opts = { isRoot: true }) {
  const lines = md.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out = [];
  const usedIds = new Set();
  let pageTitle = lessonMeta ? lessonMeta.title : '講座';
  let videoInserted = false;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // 空行
    if (/^\s*$/.test(line)) {
      i++;
      continue;
    }

    // コードブロック ```
    const fence = /^```([^\n]*)$/.exec(line.trim());
    if (fence) {
      const lang = fence[1].trim();
      const codeLines = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const cls = lang ? ` class="lang-${escapeAttr(lang)}"` : '';
      out.push(`<pre><code${cls}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // 囲み :::tip / :::warn / :::try
    const calloutStart = /^:::(tip|warn|try)(?:\s+(.*))?$/.exec(line.trim());
    if (calloutStart) {
      const kind = calloutStart[1];
      const defaultTitles = { tip: 'ヒント', warn: '注意', try: 'やってみよう' };
      const titleText = (calloutStart[2] || '').trim() || defaultTitles[kind];
      const innerLines = [];
      i++;
      while (i < lines.length && lines[i].trim() !== ':::') {
        innerLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const innerHtml = parseMarkdown(innerLines.join('\n'), lessonMeta, { isRoot: false }).html;
      out.push(
        `<aside class="callout callout-${kind}">` +
        `<div class="callout__title">${escapeHtml(titleText)}</div>` +
        `${innerHtml}</aside>`
      );
      continue;
    }

    // 囲み :::answer [タイトル]
    const answerStart = /^:::answer(?:\s+(.*))?$/.exec(line.trim());
    if (answerStart) {
      const titleText = (answerStart[1] || '').trim() || '答えを見る';
      const innerLines = [];
      i++;
      while (i < lines.length && lines[i].trim() !== ':::') {
        innerLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const innerHtml = parseMarkdown(innerLines.join('\n'), lessonMeta, { isRoot: false }).html;
      out.push(
        `<details class="mt-answer">` +
        `<summary>${escapeHtml(titleText)}</summary>` +
        `${innerHtml}</details>`
      );
      continue;
    }

    // 水平線
    if (/^\s*(---+|===+|\*\*\*+)\s*$/.test(line)) {
      out.push('<hr>');
      i++;
      continue;
    }

    // 見出し #〜###
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      const lvl = heading[1].length;
      const rawText = heading[2].trim();
      if (lvl === 1 && !pageTitle) pageTitle = rawText;
      if (lvl === 1) pageTitle = rawText;
      const id = slugifyHeading(rawText, usedIds);
      out.push(`<h${lvl} id="${escapeAttr(id)}">${renderInline(rawText, lessonMeta)}</h${lvl}>`);
      if (opts.isRoot && lvl === 1 && lessonMeta && !videoInserted) {
        videoInserted = true;
        out.push(`<video class="mt-video" controls preload="none" src="../videos/${escapeAttr(lessonMeta.nn)}.mp4"></video>`);
      }
      i++;
      continue;
    }

    // テーブル
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && !/^\s*$/.test(lines[i])) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      let html = '<div class="mt-table-wrap"><table><thead><tr>';
      for (const h of headers) html += `<th>${renderInline(h, lessonMeta)}</th>`;
      html += '</tr></thead><tbody>';
      for (const row of rows) {
        html += '<tr>';
        for (let c = 0; c < headers.length; c++) {
          html += `<td>${renderInline(row[c] ?? '', lessonMeta)}</td>`;
        }
        html += '</tr>';
      }
      html += '</tbody></table></div>';
      out.push(html);
      continue;
    }

    // 引用 >
    if (/^\s*>\s?/.test(line)) {
      const quoteLines = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      const qHtml = parseMarkdown(quoteLines.join('\n'), lessonMeta, { isRoot: false }).html;
      out.push(`<blockquote>${qHtml}</blockquote>`);
      continue;
    }

    // 箇条書き（- / *）
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      out.push(`<ul>${items.map((it) => `<li>${renderInline(it, lessonMeta)}</li>`).join('')}</ul>`);
      continue;
    }

    // 番号付きリスト（1. ）
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      out.push(`<ol>${items.map((it) => `<li>${renderInline(it, lessonMeta)}</li>`).join('')}</ol>`);
      continue;
    }

    // 段落
    const paraLines = [];
    while (
      i < lines.length &&
      !/^\s*$/.test(lines[i]) &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !/^```/.test(lines[i].trim()) &&
      !/^:::(tip|warn|try|answer)/.test(lines[i].trim()) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^\s*(---+|===+|\*\*\*+)\s*$/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length > 0) {
      out.push(`<p>${renderInline(paraLines.join(' '), lessonMeta)}</p>`);
    }
  }

  return { html: out.join('\n'), title: pageTitle };
}

function buildHtmlPage({ html, title, lessonMeta, prevLesson, nextLesson }) {
  const nn = lessonMeta ? lessonMeta.nn : '';
  const docTitle = lessonMeta
    ? `第${lessonMeta.nn}回 ${lessonMeta.title}｜作曲・編曲のための音楽理論講座`
    : `${title}｜作曲・編曲のための音楽理論講座`;

  const navParts = [];
  if (prevLesson) {
    navParts.push(`<a class="mt-btn mt-btn--secondary mt-btn--small" href="${prevLesson.nn}-${prevLesson.slug}.html">← 第${prevLesson.nn}回</a>`);
  } else {
    navParts.push(`<a class="mt-btn mt-btn--secondary mt-btn--small" href="../index.html">← トップ</a>`);
  }
  if (lessonMeta) {
    navParts.push(`<a class="mt-btn mt-btn--primary mt-btn--small" href="../slides/${lessonMeta.nn}-${lessonMeta.slug}.html">▶ スライドで見る</a>`);
  }
  if (nextLesson) {
    navParts.push(`<a class="mt-btn mt-btn--secondary mt-btn--small" href="${nextLesson.nn}-${nextLesson.slug}.html">第${nextLesson.nn}回 →</a>`);
  }

  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(docTitle)}</title>
  <link rel="stylesheet" href="../assets/common.css">
</head>
<body>
  <div id="mt-header"></div>
  <main class="mt-main">
    <article class="mt-card mt-lesson">
${html}
      <footer class="mt-lesson-footer">
        <div style="text-align:center;">
          <button type="button" class="mt-btn mt-btn--primary" id="mt-read-btn" data-nn="${escapeAttr(nn)}">この回を読了にする</button>
        </div>
        <nav class="mt-lesson-nav" aria-label="前後の回">
          ${navParts.join('\n          ')}
        </nav>
      </footer>
    </article>
  </main>
  <script src="../assets/mt-core.js"></script>
  <script>
    (function () {
      'use strict';
      var nn = ${JSON.stringify(nn)};
      if (nn) MT.ui.header(nn, { mode: 'lesson' });

      function parseNotesSpec(spec) {
        var tokens = spec.split(/[\\s,]+/).filter(Boolean);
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

      var activeSeq = null;
      function stopCurrent() {
        if (activeSeq) { activeSeq.stop(); activeSeq = null; }
        MT.audio.stopAll();
      }

      var playBtns = document.querySelectorAll('[data-mt-play]');
      for (var p = 0; p < playBtns.length; p++) {
        playBtns[p].addEventListener('click', function () {
          MT.audio.unlock();
          stopCurrent();
          var midis = parseNotesSpec(this.getAttribute('data-mt-play') || '');
          if (midis.length === 1) MT.audio.playNote(midis[0], { dur: 0.7, inst: 'piano' });
          else MT.audio.playChord(midis, { dur: 1.0, inst: 'piano' });
        });
      }

      var arpBtns = document.querySelectorAll('[data-mt-arp]');
      for (var a = 0; a < arpBtns.length; a++) {
        arpBtns[a].addEventListener('click', function () {
          MT.audio.unlock();
          stopCurrent();
          var midis = parseNotesSpec(this.getAttribute('data-mt-arp') || '');
          MT.audio.playArp(midis, { step: 0.22, dur: 0.55, inst: 'piano' });
        });
      }

      var progBtns = document.querySelectorAll('[data-mt-prog]');
      for (var g = 0; g < progBtns.length; g++) {
        progBtns[g].addEventListener('click', function () {
          MT.audio.unlock();
          stopCurrent();
          var raw = this.getAttribute('data-mt-prog') || '';
          var bpm = Number(this.getAttribute('data-mt-bpm')) || 90;
          var chords = raw.split(/[\\s→,]+/).filter(function (t) { return t && t !== '->'; });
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
              // ベースは前の音にいちばん近いオクターブを選ぶ（C G/B Am のように下がる動きが聞こえる）
              var bassMidi = 36 + bassPc;
              if (prevBass !== null) {
                [bassMidi - 12, bassMidi + 12].forEach(function (m) {
                  if (m >= 28 && m <= 52 && Math.abs(m - prevBass) < Math.abs(bassMidi - prevBass)) bassMidi = m;
                });
              }
              prevBass = bassMidi;
              events.push({ beat: beat, notes: [bassMidi], len: 1.9, inst: 'bass', vel: 0.65 });
            }
          }
          if (events.length) activeSeq = MT.audio.playSequence(events, { bpm: bpm });
        });
      }

      var SEQ_DRUMS = { kick: 1, snare: 1, hat: 1, openhat: 1, clap: 1, rim: 1 };
      var seqBtns = document.querySelectorAll('[data-mt-seq]');
      for (var s = 0; s < seqBtns.length; s++) {
        seqBtns[s].addEventListener('click', function () {
          MT.audio.unlock();
          stopCurrent();
          var raw = this.getAttribute('data-mt-seq') || '';
          var bpm = Number(this.getAttribute('data-mt-bpm')) || 90;
          var secPerBeat = 60 / bpm;
          var tokens = raw.split(/[\\s,]+/).filter(Boolean);
          var curBeat = 0;
          var startOffset = 0.03;
          for (var i = 0; i < tokens.length; i++) {
            var tok = tokens[i];
            var colon = tok.indexOf(':');
            var item = colon >= 0 ? tok.slice(0, colon) : tok;
            var lenStr = colon >= 0 ? tok.slice(colon + 1) : '1';
            var len;
            var frac = /^(\\d+(?:\\.\\d+)?)\\/(\\d+(?:\\.\\d+)?)$/.exec(lenStr);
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

      var readBtn = document.getElementById('mt-read-btn');
      if (readBtn && nn) {
        function syncReadBtn() {
          var st = MT.progress.get();
          var rec = st.lessons[nn];
          if (rec && rec.read) {
            readBtn.textContent = '✓ 読了済み';
            readBtn.disabled = true;
            readBtn.className = 'mt-btn mt-btn--secondary';
          }
        }
        syncReadBtn();
        readBtn.addEventListener('click', function () {
          var res = MT.progress.markRead(nn);
          syncReadBtn();
          if (res && res.newlyRead) MT.ui.toast('読了しました！');
        });
      }
    })();
  </script>
</body>
</html>
`;
}

function main() {
  if (!fs.existsSync(LESSONS_DIR)) {
    console.log('lessons/ ディレクトリが見つからないためスキップしました。');
    return;
  }

  const files = fs.readdirSync(LESSONS_DIR)
    .filter((f) => f.endsWith('.md'))
    .sort();

  if (files.length === 0) {
    console.log('変換対象の lessons/*.md はまだありません。');
    return;
  }

  for (const file of files) {
    const base = path.basename(file, '.md');
    const mdPath = path.join(LESSONS_DIR, file);
    const outPath = path.join(LESSONS_DIR, `${base}.html`);
    const md = fs.readFileSync(mdPath, 'utf8');

    const nnMatch = /^(\d{2})-/.exec(base);
    const idx = nnMatch ? MT.LESSONS.findIndex((l) => l.nn === nnMatch[1]) : -1;
    const lessonMeta = idx >= 0 ? MT.LESSONS[idx] : null;
    const prevLesson = idx > 0 ? MT.LESSONS[idx - 1] : null;
    const nextLesson = idx >= 0 && idx < MT.LESSONS.length - 1 ? MT.LESSONS[idx + 1] : null;

    const { html, title } = parseMarkdown(md, lessonMeta);
    const finalHtml = buildHtmlPage({ html, title, lessonMeta, prevLesson, nextLesson });
    fs.writeFileSync(outPath, finalHtml, 'utf8');
    console.log(`built: lessons/${base}.html`);
  }
}

main();
