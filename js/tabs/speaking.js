/* ═══════════════════════════════════════════════════════════
   TAB LUYỆN NÓI — chỉ các mục thuộc nhóm "speaking" (isSpeakingWord).
   Hai loại mục (spkType):
     • 'say'   = MẪU CÂU: nghe mẫu + đọc lại → chấm điểm phát âm + nghe lại.
     • 'topic' = ĐỀ TÀI: xem đề tài + dàn ý, nói tự do (chữ hiện ngay), có thể
                 đặt đồng hồ đếm ngược (w.spk.sec giây) — hết giờ tự dừng.
   Dùng lại recStart/recStop/recAbort, scoreSentence, speakTTS/stopSpeech,
   findTarget/tpMark — KHÔNG tạo dữ liệu/dịch vụ mới. Kết quả giữ trong phiên.
   ═══════════════════════════════════════════════════════════ */
let spk = null;   // { idx, filter, phase, result, url, live, err, left, timer }

function speakReset(){ spk = { idx: 0, filter: 'all', phase: 'idle', result: null, url: '', live: '', err: '', left: 0, timer: null, showHist: false }; }
function speakList(){ const f = spk ? spk.filter : 'all'; return speakingWords().filter(w => f === 'all' || spkType(w) === f); }
function speakCur(){ const l = speakList(); if(!l.length) return null; if(spk.idx >= l.length) spk.idx = l.length - 1; if(spk.idx < 0) spk.idx = 0; return l[spk.idx]; }

function speakAbort(){
  recAbort(); stopSpeech();
  if(spk && spk.timer){ clearInterval(spk.timer); spk.timer = null; }
  if(spk){ spk.phase = 'idle'; spk.left = 0; }
}
function speakGo(d){                         // chuyển mục, reset trạng thái ghi âm
  speakAbort();
  const l = speakList(); if(!l.length) return;
  spk.idx = (spk.idx + d + l.length) % l.length;
  spk.phase = 'idle'; spk.result = null; spk.url = ''; spk.live = ''; spk.err = ''; spk.showHist = false;
  renderSpeak();
}

function renderSpeak(){
  const top = $('#spkTop'), area = $('#speakArea');
  if(!top || !area) return;
  if(!spk) speakReset();
  const all = speakingWords(), list = speakList();

  /* Thanh trên: lọc loại + tiến độ */
  top.innerHTML = `<div class="spk-head">
      <div class="spk-title">${I('mic')}<b>${t('spkTitle')}</b></div>
      ${all.length ? `<div class="seg spk-filter" id="spkFilter">
        <button type="button" data-f="all" class="${spk.filter==='all'?'on':''}">${t('spkFAll')}</button>
        <button type="button" data-f="say" class="${spk.filter==='say'?'on':''}">${t('spkFSay')}</button>
        <button type="button" data-f="topic" class="${spk.filter==='topic'?'on':''}">${t('spkFTopic')}</button>
      </div>
      <span class="spk-prog">${list.length ? (spk.idx+1)+' / '+list.length : '0'}</span>` : ''}</div>`;

  if(!all.length){ area.innerHTML = `<div class="panel"><div class="empty">${I('mic')}<br>${t('spkEmpty')}</div></div>`; queueInfoLayout(); return; }
  if(!list.length){ area.innerHTML = `<div class="panel"><div class="empty">${I('mic')}<br>${t('spkEmptyType')}</div></div>`; queueInfoLayout(); return; }

  const w = speakCur();
  area.innerHTML = (spkType(w) === 'topic' ? spkTopicCard(w) : spkSayCard(w))
    + `<div class="spk-nav">
        <button class="btn ghost" id="spkPrev" ${list.length<2?'disabled':''}>${I('back')} ${t('spkPrev')}</button>
        <button class="btn sky" id="spkNext" ${list.length<2?'disabled':''}>${t('spkNext')} ${I('next')}</button>
      </div>`;
  queueInfoLayout();
}

