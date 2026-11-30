/* Tờ tính toán để in ra PDF bằng bộ in của trình duyệt. */
(function (root) {
  'use strict';
  const RP = root.PTW.report;
  const D = root.PTW.data;
  const esc = s => String(s === undefined || s === null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function build(meta, ctx, rows, warns) {
    const h = [];
    h.push('<table class="sh-tb"><tr><td class="c"><div class="t1">' + esc(meta.project) + '</div>' +
      '<div class="t2">TÍNH NHỊP GỐI ĐỠ ỐNG</div></td></tr></table>');
    h.push('<table class="sh-meta"><tr>' +
      '<td><b>Hạng mục</b>: ' + esc(meta.item || '—') + '</td>' +
      '<td><b>Số tài liệu</b>: ' + esc(meta.docNo || '—') + '</td>' +
      '<td><b>Rev</b>: ' + esc(meta.rev || '0') + '</td>' +
      '<td><b>Ngày</b>: ' + esc(meta.date) + '</td></tr><tr>' +
      '<td><b>Người lập</b>: ' + esc(meta.by) + '</td>' +
      '<td><b>Kiểm tra</b>: ' + esc(meta.checked) + '</td>' +
      '<td><b>Phê duyệt</b>: ' + esc(meta.approved) + '</td>' +
      '<td><b>Vật liệu</b>: ' + esc(ctx.matName) + '</td></tr></table>');

    h.push('<div class="sh-h">1. CƠ SỞ TÍNH TOÁN</div>');
    h.push('<div class="sh-eq">' + esc(ctx.eqM) + ' ; &nbsp;' + esc(ctx.eqd) + '<br>' +
      esc(ctx.eqLs) + ' ; &nbsp;' + esc(ctx.eqLd) +
      '<div class="ref">' + esc(D.SRC.title) + ' — ASME B31.3 §302.3.5</div></div>');

    h.push('<div class="sh-h">2. THÔNG SỐ</div><table class="sh-par">');
    for (const [sym, desc, val, n, unit] of RP.params(ctx)) {
      h.push(val === null
        ? '<tr><td></td><td class="dsc sub">' + esc(desc) + '</td><td></td><td></td></tr>'
        : '<tr><td class="sym">' + esc(sym) + '</td><td class="dsc">' + esc(desc) + '</td><td class="val">' +
          val.toFixed(n) + '</td><td class="unt">' + esc(unit) + '</td></tr>');
    }
    h.push('</table>');
    h.push('<div class="sh-eq"><b>Thay số — NPS ' + esc(ctx.exNps) + '</b><br>' +
      ctx.explain.map(esc).join('<br>') + '</div>');

    h.push('<div class="sh-h">3. KẾT QUẢ</div><table class="sh-res sh-span"><thead><tr>');
    for (const c of RP.COLS) h.push('<th>' + esc(c[0]).replace(' [', '<br>[') + '</th>');
    h.push('<th>Kết quả</th></tr></thead><tbody>');
    for (const r of rows) {
      if (r.error) {
        h.push('<tr><td>' + esc(r.nps) + '</td><td colspan="' + RP.COLS.length + '" class="no">LỖI: ' +
          esc(r.error) + '</td></tr>');
        continue;
      }
      h.push('<tr>' + RP.COLS.map((c, i) => '<td' + (i === RP.LCOL ? ' class="hi"' : '') + '>' +
        esc(RP.cell(r, i)) + '</td>').join('') +
        '<td class="' + (r.pass ? 'ok' : 'no') + '">' + (r.pass ? 'Đạt' : 'Không đạt') + '</td></tr>');
    }
    h.push('</tbody></table><div class="sh-note">' + esc(RP.NOTE) + '</div>');

    if (warns.length) {
      h.push('<div class="sh-h">4. CẢNH BÁO VÀ GHI CHÚ</div><ol class="sh-w">');
      for (const it of warns) {
        h.push('<li class="' + esc(it.w.lv) + '"><i>(NPS ' + esc(it.nps.join(', ')) + ')</i> ' +
          esc(it.w.text) + (it.w.basis ? ' <span class="bs">[' + esc(it.w.basis) + ']</span>' : '') + '</li>');
      }
      h.push('</ol>');
    }
    h.push('<div class="sh-h">5. GIỚI HẠN CỦA KẾT QUẢ</div><ul class="sh-lim">' +
      RP.LIMITS.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>');
    h.push('<div class="sh-foot"><span>' + esc(meta.docNo) + '</span><span>Rev ' + esc(meta.rev || '0') +
      '</span><span>' + esc(meta.date) + '</span></div>');
    return h.join('');
  }

  root.PTW.sheet = { build };
})(typeof globalThis !== 'undefined' ? globalThis : this);
