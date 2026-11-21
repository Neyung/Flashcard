/* Luyện phát âm + nói tự do (tab Luyện gõ) — hiện sau khi gõ xong một từ, trước bảng
   cụm ghép. Dùng lại recStart/recStop, speakWord, findTarget/tpMark; kết quả giữ trong
   phiên. Quyền micro do trình duyệt nhớ (HTTPS: cho phép 1 lần là mãi). */
let qp = null;         // { w, phase, url, result, err, tries, tPhase, tUrl, tText, tLive, tUsed, tErr }
let qpMicPerm = null;  // 'granted' | 'denied' | 'prompt' | null

const qpTarget = () => $('#qPronounce');
const qpPass = w => /\s/.test((w.word || '').trim()) ? PRON_SENT_PASS : PRON_WORD_PASS;

/* Nghe lại: một trình phát duy nhất + xếp hàng — bấm nhiều lần thì phát lần lượt, không chồng tiếng */
let qpAudio = null, qpQueue = [], qpBusy = false;
function qpStopAudio(){ qpQueue = []; qpBusy = false; if(qpAudio){ try{ qpAudio.pause(); qpAudio.currentTime = 0; }catch(e){} } }
function qpEnqueue(url){
  if(!url) return;
  stopSpeech();
  qpQueue.push(url);
  if(!qpBusy) qpNext();
}
function qpNext(){
  const url = qpQueue.shift();
  if(!url){ qpBusy = false; return; }
  qpBusy = true;
  if(!qpAudio){ qpAudio = new Audio(); qpAudio.addEventListener('ended', qpNext); qpAudio.addEventListener('error', qpNext); }
  qpAudio.src = url; try{ qpAudio.currentTime = 0; }catch(e){}
  qpAudio.play().catch(() => qpNext());
}

function qpWatchMic(){
  try{
    if(!navigator.permissions || !navigator.permissions.query) return;
    navigator.permissions.query({ name: 'microphone' }).then(st => {
      const apply = () => {
        qpMicPerm = st.state;
        if(st.state === 'granted'){ try{ localStorage.setItem('soTuMicOK', '1'); }catch(e){} }
        if(qp) qpRender();
      };
      apply(); st.onchange = apply;
    }).catch(() => {});
  }catch(e){}
}
qpWatchMic();

const qpTalkTarget = () => $('#qPronounceTalk');
function qpOnWord(){
  recAbort(); qpStopAudio();
  if(qp){ try{ if(qp.url) URL.revokeObjectURL(qp.url); if(qp.tUrl) URL.revokeObjectURL(qp.tUrl); }catch(e){} }
  qp = null;
  qpRender();
}
/* seed (trả lời bằng chế độ Nói): mồi sẵn điểm + bản ghi của câu trả lời để nghe lại / xem điểm ngay */
function qpShow(w, seed){
  if(!w) return;
  const r = seed && seed.result;
  qp = { w, phase: 'idle', url: (seed && seed.url) || '', result: r || null, err: '',
         tries: r && typeof r.score === 'number' ? [r.score] : [],
         tPhase: 'idle', tUrl: '', tText: '', tLive: '', tUsed: false, tErr: '' };
  qpRender();
}