/* ── Mẫu câu: nghe + đọc lại + chấm điểm ── */
function spkSayCard(w){
  const recOn = spk.phase === 'rec', busy = spk.phase === 'analyzing', noMic = !SRClass;
  let res = '';
  if(noMic) res = `<div class="qp-note bad">${I('x')}<span>${t('tkPrErr_unsupported')}</span></div>`;
  else if(recOn) res = `<div class="qp-hint listening">${t('tkPrListening')}</div>`;
  else if(busy) res = `<div class="qp-hint"><span class="tk-spin"></span>${t('tkPrAnalyzing')}</div>`;
  else if(spk.err) res = `<div class="qp-note ${spk.err==='nospeech'?'warn':'bad'}">${I('x')}<span>${t('tkPrErr_'+spk.err)}</span></div>`;
  else if(spk.result){
    const r = spk.result, ok = r.score > PRON_SENT_PASS;
    let miss = '';
    if(r.marks){ const bad = r.toks.filter((x,i)=>r.marks[i]<1);
      miss = bad.length ? ` · <span class="qp-toks">${r.toks.map((x,i)=>`<span class="${r.marks[i]===1?'ok':r.marks[i]?'part':'miss'}">${esc(x)}</span>`).join(' ')}</span>` : ''; }
    res = `<div class="qp-score ${ok?'ok':'bad'}">
        <span class="qp-num" style="--p:${Math.min(100,r.score)}"><b>${r.score}</b></span>
        <span class="qp-sct"><b>${ok?t('tkPrPass'):t('tkPrFail',PRON_SENT_PASS)}</b>
          <span class="qp-heard">${t('tkPrHeard')} “${esc(r.heard||'—')}”${miss}</span></span>
        ${spk.url?`<button class="qp-replay" data-spk="play" title="${esc(t('tkPrPlayback'))}">${I('play')}</button>`:''}
      </div>`;
  }else res = `<div class="qp-hint">${t('spkSayHint')}</div>`;

  return `<div class="panel spk-card say">
      <div class="spk-cardhead say"><span class="spk-badge">${I('note')} ${t('spkTagSay')}</span></div>
      <div class="spk-body">
        <div class="spk-hero"><div class="spk-sentence">${esc(w.word)}</div>
          ${w.meaning?`<div class="spk-mean">${esc(w.meaning)}</div>`:''}</div>
        <div class="spk-controls">
          <div class="spk-cbtn"><button class="spk-play ${spk.phase==='play'?'playing':''}" data-spk="listen" aria-label="${esc(t('spkCapListen'))}">${I(spk.phase==='play'?'pause':'play')}</button><span>${t('spkCapListen')}</span></div>
          <div class="spk-cbtn"><button class="spk-mic ${recOn?'rec':''}" data-spk="${recOn?'stop':'rec'}" ${busy||noMic?'disabled':''} aria-label="${recOn?esc(t('tkPrStop')):esc(t('spkCapRec'))}">${recOn?I('stop'):I('mic')}</button><span>${recOn?t('tkPrStop'):t('spkCapRec')}</span></div>
        </div>
        <div class="spk-res">${res}</div>
        ${w.note?`<div class="spk-note">${I('bulb')}<span>${esc(w.note)}</span></div>`:''}
        ${spkProgressHtml(w)}
      </div>
    </div>`;
}

/* ── Đề tài: dàn ý + nói tự do + đồng hồ đếm ngược ── */
function spkTopicCard(w){
  const recOn = spk.phase === 'rec', noMic = !SRClass;
  const sec = w.spk && w.spk.sec || 0;
  let live = '';
  if(recOn) live = `<div class="qp-hint listening">${t('qpTalkListening')}</div>
      <div class="qp-said live"><div class="qp-said-t" id="spkLive">${spk.live ? esc(spk.live) : `<span class="qp-live-ph">${t('qpTalkSpeakNow')}</span>`}</div></div>`;
  else if(spk.err) live = `<div class="qp-note ${spk.err==='nospeech'?'warn':'bad'}">${I('x')}<span>${t('tkPrErr_'+spk.err)}</span></div>`;
  else if(spk.live){
    const n = spk.live.split(/\s+/).filter(Boolean).length;
    live = `<div class="qp-said ok"><div class="qp-said-t">${t('qpTalkHeard')} «${esc(spk.live)}»</div>
        <div class="qp-said-fb">${I('check')} ${t('qpTalkWords', n)}${spk.url?` <button class="qp-replay sm" data-spk="play" title="${esc(t('tkPrPlayback'))}">${I('play')}</button>`:''}</div></div>`;
  }else live = `<div class="qp-hint">${t('spkTopicHint')}</div>`;

  const timer = sec ? `<div class="spk-timer ${recOn?'on':''}">${I('clock')}<b id="spkClock">${fmtSec(recOn && spk.left ? spk.left : sec)}</b></div>` : '';

  return `<div class="panel spk-card topic">
      <div class="spk-cardhead topic"><span class="spk-badge">${I('bulb')} ${t('spkTagTopic')}</span>${timer}</div>
      <div class="spk-body">
        <div class="spk-hero"><div class="spk-topic">${esc(w.word)}</div>
          ${w.meaning?`<div class="spk-mean">${esc(w.meaning)}</div>`:''}</div>
        ${w.spk && w.spk.outline ? `<div class="spk-outline"><div class="spk-outline-h">${I('note')} ${t('spkOutline')}</div><div class="spk-outline-b">${esc(w.spk.outline).replace(/\n/g,'<br>')}</div></div>` : ''}
        <div class="spk-controls">
          <div class="spk-cbtn"><button class="spk-mic big ${recOn?'rec':''}" data-spk="${recOn?'stop':'talkRec'}" ${noMic?'disabled':''} aria-label="${recOn?esc(t('tkPrStop')):esc(t('spkCapTalk'))}">${recOn?I('stop'):I('mic')}</button><span>${recOn?t('tkPrStop'):t('spkCapTalk')}</span></div>
        </div>
        <div class="spk-res">${noMic?`<div class="qp-note bad">${I('x')}<span>${t('tkPrErr_unsupported')}</span></div>`:live}</div>
        ${w.note?`<div class="spk-note">${I('bulb')}<span>${esc(w.note)}</span></div>`:''}
        ${spkProgressHtml(w)}
      </div>
    </div>`;
}

