/* Báo cáo dạng chữ, và các bảng dùng chung cho màn hình, PDF, Excel. */
(function (root) {
  'use strict';
  const D = root.PTW.data;

  const LINE = '='.repeat(112);
  const THIN = '-'.repeat(112);
  const pad = (s, n) => String(s).padEnd(n);
  const lp = (s, n) => String(s).padStart(n);

  function wrap(t, w) {
    const out = []; let cur = '';
    for (const x of String(t).split(/\s+/)) {
      if (cur.length + x.length + 1 > w) { out.push(cur); cur = x; }
      else cur = cur ? cur + ' ' + x : x;
    }
    if (cur) out.push(cur);
    return out;
  }

  /* Thông số vào: [ký hiệu, diễn giải, trị số (null = dòng ghi chú), số lẻ, đơn vị] */
  function params(ctx) {
    const p = [];
    const add = (sym, desc, val, n, unit) => p.push([sym, desc, val === undefined ? null : val, n || 0, unit || '']);
    add('', 'Điều kiện gối: ' + ctx.endLabel);
    add('', 'Tiêu chí: ' + ctx.critLabel);
    if (ctx.crit === 'bp') {
      add('δ', 'Độ võng cho phép (hướng dẫn BP)', 7, 2, 'mm');
      add('S_all', 'Ứng suất cho phép do trọng lượng, DN ≥ 100 (hướng dẫn BP)', 40, 2, 'MPa');
    } else {
      add('δ', 'Độ võng cho phép', ctx.Dmax, 2, 'mm');
      add('S_all', ctx.crit === 'sh4' ? 'Ứng suất cho phép do trọng lượng = Sh/4'
                                      : 'Ứng suất cho phép do trọng lượng (tự nhập)',
        ctx.crit === 'sh4' ? ctx.Sh / 4 : ctx.Sall, 2, 'MPa');
    }
    add('T', 'Nhiệt độ thiết kế', ctx.T, 0, '°C');
    add('E', 'Mô đun đàn hồi', ctx.E, 0, 'MPa');
    add('', 'nguồn E: ' + ctx.Esource);
    add('Sh', 'Ứng suất cho phép của vật liệu ở nhiệt độ lớn nhất', ctx.Sh, 2, 'MPa');
    add('', 'nguồn Sh: ' + ctx.Ssource);
    add('W', 'Hệ số giảm bền mối hàn', ctx.W, 2);
    add('P', 'Áp suất thiết kế', ctx.P, 3, 'MPa');
    add('c', 'Dư ăn mòn phía trong', ctx.c, 2, 'mm');
    add('', 'Chiều dày ống: ' + (ctx.sched === 'custom' ? 'tự nhập ' + ctx.tCustom + ' mm' : 'schedule ' + ctx.sched));
    add('ρ', 'Khối lượng riêng ống', ctx.rhoP, 0, 'kg/m³');
    add('ρf', 'Khối lượng riêng lưu chất', ctx.rhoF, 0, 'kg/m³');
    if (ctx.test) add('', 'Có kể nước thử thuỷ lực 1000 kg/m³ khi nặng hơn lưu chất');
    if (ctx.insMode === 'layer') {
      add('b', 'Chiều dày bảo ôn', ctx.ti, 1, 'mm');
      add('ρb', 'Khối lượng riêng bảo ôn', ctx.rhoI, 0, 'kg/m³');
    } else if (ctx.insMode === 'kgm') add('', 'Bảo ôn nhập thẳng', ctx.mI, 2, 'kg/m');
    else add('', 'Không bảo ôn');
    if (ctx.mX > 0) add('', 'Tải phân bố thêm', ctx.mX, 2, 'kg/m');
    if (ctx.fmin > 0) add('f', 'Tần số riêng tối thiểu', ctx.fmin, 1, 'Hz');
    if (ctx.cap > 0) add('', 'Nhịp tối đa của dự án', ctx.cap / 1000, 2, 'm');
    add('', 'Bước làm tròn xuống', ctx.step / 1000, 2, 'm');
    if (ctx.Lchk > 0) add('', 'Nhịp cần kiểm tra', ctx.Lchk / 1000, 2, 'm');
    return p;
  }

  /* Cột bảng kết quả: [tiêu đề, hàm trả về [trị, số lẻ] hoặc chữ] */
  const COLS = [
    ['NPS', r => r.nps], ['DN', r => [r.DN, 0]], ['D [mm]', r => [r.Do, 1]], ['t [mm]', r => [r.t, 2]],
    ['Tổng [kg/m]', r => [r.m, 2]],
    ['L ứng suất [m]', r => [r.Ls / 1000, 2]], ['L độ võng [m]', r => [r.Ld / 1000, 2]],
    ['Quyết định', r => r.gov], ['L cho phép [m]', r => [r.Lallow / 1000, 2]],
    ['L chọn [m]', r => [r.L / 1000, 2]],
    ['Võng [mm]', r => [r.sag, 2]], ['σ uốn [MPa]', r => [r.Sb, 1]], ['S_L [MPa]', r => [r.SL, 1]],
    ['f₁ [Hz]', r => [r.f1, 1]], ['Tải gối [kN]', r => [r.R, 2]],
    ['B31.1 gợi ý [m]', r => r.sug ? [r.sug, 1] : '—']
  ];
  const LCOL = 9;                               // cột "L chọn", được tô nổi
  function cell(r, i) {
    const v = COLS[i][1](r);
    if (!Array.isArray(v)) return String(v);
    return isFinite(v[0]) ? v[0].toFixed(v[1]) : '—';
  }

  const NOTE = 'L ứng suất / L độ võng: nhịp theo từng giới hạn. L chọn: nhịp nhỏ hơn, làm tròn xuống ' +
    '(hoặc nhịp người dùng đưa vào kiểm tra). Võng, σ uốn, S_L, f₁ tính tại L chọn. S_L = P·D/(4·(t−c)) + σ uốn. ' +
    'Tải gối = w·L, chưa nhân hệ số phân bố cho gối giữa. Cột B31.1 chỉ để so sánh, cỡ không có trong bảng để trống.';

  const LIMITS = [
    'Chỉ tính ống THẲNG, NẰM NGANG, tải phân bố đều. Chưa xét: tải tập trung (van, mặt bích), co và ' +
    'đổi hướng, đoạn công xôn, đoạn đứng, gió, động đất, giãn nở nhiệt, va đập và rung cưỡng bức.',
    'Đường ống cần dốc để xả kiệt phải lấy độ võng nhỏ hơn — công cụ không tự suy ra trị này.',
    'Ứng suất cục bộ tại gối (ống thành mỏng, đường kính lớn) phải kiểm riêng.',
    'f₁ và tải gối là phần bổ sung, không có công thức trong bài nguồn.',
    'E, Sh, W, khối lượng riêng do người lập chọn; phải đối chiếu bản tiêu chuẩn dự án áp dụng.',
    'Kết quả sơ bộ. Hồ sơ phát hành phải được kỹ sư có thẩm quyền kiểm tra độc lập.'
  ];

  function build(ctx, rows, warns) {
    const o = [];
    o.push('\n' + LINE + '\nTÍNH NHỊP GỐI ĐỠ ỐNG\n' + LINE + '\n\n');
    o.push('Lập lúc   : ' + new Date().toLocaleString('vi-VN') + '\n');
    o.push('Nguồn     : ' + D.SRC.title + '\n            ' + D.SRC.url + '\n');
    o.push('Vật liệu  : ' + ctx.matName + '\n');
    o.push('Công thức : ' + ctx.eqM + ' ;  ' + ctx.eqd + '\n');
    o.push('            ' + ctx.eqLs + ' ;  ' + ctx.eqLd + '\n');

    o.push('\n1. THÔNG SỐ\n' + THIN + '\n');
    for (const [sym, desc, val, n, unit] of params(ctx)) {
      o.push(pad(sym, 7) + (val === null ? desc : pad(desc, 72) + ' = ' + lp(val.toFixed(n), 10) + ' ' + unit) + '\n');
    }

    o.push('\n2. THAY SỐ — NPS ' + ctx.exNps + '\n' + THIN + '\n');
    for (const l of ctx.explain) o.push(l + '\n');

    o.push('\n3. KẾT QUẢ THEO KÍCH CỠ\n' + THIN + '\n');
    const W = [6, 4, 7, 6, 8, 8, 8, 16, 8, 8, 7, 7, 7, 7, 8, 7];
    const H1 = ['NPS', 'DN', 'D', 't', 'Tổng', 'L ứ.s', 'L võng', 'Quyết định', 'L c.phép', 'L chọn',
                'Võng', 'σ uốn', 'S_L', 'f₁', 'Tải gối', 'B31.1'];
    const H2 = ['', '', 'mm', 'mm', 'kg/m', 'm', 'm', '', 'm', 'm', 'mm', 'MPa', 'MPa', 'Hz', 'kN', 'm'];
    const line = a => a.map((x, i) => i === 0 ? pad(x, W[i]) : lp(x, Math.max(W[i], 0)) + ' ').join('');
    o.push(line(H1) + ' KQ\n' + line(H2) + '\n');
    for (const r of rows) {
      if (r.error) { o.push(pad(r.nps, 6) + ' LỖI: ' + r.error.replace(/\n/g, ' ') + '\n'); continue; }
      o.push(line(COLS.map((c, i) => cell(r, i))) + ' ' + (r.pass ? 'ĐẠT' : 'KHÔNG ĐẠT') + '\n');
    }
    o.push('\n');
    for (const l of wrap(NOTE, 108)) o.push('  ' + l + '\n');

    if (warns.length) {
      o.push('\n4. CẢNH BÁO VÀ GHI CHÚ\n' + THIN + '\n');
      const mark = { bad: '[QUAN TRỌNG]', warn: '[LƯU Ý]     ', info: '[thông tin] ' };
      for (const it of warns) {
        o.push(mark[it.w.lv] + ' (NPS ' + it.nps.join(', ') + ')\n');
        for (const l of wrap(it.w.text, 96)) o.push('              ' + l + '\n');
        if (it.w.basis) o.push('              cơ sở: ' + it.w.basis + '\n');
      }
    }

    o.push('\nGIỚI HẠN CỦA KẾT QUẢ\n' + THIN + '\n');
    for (const p of LIMITS) for (const l of wrap('- ' + p, 108)) o.push('  ' + l + '\n');
    return o.join('');
  }

  root.PTW.report = { build, params, COLS, LCOL, cell, NOTE, LIMITS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
