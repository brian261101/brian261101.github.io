/* Nhịp gối đỡ cho phép của ống nằm ngang, tải phân bố đều.

   ── Theo bài gốc (piping-world.com) ───────────────────────────────────────
     Ứng suất dọc do áp suất      S_LP = P·D/(4·t)            ≤ Sh/2
     Nhịp theo ứng suất uốn       M = w·L²/kM = S_all·Z  →  Ls = √(kM·S_all·Z/w)
     Nhịp theo độ võng            δ = kD·w·L⁴/(E·I)      →  Ld = (δ_max·E·I/(kD·w))^¼
     kM = 8 / 10 / 12 và kD = 5 / 3,9 / 1 (÷384) cho khớp / liên tục / ngàm
     Tải bền vững                 S_L = S_LP + M/Z            ≤ Sh·W
   ── Bổ sung, không có công thức trong bài gốc ─────────────────────────────
     Tần số riêng bậc 1           f₁ = λ/(2π)·√(E·I/m)/L²
     (λ = π² cho khớp và liên tục, 22,373 cho ngàm)

   Đơn vị: mm, N, MPa, kg/m. Trọng lượng tính với ống mới; I, Z, S_LP tính với
   tiết diện đã ăn mòn phía trong (t − c). */
(function (root) {
  'use strict';
  const D = root.PTW.data;
  const G = 9.80665;
  const EPS = 1e-9;

  function validate(o) {
    const bad = [];
    const need = (ok, msg) => { if (!ok) bad.push(msg); };
    need(D.ENDS[o.end], 'Chưa chọn điều kiện gối.');
    need(o.D > 0, 'Đường kính ngoài D phải lớn hơn 0.');
    need(o.t > 0 && o.t < o.D / 2, 'Chiều dày t phải lớn hơn 0 và nhỏ hơn D/2.');
    need(o.c >= 0, 'Dư ăn mòn không được âm hoặc để trống.');
    need(!(o.c >= o.t), 'Dư ăn mòn ≥ chiều dày ống — không còn tiết diện chịu lực.');
    need(o.E > 0, 'Chưa có mô đun đàn hồi E (ngoài bảng thì phải tự nhập).');
    need(o.Sh > 0, 'Chưa có ứng suất cho phép Sh của vật liệu.');
    need(o.W > 0 && o.W <= 1, 'W phải nằm trong khoảng 0 < W ≤ 1.');
    need(o.P >= 0, 'Áp suất thiết kế không được âm hoặc để trống.');
    need(o.Dmax > 0, 'Độ võng cho phép phải lớn hơn 0.');
    need(o.Sall > 0, 'Ứng suất cho phép S_all phải lớn hơn 0.');
    need(o.rhoP > 0, 'Khối lượng riêng của ống phải lớn hơn 0.');
    need(o.rhoF >= 0, 'Khối lượng riêng lưu chất không được âm hoặc để trống.');
    need(o.ti >= 0 && o.rhoI >= 0 && o.mI >= 0, 'Số liệu bảo ôn không được âm hoặc để trống.');
    need(o.mX >= 0, 'Tải phân bố thêm không được âm hoặc để trống.');
    need(o.fmin >= 0, 'Tần số tối thiểu không được âm hoặc để trống.');
    need(o.cap >= 0, 'Nhịp tối đa không được âm hoặc để trống.');
    need(o.Lchk >= 0, 'Nhịp cần kiểm tra không được âm hoặc để trống.');
    need(o.step > 0, 'Bước làm tròn phải lớn hơn 0.');
    if (bad.length) throw new Error(bad.join('\n'));
  }

  /* Đặc trưng mặt cắt và trọng lượng */
  function section(o) {
    const d = o.D - 2 * o.t;                       // ống mới
    const dc = d + 2 * o.c;                        // đã ăn mòn
    const I = Math.PI * (Math.pow(o.D, 4) - Math.pow(dc, 4)) / 64;
    const ring = (a, b) => Math.PI / 4 * (a * a - b * b) * 1e-6;     // mm² → m²
    const mP = ring(o.D, d) * o.rhoP;
    const mF = ring(d, 0) * Math.max(o.rhoF, o.test ? 1000 : 0);
    const mI = o.mI > 0 ? o.mI : ring(o.D + 2 * o.ti, o.D) * o.rhoI;
    const m = mP + mF + mI + o.mX;
    return { d, dc, I, Z: 2 * I / o.D, mP, mF, mI, mX: o.mX, m, w: m * G / 1000 };
  }

  const atSpan = (o, s, L) => {
    const k = D.ENDS[o.end];
    return {
      sag: k.kD * s.w * Math.pow(L, 4) / (o.E * s.I),
      Sb: s.w * L * L / (k.kM * s.Z),
      // E·I [N·mm²] → [N·m²] ; L [mm] → [m]
      f1: k.lam / (2 * Math.PI) * Math.sqrt(o.E * s.I * 1e-6 / s.m) / Math.pow(L / 1000, 2),
      R: s.w * L / 1000
    };
  };

  function compute(o) {
    validate(o);
    const k = D.ENDS[o.end];
    const s = section(o);
    const warnings = [];

    const Ls = Math.sqrt(k.kM * o.Sall * s.Z / s.w);
    const Ld = Math.pow(o.Dmax * o.E * s.I / (k.kD * s.w), 0.25);
    const Lf = o.fmin > 0
      ? 1000 * Math.sqrt(k.lam / (2 * Math.PI * o.fmin) * Math.sqrt(o.E * s.I * 1e-6 / s.m))
      : Infinity;
    const cands = [['độ võng', Ld], ['tần số', Lf], ['giới hạn dự án', o.cap > 0 ? o.cap : Infinity]];
    if (o.useStress) cands.push(['ứng suất', Ls]);
    const g = cands.reduce((a, b) => b[1] < a[1] ? b : a);
    const Lallow = g[1];
    const Lround = Math.floor(Lallow / o.step + EPS) * o.step;

    const L = o.Lchk > 0 ? o.Lchk : Lround;
    const out = Object.assign({}, s, { Ls, Ld, Lf, Lallow, Lround, L, gov: g[0], warnings,
      SLP: o.P * o.D / (4 * (o.t - o.c)) });
    if (!(L > 0)) {
      warnings.push({ lv: 'bad', text: 'Nhịp cho phép nhỏ hơn bước làm tròn — giảm bước làm tròn.',
        basis: '' });
      return Object.assign(out, { sag: NaN, Sb: NaN, f1: NaN, R: NaN, SL: NaN, pass: false });
    }
    Object.assign(out, atSpan(o, s, L));
    out.SL = out.SLP + out.Sb;

    const okSpan = L <= Lallow * (1 + 1e-9);
    const okLP = out.SLP <= o.Sh / 2 * (1 + 1e-9);
    const okSL = out.SL <= o.Sh * o.W * (1 + 1e-9);
    out.pass = okSpan && okLP && okSL;

    if (!okSpan) {
      warnings.push({ lv: 'bad', text: 'Nhịp cần kiểm tra ' + (L / 1000).toFixed(2) +
        ' m lớn hơn nhịp cho phép.', basis: 'độ võng / ứng suất / giới hạn đã chọn ở Bước 1 và 5' });
    }
    if (!okLP) {
      warnings.push({ lv: 'bad', text: 'Ứng suất dọc do áp suất P·D/(4t) vượt Sh/2 — tăng chiều ' +
        'dày ống trước khi xét nhịp gối.', basis: 'bài gốc; ASME B31.3 §302.3.5' });
    }
    if (!okSL) {
      warnings.push({ lv: 'bad', text: 'Tổng ứng suất dọc bền vững S_L vượt Sh·W.',
        basis: 'ASME B31.3 §302.3.5' });
    }
    return out;
  }

  root.PTW.calc = { compute, section, atSpan, G };
})(typeof globalThis !== 'undefined' ? globalThis : this);
