/* Tờ tính toán dạng Excel. Khung tên chừa hai ô trống hai đầu để chèn logo. */
(function (root) {
  'use strict';
  const X = root.PTW.xlsx;
  const S = X.S;
  const RP = root.PTW.report;
  const D = root.PTW.data;
  const NC = RP.COLS.length + 1;              // thêm cột Kết quả

  function build(meta, ctx, rows, warns) {
    const sh = new X.Sheet();
    [9, 7, 8.5, 8, 9.5, 10, 10, 15, 10, 9, 9, 9, 9, 8, 9.5, 10, 12].forEach((w, i) => sh.width(i + 1, w));

    /* ---------- khung tên ---------- */
    sh.merge(1, 1, 3, 2); sh.merge(1, 3, 3, NC - 2); sh.merge(1, NC - 1, 3, NC);
    for (let rr = 1; rr <= 3; rr++) {
      for (let cc = 1; cc <= NC; cc++) sh.text(rr, cc, '', S.SUB);
      sh.height(rr, 20);
    }
    sh.text(1, 3, (meta.project ? meta.project + '\n' : '') + 'TÍNH NHỊP GỐI ĐỠ ỐNG', S.TITLE);

    const metaRow = (row, pairs) => {
      let c = 1;
      for (const [k, v] of pairs) {
        sh.merge(row, c, row, c + 1); sh.text(row, c, k, S.LABEL); sh.text(row, c + 1, '', S.LABEL);
        sh.merge(row, c + 2, row, c + 3); sh.text(row, c + 2, v, S.CELL); sh.text(row, c + 3, '', S.CELL);
        c += 4;
      }
      sh.height(row, 17);
    };
    metaRow(5, [['Hạng mục', meta.item], ['Số tài liệu', meta.docNo], ['Rev', meta.rev || '0'], ['Ngày', meta.date]]);
    metaRow(6, [['Người lập', meta.by], ['Kiểm tra', meta.checked], ['Phê duyệt', meta.approved], ['Vật liệu', ctx.matName]]);
    let r = 8;

    /* ---------- 1. cơ sở ---------- */
    sh.text(r++, 1, '1. CƠ SỞ TÍNH TOÁN', S.SECTION);
    const kv = (k, v) => { sh.text(r, 1, k, S.BOLD); sh.merge(r, 3, r, NC); sh.text(r, 3, v, S.NORMAL); r++; };
    kv('Nguồn', D.SRC.title + ' — ' + D.SRC.url);
    kv('Mô men', ctx.eqM + ' ;  ' + ctx.eqd);
    kv('Nhịp', ctx.eqLs + ' ;  ' + ctx.eqLd);
    r++;

    /* ---------- 2. thông số ---------- */
    sh.text(r++, 1, '2. THÔNG SỐ', S.SECTION);
    for (const [sym, desc, val, n, unit] of RP.params(ctx)) {
      sh.text(r, 1, sym, S.BOLD);
      sh.merge(r, 2, r, 8);
      sh.text(r, 2, desc, val === null ? S.SMALL : S.NORMAL);
      if (val !== null) {
        sh.num(r, 9, val, [S.CELL, S.N1, S.N2, S.N3][n]);
        sh.text(r, 10, unit, S.NORMAL);
      }
      r++;
    }
    r++;
    sh.text(r++, 1, 'Thay số — NPS ' + ctx.exNps, S.BOLD);
    for (const l of ctx.explain) { sh.merge(r, 1, r, NC); sh.text(r++, 1, l, S.NORMAL); }
    r++;

    /* ---------- 3. kết quả ---------- */
    sh.text(r++, 1, '3. KẾT QUẢ', S.SECTION);
    RP.COLS.forEach((c, i) => sh.text(r, i + 1, c[0].replace(' [', '\n['), S.HEADER));
    sh.text(r, NC, 'Kết quả', S.HEADER);
    sh.height(r++, 42);
    const st = [S.CELL, S.N1, S.N2, S.N3];
    for (const row of rows) {
      if (row.error) {
        sh.text(r, 1, row.nps, S.CELL);
        sh.merge(r, 2, r, NC);
        sh.text(r++, 2, 'LỖI: ' + row.error, S.NO);
        continue;
      }
      RP.COLS.forEach((c, i) => {
        const v = c[1](row);
        if (Array.isArray(v) && isFinite(v[0])) {
          // giữ đúng số lẻ đang hiện, tránh 6.9300000001 trong ô
          sh.num(r, i + 1, Number(v[0].toFixed(Math.max(v[1], 2))), i === RP.LCOL ? S.HILITE : st[v[1]]);
        } else sh.text(r, i + 1, Array.isArray(v) ? '—' : v, S.CELL);
      });
      sh.text(r++, NC, row.pass ? 'Đạt' : 'Không đạt', row.pass ? S.OK : S.NO);
    }
    sh.merge(r, 1, r, NC); sh.text(r, 1, RP.NOTE, S.SMALL); sh.height(r, 26);
    r += 2;

    /* ---------- 4. cảnh báo ---------- */
    if (warns.length) {
      sh.text(r++, 1, '4. CẢNH BÁO VÀ GHI CHÚ', S.SECTION);
      const mark = { bad: '[QUAN TRỌNG]', warn: '[LƯU Ý]', info: '[thông tin]' };
      warns.forEach((it, i) => {
        sh.merge(r, 1, r, NC);
        sh.text(r, 1, (i + 1) + '. ' + mark[it.w.lv] + ' (NPS ' + it.nps.join(', ') + ') ' + it.w.text +
          (it.w.basis ? '  [cơ sở: ' + it.w.basis + ']' : ''), S.WRAP);
        sh.height(r++, 28);
      });
      r++;
    }

    /* ---------- 5. giới hạn ---------- */
    sh.text(r++, 1, '5. GIỚI HẠN CỦA KẾT QUẢ', S.SECTION);
    for (const t of RP.LIMITS) {
      sh.merge(r, 1, r, NC); sh.text(r, 1, '• ' + t, S.WRAP); sh.height(r++, 28);
    }
    return X.build(sh, 'Nhip goi do ong');
  }

  root.PTW.excel = { build };
})(typeof globalThis !== 'undefined' ? globalThis : this);
