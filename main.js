const TR = {
  Uф_nom_1: 220, // номинальное фазное напряжение первичной обмотки, В
  Uф_nom_2: 127, // номинальное фазное напряжение вторичной обмотки, В
  I0ф_nom: 2.0, // фазный ток ХХ при номинале, А
  P0_nom: 200, // полные потери ХХ (3 фазы), Вт
};

// Активная схема
let currentScheme = 'YY';

/ ===== ФИЗИЧЕСКИЕ МОДЕЛИ ===== /
// Номинальное линейное напряжение первичной стороны в зависимости от схемы
function getUnomLine() {
  if (currentScheme[0] === 'Y') return TR.Uф_nom_1 * Math.sqrt(3); // 380 В
  return TR.Uф_nom_1; // Δ: 220 В
}

// Коэффициент трансформации линейный
function getKline() {
  const s = currentScheme;
  const kph = TR.Uф_nom_1 / TR.Uф_nom_2;
  if (s === 'YY') return kph; // Uл1/Uл2 = kф
  if (s === 'YD') return kph * Math.sqrt(3); // первичка Y умножает фазное на √3
  if (s === 'DY') return kph / Math.sqrt(3); // первичка Δ
  return kph;
}

// Нелинейная характеристика намагничивания
// I0ф(u) где u = U1ф/U1ф_nom
function I0_phase(u) {
  if (u <= 0) return 0;
// линейный участок + насыщение (5-я степень)
  return TR.I0ф_nom * (0.22 * u + 0.78 * Math.pow(u, 5));
}

// Потери в стали ≈ B² (≈ U²) с лёгким ростом при насыщении
function P0_total(u) {
  if (u <= 0) return 0;
  return TR.P0_nom * (0.92 * u * u + 0.08 * Math.pow(u, 4));
}

/ ===== ОСНОВНОЙ РАСЧЁТ ===== /
function calculate(U1L) {
  const UnomL = getUnomLine();
// фазное напряжение первичной обмотки
  let U1F;
  if (currentScheme[0] === 'Y') U1F = U1L / Math.sqrt(3);
  else U1F = U1L;

  const u = U1F / TR.Uф_nom_1;
  const I0F = I0_phase(u);

// линейный ток
  let I0L;
  if (currentScheme[0] === 'Y') I0L = I0F;
  else I0L = I0F * Math.sqrt(3);

  const P0 = P0_total(u);

// Параметры намагничивающего контура (на фазу)
  let R0 = 0, X0 = 0, Z0 = 0, cosphi = 0, Ia = 0, Im = 0;
  if (I0F > 1e-6 && U1F > 1e-6) {
    Z0 = U1F / I0F;
    R0 = P0 / (3 * I0F * I0F);
    if (Z0 > R0) X0 = Math.sqrt(Z0*Z0 - R0*R0);
    cosphi = P0 / (3 * U1F * I0F);
    if (cosphi > 1) cosphi = 1;
    Ia = I0F * cosphi;
    Im = Math.sqrt(Math.max(0, I0F * I0F - Ia * Ia));
  }

  return { U1L, U1F, I0F, I0L, P0, R0, X0, Z0, cosphi, Ia, Im, k: getKline(), UnomL };
}

/ ===== ОБНОВЛЕНИЕ ИНТЕРФЕЙСА ===== /
const $ = id => document.getElementById(id);

function updateDisplays() {
  const UnomL = getUnomLine();
  const sliderVal = parseFloat($('uSlider').value); // 0..100, где 100 = Uном
// позволяем разгон до 1.1·Uном (тогда максимум 110)
  $('uSlider').max = 110;
  const U1L = UnomL * sliderVal / 100;
  $('uVal').textContent = U1L.toFixed(1) + ' В (' + (sliderVal/100).toFixed(2) + '·Uном)';

  $('warnBox').classList.toggle('show', sliderVal > 100);

  const r = calculate(U1L);
  $('d_U1L').textContent = r.U1L.toFixed(1);
  $('d_U1F').textContent = r.U1F.toFixed(1);
  $('d_I0L').textContent = r.I0L.toFixed(3);
  $('d_I0F').textContent = r.I0F.toFixed(3);
  $('d_P0').textContent = r.P0.toFixed(1);
  $('d_cos').textContent = r.cosphi.toFixed(3);

  $('c_R0').textContent = r.R0.toFixed(2) + ' Ом';
  $('c_X0').textContent = r.X0.toFixed(2) + ' Ом';
  $('c_Z0').textContent = r.Z0.toFixed(2) + ' Ом';
  $('c_kL').textContent = r.k.toFixed(3);
  $('c_Ia').textContent = r.Ia.toFixed(3) + ' А';
  $('c_Im').textContent = r.Im.toFixed(3) + ' А';

  drawChart(sliderVal);
  updateSchemeDiagram();
}

