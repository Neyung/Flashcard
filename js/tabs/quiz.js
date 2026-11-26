function startQuiz(){
  stopSpeech();                                    // sang từ mới → ngắt giọng đọc đang chạy (nếu có)
  const pool = quizPool();
  const area = $('#quizArea');
  if(!pool.length){
    qpOnWord();
    cbOnWord(null);
    const none = !quizGroupAll && quizGroupSet.size === 0;
    area.innerHTML = `<div class="panel"><div class="empty">${I('leaf')}<br>
      ${none ? t('qNoGroupPicked') : quizLevel.active() ? lvEmptyHtml() : t('emptyQuiz', $('#quizSavedOnly').checked ? t('qExtraSaved') : '')}</div></div>`;
    quiz = null; return;
  }
  const w = pageTakeWord('qw', pool) || pickWordLimited(pool);   // tải lại trang → giữ từ đang gõ
  if(!w){
    qpOnWord();
    cbOnWord(null);
    area.innerHTML = `<div class="panel"><div class="empty">${I('leaf')}<br>${t('qAllSkipped')}</div></div>`;
    quiz = null; return;
  }
  lastShownId = w.id;
  preloadWordAudio(w);
  const savedMode = localStorage.getItem(modeKey(w.kind));
  quiz = { w, mode: w.kind, meaning: pickMeaningPart(w), startAt: now(), hintLevel:0, typed:[], pickedIdx:[],
           phraseMode: savedMode === 'type' ? 'type' : savedMode === 'listen' ? 'listen' : (savedMode === 'voice' && SRClass) ? 'voice' : 'chips',
           typedPhrase: '' };
  if(w.kind === 'đơn'){
    const letters = w.word.toLowerCase().split('');
    quiz.shuffled = shuffle(letters.map((ch,i)=>({ch,i})).filter(x=>x.ch!==' '));
  }else{
    const ws = w.word.split(/\s+/);
    quiz.shuffled = shuffle(ws.map((t,i)=>({t,i})));
  }
  renderQuiz();
  qpOnWord();
  cbOnWord(w);                                     // ẩn cụm ghép của từ trước + chuẩn bị sẵn cho từ này
}

