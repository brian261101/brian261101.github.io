/* Chạy tính cho cả dải NPS, phép thay số, và độ nhạy của nhịp gối. */
(function (root) {
  'use strict';
  const D = root.PTW.data;
  const C = root.PTW.calc;

  /* base: số liệu chung (đơn vị mm, MPa, kg/m); ở đây điền D, t và giới hạn theo NPS */
  function inputFor(base, nps) {
    const cr = D.CRITERIA[base.crit];
    const o = Object.assign({}, base, {
      D: D.OD[nps],
      t: base.sched === 'custom' ? base.tCustom : D.wallOf(nps, base.sched)
    });
    if (o.t === undefined) throw new Error('NPS ' + nps + ' không có schedule ' + base.sched + ' trong bảng.');
    o.useStress = true;
    if (base.crit === 'sh4') o.Sall = base.Sh / 4;
    if (base.crit === 'bp') {
      o.Sall = cr.Sall; o.Dmax = cr.Dmax;
      o.useStress = D.DN[nps] >= cr.dnStress;
      o.test = true;                     // hướng dẫn BP kể cả nước thử
    }
    return o;
  }

  function suggested(nps, o) {
    const s = D.SUGGESTED[nps];
    return s ? s[o.rhoF > 0 || o.test ? 0 : 1] : null;
  }

  function runRange(base, npsList) {
    const rows = [];
    for (const nps of npsList) {
      const row = { nps: nps, DN: D.DN[nps], Do: D.OD[nps], warnings: [] };
      rows.push(row);
      try {
        const o = inputFor(base, nps);
        const r = C.compute(o);
        Object.assign(row, r, { t: o.t, Sall: o.Sall, Dmax: o.Dmax, useStress: o.useStress,
          sug: suggested(nps, o) });
        if (row.sug && r.L > row.sug * 1000 + 1) {
          row.warnings.push({ lv: 'info',
            text: 'Nhịp dài hơn trị gợi ý trong bảng tiêu chuẩn (bảng này dựa trên độ võng ' +
                  '≈ 2,5 mm, ống thẳng nằm ngang, không tải tập trung).',
            basis: D.SUGGESTED_REF });
        }
        if (o.Dmax > 12.5) {
          row.warnings.push({ lv: 'warn',
            text: 'Độ võng cho phép lớn hơn dải thường dùng 6,35–12,5 mm (¼–½ in).',
            basis: 'bài gốc' });
        }
      } catch (exc) { row.error = exc.message; }
    }
    return rows;
  }

  /* Phép thay số cho một cỡ ống — hiện ở màn hình, PDF, Excel và báo cáo */
  function explain(base, nps) {
    const o = inputFor(base, nps);
    const r = C.compute(o);
    const k = D.ENDS[o.end];
    const f = (x, n) => x.toFixed(n);
    const m = x => f(x / 1000, 2) + ' m';
    const out = [];
    out.push('D = ' + f(o.D, 1) + ', t = ' + f(o.t, 2) + ', c = ' + f(o.c, 2) +
      ' → d (ăn mòn) = ' + f(o.D, 1) + ' − 2 × (' + f(o.t, 2) + ' − ' + f(o.c, 2) + ') = ' + f(r.dc, 2) + ' mm');
    out.push('I = π·(D⁴ − d⁴)/64 = ' + f(r.I / 1e4, 1) + ' cm⁴ ;  Z = 2·I/D = ' + f(r.Z / 1e3, 1) + ' cm³');
    out.push('m = ống ' + f(r.mP, 2) + ' + lưu chất ' + f(r.mF, 2) + ' + bảo ôn ' + f(r.mI, 2) +
      ' + thêm ' + f(r.mX, 2) + ' = ' + f(r.m, 2) + ' kg/m → w = ' + f(r.w, 4) + ' N/mm');
    if (o.useStress) {
      out.push('Ứng suất: L ≤ √(' + k.kM + '·S_all·Z/w) = √(' + k.kM + ' × ' + f(o.Sall, 2) + ' × ' +
        f(r.Z, 0) + ' / ' + f(r.w, 4) + ') = ' + m(r.Ls));
    } else {
      out.push('Ứng suất: không xét với cỡ này theo tiêu chí đã chọn (nếu xét: ' + m(r.Ls) + ')');
    }
    out.push('Độ võng: L ≤ (' + f(1 / k.kD, 2).replace('.', ',') + '·E·I·δ_max/w)^¼ = (' + f(1 / k.kD, 2) + ' × ' +
      f(o.E, 0) + ' × ' + r.I.toExponential(4) + ' × ' + f(o.Dmax, 2) + ' / ' + f(r.w, 4) + ')^¼ = ' + m(r.Ld));
    if (o.fmin > 0) out.push('Tần số f₁ ≥ ' + f(o.fmin, 1) + ' Hz: L ≤ ' + m(r.Lf));
    if (o.cap > 0) out.push('Giới hạn dự án: L ≤ ' + m(o.cap));
    out.push('Quyết định bởi ' + r.gov + ': L = ' + m(r.Lallow) + ' → làm tròn xuống ' + m(r.Lround));
    if (o.Lchk > 0) out.push('Kiểm tra tại nhịp đã cho L = ' + m(o.Lchk));
    out.push('Tại L = ' + m(r.L) + ': δ = ' + f(r.sag, 2) + ' mm ;  σ uốn = ' + f(r.Sb, 1) +
      ' MPa ;  f₁ = ' + f(r.f1, 1) + ' Hz');
    out.push('S_L = P·D/(4·(t−c)) + σ uốn = ' + f(r.SLP, 1) + ' + ' + f(r.Sb, 1) + ' = ' + f(r.SL, 1) +
      (r.SL <= o.Sh * o.W ? ' ≤ ' : ' > ') + 'Sh·W = ' + f(o.Sh * o.W, 1) + ' MPa');
    return out;
  }

  /* Đổi từng thông số 10 % theo hướng làm NHỊP NGẮN LẠI, các số khác giữ nguyên */
  function sensitivity(base, nps) {
    const ref0 = inputFor(base, nps);
    const ref = C.compute(ref0);
    const list = [
      ['E', 'E', 'Mô đun đàn hồi', -1, ' MPa'],
      ['Dmax', 'δ', 'Độ võng cho phép', -1, ' mm'],
      ['Sall', 'S', 'Ứng suất cho phép do trọng lượng', -1, ' MPa'],
      ['t', 't', 'Chiều dày ống', -1, ' mm'],
      ['c', 'c', 'Dư ăn mòn', +1, ' mm'],
      ['rhoP', 'ρ', 'Khối lượng riêng ống', +1, ' kg/m³'],
      ['rhoF', 'ρ', 'Khối lượng riêng lưu chất', +1, ' kg/m³'],
      ['ti', 'b', 'Chiều dày bảo ôn', +1, ' mm'],
      ['rhoI', 'ρ', 'Khối lượng riêng bảo ôn', +1, ' kg/m³'],
      ['mI', 'm', 'Bảo ôn nhập thẳng', +1, ' kg/m'],
      ['mX', 'm', 'Tải phân bố thêm', +1, ' kg/m'],
      ['fmin', 'f', 'Tần số tối thiểu', +1, ' Hz'],
      ['cap', 'L', 'Nhịp tối đa của dự án', -1, ' mm']
    ];
    const items = list.filter(x => ref0[x[0]] > 0).map(([key, sym, name, sign, unit]) => {
      const o = Object.assign({}, ref0, { Lchk: 0 });
      const value = o[key];
      o[key] = value * (1 + 0.1 * sign);
      const r = C.compute(o);
      return { key, sym, name, sign, unit, value, dL: r.Lallow - ref.Lallow,
               pct: (r.Lallow / ref.Lallow - 1) * 100 };
    });
    return { ref, items };
  }

  /* Tổng hợp cảnh báo, gộp trùng lặp theo nội dung */
  function collectWarnings(rows) {
    const seen = new Map();
    for (const r of rows) {
      for (const w of (r.warnings || [])) {
        const key = w.lv + '|' + w.text;
        if (!seen.has(key)) seen.set(key, { w: w, nps: [] });
        seen.get(key).nps.push(r.nps);
      }
    }
    const order = { bad: 0, warn: 1, info: 2 };
    return Array.from(seen.values()).sort((a, b) => order[a.w.lv] - order[b.w.lv]);
  }

  root.PTW.select = { inputFor, runRange, explain, sensitivity, collectWarnings };
})(typeof globalThis !== 'undefined' ? globalThis : this);