/* ===== СХЕМА СОЕДИНЕНИЯ (SVG) ===== */
function updateSchemeDiagram() {
  const s = currentScheme;
  const prim = s[0], sec = s[1];
  const Y = `<svg width="80" height="80" viewBox="0 0 100 100">
        <line x1="50" y1="50" x2="50" y2="10" stroke="#4ade80" stroke-width="3"/>
        <line x1="50" y1="50" x2="15" y2="80" stroke="#4ade80" stroke-width="3"/>
        <line x1="50" y1="50" x2="85" y2="80" stroke="#4ade80" stroke-width="3"/>
        <circle cx="50" cy="50" r="4" fill="#4ade80"/>
      </svg>`;
  const D = `<svg width="80" height="80" viewBox="0 0 100 100">
        <polygon points="50,15 15,80 85,80" fill="none" stroke="#60a5fa" stroke-width="3"/>
      </svg>`;
  const get = c => c === 'Y' ? Y : D;
  $('schemeDiagram').innerHTML = `
      <div style="display:flex; justify-content:space-around; align-items:center;">
        <div>
          <div style="color:var(--muted); font-size:12px;">Первичная (ВН)</div>
          ${get(prim)}
          <div style="color:var(--accent); font-weight:bold;">${prim === 'Y' ? 'Звезда' : 'Треугольник'}</div>
        </div>
        <div style="font-size:24px; color:var(--muted);">→</div>
        <div>
          <div style="color:var(--muted); font-size:12px;">Вторичная (НН)</div>
          ${get(sec)}
          <div style="color:var(--accent); font-weight:bold;">${sec === 'Y' ? 'Звезда' : 'Треугольник'}</div>
        </div>
      </div>
      <div style="margin-top:8px; color:var(--muted); font-size:13px;">
        Uном.лин = <b style="color:var(--accent2)">${getUnomLine().toFixed(0)} В</b> &nbsp;|&nbsp;
        k = <b style="color:var(--accent2)">${getKline().toFixed(3)}</b>
      </div>
    `;
}

/* ===== ГРАФИК ===== */
const cv = $('chart');
const ctx = cv.getContext('2d');

function resizeCanvas() {
  cv.width = cv.clientWidth;
  cv.height = 320;
}
window.addEventListener('resize', () => { resizeCanvas(); drawChart(parseFloat($('uSlider').value)); });

function drawChart(currentSliderVal) {
  resizeCanvas();
  const W = cv.width, H = cv.height;
  const pad = { l: 60, r: 20, t: 20, b: 40 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;

  ctx.fillStyle = '#0a0f1a';
  ctx.fillRect(0, 0, W, H);

  // Точки кривой намагничивания для текущей схемы
  const UnomL = getUnomLine();
  const points = [];
  let maxI = 0;
  for (let i = 0; i <= 110; i++) {
    const U1L = UnomL * i / 100;
    const r = calculate(U1L);
    points.push({ u: U1L, i: r.I0L });
    if (r.I0L > maxI) maxI = r.I0L;
  }
  const maxU = UnomL * 1.1;
  if (maxI < 0.01) maxI = 0.01;

  // Сетка
  ctx.strokeStyle = '#1e2a44';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px monospace';
  for (let g = 0; g <= 10; g++) {
    // вертикальные
    const x = pad.l + plotW * g / 10;
    ctx.beginPath(); ctx.moveTo(x, pad.t); ctx.lineTo(x, pad.t + plotH); ctx.stroke();
    const uLabel = (maxU * g / 10).toFixed(0);
    ctx.fillText(uLabel, x - 10, H - pad.b + 16);
    // горизонтальные
    const y = pad.t + plotH * g / 10;
    ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + plotW, y); ctx.stroke();
    const iLabel = (maxI * (10 - g) / 10).toFixed(2);
    ctx.fillText(iLabel, 8, y + 4);
  }

  // Оси
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t);
  ctx.lineTo(pad.l, pad.t + plotH);
  ctx.lineTo(pad.l + plotW, pad.t + plotH);
  ctx.stroke();

  // Подписи осей
  ctx.fillStyle = '#60a5fa';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('U₁л, В', W - pad.r - 50, H - 8);
  ctx.save();
  ctx.translate(15, pad.t + 20);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('I₀л, А', -40, 0);
  ctx.restore();

  // Линия Uном (вертикальная)
  const xNom = pad.l + plotW * UnomL / maxU;
  ctx.strokeStyle = '#f59e0b';
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(xNom, pad.t);
  ctx.lineTo(xNom, pad.t + plotH);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#f59e0b';
  ctx.font = '12px sans-serif';
  ctx.fillText('Uном', xNom + 4, pad.t + 14);

  // Кривая
  ctx.strokeStyle = '#4ade80';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  points.forEach((p, idx) => {
    const x = pad.l + plotW * p.u / maxU;
    const y = pad.t + plotH * (1 - p.i / maxI);
    if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Текущая точка
  const curU = UnomL * currentSliderVal / 100;
  const curI = calculate(curU).I0L;
  const cx = pad.l + plotW * curU / maxU;
  const cy = pad.t + plotH * (1 - curI / maxI);
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath(); ctx.arc(cx, cy, 7, 0, 2 * Math.PI); ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2; ctx.stroke();

  // Заголовок
  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`Схема ${currentScheme[0]}/${currentScheme[1]}  |  U=${curU.toFixed(1)} В  I₀=${curI.toFixed(3)} А`, pad.l + 10, pad.t + 14);
}