/* Khối nói từ: nghe mẫu + đọc từ để chấm điểm */
function qpWordBlock(){
  const w = qp.w, sent = /\s/.test((w.word || '').trim()), pass = qpPass(w);
  const recOn = qp.phase === 'recording', busy = qp.phase === 'analyzing', noMic = !SRClass;
  let status;
  const r = qp.result;
  if(noMic) status = `<div class="qp-note bad">${I('x')}<span>${t('tkPrErr_unsupported')}</span></div>`;
  else if(recOn) status = `<div class="qp-hint listening">${t('tkPrListening')}</div>`;
  else if(busy) status = `<div class="qp-hint"><span class="tk-spin"></span>${t('tkPrAnalyzing')}</div>`;
  else if(qp.err) status = `<div class="qp-note ${qp.err === 'nospeech' ? 'warn' : 'bad'}">${I('x')}<span>${t('tkPrErr_' + qp.err)}</span></div>`;
  else if(r){
    const ok = r.score > pass;
    let fbk = '';
    if(!sent && r.diff){
      const tg = normSpeech(w.word).replace(/ /g, ''), bad = r.diff.some(v => !v);
      fbk = bad ? ` · ${t('tkPrFocusOn')} <span class="mono">${[...tg].map((ch, i) => r.diff[i] ? esc(ch) : `<b>${esc(ch)}</b>`).join('')}</span>` : '';
    }else if(sent && r.marks){
      const miss = r.toks.filter((x, i) => r.marks[i] < 1);
      fbk = miss.length ? ` · <span class="qp-toks">${r.toks.map((x, i) => `<span class="${r.marks[i] === 1 ? 'ok' : r.marks[i] ? 'part' : 'miss'}">${esc(x)}</span>`).join(' ')}</span>` : '';
    }
    status = `<div class="qp-score ${ok ? 'ok' : 'bad'}">
        <span class="qp-num" style="--p:${Math.min(100, r.score)}"><b>${r.score}</b></span>
        <span class="qp-sct"><b>${ok ? t('tkPrPass') : t('tkPrFail', pass)}</b>
          <span class="qp-heard">${t('tkPrHeard')} “${esc(r.heard || '—')}”${fbk}</span></span>
        ${qp.url ? `<button class="qp-replay" data-qp="play" title="${esc(t('tkPrPlayback'))}" aria-label="${esc(t('tkPrPlayback'))}">${I('play')}</button>` : ''}
      </div>`;
  }else{
    status = `<div class="qp-hint">${t(sent ? 'tkPrHintSent' : 'tkPrHintWord')}
      ${qp.url ? `<button class="qp-replay sm" data-qp="play" title="${esc(t('tkPrPlayback'))}" aria-label="${esc(t('tkPrPlayback'))}">${I('play')}</button>` : ''}</div>`;
  }
  return `<div class="qp-main">
      <button class="qp-say" data-qp="sample" ${recOn ? 'disabled' : ''} title="${esc(t('tkPrSample'))}" aria-label="${esc(t('tkPrSample'))}">${I('sound')}</button>
      <div class="qp-word">
        <div class="qp-w">${esc(w.word)}${w.ipa ? `<span class="qp-ipa mono">${esc(w.ipa)}</span>` : ''}</div>
        ${w.meaning ? `<div class="qp-mean">${esc(w.meaning)}${w.pos ? ` · <span class="pos-tag">${esc(w.pos)}</span>` : ''}</div>` : ''}
      </div>
      <button class="qp-mic ${recOn ? 'rec' : ''}" data-qp="${recOn ? 'stop' : 'rec'}" ${busy || noMic ? 'disabled' : ''}
        title="${recOn ? esc(t('tkPrStop')) : esc(t('tkPrRecord'))}" aria-label="${recOn ? t('tkPrStop') : t('tkPrRecord')}">${recOn ? I('stop') : I('mic')}</button>
    </div>
    <div class="qp-status">${status}</div>`;
}

/* Khối nói tự do: nói đến khi bấm dừng, chữ hiện ngay, kiểm tra có dùng từ */
function qpTalkBlock(){
  if(!SRClass) return '';
  const w = qp.w, recOn = qp.tPhase === 'recording';
  let status;
  if(recOn) status = `<div class="qp-hint listening">${t('qpTalkListening')}</div>
      <div class="qp-said live"><div class="qp-said-t" id="qpLive">${qp.tLive ? tpMark(qp.tLive, [w.word]) : `<span class="qp-live-ph">${t('qpTalkSpeakNow')}</span>`}</div></div>`;
  else if(qp.tErr) status = `<div class="qp-note ${qp.tErr === 'nospeech' ? 'warn' : 'bad'}">${I('x')}<span>${t('tkPrErr_' + qp.tErr)}</span></div>`;
  else if(qp.tText){
    const n = qp.tText.split(/\s+/).filter(Boolean).length;
    status = `<div class="qp-said ${qp.tUsed ? 'ok' : 'miss'}">
        <div class="qp-said-t">${t('qpTalkHeard')} «${tpMark(qp.tText, [w.word])}»</div>
        <div class="qp-said-fb">${qp.tUsed ? `${I('check')} ${t('qpTalkUsed')}` : `${I('x')} ${t('qpTalkMissing', w.word)}`} · ${t('qpTalkWords', n)}
          ${qp.tUrl ? `<button class="qp-replay sm" data-qp="talkPlay" title="${esc(t('tkPrPlayback'))}" aria-label="${esc(t('tkPrPlayback'))}">${I('play')}</button>` : ''}</div>
      </div>`;
  }else status = `<div class="qp-hint">${t('qpTalkHint')}</div>`;
  return `<div class="qp-talk">
      <div class="qp-main qp-talk-top">
        <div class="qp-talk-q">${I('bulb')}<span>${t('qpTalkPrompt', esc(w.word))}</span></div>
        <button class="qp-mic sm ${recOn ? 'rec' : ''}" data-qp="${recOn ? 'talkStop' : 'talkRec'}"
          title="${recOn ? esc(t('tkPrStop')) : esc(t('tkPrRecord'))}" aria-label="${recOn ? t('tkPrStop') : t('tkPrRecord')}">${recOn ? I('stop') : I('mic')}</button>
      </div>
      <div class="qp-status">${status}</div>
    </div>`;
}