function shuffle(a){
  a = a.slice();
  for(let i=a.length-1;i>0;i--){ const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}

const normPhrase = t => t.toLowerCase().replace(/[.,!?;:"""'’]/g, ' ').replace(/\s+/g, ' ').trim();

function renderQuiz(){
  const {w} = quiz;
  const qpEl = $('#qPronounce'), stage = $('#tab-quiz .quiz-stage');   // chế độ Nói dời thẻ điểm vào trong → trả về chỗ gốc trước khi vẽ lại
  if(qpEl && stage && qpEl.previousElementSibling !== stage) stage.after(qpEl);
  let hint = '';
  if(quiz.hintLevel >= 1){
    hint = `<div class="hintline">${I('bulb')} ${w.kind==='đơn'
        ? t('qHintStart', esc(w.word[0]), w.word.replace(/ /g,'').length)
        : t('qHintFirstWord', esc(w.word.split(/\s+/)[0]))}
        ${w.note?` · ${esc(w.note)}`:''}</div>`;
  }
  if(quiz.hintLevel >= 2){
    const full = w.word.trim();
    hint += `<div class="hintline">${I('bulb')} ${t('qHintHalf', esc(full.slice(0, Math.ceil(full.length/2))), full.length)}</div>`;
  }
  const typeMode = quiz.phraseMode === 'type', voiceMode = quiz.phraseMode === 'voice', listenMode = quiz.phraseMode === 'listen';
  const spk = quizSpeakerOn();
  const promptHtml = `
    <div class="q-prompt ${spk&&!listenMode?'has-speak':''} ${listenMode?'q-listen':''}">
      <button class="star-btn q-star ${w.saved?'on':''}" id="qStar" title="${t('saveToLearning')}" aria-pressed="${!!w.saved}">${I('star')}</button>
      ${spk&&!listenMode ? `<button class="speak-btn q-speak" id="qSpeak" title="${t('listenTitle')}">${I('sound')}</button>` : ''}
      <div class="label">${t(w.kind==='đơn'
        ? (voiceMode?'qLabelSingleVoice':listenMode?'qLabelSingleListen':typeMode?'qLabelSingleType':'qLabelSingle')
        : (voiceMode?'qLabelPhraseVoice':listenMode?'qLabelPhraseListen':typeMode?'qLabelPhraseType':'qLabelPhrase'))}</div>
      ${listenMode
        ? `<div class="q-listen-ctl">
        <button class="q-listen-btn ${quiz.listenPlaying?'playing':''}" id="qListenPlay" type="button" title="${esc(t('qListenReplay'))}" aria-label="${esc(t('qListenReplay'))}">${I(quiz.listenPlaying?'pause':'play')}</button>
        <div class="q-speed" id="qSpeed" role="group" aria-label="${esc(t('qSpeedLbl'))}">${[0.5,0.75,1].map(r=>`<button type="button" data-rate="${r}" class="${speakRate===r?'on':''}">${r===1?'1.0x':r+'x'}</button>`).join('')}</div>
      </div>`
        : `<div class="meaning">${esc(quiz.meaning)} ${w.pos?`<span class="pos-tag">${esc(w.pos)}</span>`:''}</div>
      ${w.kind==='cụm' && w.sentence && w.sentence.toLowerCase()!==w.word.toLowerCase()
        ? `<div class="hintline">${t('qExample')} <span class="mono">${esc(w.sentence)}</span></div>` : ''}`}
      ${hint}
    </div>`;

  let bodyHtml = '';
  const pills = `
      <div class="mode-pills">
        <button class="mode-pill ${quiz.phraseMode==='chips'?'on':''}" data-pm="chips">${w.kind==='đơn'?t('qModeAlpha'):t('qModeChips')}</button>
        <button class="mode-pill ${quiz.phraseMode==='type'?'on':''}" data-pm="type">${t('qModeType')}</button>
        <button class="mode-pill ${listenMode?'on':''}" data-pm="listen">${I('sound')}${t('qModeListen')}</button>
        ${SRClass ? `<button class="mode-pill ${voiceMode?'on':''}" data-pm="voice">${I('mic')}${t('qModeVoice')}</button>` : ''}
      </div>`;
  if(voiceMode){
    bodyHtml = pills + (quiz.graded
      ? `<div class="q-voice done"><div class="q-voice-lbl">${I('check')} ${t('qVoiceDone')}</div></div>`
      : `
      <div class="q-voice ${quiz.vPhase==='rec'?'rec':''}">
        <button class="q-voice-mic ${quiz.vPhase==='rec'?'rec':''}" id="qVoiceMic" type="button"
          title="${quiz.vPhase==='rec'?esc(t('tkPrStop')):esc(t('tkPrRecord'))}" aria-label="${quiz.vPhase==='rec'?t('tkPrStop'):t('tkPrRecord')}">${quiz.vPhase==='rec'?I('stop'):I('mic')}</button>
        <div class="q-voice-lbl ${quiz.vPhase==='rec'?'listening':''} ${quiz.vErr?'err':''}">${
          quiz.vErr ? t('tkPrErr_'+quiz.vErr) : quiz.vPhase==='rec' ? t('qVoiceListening') : t('qVoiceHint')}</div>
      </div>`);
  }else if(typeMode || listenMode){
    bodyHtml = pills + `
        <input class="phrase-input" id="phraseInput" autocomplete="off" spellcheck="false"
          placeholder="${esc(t(listenMode?'qListenPh':w.kind==='đơn'?'qWordPh':'qPhrasePh'))}"
          value="${esc(quiz.typedPhrase)}">`;
  }else if(w.kind === 'đơn'){
    bodyHtml = pills + `
      <div class="tiles" id="tiles">${tilesHtml()}</div>
      <div class="chips" id="chips">${quiz.shuffled.map((o,idx)=>
        `<span class="chip-w letter ${quiz.pickedIdx.includes(idx)?'used':''}" data-idx="${idx}">${esc(o.ch)}</span>`).join('')}
      </div>`;
  }else{
    bodyHtml = pills + `
        <div class="answer-line" id="ansLine">${quiz.pickedIdx.length
          ? quiz.pickedIdx.map((idx,k)=>`<span class="chip-w" data-k="${k}">${esc(quiz.shuffled[idx].t)}</span>`).join('')
          : `<span class="placeholder">${t('qAnsPlaceholder')}</span>`}
        </div>
        <div class="chips" id="chips">${quiz.shuffled.map((o,idx)=>
          `<span class="chip-w ${quiz.pickedIdx.includes(idx)?'used':''}" data-idx="${idx}">${esc(o.t)}</span>`).join('')}
        </div>`;
  }

  $('#quizArea').innerHTML = `
    ${promptHtml}
    ${bodyHtml}
    <div class="quiz-actions">
      <button class="btn lemon" id="btnHint" ${quiz.hintLevel>=2?'disabled':''}>${I('bulb')}${t('qHintBtn')}${quiz.hintLevel?` (${quiz.hintLevel}/2)`:''}</button>
      ${voiceMode ? '' : `<button class="btn primary" id="btnCheck">${I('check')}${t('qCheckBtn')}</button>`}
      <button class="btn ghost" id="btnSkip">${t('qSkipBtn')} ${I('next')}</button>
      <button class="btn sky ${isLimitedToday(w)?'limit-on':''}" id="btnLimit" title="${esc(t('qLimitTitle'))}" aria-pressed="${isLimitedToday(w)}">${I('clock')}${t(isLimitedToday(w)?'qLimitedBtn':'qLimitBtn')}</button>
    </div>
    <div class="feedback" id="quizFb"></div>`;

  const refocus = () => { const pi = $('#phraseInput'); if(pi && !quiz.graded) pi.focus(); };
  const spBtn = $('#qSpeak');
  if(spBtn) spBtn.addEventListener('click', e => { speakWord(quiz.w); e.currentTarget.blur(); refocus(); });
  const lpBtn = $('#qListenPlay');                      // chế độ Nghe: nút play/pause + tự phát lần đầu
  if(lpBtn){
    lpBtn.addEventListener('click', e => { qListenToggle(); e.currentTarget.blur(); refocus(); });
    if(!quiz.graded && !quiz.listenPlayed){ quiz.listenPlayed = true; qListenPlay(); }
  }
  const spdEl = $('#qSpeed');                           // chọn tốc độ 0.5x / 0.75x / 1.0x rồi nghe lại ngay
  if(spdEl) spdEl.addEventListener('click', e => {
    const b = e.target.closest('[data-rate]'); if(!b) return;
    setSpeakRate(parseFloat(b.dataset.rate));
    spdEl.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    qListenPlay(); b.blur(); refocus();
  });
  $('#qStar').addEventListener('click', e => {
    const sw = quiz.w, b = e.currentTarget;
    sw.saved = !sw.saved; save(); renderStats();
    b.classList.toggle('on', sw.saved); b.setAttribute('aria-pressed', String(sw.saved));   // đổi sao tại chỗ
    toast(sw.saved ? t('toastLearning', sw.word) : t('toastUnstarred', sw.word));
    b.blur(); refocus();
  });
  $('#btnLimit').addEventListener('click', e => {
    const lw = quiz.w;
    if(isLimitedToday(lw)){ delete lw.limitDay; toast(t('qLimitOff', lw.word)); }
    else { lw.limitDay = todayKey(); toast(t('qLimitOn', lw.word)); }
    save();
    const on = isLimitedToday(lw), b = e.currentTarget;
    b.classList.toggle('limit-on', on); b.setAttribute('aria-pressed', String(on));
    b.lastChild.textContent = t(on ? 'qLimitedBtn' : 'qLimitBtn');
    b.blur(); refocus();
  });

  const chkBtn = $('#btnCheck');
  if(chkBtn) chkBtn.addEventListener('click', checkQuiz);
  $('#btnSkip').addEventListener('click', ()=>{ recAbort(); applyGrade(quiz.w, 0); startQuiz(); });
  $('#btnHint').addEventListener('click', ()=>{ if(quiz.hintLevel < 2){ quiz.hintLevel++; renderQuiz(); } });
  const vMic = $('#qVoiceMic');
  if(vMic) vMic.addEventListener('click', ()=>{ quiz.vPhase === 'rec' ? recStop() : qVoiceRec(); });
  $$('#quizArea .mode-pill').forEach(p => p.addEventListener('click', () => {
    if(quiz.graded || quiz.phraseMode === p.dataset.pm) return;
    recAbort(); stopSpeech(); quiz.listenPlaying = false;              // đổi chế độ → ngắt ghi âm / audio đang phát
    quiz.phraseMode = p.dataset.pm;
    try{ localStorage.setItem(modeKey(quiz.w.kind), quiz.phraseMode); }catch(e){}
    quiz.pickedIdx = []; quiz.typed = []; quiz.typedPhrase = ''; quiz.vPhase = 'idle'; quiz.vErr = ''; quiz.listenPlayed = false;   // đổi chế độ → làm lại từ đầu, giữ đồng hồ
    renderQuiz();
  }));
  const pIn = $('#phraseInput');
  if(pIn){
    pIn.addEventListener('input', () => {
      quiz.typedPhrase = pIn.value;
      const a = normPhrase(pIn.value), b = normPhrase(quiz.w.word);
      if(a === b || a.length >= b.length) { autoCheck(true); }
    });
    pIn.addEventListener('keydown', e => {
      if(e.key === 'Enter'){ e.preventDefault(); if(!quiz.graded) checkQuiz(); }
    });
    if(!quiz.graded && !document.querySelector('.gsel.open')) pIn.focus();
  }
  const chipsEl = $('#chips');
  if(chipsEl) chipsEl.addEventListener('click', e=>{
    if(quiz.graded) return;
    const c = e.target.closest('.chip-w'); if(!c || c.classList.contains('used')) return;
    quiz.pickedIdx.push(+c.dataset.idx);
    if(quiz.mode==='đơn') quiz.typed.push(quiz.shuffled[+c.dataset.idx].ch);
    renderQuiz();
    autoCheck();
  });
  const ans = $('#ansLine');
  if(ans) ans.addEventListener('click', e=>{
    if(quiz.graded) return;
    const c = e.target.closest('.chip-w'); if(!c) return;
    quiz.pickedIdx.splice(+c.dataset.k, 1);
    renderQuiz();
  });
}

/* Chế độ Nghe: nút play/pause — đang đọc thì bấm để dừng (icon ❚❚ → ▶) */
function qListenIcon(){ const b = $('#qListenPlay'); if(!b) return; const on = !!(quiz && quiz.listenPlaying); b.classList.toggle('playing', on); b.innerHTML = I(on ? 'pause' : 'play'); }
function qListenPlay(){
  if(!quiz) return;
  const w = quiz.w, tok = (quiz.listenTok = (quiz.listenTok || 0) + 1);
  quiz.listenPlaying = true; qListenIcon();
  speakWord(w).then(() => { if(quiz && quiz.listenTok === tok){ quiz.listenPlaying = false; qListenIcon(); } });
}
function qListenToggle(){
  if(!quiz) return;
  if(quiz.listenPlaying){ quiz.listenTok = (quiz.listenTok || 0) + 1; stopSpeech(); quiz.listenPlaying = false; qListenIcon(); }
  else qListenPlay();
}

/* Chế độ Nói: bấm mic → nói từ → nhận giọng, đúng nếu nghe ra đúng từ (hoặc phát âm sát) */
function qVoiceRec(){
  if(!quiz || quiz.graded || quiz.vPhase === 'rec') return;
  const w = quiz.w, sent = /\s/.test((w.word||'').trim());
  stopSpeech();
  quiz.vPhase = 'rec'; quiz.vErr = '';
  renderQuiz();
  recStart({ sentence: sent }, res => {
    if(!quiz || quiz.w !== w || quiz.graded) return;
    quiz.vPhase = 'idle';
    if(!res.alts || !res.alts.length){ quiz.vErr = res.error || 'nospeech'; renderQuiz(); return; }
    try{ localStorage.setItem('soTuMicOK', '1'); }catch(e){}
    const heard = res.alts.map(a => a.t);
    const r = sent ? scoreSentence(w.word, res.alts) : scoreWord(w.word, res.alts);
    quiz.voiceAns = (res.alts[0] && res.alts[0].t) || r.heard || '';
    quiz.voiceCorrect = heard.some(h => findTarget(h, w.word).length > 0) || r.score >= 85;   // nghe ra đúng từ, hoặc phát âm rất sát
    quiz.voiceResult = r; quiz.voiceUrl = res.url || '';     // giữ điểm + bản ghi để nghe lại / xem điểm ở box dưới
    checkQuiz();
    const vb = $('#tab-quiz .q-voice');                       // checkQuiz không vẽ lại thân → bỏ trạng thái "đang nghe"
    if(vb){ vb.className = 'q-voice done'; vb.innerHTML = `<div class="q-voice-lbl">${I('check')} ${t('qVoiceDone')}</div>`; }
  });
}

/* Tự động kiểm tra khi hoàn tất chữ cái / từ cuối cùng */
function autoCheck(fromTyping){
  if(!quiz || quiz.graded || quiz.phraseMode === 'voice') return;
  if(quiz.phraseMode === 'type' || quiz.phraseMode === 'listen'){
    if(fromTyping) checkQuiz();
  }else if(quiz.mode === 'đơn'){
    const maxLen = quiz.w.word.replace(/ /g,'').length;
    if(quiz.typed.length >= maxLen) checkQuiz();
  }else{
    if(quiz.pickedIdx.length >= quiz.shuffled.length) checkQuiz();
  }
}

function tilesHtml(){
  const target = quiz.w.word.toLowerCase();
  let typedPos = 0, html = '', cursorSet = false;
  for(const ch of target){
    if(ch === ' '){ html += '<span class="tile space"></span>'; continue; }
    const t = quiz.typed[typedPos];
    const isCursor = !cursorSet && t === undefined;
    if(isCursor) cursorSet = true;
    html += `<span class="tile ${t?'filled':''} ${isCursor?'cursor':''}">${t?esc(t):''}</span>`;
    typedPos++;
  }
  return html;
}

document.addEventListener('keydown', e=>{
  if(!quiz) return;
  if(!$('#tab-quiz').classList.contains('active')) return;
  if(e.target.matches('textarea,select,input:not([type=checkbox])') || e.target.closest('.gsel') || document.body.classList.contains('sc-open')) return;
  if(quiz.graded){
    // Enter: sang từ kế ngay lập tức, ngắt giọng đọc đang chạy (không đợi đọc xong)
    if(e.key === 'Enter' && !e.repeat){ e.preventDefault(); stopSpeech(); startQuiz(); }
    return;
  }
  if(quiz.mode !== 'đơn' || quiz.phraseMode === 'type' || quiz.phraseMode === 'voice' || quiz.phraseMode === 'listen') return;
  if(e.key === 'Enter'){ checkQuiz(); return; }
  if(e.key === 'Backspace'){
    quiz.typed.pop(); quiz.pickedIdx.pop(); renderQuiz(); return;
  }
  if(/^[a-zA-ZÀ-ỹ'’-]$/.test(e.key)){
    const maxLen = quiz.w.word.replace(/ /g,'').length;
    if(quiz.typed.length >= maxLen) return;
    quiz.typed.push(e.key.toLowerCase());
    // đánh dấu chip tương ứng nếu có
    const free = quiz.shuffled.findIndex((o,idx)=>!quiz.pickedIdx.includes(idx) && o.ch===e.key.toLowerCase());
    quiz.pickedIdx.push(free); // -1 nếu chữ không có trong chip — vẫn cho gõ
    renderQuiz();
    autoCheck();
  }
});

/* Hai ô ghi chú sau khi gõ xong một từ (đều lưu trong chính từ đó → đồng bộ cùng sổ, không lưu riêng chỗ khác):
   - "Ghi chú của bạn" (w.memo): ô MỚI, viết thoải mái nhiều dòng — Enter xuống dòng
   - "Chú thích" (w.note): chú thích mặc định của từ (cột chú thích ở sổ từ, hiện khi bấm Gợi ý) — sửa luôn tại đây,
     giữ một dòng vì file notes.txt mỗi từ một dòng; Enter = lưu
   Cả hai tự lưu khi gõ (sau 600ms) và khi rời ô; Ctrl/⌘+Enter = lưu rồi sang từ tiếp; Esc = rời ô. */
const qNoteHtml = w => `<div class="q-notes">
    <div class="q-note">
      <label class="q-note-lbl" for="qMemo">${I('edit')}${t('qMemoLbl')}<span class="q-note-st" aria-live="polite"></span></label>
      <textarea id="qMemo" class="q-note-in" data-f="memo" rows="2" maxlength="2000" spellcheck="true" placeholder="${esc(t('qMemoPh'))}">${esc(w.memo || '')}</textarea>
    </div>
    <div class="q-note">
      <label class="q-note-lbl" for="qNoteDef">${I('pin')}${t('qNoteDefLbl')}<span class="q-note-st" aria-live="polite"></span></label>
      <textarea id="qNoteDef" class="q-note-in one" data-f="note" rows="1" maxlength="500" spellcheck="true" placeholder="${esc(t('qNoteDefPh'))}">${esc(w.note || '')}</textarea>
    </div>
  </div>`;
function qNoteWire(w){
  $$('#quizFb .q-note-in').forEach(ta => {
    const f = ta.dataset.f, one = ta.classList.contains('one'), st = ta.closest('.q-note').querySelector('.q-note-st');
    let timer = null;
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, one ? 120 : 220) + 'px'; };
    const commit = () => {
      clearTimeout(timer); timer = null;
      const v = one ? ta.value.replace(/\s*\n+\s*/g, ' ').trim() : ta.value.replace(/[ \t]+$/gm, '').trim();
      if(v === (w[f] || '')) return;
      if(v || f === 'note') w[f] = v; else delete w[f];
      save();
      st.textContent = t('qNoteSaved'); st.classList.add('on');
      clearTimeout(st._t); st._t = setTimeout(() => st.classList.remove('on'), 1500);
    };
    grow();
    ta.addEventListener('input', () => { grow(); clearTimeout(timer); timer = setTimeout(commit, 600); });
    ta.addEventListener('blur', commit);
    ta.addEventListener('keydown', e => {
      if(e.isComposing) return;
      if(e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); commit(); stopSpeech(); startQuiz(); }
      else if(e.key === 'Enter' && one){ e.preventDefault(); commit(); ta.blur(); }   // Enter tiếp theo (ngoài ô) = sang từ tiếp
      else if(e.key === 'Escape'){ e.preventDefault(); ta.blur(); }
    });
  });
}
const qNextBtn = () => `<button class="btn sm mint q-next" style="margin-top:8px" onclick="stopSpeech();startQuiz()">${t('qNextWord')} ${I('next')}<kbd>Enter</kbd></button>`;
function checkQuiz(){
  if(!quiz || quiz.graded) return;
  quiz.graded = true;
  const {w} = quiz;
  const timeMs = now() - quiz.startAt;
  let userAns, correct;
  if(quiz.phraseMode === 'voice'){
    userAns = quiz.voiceAns || '';
    correct = !!quiz.voiceCorrect;
  }else if(w.kind === 'đơn' && quiz.phraseMode !== 'type'){
    userAns = quiz.typed.join('');
    correct = userAns === w.word.toLowerCase().replace(/ /g,'');
  }else if(quiz.phraseMode === 'type' || quiz.phraseMode === 'listen'){
    const pIn = $('#phraseInput');
    userAns = pIn ? pIn.value : quiz.typedPhrase;
    correct = normPhrase(userAns) === normPhrase(w.word);
    if(pIn){ pIn.disabled = true; pIn.blur(); }       // nhả Enter cho "từ tiếp theo"
  }else{
    userAns = quiz.pickedIdx.map(i=>quiz.shuffled[i].t).join(' ');
    correct = userAns.toLowerCase() === w.word.toLowerCase();
  }
  const charCount = w.kind === 'đơn'
    ? w.word.replace(/ /g,'').length
    : normPhrase(w.word).replace(/\s/g,'').length;
  const fb = $('#quizFb');
  const prevStreak = quizStreak;
  let shielded = false;
  if(quiz.phraseMode === 'voice'){
    // Chế độ Nói: KHÔNG tính đúng/sai, KHÔNG đổi tỉ lệ chính xác / SRS / chuỗi (nói dễ sai) — chỉ hiện đáp án
    fb.className = 'feedback show voice-note';
    fb.innerHTML = `${I('mic')} ${t('qVoiceAnsLbl')} <span class="ans">${esc(w.word)}</span>
      ${w.sentence?` — <span class="mono">${esc(w.sentence)}</span>`:''}
      <span class="muted">${t('qVoiceNoScore')}</span>
      ${qNoteHtml(w)}${qNextBtn()}`;
    qNoteWire(w);
    qpShow(w, { result: quiz.voiceResult, url: quiz.voiceUrl });
    const qpEl = $('#qPronounce'), fbEl = $('#quizFb');
    if(qpEl && fbEl && fbEl.parentElement) fbEl.parentElement.insertBefore(qpEl, fbEl);   // thẻ điểm lên trước feedback; free-talk ở dưới
    cbShow(w);
    return;
  }
  if(correct){
    quizStreak++;
    applyGrade(w, quiz.hintLevel ? 1 : 2, timeMs, charCount, quiz.hintLevel);    
    const wpm = charCount ? Math.round((charCount/5) / (timeMs/60000)) : null;
    fb.className = 'feedback show good';
    fb.innerHTML = `${I('check')} ${t('qCorrect')} <span class="ans">${esc(w.word)}</span>
      ${w.sentence?` — <span class="mono">${esc(w.sentence)}</span>`:''}
      <span class="muted">(${(timeMs/1000).toFixed(1)}s${wpm?` · ~${wpm} WPM`:''}${quiz.hintLevel?' '+t('qHintUsedSuffix')+(quiz.hintLevel>1?' ×2':''):''})</span>`;
      $$('#tiles .tile:not(.space)').forEach(t=>t.classList.add('ok'));
    speakWord(w);                                  // không tự nhảy từ: bấm "Từ tiếp theo" hoặc Enter khi đã xem xong
    fb.innerHTML += qNoteHtml(w) + qNextBtn();
  }else{
    shielded = prevStreak >= SHIELD_MIN && sacredConsume('quiz_' + w.id + '_' + quiz.startAt);
    if(!shielded) quizStreak = 0;        // còn khiên → khiên chịu thay, chuỗi giữ nguyên
    applyGrade(w, 0, timeMs, charCount);
    fb.className = 'feedback show bad';
    fb.innerHTML = `${I('x')} ${t('qWrong')} <span class="ans">${esc(w.word)}</span>
      ${shielded?`<br>${I('shield')} ${t('qShielded')}`:''}
      ${qNoteHtml(w)}${qNextBtn()}`;
    $$('#tiles .tile:not(.space)').forEach(t=>t.classList.add('bad'));
  }
  qNoteWire(w);
  updateStreakUI(prevStreak, shielded);
  qpShow(w);                                       // box luyện phát âm + nói tự do sau khi trả lời (js/features/quiz-pronounce.js)
  cbShow(w);                                       // từ đơn → bảng cụm ghép với từ trong sổ (js/features/typing-combos.js)
}
$('#quizSavedOnly').addEventListener('change', startQuiz);
