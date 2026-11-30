/* Lớp giao diện. */
(function () {
  'use strict';
  const P = window.PTW;
  const D = P.data, SEL = P.select, RP = P.report;

  const $ = id => document.getElementById(id);
  const el = (tag, a, kids) => {
    const n = document.createElement(tag);
    for (const k in (a || {})) {
      if (k === 'class') n.className = a[k];
      else if (k === 'text') n.textContent = a[k];
      else if (k === 'html') n.innerHTML = a[k];
      else n.setAttribute(k, a[k]);
    }
    for (const c of (kids || [])) n.appendChild(c);
    return n;
  };
  /* Ô trống hoặc chữ trả về NaN để calc báo lỗi, không lặng lẽ thành 0. */
  const num = v => {
    const s = String(v).trim().replace(',', '.');
    return s === '' ? NaN : Number(s);
  };
  const fill = (sel, pairs, val) => {
    sel.innerHTML = '';
    for (const [v, t] of pairs) sel.appendChild(el('option', { value: v, text: t }));
    if (val !== undefined && pairs.some(p => p[0] === val)) sel.value = val;
  };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const readJSON = (k, d) => { try { return JSON.parse(store.get(k)) || d; } catch (e) { return d; } };
  let tt = null;
  function toast(m) {
    const t = $('toast'); t.textContent = m; t.classList.add('show');
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2600);
  }
  function dialog(title, body) {
    $('dlg-title').textContent = title;
    $('dlg-body').innerHTML = ''; $('dlg-body').appendChild(body);
    $('dlg').showModal();
  }
  const errDlg = (t, m) => dialog(t, el('div',
    { style: 'white-space:pre-wrap;font-size:13px;color:var(--fg2)', text: m }));
  const show = (id, on) => { $(id).style.display = on ? '' : 'none'; };

  let lastRows = null, lastCtx = null, lastWarns = null, lastBase = null;

  /* ---------------- tabs ---------------- */
  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-p]');
    if (!b) return;
    for (const x of $('tabs').children) x.classList.toggle('on', x === b);
    for (const p of document.querySelectorAll('.pane')) p.classList.toggle('on', p.id === b.dataset.p);
  });
  const showTab = id => document.querySelector('#tabs button[data-p=' + id + ']').click();

  /* ---------------- sơ đồ dầm ---------------- */
  function beamSvg(end) {
    const tri = x => '<path d="M' + x + ' 40l-7 12h14z" fill="none" stroke="currentColor" stroke-width="1.6"/>';
    const wall = (x, s) => { let q = '<path d="M' + x + ' 22v36" stroke="currentColor" stroke-width="2"/>';
      for (let y = 24; y < 58; y += 7) q += '<path d="M' + x + ' ' + y + 'l' + (s * 8) + ' 6" stroke="currentColor" stroke-width="1"/>';
      return q; };
    const load = (a, b) => { let q = '<path d="M' + a + ' 10H' + b + '" stroke="#f5a524" stroke-width="1.4"/>';
      for (let x = a; x <= b; x += 20) q += '<path d="M' + x + ' 10v20m-3-5l3 5 3-5" stroke="#f5a524" stroke-width="1.2" fill="none"/>';
      return q; };
    const pipe = '<path d="M40 36H320" stroke="currentColor" stroke-width="3"/>';
    const dash = d => '<path d="' + d + '" stroke="#4fb3d9" stroke-width="1.8" fill="none" stroke-dasharray="5 4"/>';
    const body = {
      pinned: tri(40) + tri(320) + pipe + dash('M40 36Q180 92 320 36'),
      cont: tri(40) + tri(133) + tri(227) + tri(320) + pipe +
        dash('M40 36C65 72 112 36 133 36C152 36 160 50 180 50S208 36 227 36C248 36 295 72 320 36'),
      fixed: wall(40, -1) + wall(320, 1) + pipe + dash('M40 36C110 36 120 60 180 60S250 36 320 36')
    }[end];
    const dim = end === 'cont' ? [133, 227] : [40, 320];
    return '<svg class="beam" viewBox="0 0 360 92" role="img" aria-label="Sơ đồ gối">' + load(40, 320) + body +
      '<path d="M' + dim[0] + ' 80H' + dim[1] + 'M' + dim[0] + ' 75v10M' + dim[1] + ' 75v10" stroke="currentColor" stroke-width="1" opacity=".7"/>' +
      '<text x="' + (dim[0] + dim[1]) / 2 + '" y="76" text-anchor="middle" font-size="11" fill="currentColor">L</text>' +
      '<text x="330" y="22" font-size="11" fill="#f5a524">w</text></svg>';
  }

  /* ---------------- bước 1 ---------------- */
  const endInfo = () => D.ENDS[$('end').value];
  function onEnd() {
    const k = endInfo();
    $('beam').innerHTML = beamSvg($('end').value);
    $('eqbox').innerHTML = '';
    $('eqbox').appendChild(document.createTextNode(
      'Mô men     ' + k.M + '   →   ' + k.Ls + '\nĐộ võng    ' + k.d + '   →   ' + k.Ld +
      '\nÁp suất    S_LP = P·D/(4·t) ≤ Sh/2\nTổng       S_L = S_LP + M/Z ≤ Sh·W'));
    $('eqbox').appendChild(el('span', { class: 'ref', text: k.note }));
  }
  function onCrit() {
    const c = $('crit').value;
    show('wrap-Sall', c === 'custom');
    show('wrap-Dmax', c !== 'bp');
    $('critnote').textContent = D.CRITERIA[c].note;
    $('test').disabled = c === 'bp';
  }

  /* ---------------- vật liệu: E, Sh, khối lượng riêng ---------------- */
  const mat = () => D.matById($('mat').value);
  let S_STORE = {};
  function loadMat() {
    const m = mat(), v = S_STORE[m.id] || (m.Sh ? { S: m.Sh, src: m.src } : null);
    $('Sh').value = v ? v.S : '';
    $('Ssrc').value = v ? v.src : '';
    if (m.g) $('rhoP').value = D.RHO[m.g];
    onE();
  }
  /* Đổi vật liệu: không giữ E của vật liệu trước */
  function onMat() {
    $('emode').value = mat().g ? 'auto' : 'user';
    if (!mat().g) $('E').value = '';
    loadMat();
  }
  function keepS() {
    const S = num($('Sh').value);
    if (S > 0) S_STORE[mat().id] = { S: S, src: $('Ssrc').value };
    else delete S_STORE[mat().id];
    store.set('psw.S', JSON.stringify(S_STORE));
  }
  function onE() {
    const g = mat().g;
    if (!g) $('emode').value = 'user';
    $('emode').options[0].disabled = !g;
    const auto = $('emode').value === 'auto';
    $('E').readOnly = auto;
    if (auto) {
      const E = D.eOf(g, num($('T').value));
      $('E').value = isFinite(E) ? Math.round(E) : '';
    }
    $('enote').textContent = auto
      ? ($('E').value ? 'E nội suy theo nhiệt độ: ' + D.E_SRC + '. Dưới 21 °C lấy E tại 21 °C.'
                      : 'Nhiệt độ ngoài bảng E (tối đa 427 °C) — chuyển sang tự nhập E.')
      : 'E do người dùng nhập.';
  }

  /* ---------------- tải trọng, ống ---------------- */
  function onFluid() {
    const f = D.FLUIDS.find(x => x.id === $('fluid').value);
    if (f.rho !== null) $('rhoF').value = f.rho;
    $('rhoF').readOnly = f.rho !== null;
  }
  function onIns() {
    const m = $('ins').value;
    show('wrap-ti', m === 'layer'); show('wrap-rhoI', m === 'layer'); show('wrap-mI', m === 'kgm');
  }
  const onSched = () => show('wrap-tc', $('sched').value === 'custom');

  /* ---------------- gom số liệu ---------------- */
  function readBase() {
    const im = $('ins').value, zero = id => { const v = $(id).value.trim(); return v === '' ? 0 : num(v); };
    return {
      end: $('end').value, crit: $('crit').value, Dmax: $('crit').value === 'bp' ? 7 : num($('Dmax').value),
      Sall: num($('Sall').value), fmin: zero('fmin'), T: num($('T').value),
      E: num($('E').value), Sh: num($('Sh').value), W: num($('W').value), P: num($('P').value),
      rhoP: num($('rhoP').value), rhoF: num($('rhoF').value),
      test: $('test').checked || $('crit').value === 'bp',
      insMode: im, ti: im === 'layer' ? num($('ti').value) : 0, rhoI: im === 'layer' ? num($('rhoI').value) : 0,
      mI: im === 'kgm' ? num($('mI').value) : 0, mX: zero('mX'),
      c: num($('c').value), sched: $('sched').value, tCustom: num($('tc').value),
      step: num($('step').value) * 1000, cap: zero('cap') * 1000, Lchk: zero('Lchk') * 1000
    };
  }

  function refreshLive() {
    const box = $('live');
    try {
      box.textContent = SEL.explain(readBase(), $('npsLive').value).join('\n');
      box.classList.remove('err');
    } catch (exc) { box.textContent = exc.message; box.classList.add('err'); }
  }

  /* Số liệu vừa đổi: kết quả cũ không còn đúng nên không cho xuất nữa. */
  function changed() {
    saveInputs();
    refreshLive();
    if (!lastRows) return;
    lastRows = null;
    $('verdict').className = 'verdict';
    $('verdict').textContent = 'Số liệu đã đổi — bấm TÍNH lại.';
    for (const id of ['verdict-sub', 'kpi', 'warns']) $(id).innerHTML = '';
    for (const id of ['res', 'parts', 'sens']) $(id).tBodies[0].innerHTML = '';
    $('report').textContent = 'Số liệu đã đổi — bấm TÍNH lại.';
  }

  /* ---------------- tính ---------------- */
  function npsRange() {
    const list = D.NPS_LIST;
    const a = list.indexOf($('npsFrom').value), b = list.indexOf($('npsTo').value);
    return a <= b ? list.slice(a, b + 1) : list.slice(b, a + 1);
  }

  function run() {
    const base = readBase();
    const range = npsRange();
    const rows = SEL.runRange(base, range);
    const good = rows.filter(r => !r.error);
    if (!good.length) { errDlg('Số liệu chưa hợp lệ', rows[0].error); return; }
    const inRange = good.some(r => r.nps === $('npsLive').value);
    const exNps = inRange ? $('npsLive').value : good[good.length - 1].nps;
    const k = endInfo();
    const ctx = Object.assign({}, base, {
      matName: mat().name, endLabel: k.label, critLabel: D.CRITERIA[base.crit].label,
      eqM: k.M, eqd: k.d, eqLs: k.Ls, eqLd: k.Ld,
      Esource: $('emode').value === 'auto' ? D.E_SRC : 'người dùng nhập',
      Ssource: $('Ssrc').value.trim() || 'CHƯA GHI NGUỒN',
      exNps: exNps, explain: SEL.explain(base, exNps)
    });
    const warns = SEL.collectWarnings(rows);
    lastRows = rows; lastCtx = ctx; lastWarns = warns; lastBase = base;
    fill($('npsSens'), good.map(r => [r.nps, r.nps]), exNps);
    showResult(ctx, rows, warns);
    showInfluence();
    showTab('p2');
    saveInputs();
  }

  function showResult(ctx, rows, warns) {
    const good = rows.filter(r => !r.error), ok = good.filter(r => r.pass);
    const all = ok.length === rows.length;
    $('verdict').className = 'verdict ' + (all ? 'ok' : 'no');
    $('verdict').textContent = ctx.Lchk > 0
      ? (all ? 'ĐẠT — nhịp ' + (ctx.Lchk / 1000).toFixed(2) + ' m dùng được cho cả ' + rows.length + ' kích cỡ'
             : 'NHỊP ' + (ctx.Lchk / 1000).toFixed(2) + ' m KHÔNG DÙNG ĐƯỢC CHO ' + (rows.length - ok.length) + '/' + rows.length + ' KÍCH CỠ')
      : (all ? 'ĐẠT — có nhịp gối cho cả ' + rows.length + ' kích cỡ'
             : 'CÓ ' + (rows.length - ok.length) + '/' + rows.length + ' KÍCH CỠ KHÔNG ĐẠT HOẶC KHÔNG TÍNH ĐƯỢC');
    $('verdict-sub').textContent = ctx.matName + ' · ' + ctx.endLabel + ' · ' + ctx.critLabel +
      ' · E = ' + ctx.E + ' MPa · Sh = ' + ctx.Sh + ' MPa · P = ' + ctx.P + ' MPa · c = ' + ctx.c + ' mm';

    const kp = $('kpi'); kp.innerHTML = '';
    const add = (n, t) => kp.appendChild(el('div', {}, [el('div', { class: 'n', text: n }), el('div', { class: 'k', text: t })]));
    const Ls = good.map(r => r.Lallow / 1000);
    add(Math.min.apply(null, Ls).toFixed(2), 'nhịp cho phép ngắn nhất [m]');
    add(Math.max.apply(null, Ls).toFixed(2), 'nhịp cho phép dài nhất [m]');
    add(good.filter(r => r.gov === 'độ võng').length + ' / ' + good.length, 'cỡ do độ võng quyết định');
    add(Math.max.apply(null, good.map(r => r.R)).toFixed(2), 'tải gối lớn nhất w·L [kN]');

    const hd = $('res').tHead.rows[0];
    hd.innerHTML = '';
    for (const c of RP.COLS) hd.appendChild(el('th', { text: c[0] }));
    hd.appendChild(el('th', { text: 'Kết quả' }));
    const tb = $('res').tBodies[0];
    tb.innerHTML = '';
    for (const r of rows) {
      if (r.error) {
        tb.appendChild(el('tr', { class: 'bad' }, [el('td', { text: r.nps }),
          el('td', { colspan: String(RP.COLS.length), text: 'LỖI: ' + r.error, style: 'text-align:left' })]));
        continue;
      }
      const cells = RP.COLS.map((c, i) => el('td', { text: RP.cell(r, i), class: i === RP.LCOL ? 'hi' : '' }));
      cells.push(el('td', { class: r.pass ? 'pass' : 'fail', text: r.pass ? 'ĐẠT' : 'KHÔNG ĐẠT' }));
      tb.appendChild(el('tr', { class: r.pass ? '' : 'bad' }, cells));
    }

    const wb = $('warns'); wb.innerHTML = '';
    if (!warns.length) wb.appendChild(el('p', { class: 'note', text: 'Không có cảnh báo nào.' }));
    const cls = { bad: 'lv-hi', warn: 'lv-mid', info: 'lv-info' };
    const box = el('div', { class: 'adv' });
    for (const it of warns) {
      box.appendChild(el('div', { class: 'item ' + cls[it.w.lv] }, [
        el('div', { class: 't', text: '● (NPS ' + it.nps.join(', ') + ') ' + it.w.text }),
        el('div', { class: 'b', text: it.w.basis ? 'Cơ sở: ' + it.w.basis : '' })]));
    }
    wb.appendChild(box);
    $('report').textContent = RP.build(ctx, rows, warns);
  }

  /* ---------------- thông số ảnh hưởng ---------------- */
  function showInfluence() {
    if (!lastRows) return;
    const tb = $('parts').tBodies[0];
    tb.innerHTML = '';
    for (const r of lastRows) {
      if (r.error) continue;
      tb.appendChild(el('tr', {}, [r.nps, (r.I / 1e4).toFixed(2), (r.Z / 1e3).toFixed(2), r.mP.toFixed(2),
        r.mF.toFixed(2), r.mI.toFixed(2), r.mX.toFixed(2), r.m.toFixed(2)].map(x => el('td', { text: x }))));
    }
    const sb = $('sens').tBodies[0];
    sb.innerHTML = '';
    const items = SEL.sensitivity(lastBase, $('npsSens').value).items.sort((a, b) => a.dL - b.dL);
    const max = Math.max.apply(null, items.map(i => Math.abs(i.dL)).concat([1e-9]));
    for (const i of items) {
      const moved = Math.abs(i.dL) > 1e-6;
      const td = el('td');
      if (moved) td.appendChild(el('div', { class: 'bar', style: 'width:' + (100 * Math.abs(i.dL) / max).toFixed(1) + '%' }));
      sb.appendChild(el('tr', {}, [
        el('td', { text: i.sym + ' — ' + i.name }), el('td', { text: (+i.value.toFixed(3)) + i.unit }),
        el('td', { text: i.sign > 0 ? '+10 %' : '−10 %' }),
        el('td', { text: moved ? (i.dL / 1000).toFixed(3) : '0' }),
        el('td', { text: moved ? i.pct.toFixed(2) : '0' }), td]));
    }
  }

  /* ---------------- tự kiểm chứng ---------------- */
  function runVerify() {
    const rows = P.verify.runVerification();
    const tbl = el('table', { class: 'rtbl' });
    tbl.innerHTML = '<thead><tr><th>Phép kiểm tra</th><th>Công cụ</th><th>Đúng ra</th><th>KQ</th></tr></thead>';
    const tb = el('tbody');
    let bad = 0;
    for (const r of rows) {
      if (!r.ok) bad++;
      tb.appendChild(el('tr', { class: r.ok ? '' : 'bad' }, [
        el('td', { text: r.name }), el('td', { text: Number(r.got).toPrecision(6) }),
        el('td', { text: Number(r.want).toPrecision(6) }),
        el('td', { html: r.ok ? '<span class="badge ok">đạt</span>' : '<span class="badge no">SAI</span>' })]));
    }
    tbl.appendChild(tb);
    dialog('Tự kiểm chứng — ' + (bad ? bad + ' phép SAI' : 'tất cả ' + rows.length + ' phép đều đạt'), tbl);
  }

  /* ---------------- xuất ---------------- */
  const META_IDS = ['m-project', 'm-item', 'm-docno', 'm-rev', 'm-date', 'm-by', 'm-checked', 'm-approved'];
  function meta() {
    const v = id => $(id).value;
    return { project: v('m-project'), item: v('m-item'), docNo: v('m-docno'), rev: v('m-rev'),
      date: v('m-date') || new Date().toLocaleDateString('vi-VN'),
      by: v('m-by'), checked: v('m-checked'), approved: v('m-approved') };
  }
  function dl(name, data, type) {
    const a = el('a', { href: URL.createObjectURL(new Blob([data], { type: type })), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Đã tải ' + name);
  }
  const ready = () => { if (!lastRows) toast('Bấm TÍNH trước đã.'); return !!lastRows; };
  function exportExcel() {
    if (!ready()) return;
    let bytes;
    try { bytes = P.excel.build(meta(), lastCtx, lastRows, lastWarns); }
    catch (exc) { errDlg('Không tạo được file Excel', exc.message); return; }
    dl((meta().docNo || 'nhip_goi_do_ong').replace(/[\\/:*?"<>|]/g, '-') + '.xlsx', bytes,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }
  function exportPDF() {
    if (!ready()) return;
    $('sheet').innerHTML = P.sheet.build(meta(), lastCtx, lastRows, lastWarns);
    setTimeout(() => window.print(), 60);      // để trình duyệt kịp dựng lại bố cục
  }

  /* ---------------- lưu ô nhập ---------------- */
  const CALC_IDS = ['end', 'crit', 'Sall', 'Dmax', 'fmin', 'mat', 'T', 'emode', 'E', 'Sh', 'Ssrc', 'W', 'P', 'rhoP',
    'fluid', 'rhoF', 'ins', 'ti', 'rhoI', 'mI', 'mX', 'npsFrom', 'npsTo', 'sched', 'tc', 'c', 'step', 'cap', 'Lchk'];
  const SAVE_IDS = CALC_IDS.filter(x => x !== 'Sh' && x !== 'Ssrc').concat(['npsLive'], META_IDS);
  function saveInputs() {
    const o = { test: $('test').checked };
    for (const id of SAVE_IDS) o[id] = $(id).value;
    store.set('psw.in', JSON.stringify(o));
  }
  function setIf(id, v) {
    if (v === undefined) return;
    const n = $(id);
    if (n.tagName === 'SELECT' && !Array.from(n.options).some(x => x.value === v)) return;
    n.value = v;
  }
  function applyAll() {
    onEnd(); onCrit(); loadMat(); onFluid(); onIns(); onSched();
  }
  function loadInputs() {
    const o = readJSON('psw.in', {});
    for (const id of SAVE_IDS) setIf(id, o[id]);
    $('test').checked = !!o.test;
    applyAll();
    setIf('rhoP', o.rhoP);                       // loadMat điền trị mặc định, trả lại trị đã sửa
  }

  /* Đúng số liệu của ví dụ trong bài gốc */
  function loadExample() {
    const ex = { end: 'cont', crit: 'sh4', Dmax: '6.35', fmin: '0', mat: 'a106b', T: '204.4', emode: 'auto',
      W: '1.0', P: '0', fluid: 'water', ins: 'kgm', mI: '14.9', mX: '0', npsFrom: '6', npsTo: '6', npsLive: '6',
      sched: '40', c: '0', step: '0.1', cap: '0', Lchk: '0' };
    for (const k in ex) setIf(k, ex[k]);
    $('test').checked = false;
    applyAll();
    $('Sh').value = '137.9';
    $('Ssrc').value = D.matById('a106b').src;
    changed();
    run();
    toast('Đã nạp ví dụ 6" A106 Gr.B của bài gốc — kết quả trong bài: 6,9 m, độ võng quyết định.');
  }

  /* ---------------- khởi tạo ---------------- */
  function init() {
    const pairs = o => Object.keys(o).map(k => [k, o[k].label]);
    fill($('end'), pairs(D.ENDS));
    fill($('crit'), pairs(D.CRITERIA));
    fill($('mat'), D.MATERIALS.map(m => [m.id, m.name]));
    fill($('fluid'), D.FLUIDS.map(f => [f.id, f.label]));
    fill($('ins'), D.INSUL.map(f => [f.id, f.label]));
    fill($('sched'), Object.keys(D.SCHEDULES).map(s => [s, s === 'STD' || s === 'XS' || s === 'XXS' ? s : 'Sch ' + s])
      .concat([['custom', 'Tự nhập chiều dày']]), 'STD');
    const nps = D.NPS_LIST.map(x => [x, x]);
    fill($('npsFrom'), nps, '1'); fill($('npsTo'), nps, '12');
    fill($('npsLive'), nps, '6'); fill($('npsSens'), nps, '6');

    S_STORE = readJSON('psw.S', {});
    loadInputs();
    if (!$('m-date').value) $('m-date').value = new Date().toLocaleDateString('vi-VN');

    const on = (id, fn) => $(id).addEventListener($(id).tagName === 'SELECT' ? 'change' : 'input', fn);
    on('end', onEnd); on('crit', onCrit); on('mat', onMat); on('T', onE); on('emode', onE);
    on('fluid', onFluid); on('ins', onIns); on('sched', onSched);
    on('Sh', keepS); on('Ssrc', keepS);
    for (const id of CALC_IDS) on(id, changed);
    $('test').addEventListener('change', changed);
    for (const id of META_IDS) $(id).addEventListener('change', saveInputs);
    on('npsLive', () => { saveInputs(); refreshLive(); });
    on('npsSens', showInfluence);
    $('btn-run').onclick = run;
    $('btn-example').onclick = loadExample;
    $('btn-verify').onclick = runVerify;
    $('btn-pdf').onclick = exportPDF;
    $('btn-xlsx').onclick = exportExcel;
    $('btn-report').onclick = () => {
      if (ready()) dl('nhip_goi_do_ong.txt', $('report').textContent, 'text/plain;charset=utf-8');
    };
    refreshLive();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
