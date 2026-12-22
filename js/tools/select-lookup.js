/* ═══════════════════════════════════════════════════════════
   TRA NHANH KHI CHỌN TỪ + PHÍM TẮT CÔNG CỤ
   1) Bôi đen (hoặc nhấp đúp / nhấn giữ trên điện thoại) một từ / cụm tiếng Anh ngắn ở bất kỳ đâu
      → bong bóng nhỏ hiện nghĩa ngay DƯỚI vùng chọn (không che chữ đang đọc):
      - Từ đã có trong sổ (kể cả dạng chia: decided, decisions…) → nghĩa của chính bạn + phiên âm.
      - Chưa có → nghĩa Google Dịch + vài nghĩa khác theo từ loại.
      - Phần phụ (chữ nhỏ): dạng từ phổ biến nhất mỗi từ loại, ≈ đồng nghĩa, ≠ trái nghĩa — không có thì ẩn.
      - Bóng đèn trên bong bóng / bảng Dịch nhanh để tắt / bật tính năng.
      Không làm phiền: bỏ qua chữ trong ô nhập, chữ tiếng Việt / câu dài, lúc đang hướng dẫn,
      và KHÔNG tra chính đáp án (từ đang hỏi, dạng chia, phương án) khi Luyện gõ / Flashcard chưa trả lời.
      Tự đóng khi bấm ra ngoài, cuộn trang, Esc, hoặc bỏ chọn.
   2) Phím tắt (không trùng phím của trình duyệt — ⌘/Ctrl+T, W, S đã bị trình duyệt giữ:
      mở tab, ĐÓNG tab, lưu trang): ⌥/Alt+T Dịch nhanh · ⌥/Alt+W Dạng từ · ⌥/Alt+S Đồng nghĩa.
      Bấm lại cùng phím để đóng. Có chữ đang bôi đen thì tra luôn chữ đó.
   ═══════════════════════════════════════════════════════════ */
const SL_KEY = 'soTuSelLookup_v1';
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const kbdAlt = k => (IS_MAC ? '⌥' : 'Alt+') + k;
const sl = { on: (() => { try{ return localStorage.getItem(SL_KEY) !== '0'; }catch(e){ return true; } })(),
             el: null, q: '', reqId: 0, timer: null, down: false, cache: new Map(), lex: new Map(), ipa: new Map() };

function slSetOn(v){
  sl.on = v;
  try{ localStorage.setItem(SL_KEY, v ? '1' : '0'); }catch(e){}
}
function slClose(){ if(sl.el){ sl.el.remove(); sl.el = null; } sl.q = ''; sl.reqId++; }