/* ── Bảng tiến bộ: tóm tắt + biểu đồ cột nhỏ, bấm để mở lịch sử chi tiết ── */
function spkDate(ts){ const d = new Date(ts); return d.getDate() + '/' + (d.getMonth() + 1); }
function spkProgressHtml(w){
  const topic = spkType(w) === 'topic', log = spkLog(w), n = log.length;
  if(!n) return `<div class="spk-prog-box empty">${I('spark')}<span>${t('spkNoHist')}</span></div>`;
  const vals = log.map(r => topic ? (r.wc || 0) : (r.sc || 0));
  const best = Math.max.apply(null, vals);
  const recent = vals.slice(-14), mx = Math.max.apply(null, [1].concat(recent));
  const bars = recent.map(v => {
    const h = Math.max(14, Math.round(v / mx * 100));
    const cls = topic ? '' : (v > PRON_SENT_PASS ? 'ok' : v >= 50 ? 'mid' : 'lo');
    return `<span class="spk-spark-b ${cls}" style="height:${h}%" title="${v}"></span>`;
  }).join('');
  const sum = [`<b>${n}</b> ${t('spkRepsUnit')}`, topic ? t('spkBestWords', best) : t('spkBestScore', best), t('spkLastAt', spkDate(log[n-1].at))];
  return `<div class="spk-prog-box">
      <button class="spk-prog-head ${spk.showHist?'open':''}" data-spk="hist" aria-expanded="${spk.showHist}">
        <span class="spk-prog-sum">${sum.join(' · ')}</span>
        <span class="spk-spark">${bars}</span>
        <svg class="ic spk-prog-chev" viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6"/></svg>
      </button>
      ${spk.showHist ? spkHistListHtml(w) : ''}
    </div>`;
}
function spkHistListHtml(w){
  const topic = spkType(w) === 'topic', log = spkLog(w).slice().reverse();
  const rows = log.slice(0, 40).map(r => {
    const d = new Date(r.at);
    const dstr = `${d.getDate()}/${d.getMonth()+1} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    const v = topic ? `<b>${t('spkHistWords', r.wc || 0)}</b>`
      : `<b class="${(r.sc||0) > PRON_SENT_PASS ? 'ok' : (r.sc||0) >= 50 ? 'mid' : 'lo'}">${r.sc || 0}</b>`;
    return `<div class="spk-hist-row"><span class="spk-hist-d">${dstr}</span><span class="spk-hist-v">${v}</span></div>`;
  }).join('');
  return `<div class="spk-hist"><div class="spk-hist-h">${t('spkHistTitle')}</div>${rows}</div>`;
}

const fmtSec = s => { s = Math.max(0, Math.round(s)); const m = Math.floor(s/60), r = s%60; return m ? `${m}:${String(r).padStart(2,'0')}` : `${r}s`; };

/* ── Nghe mẫu (play/pause) cho mẫu câu ── */
function spkListen(){
  const w = speakCur(); if(!w) return;
  if(spk.phase === 'play'){ stopSpeech(); spk.phase = 'idle'; spkIcon(); return; }
  const tok = (spk.listenTok = (spk.listenTok||0)+1);
  spk.phase = 'play'; spkIcon();
  speakTTS(w.word).then(() => { if(spk && spk.listenTok === tok && spk.phase === 'play'){ spk.phase = 'idle'; spkIcon(); } });
}
function spkIcon(){ const b = $('#speakArea [data-spk="listen"]'); if(!b) return; const on = spk.phase==='play'; b.classList.toggle('playing', on); b.innerHTML = I(on?'pause':'play'); }

/* ── Đọc lại (mẫu câu) → chấm điểm ── */
function spkRecSay(){
  const w = speakCur(); if(!w || spk.phase === 'rec') return;
  stopSpeech(); if(spk.phase==='play') spk.phase='idle';
  if(spk.url){ try{ URL.revokeObjectURL(spk.url); }catch(e){} spk.url=''; }
  spk.phase = 'rec'; spk.result = null; spk.err = '';
  renderSpeak();
  recStart({ sentence: true }, res => {
    if(!spk || speakCur() !== w) return;
    spk.url = res.url || '';
    if(!res.alts || !res.alts.length){ spk.phase='idle'; spk.err = res.error||'nospeech'; renderSpeak(); return; }
    try{ localStorage.setItem('soTuMicOK','1'); }catch(e){}
    spk.phase = 'analyzing'; renderSpeak();
    spk.result = scoreSentence(w.word, res.alts); spk.err=''; spk.phase='idle';
    spkLogAdd(w, { sc: spk.result.score }); save();   // lưu điểm lần luyện để xem tiến bộ
    renderSpeak();
  });
}

/* ── Nói tự do (đề tài) → chữ hiện ngay + đếm ngược ── */
function spkRecTopic(){
  const w = speakCur(); if(!w || spk.phase === 'rec') return;
  stopSpeech();
  if(spk.url){ try{ URL.revokeObjectURL(spk.url); }catch(e){} spk.url=''; }
  spk.phase = 'rec'; spk.live = ''; spk.err = '';
  const sec = w.spk && w.spk.sec || 0;
  spk.left = sec;
  renderSpeak();
  if(sec){                                  // đồng hồ đếm ngược — hết giờ tự dừng
    if(spk.timer) clearInterval(spk.timer);
    spk.timer = setInterval(() => {
      if(!spk || spk.phase !== 'rec'){ clearInterval(spk.timer); spk.timer=null; return; }
      spk.left--; const c = $('#spkClock'); if(c) c.textContent = fmtSec(Math.max(0, spk.left));
      if(spk.left <= 0){ clearInterval(spk.timer); spk.timer=null; recStop(); }
    }, 1000);
  }
  recStart({
    untilStop: true,
    onInterim: txt => { if(spk && speakCur()===w && spk.phase==='rec'){ spk.live = txt; const el = $('#spkLive'); if(el) el.innerHTML = txt ? esc(txt) : `<span class="qp-live-ph">${t('qpTalkSpeakNow')}</span>`; } },
  }, res => {
    if(spk && spk.timer){ clearInterval(spk.timer); spk.timer=null; }
    if(!spk || speakCur() !== w) return;
    spk.url = res.url || '';
    const text = ((res.alts && res.alts[0] && res.alts[0].t) || spk.live || '').trim();
    spk.phase = 'idle';
    if(!text){ spk.err = res.error||'nospeech'; renderSpeak(); return; }
    try{ localStorage.setItem('soTuMicOK','1'); }catch(e){}
    spk.live = text; spk.err='';
    spkLogAdd(w, { wc: text.split(/\s+/).filter(Boolean).length }); save();   // lưu số từ nói được
    renderSpeak();
  });
}

document.addEventListener('click', e => {
  if(e.target.closest('#spkFilter')){
    const b = e.target.closest('[data-f]'); if(!b) return;
    speakAbort(); spk.filter = b.dataset.f; spk.idx = 0; spk.phase='idle'; spk.result=null; spk.live=''; spk.err=''; spk.showHist=false; renderSpeak(); return;
  }
  const a = e.target.closest('#tab-speak [data-spk]'); if(a){
    const k = a.dataset.spk;
    if(k==='listen') spkListen();
    else if(k==='rec') spkRecSay();
    else if(k==='talkRec') spkRecTopic();
    else if(k==='stop') recStop();
    else if(k==='hist'){ spk.showHist = !spk.showHist; renderSpeak(); }
    else if(k==='play'){ if(spk.url){ stopSpeech(); new Audio(spk.url).play().catch(()=>{}); } }
    return;
  }
  if(e.target.closest('#spkPrev')) speakGo(-1);
  else if(e.target.closest('#spkNext')) speakGo(1);
});
