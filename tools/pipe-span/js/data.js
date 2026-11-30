/* Dữ liệu tra cứu của công cụ nhịp gối đỡ ống.

   SRC = bài "Allowable Pipe Support Span Calculation", piping-world.com.
   Mọi trị ngoài bài đó đều ghi rõ nguồn riêng. Tất cả đều sửa tay được và phải
   đối chiếu bản tiêu chuẩn mà dự án áp dụng. */
(function (root) {
  'use strict';

  const SRC = {
    title: 'Allowable Pipe Support Span Calculation — piping-world.com',
    url: 'https://www.piping-world.com/allowable-pipe-support-span-calculation'
  };

  /* ---------------- kích thước ống [mm], B36.10M / B36.19M ---------------- */
  const OD = {
    '1/2': 21.3, '3/4': 26.7, '1': 33.4, '1-1/4': 42.2, '1-1/2': 48.3,
    '2': 60.3, '2-1/2': 73.0, '3': 88.9, '3-1/2': 101.6, '4': 114.3,
    '5': 141.3, '6': 168.3, '8': 219.1, '10': 273.0, '12': 323.8,
    '14': 355.6, '16': 406.4, '18': 457.2, '20': 508.0, '24': 609.6
  };

  const DN = {
    '1/2': 15, '3/4': 20, '1': 25, '1-1/4': 32, '1-1/2': 40, '2': 50,
    '2-1/2': 65, '3': 80, '3-1/2': 90, '4': 100, '5': 125, '6': 150,
    '8': 200, '10': 250, '12': 300, '14': 350, '16': 400, '18': 450,
    '20': 500, '24': 600
  };

  const WALL = {
    //         5S     10S    40S/STD/40        80S/XS/80      160     XXS
    '1/2':   { '5S': 1.65, '10S': 2.11, 'STD/40': 2.77,  'XS/80': 3.73,  '160': 4.78,  'XXS': 7.47 },
    '3/4':   { '5S': 1.65, '10S': 2.11, 'STD/40': 2.87,  'XS/80': 3.91,  '160': 5.56,  'XXS': 7.82 },
    '1':     { '5S': 1.65, '10S': 2.77, 'STD/40': 3.38,  'XS/80': 4.55,  '160': 6.35,  'XXS': 9.09 },
    '1-1/4': { '5S': 1.65, '10S': 2.77, 'STD/40': 3.56,  'XS/80': 4.85,  '160': 6.35,  'XXS': 9.70 },
    '1-1/2': { '5S': 1.65, '10S': 2.77, 'STD/40': 3.68,  'XS/80': 5.08,  '160': 7.14,  'XXS': 10.15 },
    '2':     { '5S': 1.65, '10S': 2.77, 'STD/40': 3.91,  'XS/80': 5.54,  '160': 8.74,  'XXS': 11.07 },
    '2-1/2': { '5S': 2.11, '10S': 3.05, 'STD/40': 5.16,  'XS/80': 7.01,  '160': 9.53,  'XXS': 14.02 },
    '3':     { '5S': 2.11, '10S': 3.05, 'STD/40': 5.49,  'XS/80': 7.62,  '160': 11.13, 'XXS': 15.24 },
    '3-1/2': { '5S': 2.11, '10S': 3.05, 'STD/40': 5.74,  'XS/80': 8.08 },
    '4':     { '5S': 2.11, '10S': 3.05, 'STD/40': 6.02,  'XS/80': 8.56,  '160': 13.49, 'XXS': 17.12 },
    '5':     { '5S': 2.77, '10S': 3.40, 'STD/40': 6.55,  'XS/80': 9.53,  '160': 15.88, 'XXS': 19.05 },
    '6':     { '5S': 2.77, '10S': 3.40, 'STD/40': 7.11,  'XS/80': 10.97, '160': 18.26, 'XXS': 21.95 },
    '8':     { '5S': 2.77, '10S': 3.76, 'STD/40': 8.18,  'XS/80': 12.70, '160': 23.01, 'XXS': 22.23 },
    '10':    { '5S': 3.40, '10S': 4.19, 'STD/40': 9.27,  'XS': 12.70, '80': 15.09, '160': 28.58, 'XXS': 25.40 },
    '12':    { '5S': 3.96, '10S': 4.57, 'STD': 9.53, '40': 10.31, 'XS': 12.70, '80': 17.48, '160': 33.32, 'XXS': 25.40 },
    '14':    { '10S': 4.78, 'STD': 9.53, '40': 11.13, 'XS': 12.70, '80': 19.05, '160': 35.71 },
    '16':    { '10S': 4.78, 'STD': 9.53, '40': 12.70, 'XS': 12.70, '80': 21.44, '160': 40.49 },
    '18':    { '10S': 4.78, 'STD': 9.53, '40': 14.27, 'XS': 12.70, '80': 23.83, '160': 45.24 },
    '20':    { '10S': 5.54, 'STD': 9.53, '40': 15.09, 'XS': 12.70, '80': 26.19, '160': 50.01 },
    '24':    { '10S': 6.35, 'STD': 9.53, '40': 17.48, 'XS': 12.70, '80': 30.96, '160': 59.54 }
  };

  /* Object.keys() đưa các key dạng số lên trước nên phải liệt kê tường minh */
  const NPS_LIST = ['1/2', '3/4', '1', '1-1/4', '1-1/2', '2', '2-1/2', '3',
                    '3-1/2', '4', '5', '6', '8', '10', '12', '14', '16', '18',
                    '20', '24'];

  /* Tên schedule người dùng chọn → các cột có thể chứa nó trong bảng WALL */
  const SCHEDULES = {
    '5S': ['5S'], '10S': ['10S'], 'STD': ['STD', 'STD/40'], '40': ['40', 'STD/40'],
    'XS': ['XS', 'XS/80'], '80': ['80', 'XS/80'], '160': ['160'], 'XXS': ['XXS']
  };
  function wallOf(nps, sched) {
    const w = WALL[nps] || {};
    for (const k of (SCHEDULES[sched] || [])) if (w[k] !== undefined) return w[k];
    return undefined;
  }

  /* ---------------- điều kiện gối ----------------
     M = w·L²/kM ;  δ = kD·w·L⁴/(E·I) ;  f₁ = λ/(2π)·√(EI/m)/L² */
  const ENDS = {
    cont: { label: 'Ống liên tục nhiều nhịp — gần đúng (mặc định của bài gốc)',
      kM: 10, kD: 3.9 / 384, lam: Math.PI * Math.PI,
      M: 'M = w·L²/10', d: 'δ = 3,9·w·L⁴/(384·E·I)',
      Ls: 'L ≤ √(10·S_all·Z/w)', Ld: 'L ≤ (98,46·E·I·δ_max/w)^¼',
      note: 'Trung gian giữa khớp và ngàm, dùng cho tuyến nhiều nhịp gần bằng nhau. Tuyến ' +
            'chỉ có 2 nhịp bằng nhau thì mô men tại gối giữa là w·L²/8 — khi đó chọn ' +
            '"hai đầu khớp".' },
    pinned: { label: 'Nhịp đơn — hai đầu khớp',
      kM: 8, kD: 5 / 384, lam: Math.PI * Math.PI,
      M: 'M = w·L²/8', d: 'δ = 5·w·L⁴/(384·E·I)',
      Ls: 'L ≤ √(8·S_all·Z/w)', Ld: 'L ≤ (76,8·E·I·δ_max/w)^¼',
      note: 'Cận thiên về an toàn: nhịp đứng riêng hoặc nhịp biên có đầu tự do xoay.' },
    fixed: { label: 'Hai đầu ngàm — chặn xoay hoàn toàn',
      kM: 12, kD: 1 / 384, lam: 22.373,
      M: 'M = w·L²/12', d: 'δ = w·L⁴/(384·E·I)',
      Ls: 'L ≤ √(12·S_all·Z/w)', Ld: 'L ≤ (384·E·I·δ_max/w)^¼',
      note: 'Cận trên lý thuyết. Gối đỡ ống thông thường không chặn được góc xoay — chỉ dùng ' +
            'khi hai đầu thật sự ngàm.' }
  };

  /* ---------------- tiêu chí giới hạn ---------------- */
  const CRITERIA = {
    sh4: { label: 'Bài gốc / B31.3: S_all = Sh/4, độ võng tự nhập',
      note: 'Ứng suất dọc do áp suất giữ trong Sh/2; nửa còn lại dành cho tải bền vững khác, ' +
            'trong đó trọng lượng lấy Sh/4. Độ võng thường dùng 6,35–12,5 mm (¼–½ in).' },
    bp: { label: 'Hướng dẫn BP: 7 mm, và 40 N/mm² với DN ≥ 100',
      Dmax: 7, Sall: 40, dnStress: 100,
      note: 'DN 25–80: độ võng do toàn bộ trọng lượng bản thân ≤ 7 mm. DN ≥ 100: lấy nhịp nhỏ ' +
            'hơn giữa 7 mm và 40 N/mm². Trọng lượng gồm cả nước thử, lưu chất và bảo ôn. ' +
            'Cỡ nhỏ hơn DN 25 nằm ngoài hướng dẫn, công cụ áp dụng như DN 25–80.' },
    custom: { label: 'Tự nhập S_all và độ võng',
      note: 'S_all và δ_max theo yêu cầu của chủ đầu tư / đặc tính kỹ thuật dự án.' }
  };

  /* ---------------- lưu chất ---------------- */
  const FLUIDS = [
    { id: 'water', rho: 1000, label: 'Nước — 1000 kg/m³' },
    { id: 'gas', rho: 0, label: 'Khí / hơi — bỏ qua khối lượng' },
    { id: 'lng', rho: 450, label: 'LNG — ≈ 450 kg/m³ (tham khảo)' },
    { id: 'custom', rho: null, label: 'Tự nhập khối lượng riêng' }
  ];

  const INSUL = [
    { id: 'none', label: 'Không bảo ôn' },
    { id: 'layer', label: 'Theo chiều dày và khối lượng riêng' },
    { id: 'kgm', label: 'Nhập thẳng kg/m' }
  ];

  /* ---------------- mô đun đàn hồi E ----------------
     [°F, 10⁶ psi]. Trị 27,7 tại 400 °F của thép cacbon trùng với ví dụ bài gốc
     (B31.3 Bảng C-6). Các trị khác: engineeringtoolbox.com d_773, bảng B31.1-1995.
     Dưới 70 °F lấy E tại 70 °F (E thật lớn hơn → thiên về an toàn). */
  const E_TABLE = {
    cs: [[70, 29.5], [200, 28.8], [300, 28.3], [400, 27.7], [500, 27.3], [600, 26.7],
         [700, 25.5], [800, 24.2]],
    ss: [[70, 28.3], [200, 27.6], [300, 27.0], [400, 26.5], [500, 25.8], [600, 25.3],
         [700, 24.8], [800, 24.1]]
  };
  const MSI = 6894.757;                       // 10⁶ psi → MPa
  const E_SRC = 'B31.3 Bảng C-6 (bản cũ, nội suy) — đối chiếu bản dự án áp dụng';
  function eOf(group, tC) {
    const tb = E_TABLE[group];
    if (!tb || !isFinite(tC)) return NaN;
    const f = tC * 9 / 5 + 32;
    if (f <= tb[0][0]) return tb[0][1] * MSI;
    for (let i = 1; i < tb.length; i++) {
      if (f <= tb[i][0]) {
        const [x0, y0] = tb[i - 1], [x1, y1] = tb[i];
        return (y0 + (y1 - y0) * (f - x0) / (x1 - x0)) * MSI;
      }
    }
    return NaN;                               // ngoài bảng: người dùng phải tự nhập
  }

  /* ---------------- vật liệu ----------------
     Sh là bảng tra có bản quyền và đổi theo nhiệt độ: chỉ điền sẵn trị có nguồn,
     còn lại người dùng nhập, công cụ nhớ theo vật liệu trong trình duyệt. */
  const SRC_A106 = 'bài gốc: 20 000 psi, A106 Gr.B tại 400 °F (204 °C) — đối chiếu B31.3 Bảng A-1';
  const SRC_304 = 'từ hồ sơ tính toán đã duyệt — cần đối chiếu B31.3 Bảng A-1 theo nhiệt độ';
  const MATERIALS = [
    { id: 'a106b', g: 'cs', name: 'ASTM A106 Gr.B', Sh: 137.9, src: SRC_A106 },
    { id: 'a53b', g: 'cs', name: 'ASTM A53 Gr.B' },
    { id: 'a333_6', g: 'cs', name: 'ASTM A333 Gr.6' },
    { id: 'api5l_b', g: 'cs', name: 'API 5L Gr.B' },
    { id: 'api5l_x42', g: 'cs', name: 'API 5L X42' },
    { id: 'a312_304', g: 'ss', name: 'ASTM A312 TP304', Sh: 138, src: SRC_304 },
    { id: 'a312_304l', g: 'ss', name: 'ASTM A312 TP304L' },
    { id: 'a312_316', g: 'ss', name: 'ASTM A312 TP316' },
    { id: 'a312_316l', g: 'ss', name: 'ASTM A312 TP316L' },
    { id: 'other', g: null, name: 'Vật liệu khác (tự nhập E, Sh)' }
  ];
  const matById = id => MATERIALS.find(m => m.id === id);
  const RHO = { cs: 7850, ss: 8000 };         // kg/m³

  /* ---------------- nhịp gợi ý để so sánh ----------------
     ASME B31.1 Bảng 121.5 [m]: [nước, hơi / khí]. Đọc qua nguồn thứ cấp
     (whatispiping.com/pipe-support-span). NPS 6 nước 5,2 m trùng trị MSS SP-58
     Bảng 4 mà bài gốc dẫn. Chỉ để so sánh, không tham gia tính toán. */
  const SUGGESTED = {
    '1': [2.1, 2.7], '2': [3.0, 4.0], '3': [3.7, 4.6], '4': [4.3, 5.2],
    '6': [5.2, 6.4], '8': [5.8, 7.3], '12': [7.0, 9.1], '16': [8.2, 10.7],
    '20': [9.1, 11.9], '24': [9.8, 12.8]
  };
  const SUGGESTED_REF = 'ASME B31.1 Bảng 121.5 (nguồn thứ cấp), MSS SP-58 Bảng 4';

  root.PTW = root.PTW || {};
  root.PTW.data = {
    SRC, OD, DN, WALL, NPS_LIST, SCHEDULES, wallOf, ENDS, CRITERIA, FLUIDS, INSUL,
    E_SRC, eOf, MSI, MATERIALS, matById, RHO, SUGGESTED, SUGGESTED_REF
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