/* ===== ТАБЛИЦА И ВЫВОДЫ ===== */
function buildTable() {
  const schemes = ['YY', 'YD', 'DY'];
  const saved = currentScheme;
  const rows = [];
  schemes.forEach(s => {
    currentScheme = s;
    const UnomL = getUnomLine();
    const r = calculate(UnomL);
    rows.push({ s, ...r });
  });
  currentScheme = saved;

  const tbody = $('tableBody');
  tbody.innerHTML = '';
  rows.forEach(r => {
    const label = r.s === 'YY' ? 'Y / Y' : r.s === 'YD' ? 'Y / Δ' : 'Δ / Y';
    tbody.innerHTML += `<tr>
        <td><b style="color:var(--accent2)">${label}</b></td>
        <td>${r.U1L.toFixed(1)}</td>
        <td>${r.U1F.toFixed(1)}</td>
        <td>${r.I0F.toFixed(3)}</td>
        <td>${r.I0L.toFixed(3)}</td>
        <td>${r.P0.toFixed(1)}</td>
        <td>${r.R0.toFixed(2)}</td>
        <td>${r.X0.toFixed(2)}</td>
        <td>${r.k.toFixed(3)}</td>
        <td>${r.cosphi.toFixed(3)}</td>
      </tr>`;
  });

  // Выводы
  const pYY = rows[0].P0, pYD = rows[1].P0, pDY = rows[2].P0;
  $('conclusion').innerHTML = `
      <b>📝 Выводы по результатам опыта холостого хода:</b><br><br>
      <b>1. Параметры намагничивающего контура.</b> При номинальном напряжении вычислены сопротивления:
      R₀ характеризует потери в стали (гистерезис + вихревые токи),
      X₀ — намагничивающую способность сердечника. Так как I₀ ≪ I₁ном, ток ХХ имеет
      <b>преимущественно реактивный характер</b> (Iμ ≫ Iₐ, cos φ₀ ≈ ${rows[0].cosphi.toFixed(2)}).<br><br>

      <b>2. Коэффициент трансформации.</b> Фазный коэффициент k_ф = ${(TR.Uф_nom_1/TR.Uф_nom_2).toFixed(3)} одинаков для всех схем,
      но <b>линейный k_л зависит от схемы соединения</b>:<br>
      &nbsp;&nbsp;• Y/Y: k_л = k_ф = ${rows[0].k.toFixed(3)}<br>
      &nbsp;&nbsp;• Y/Δ: k_л = k_ф·√3 = ${rows[1].k.toFixed(3)}<br>
      &nbsp;&nbsp;• Δ/Y: k_л = k_ф/√3 = ${rows[2].k.toFixed(3)}<br><br>

      <b>3. Зависимость потерь в стали от схемы соединения.</b><br>
      P₀(Y/Y) = ${pYY.toFixed(1)} Вт,&nbsp;
      P₀(Y/Δ) = ${pYD.toFixed(1)} Вт,&nbsp;
      P₀(Δ/Y) = ${pDY.toFixed(1)} Вт.<br>
      Потери в стали определяются <b>магнитной индукцией</b>, а та — <b>фазным напряжением</b> обмотки.
      При одинаковом линейном Uном.л потери практически совпадают для схем с одинаковой
      первичной обмоткой, поскольку при правильно выбранных номинальных значениях фазное напряжение
      на стержнях одинаково. Разница в значениях I₀л обусловлена тем, что в схеме Δ линейный ток в √3 раз
      больше фазного (I₀л = √3·I₀ф), а в схеме Y они равны.<br><br>

      <b>4. Нелинейность характеристики.</b> График I₀ = f(U₁) нелинеен из-за <b>насыщения магнитопровода</b>.
      При U₁ > Uном ток ХХ возрастает резко (в разы), что недопустимо в эксплуатации —
      перегрев обмоток и резкий рост потерь в стали.<br><br>

      <b>5. Активная и реактивная составляющие тока ХХ</b> (для текущей схемы при Uном):<br>
      Iₐ = I₀·cos φ₀ = ${rows.find(r=>r.s===currentScheme).Ia.toFixed(3)} А (создаёт потери в стали),<br>
      Iμ = I₀·sin φ₀ = ${rows.find(r=>r.s===currentScheme).Im.toFixed(3)} А (создаёт основной магнитный поток).
    `;
}

/* ===== ОБРАБОТЧИКИ СОБЫТИЙ ===== */
document.querySelectorAll('.scheme-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.scheme-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentScheme = btn.dataset.scheme;
    updateDisplays();
  });
});

$('uSlider').addEventListener('input', updateDisplays);
$('btnTable').addEventListener('click', buildTable);

/* ===== ИНИЦИАЛИЗАЦИЯ ===== */
window.addEventListener('load', () => {
  updateDisplays();
  buildTable();
});