function qpRender(){
  const box = qpTarget(), talkBox = qpTalkTarget();
  if(!box) return;
  if(!qp){
    box.hidden = true; box.innerHTML = '';
    if(talkBox){ talkBox.hidden = true; talkBox.innerHTML = ''; }
    queueInfoLayout(); return;
  }
  const pass = qpPass(qp.w), noMic = !SRClass;
  /* Thẻ 1: nói từ + chấm điểm (ngay dưới từ) */
  box.hidden = false;
  box.innerHTML = `<div class="cb-head">
      <div class="cb-head-t"><b>${I('mic')}${t('qpTitle')}</b></div>
      <button class="icon-btn cb-x" data-qp="close" title="${esc(t('qpClose'))}" aria-label="${esc(t('qpClose'))}">${I('x')}</button></div>
    <div class="qp">
      ${qpWordBlock()}
      ${qpMicPerm === 'denied' && !noMic ? `<div class="qp-note bad">${I('x')}<span>${t('qpMicBlocked')}</span></div>` : ''}
      ${qp.tries.length > 1 ? `<div class="qp-tries">${qp.tries.map(s => `<span class="tk-try ${s > pass ? 'ok' : ''}">${s}</span>`).join('')}</div>` : ''}
    </div>`;
  /* Thẻ 2 (riêng, bổ sung): nói tự do */
  if(talkBox){
    const talk = qpTalkBlock();
    talkBox.hidden = !talk;
    talkBox.innerHTML = talk ? `<div class="qp">${talk}</div>` : '';
  }
  queueInfoLayout();
}

function qpRecord(){
  if(!qp || qp.phase === 'recording') return;
  const w = qp.w, sent = /\s/.test((w.word || '').trim());
  stopSpeech(); qpStopAudio();
  if(qp.url){ try{ URL.revokeObjectURL(qp.url); }catch(e){} qp.url = ''; }
  qp.tPhase = 'idle';
  qp.phase = 'recording'; qp.result = null; qp.err = '';
  qpRender();
  recStart({ sentence: sent }, res => {
    if(!qp || qp.w !== w) return;
    qp.url = res.url || '';
    if(!SRClass){ qp.phase = 'idle'; qp.err = 'unsupported'; qpRender(); return; }
    if(!res.alts || !res.alts.length){
      qp.phase = 'idle'; qp.err = res.error || 'nospeech';
      if(qp.err === 'denied') qpMicPerm = 'denied';
      if(qp.err === 'network' || qp.err === 'service'){
        srCheckLocal().then(st => { if(qp && qp.w === w && st === 'available' && !srUseLocal){ srUseLocal = true; } if(qp && qp.w === w) qpRender(); });
        return;
      }
      qpRender(); return;
    }
    try{ localStorage.setItem('soTuMicOK', '1'); }catch(e){}
    qp.phase = 'analyzing'; qpRender();
    const r = sent ? scoreSentence(w.word, res.alts) : scoreWord(w.word, res.alts);
    qp.tries.push(r.score);
    qp.phase = 'idle'; qp.result = r; qp.err = '';
    qpRender();
  });
}

function qpTalk(){
  if(!qp || qp.tPhase === 'recording') return;
  const w = qp.w;
  stopSpeech(); qpStopAudio();
  if(qp.tUrl){ try{ URL.revokeObjectURL(qp.tUrl); }catch(e){} qp.tUrl = ''; }
  qp.phase = 'idle';
  qp.tPhase = 'recording'; qp.tText = ''; qp.tLive = ''; qp.tUsed = false; qp.tErr = '';
  qpRender();
  recStart({
    untilStop: true,
    onInterim: txt => {
      if(!qp || qp.w !== w || qp.tPhase !== 'recording') return;
      qp.tLive = txt;
      const el = document.getElementById('qpLive');
      if(el) el.innerHTML = txt ? tpMark(txt, [w.word]) : `<span class="qp-live-ph">${t('qpTalkSpeakNow')}</span>`;
      else qpRender();
    },
  }, res => {
    if(!qp || qp.w !== w) return;
    qp.tUrl = res.url || '';
    const text = ((res.alts && res.alts[0] && res.alts[0].t) || qp.tLive || '').trim();
    if(!text){
      qp.tPhase = 'idle'; qp.tErr = res.error || 'nospeech';
      if(qp.tErr === 'denied') qpMicPerm = 'denied';
      qpRender(); return;
    }
    try{ localStorage.setItem('soTuMicOK', '1'); }catch(e){}
    qp.tPhase = 'done';
    qp.tText = text;
    qp.tUsed = findTarget(qp.tText, w.word).length > 0;
    qp.tErr = '';
    qpRender();
  });
}

document.addEventListener('click', e => {
  const b = e.target.closest('.qp-panel [data-qp]');
  if(!b) return;
  const a = b.dataset.qp;
  if(a === 'close') qpOnWord();
  else if(a === 'rec') qpRecord();
  else if(a === 'stop' || a === 'talkStop') recStop();
  else if(a === 'sample'){ qpStopAudio(); if(qp) speakWord(qp.w); }
  else if(a === 'play'){ if(qp) qpEnqueue(qp.url); }
  else if(a === 'talkRec') qpTalk();
  else if(a === 'talkPlay'){ if(qp) qpEnqueue(qp.tUrl); }
});
