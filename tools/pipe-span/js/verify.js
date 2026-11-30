/* Tự kiểm chứng: ví dụ của bài gốc, nghiệm giải tích độc lập, và số liệu sai. */
(function (root) {
  'use strict';
  const D = root.PTW.data;
  const C = root.PTW.calc;
  const SEL = root.PTW.select;

  const IN = 25.4, PSI = 6.894757e-3, LBFT = 1.488164;

  const BASE = { end: 'cont', crit: 'sh4', Dmax: 6.35, Sall: 34.475, fmin: 0, cap: 0, Lchk: 0,
    step: 1, E: 27.7 * D.MSI, Sh: 137.9, W: 1, P: 0, c: 0, rhoP: 7850, rhoF: 1000, test: false,
    ti: 0, rhoI: 0, mI: 0, mX: 0, sched: 'STD', useStress: true };
  const mk = o => Object.assign({}, BASE, o);

  /* Ví dụ bài gốc: 6", A106 Gr.B, t 0,28 in, 400 °F, nước, bảo ôn 10 lb/ft */
  const EX = mk({ D: 6.625 * IN, t: 0.28 * IN, mI: 10 * LBFT, Dmax: 0.25 * IN,
                  Sh: 20000 * PSI, Sall: 5000 * PSI });

  function runVerification() {
    const rows = [];
    const chk = (name, got, want, tol) => rows.push({ name, got, want,
      ok: Math.abs(got - want) <= (tol === undefined ? 1e-3 : tol) });
    const yes = (name, ok) => rows.push({ name, got: ok ? 1 : 0, want: 1, ok: !!ok });

    /* ---- ví dụ bài gốc ---- */
    const r = C.compute(EX);
    chk('Ví dụ bài gốc — I [in⁴]', r.I / Math.pow(IN, 4), 28.14, 0.01);
    chk('Ví dụ bài gốc — Z [in³]', r.Z / Math.pow(IN, 3), 8.495, 0.003);
    chk('Ví dụ bài gốc — ống rỗng [kg/m]', r.mP, 28.26, 0.02);
    chk('Ví dụ bài gốc — nước [kg/m]', r.mF, 18.6, 0.06);
    chk('Ví dụ bài gốc — tổng [lb/ft]', r.m / LBFT, 41.7, 0.2);
    /* Bài gốc ghi ống rỗng 28,26 kg/m = 19,2 lb/ft, đúng ra là 18,99 lb/ft. Hai phép
       dưới lấy đúng w = 41,7 lb/ft của bài để so nhịp. */
    const rw = C.compute(Object.assign({}, EX, { mX: 41.7 * LBFT - r.m }));
    chk('Ví dụ bài gốc — nhịp theo ứng suất, w = 41,7 lb/ft [in]', rw.Ls / IN, 349, 1);
    chk('Ví dụ bài gốc — nhịp theo độ võng, w = 41,7 lb/ft [in]', rw.Ld / IN, 272, 1);
    chk('Ví dụ bài gốc — nhịp cho phép [m]', r.Lallow / 1000, 6.9, 0.05);
    yes('Ví dụ bài gốc — độ võng quyết định', r.gov === 'độ võng');
    chk('Bài gốc: E thép cacbon 400 °F [10⁶ psi]', D.eOf('cs', 204.444) / D.MSI, 27.7, 1e-3);
    chk('Bài gốc: 98 ≈ 384/3,9', 384 / 3.9, 98, 0.5);
    {
      /* bài gốc: 6" Sch 40 nước nhịp 5,2 m võng ≈ 2 mm (có bảo ôn), ≈ 1,5 mm (không) */
      const a = C.compute(Object.assign({}, EX, { Lchk: 5200 }));
      const b = C.compute(Object.assign({}, EX, { Lchk: 5200, mI: 0 }));
      chk('Bài gốc: 6" tại 5,2 m, có bảo ôn — võng [mm]', a.sag, 2, 0.1);
      chk('Bài gốc: 6" tại 5,2 m, không bảo ôn — võng [mm]', b.sag, 1.5, 0.1);
    }

    /* ---- hệ số dầm kiểm bằng tích phân số (phương pháp tải đơn vị) ---- */
    const unitLoad = M0 => {
      const n = 4000, h = 0.5 / n;
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * h;
        sum += (x * (1 - x) / 2 - M0) * (x / 2) * h;
      }
      return 2 * sum;
    };
    chk('Độ võng hai đầu khớp — hệ số ×384', unitLoad(0) * 384, D.ENDS.pinned.kD * 384, 1e-4);
    chk('Độ võng hai đầu ngàm — hệ số ×384', unitLoad(1 / 12) * 384, D.ENDS.fixed.kD * 384, 1e-4);
    yes('Liên tục nằm giữa khớp và ngàm',
        D.ENDS.pinned.kM < D.ENDS.cont.kM && D.ENDS.cont.kM < D.ENDS.fixed.kM &&
        D.ENDS.pinned.kD > D.ENDS.cont.kD && D.ENDS.cont.kD > D.ENDS.fixed.kD);

    /* ---- tính ngược: tại Ld võng phải bằng δ_max, tại Ls ứng suất phải bằng S_all ---- */
    for (const end of ['pinned', 'cont', 'fixed']) {
      const o = Object.assign({}, EX, { end: end });
      const a = C.compute(o);
      const s = C.section(o);
      chk('Tính ngược độ võng — ' + end + ' [mm]', C.atSpan(o, s, a.Ld).sag, o.Dmax, 1e-9);
      chk('Tính ngược ứng suất — ' + end + ' [MPa]', C.atSpan(o, s, a.Ls).Sb, o.Sall, 1e-9);
      const g = C.compute(Object.assign({}, o, { fmin: 12 }));
      chk('Tính ngược tần số — ' + end + ' [Hz]', C.atSpan(o, s, g.Lf).f1, 12, 1e-9);
    }
    {
      /* hai đầu khớp: f₁ = (π/2)·√(5g/(384δ)) — không đi qua E, I, m */
      const o = Object.assign({}, EX, { end: 'pinned', Lchk: 5000 });
      const a = C.compute(o);
      chk('f₁ theo độ võng tĩnh [Hz]', a.f1,
          Math.PI / 2 * Math.sqrt(5 * C.G * 1000 / (384 * a.sag)), 1e-9);
    }

    /* ---- trọng lượng và ăn mòn ---- */
    {
      const s = C.section(mk({ D: 168.3, t: 7.11, ti: 50, rhoI: 120 }));
      chk('Bảo ôn = π(D + b)·b·ρ [kg/m]', s.mI, Math.PI * (168.3 + 50) * 50 * 120e-6, 1e-9);
      const a = C.section(mk({ D: 168.3, t: 7.11, c: 2 }));
      const b = C.section(mk({ D: 168.3, t: 5.11 }));
      chk('Ăn mòn: I của t − c [mm⁴]', a.I, b.I, 1e-3);
      chk('Ăn mòn: trọng lượng vẫn theo ống mới [kg/m]', a.mP,
          C.section(mk({ D: 168.3, t: 7.11 })).mP, 1e-12);
      const t = C.section(mk({ D: 168.3, t: 7.11, rhoF: 0, test: true }));
      chk('Nước thử thay cho khí [kg/m]', t.mF, Math.PI / 4 * 154.08 * 154.08 * 1e-3, 1e-9);
    }

    /* ---- tiêu chí ---- */
    {
      const bp = mk({ crit: 'bp' });
      const a = SEL.inputFor(bp, '3'), b = SEL.inputFor(bp, '4');
      yes('BP: DN 80 chỉ xét 7 mm', a.Dmax === 7 && a.useStress === false);
      yes('BP: DN 100 xét thêm 40 N/mm²', b.useStress === true && b.Sall === 40);
      yes('BP: luôn kể nước thử', SEL.inputFor(mk({ crit: 'bp', rhoF: 0 }), '4').test === true);
      chk('S_all = Sh/4 [MPa]', SEL.inputFor(mk({}), '6').Sall, 137.9 / 4, 1e-12);
      const c1 = C.compute(Object.assign({}, EX, { P: 1, c: 1 }));
      chk('S_LP = P·D/(4·(t − c)) [MPa]', c1.SLP, EX.D / (4 * (EX.t - 1)), 1e-9);
      yes('Cảnh báo S_LP > Sh/2', C.compute(Object.assign({}, EX, { P: 15 })).pass === false);
      yes('Nhịp kiểm tra quá dài phải không đạt', C.compute(Object.assign({}, EX, { Lchk: 8000 })).pass === false);
      yes('Nhịp kiểm tra ngắn phải đạt', C.compute(Object.assign({}, EX, { Lchk: 6000 })).pass === true);
      chk('Làm tròn xuống 0,5 m [mm]', C.compute(Object.assign({}, EX, { step: 500 })).L, 6500, 1e-6);
      chk('Giới hạn dự án 6 m [mm]', C.compute(Object.assign({}, EX, { cap: 6000 })).Lallow, 6000, 1e-9);
    }

    /* ---- bảng ống ---- */
    chk('NPS 12 STD [mm]', D.wallOf('12', 'STD'), 9.53, 1e-9);
    chk('NPS 12 Sch 40 [mm]', D.wallOf('12', '40'), 10.31, 1e-9);
    chk('NPS 6 Sch 40 = STD [mm]', D.wallOf('6', '40'), 7.11, 1e-9);
    yes('NPS 3-1/2 không có Sch 160', D.wallOf('3-1/2', '160') === undefined);
    yes('Mọi NPS đều có D và DN', D.NPS_LIST.every(n => D.OD[n] > 0 && D.DN[n] > 0));

    /* ---- độ nhạy: mỗi thông số đổi bất lợi thì nhịp không được dài ra ---- */
    for (const crit of ['sh4', 'bp', 'custom']) {
      const it = SEL.sensitivity(mk({ crit: crit, mX: 2, ti: 50, rhoI: 120, c: 1 }), '6').items;
      yes('Độ nhạy đúng dấu — ' + crit, it.every(x => x.key === 't' || x.dL <= 1e-9));
    }

    /* ---- số liệu sai phải báo lỗi ---- */
    const rejects = (name, o) => {
      let threw = false;
      try { C.compute(Object.assign({}, EX, o)); } catch (e) { threw = true; }
      yes('Từ chối ' + name, threw);
    };
    rejects('thiếu Sh', { Sh: NaN });
    rejects('thiếu E', { E: NaN });
    rejects('δ_max = 0', { Dmax: 0 });
    rejects('S_all để trống', { Sall: NaN });
    rejects('W > 1', { W: 1.1 });
    rejects('c ≥ t', { c: 8 });
    rejects('c âm', { c: -1 });
    rejects('P để trống', { P: NaN });
    rejects('ρ lưu chất âm', { rhoF: -1 });
    rejects('bảo ôn để trống', { ti: NaN });
    rejects('E ngoài bảng (500 °C)', { E: D.eOf('cs', 500) });
    return rows;
  }

  root.PTW.verify = { runVerification };
})(typeof globalThis !== 'undefined' ? globalThis : this);