/* Tìm từ trong sổ: trùng hẳn, hoặc là dạng chia của một từ đơn trong sổ */
function slBookWord(q){
  const lc = q.toLowerCase();
  return words.find(w => w.word.trim().toLowerCase() === lc)
    || (!/\s/.test(lc) && words.find(w => w.kind === 'đơn' && w.word.trim() && wordForms(w.word.trim()).has(lc))) || null;
}
function slAllowed(sel){
  if(!sl.on || !currentUser || $('#loginOverlay').style.display !== 'none' || (typeof tour !== 'undefined' && tour)) return '';
  if(!sel || sel.isCollapsed || !sel.rangeCount) return '';
  const ae = document.activeElement;
  if(ae && ae.matches('input, textarea, [contenteditable]')) return '';   // đang gõ trong ô nhập
  const q = String(sel).replace(/\s+/g, ' ').trim().replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
  if(!q || q.length > 40 || q.split(' ').length > 4 || !/^[A-Za-z][A-Za-z'’\- ]*$/.test(q)) return '';   // chỉ từ / cụm tiếng Anh ngắn
  const node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
  if(!node || node.closest('input, textarea, [contenteditable], .sl-pop, .tr-panel, .tour-layer, #loginOverlay')) return '';
  if(slSpoiler(q, node)) return '';
  return q;
}
/* Chống lộ đáp án — chỉ chặn đúng phần là đáp án, các từ khác (vd trong câu ví dụ) vẫn tra được:
   - Luyện gõ chưa chấm: chặn từ / cụm đang hỏi, dạng chia của nó và từ chính trong cụm
   - Flashcard chưa trả lời: như trên + chặn chữ của các phương án (chiều Nghĩa → Từ phương án là từ tiếng Anh) */
const SL_SMALL = new Set('a an the of to in on at for by with up out off and or be do get'.split(' '));
function slIsAnswer(q, w){
  if(!w || !w.word) return false;
  const ql = q.toLowerCase(), ans = w.word.trim().toLowerCase();
  if(ql === ans || ql.includes(ans) || slBookWord(q) === w) return true;
  const toks = ans.split(/\s+/).filter(x => x.length > 2 && !SL_SMALL.has(x));
  const qt = ql.split(/\s+/);
  return toks.some(x => qt.some(y => y === x || (toks.length === 1 ? false : wordForms(x).has(y))))
    || (toks.length === 1 && qt.some(y => wordForms(toks[0]).has(y)));
}
function slSpoiler(q, node){
  if(node.closest('#quizArea') && quiz && !quiz.graded && slIsAnswer(q, quiz.w)) return true;
  if(node.closest('#fcArea') && fc && !fc.answered){
    if(slIsAnswer(q, fc.w)) return true;
    if(node.closest('#fcOpts')) return true;
  }
  return false;
}
function slCheck(){
  const sel = window.getSelection && window.getSelection();
  const q = slAllowed(sel);
  if(!q){ if(sl.el && !sl.keep) slClose(); return; }   // bỏ chọn → đóng (trừ khi vừa chạm vào chính bong bóng)
  if(q === sl.q && sl.el) return;
  slOpen(q, sel.getRangeAt(0).getBoundingClientRect());
}
function slOpen(q, rect){
  slClose();
  sl.q = q;
  const el = sl.el = document.createElement('div');
  el.className = 'sl-pop'; el.setAttribute('role', 'dialog');
  document.body.append(el);
  sl.rect = rect;
  slRender();
  if(!slBookWord(q)) slTranslate(q);
  if(!/\s/.test(q)) slLexicon(q);
  slPhon(q);
}
/* Đặt bong bóng: ưu tiên ngay dưới vùng chọn; thiếu chỗ thì lên trên; luôn nằm trong màn hình,
   tránh thanh tab dưới cùng trên điện thoại */
function slPlace(){
  const el = sl.el, r = sl.rect; if(!el || !r) return;
  const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 0;
  const vh = innerHeight - (matchMedia('(max-width:900px)').matches ? nav : 0);
  const pw = el.offsetWidth, ph = el.offsetHeight, gap = 10;
  let top = r.bottom + gap, below = true;
  if(top + ph > vh - 8 && r.top - gap - ph > 8){ top = r.top - gap - ph; below = false; }
  top = Math.max(8, Math.min(top, vh - ph - 8));
  const cx = r.left + r.width / 2;
  const left = Math.max(8, Math.min(cx - pw / 2, innerWidth - pw - 8));
  el.style.top = top + 'px'; el.style.left = left + 'px';
  el.classList.toggle('up', !below);
  el.style.setProperty('--ax', Math.max(14, Math.min(pw - 14, cx - left)) + 'px');
}
const slBulb = () => `<button type="button" class="sl-bulb ${sl.on ? 'on' : ''}" data-sl="bulb" aria-pressed="${sl.on}"
  title="${esc(t(sl.on ? 'slBulbOn' : 'slBulbOff'))}">${I('bulb')}</button>`;
/* Bố cục chính / phụ:
   CHÍNH  từ + phiên âm + loa · nghĩa (chữ to, có vạch nhấn)
   PHỤ 1  nghĩa khác theo từ loại (1 dòng nhỏ)
   PHỤ 2  dạng từ phổ biến nhất mỗi từ loại (chip nhỏ)
   PHỤ 3  ≈ đồng nghĩa · ≠ trái nghĩa (chữ nhỏ, nhạt) — không có thì ẩn hẳn */
function slRender(){
  const el = sl.el; if(!el) return;
  const q = sl.q, w = slBookWord(q), key = q.toLowerCase();
  const r = sl.cache.get(key), lex = sl.lex.get(key);
  const head = w ? w.word.trim() : q;
  let main, sub = '';
  if(w){
    main = `<div class="sl-main"><span>${esc(w.meaning || "—")}</span></div>`;
    sub = w.note && !slIsIpa(w.note) ? esc(w.note) : '';     // ghi chú chỉ là phiên âm → đã hiện ở dòng đầu, không lặp lại
  }else if(!r || r.loading){
    main = `<div class="sl-skel"><span></span></div>`;
  }else if(r.error){
    main = `<div class="sl-main sl-err">${t('trErr')}</div>`;
  }else{
    main = `<div class="sl-main"><span>${esc(r.text)}</span></div>`;
    const lc = r.text.toLowerCase(), g = r.alts[0];
    if(g){
      const more = g.terms.map(x => x.w).filter(x => x.toLowerCase() !== lc).slice(0, 3);
      sub = `<i>${esc(g.pos)}</i>${more.map(esc).join(' · ')}`;
    }
  }
  let extra = '';
  if(lex && lex.loading) extra = `<div class="sl-extra"><div class="sl-skel thin"><span></span></div></div>`;
  else if(lex && (lex.forms.length || lex.syn.length || lex.ant.length)){
    extra = `<div class="sl-extra">`
      + (lex.forms.length ? `<div class="sl-forms">${lex.forms.map(f => `<span class="sl-form">${esc(f.w)}<small>${f.pos}</small></span>`).join('')}</div>` : '')
      + (lex.syn.length ? `<div class="sl-rel"><span class="sl-k" title="${esc(t('lxSyn'))}">≈</span><span>${lex.syn.map(esc).join(', ')}</span></div>` : '')
      + (lex.ant.length ? `<div class="sl-rel ant"><span class="sl-k" title="${esc(t('lxAnt'))}">≠</span><span>${lex.ant.map(esc).join(', ')}</span></div>` : '')
      + `</div>`;
  }
  el.innerHTML = `<div class="sl-head">
      <div class="sl-wbox"><b class="sl-word">${esc(head)}</b>${w ? `<span class="sl-in" title="${esc(t('slInBook'))}">${I('check')}</span>` : ''}${w && w.pos ? `<span class="sl-pos">${esc(w.pos)}</span>` : ''}${slIpaOf(q, w) ? `<span class="sl-ipa">${esc(slIpaOf(q, w))}</span>` : ''}</div>
      <button type="button" class="sl-ic" data-sl="speak" title="${esc(t('slSpeak'))}">${I('sound')}</button>
      ${slBulb()}
      <button type="button" class="sl-ic sl-x" data-sl="close" title="${esc(t('slClose'))}">${I('x')}</button>
    </div>${main}${sub ? `<div class="sl-sub">${sub}</div>` : ''}${extra}`;
  slPlace();
}
async function slTranslate(q){
  const key = q.toLowerCase();
  if(sl.cache.has(key) && !sl.cache.get(key).error) return;
  sl.cache.set(key, { loading: true });
  try{ sl.cache.set(key, await trFetch(q, 'en', 'vi')); }
  catch(e){ sl.cache.set(key, { error: true }); }
  if(sl.q === q) slRender();
}
/* Phiên âm cho MỌI từ được chọn (không chỉ từ trong sổ):
   - từ trong sổ chưa có phiên âm → tra rồi lưu luôn vào sổ (fetchPhonetics)
   - từ ngoài sổ / cụm → Free Dictionary, dự phòng Datamuse (ghép từng từ cho cụm)
   Chỉ lấy MỘT phiên âm (ưu tiên Anh-Mỹ), chuẩn hoá về dạng /…/ */
const slIpaNorm = s => { s = String(s || '').split(/[,;]|\s{2,}/)[0].trim().replace(/^\/+|\/+$/g, ''); return s ? '/' + s + '/' : ''; };
const slIsIpa = s => /^\s*\/[^/]+\/\s*$/.test(String(s || ''));     // vd "/mɪˈstɪr.i.əs/"
function slIpaOf(q, w){
  if(w && w.kind === 'đơn') return slIpaNorm(w.ipa || (slIsIpa(w.note) ? w.note : ''));          // tiêu đề hiện từ gốc trong sổ → phiên âm của từ gốc
  const v = sl.ipa.get(q.toLowerCase());
  return typeof v === 'string' ? v : '';
}
async function slPhon(q){
  const key = q.toLowerCase(), w = slBookWord(q);
  if(w && w.kind === 'đơn'){
    if(!w.ipa && await fetchPhonetics(w) && sl.q === q) slRender();
    return;
  }
  if(sl.ipa.has(key)) return;
  sl.ipa.set(key, null);
  let ipa = '';
  if(!/\s/.test(key)){
    try{
      const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(key));
      if(r.ok){
        const d = await r.json(), phs = (Array.isArray(d) && d[0] && d[0].phonetics) || [];
        const us = phs.find(x => x.audio && /-us\.mp3/i.test(x.audio) && x.text);
        ipa = (us && us.text) || (phs.find(x => x.text) || {}).text || (d[0] && d[0].phonetic) || '';
      }
    }catch(e){}
  }
  if(!ipa) ipa = await ipaDatamuse(key);
  sl.ipa.set(key, slIpaNorm(ipa));
  if(sl.q === q) slRender();
}
/* Dạng từ & đồng / trái nghĩa — dùng lại bộ tra của bảng Dạng từ, chỉ giữ cái phổ biến nhất */
const SL_POS = ['n', 'v', 'adj', 'adv'];
async function slLexicon(q){
  const key = q.toLowerCase();
  if(sl.lex.has(key)) return;
  sl.lex.set(key, { loading: true });
  const w = slBookWord(q), base = (w && w.kind === 'đơn' ? w.word.trim() : q).toLowerCase();
  const [fg, sg] = await Promise.all([lxForms(base).catch(() => []), lxSyns(base).catch(() => [])]);
  const forms = [];
  SL_POS.forEach(p => {
    const g = fg.find(x => x.lbl === 'lxPos_' + p);
    const f = g && g.items.find(x => x !== base && x !== key);
    if(f && !forms.some(y => y.w === f)) forms.push({ w: f, pos: p });
  });
  const pick = lbl => { const g = sg.find(x => x.lbl === lbl); return g ? g.items.filter(x => !/\s/.test(x)) : []; };
  sl.lex.set(key, { forms: forms.slice(0, 4), syn: pick('lxSyn').slice(0, 3), ant: pick('lxAnt').slice(0, 2) });
  if(sl.q === q) slRender();
}
/* Bóng đèn bật / tắt (dùng chung trong bong bóng và bảng Dịch nhanh) */
function slToggle(fromPop){
  slSetOn(!sl.on);
  $$('.sl-bulb').forEach(b => {
    b.classList.toggle('on', sl.on); b.classList.remove('flick-on', 'flick-off'); void b.offsetWidth;
    b.classList.add(sl.on ? 'flick-on' : 'flick-off');
    b.setAttribute('aria-pressed', String(sl.on)); b.title = t(sl.on ? 'slBulbOn' : 'slBulbOff');
  });
  if(fromPop && !sl.on){
    toast(t('slOffToast'));
    setTimeout(() => { if(sl.el){ sl.el.classList.add('bye'); setTimeout(slClose, 180); } }, 450);
  }
}

/* ── Sự kiện: chờ thả chuột / ngừng kéo chọn rồi mới tra (không nhảy theo từng ký tự khi đang kéo) ── */
document.addEventListener('pointerdown', e => {
  sl.keep = !!(sl.el && sl.el.contains(e.target));
  if(sl.el && !sl.keep) slClose();
  if(e.pointerType === 'mouse') sl.down = true;
}, true);
document.addEventListener('pointerup', e => {
  if(e.pointerType !== 'mouse') return;
  sl.down = false; sl.upAt = Date.now();
  if(sl.el && sl.el.contains(e.target)) return;
  clearTimeout(sl.timer); sl.timer = setTimeout(slCheck, 220);
}, true);
document.addEventListener('selectionchange', () => {
  if(sl.down || Date.now() - (sl.upAt || 0) < 400) return;   // chuột: đã/đang xử lý ở pointerup
  clearTimeout(sl.timer); sl.timer = setTimeout(slCheck, 550);   // điện thoại: đợi chỉnh xong tay nắm chọn
});
addEventListener('scroll', () => { if(sl.el) slClose(); }, { passive: true, capture: true });
addEventListener('resize', () => { if(sl.el) slClose(); });
document.addEventListener('mousedown', e => { if(sl.el && sl.el.contains(e.target)) e.preventDefault(); }, true);   // bấm trong bong bóng không làm mất vùng chọn
document.addEventListener('click', e => {
  if(e.target.closest('#trBulb')){ slToggle(false); return; }
  if(!sl.el || !sl.el.contains(e.target)) return;
  const b = e.target.closest('[data-sl]'); if(!b) return;
  const act = b.dataset.sl;
  if(act === 'close'){ slClose(); window.getSelection().removeAllRanges(); }
  else if(act === 'speak'){ const w = slBookWord(sl.q); w ? speakWord(w) : speakTTS(sl.q); }
  else if(act === 'bulb') slToggle(true);
});

/* ── Phím tắt ⌥/Alt + T / W / S (dùng e.code nên chạy cả khi bật bộ gõ tiếng Việt) ── */
function slShortcut(e){
  if(!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
  const k = { KeyT: 'tr', KeyW: 'forms', KeyS: 'syn' }[e.code]; if(!k) return;
  if(!currentUser || $('#loginOverlay').style.display !== 'none' || (typeof tour !== 'undefined' && tour)) return;
  e.preventDefault(); e.stopPropagation();
  slClose();
  if(k === 'tr'){ $('#trPanel').hidden ? trOpen() : trClose(); return; }
  const open = !$('#lxPanel').hidden;
  if(open && lx.tab === k){ lxClose(); return; }
  if(!open) lxOpen();
  lxSetTab(k);
}
addEventListener('keydown', slShortcut, true);
document.addEventListener('keydown', e => { if(e.key === 'Escape' && sl.el) slClose(); });

/* Gợi ý phím tắt trên nút nổi / tab + bóng đèn trong bảng Dịch nhanh (gọi lại khi đổi ngôn ngữ) */
function slHints(){
  const set = (id, key, k) => { const b = $('#' + id); if(b) b.title = t(key) + ' · ' + kbdAlt(k); };
  set('trFab', 'trFab', 'T'); set('lxTabForms', 'lxTabForms', 'W'); set('lxTabSyn', 'lxTabSyn', 'S');
  const lf = $('#lxFab'); if(lf) lf.title = t('lxFab') + ' · ' + kbdAlt('W') + ' / ' + kbdAlt('S');
  const tb = $('#trBulb');
  if(tb){ tb.classList.toggle('on', sl.on); tb.setAttribute('aria-pressed', String(sl.on)); tb.title = t(sl.on ? 'slBulbOn' : 'slBulbOff'); }
}
slHints();
