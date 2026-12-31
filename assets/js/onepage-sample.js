import { CITIES } from './data.js?v=20261167';
import { computeChart } from './bazi.js?v=20261167';
import { esc } from './ui.js?v=20261167';
import {
  defaultOnePageSel, resolveOnePage, shiftOnePage, onePageMarkup, centerOnePageDay,
} from './onepage.js?v=20261167';

const SAMPLE_INPUT = {
  calendar: 'solar',
  solar: { y: 1975, m: 10, d: 8 },
  time: { h: 18, min: 0 },
  gender: 'male',
  lateZi: true,
  trueSolar: false,
  city: '北京',
};

const $ = (id) => document.getElementById(id);
const board = $('op-board');
const meta = $('op-meta');
const state = { chart: null, sel: null };

function render() {
  const { chart, sel } = state;
  if (!chart) return;
  meta.innerHTML = [
    ['出生', `${chart.solarDate.y}年${chart.solarDate.m}月${chart.solarDate.d}日 ${String(chart.solarDate.h).padStart(2, '0')}:${String(chart.solarDate.min).padStart(2, '0')}`],
    ['農曆', chart.lunarText],
    ['四柱', chart.fourPillarsText],
    ['生肖', chart.animal],
    ['起運', chart.luck.startLabel],
    ['行運', chart.luck.directionLabel],
    ['日主', `${chart.dayMaster.char}${chart.dayMaster.elementLabel}・${chart.dayMaster.strength}`],
  ].map(([k, v]) => `<span class="op-meta-item">${k} <b>${esc(v)}</b></span>`).join('');
  board.innerHTML = onePageMarkup(chart, sel);
  centerOnePageDay(board);
}

function rebuild(input) {
  try {
    state.chart = computeChart(input);
  } catch (err) {
    state.chart = null;
    meta.innerHTML = '';
    board.innerHTML = `<div style="padding:24px;font-size:14px;color:var(--cinnabar);">${esc(err.message || '計算失敗')}</div>`;
    return;
  }
  state.sel = defaultOnePageSel(state.chart);
  render();
}

const citySel = $('f-city');
citySel.innerHTML = CITIES.map((c) => `<option value="${c.name}">${c.name}</option>`).join('');

function readInput() {
  const [y, m, d] = $('f-date').value.split('-').map(Number);
  const tv = $('f-time').value;
  const [h, min] = tv ? tv.split(':').map(Number) : [null, null];
  return {
    calendar: 'solar',
    solar: { y, m, d },
    time: tv ? { h, min } : null,
    gender: $('f-gender').value,
    lateZi: $('f-latezi').checked,
    trueSolar: $('f-truesolar').checked,
    city: citySel.value,
  };
}

function applyInput() {
  const input = readInput();
  if (!input.solar.y || !input.solar.m || !input.solar.d) return;
  citySel.disabled = !input.trueSolar;
  rebuild(input);
}

function loadSample() {
  $('f-date').value = '1975-10-08';
  $('f-time').value = '18:00';
  $('f-gender').value = 'male';
  $('f-latezi').checked = true;
  $('f-truesolar').checked = false;
  citySel.value = '北京';
  citySel.disabled = true;
  applyInput();
}

$('op-form').addEventListener('submit', (e) => e.preventDefault());
$('op-form').addEventListener('input', applyInput);
$('op-form').addEventListener('change', applyInput);
$('f-sample').addEventListener('click', loadSample);
$('f-reset').addEventListener('click', () => {
  if (state.chart) { state.sel = defaultOnePageSel(state.chart); render(); }
});

board.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-op]');
  if (!btn || !state.chart) return;
  state.sel = shiftOnePage(state.chart, state.sel, btn.dataset.op, Number(btn.dataset.i));
  render();
});

const themeBtn = $('f-theme');
function setTheme(mode) {
  document.documentElement.dataset.theme = mode;
  themeBtn.textContent = mode === 'dark' ? '淺色模式' : '深色模式';
  try { localStorage.setItem('zhiming.onepage.theme', mode); } catch { /* private mode */ }
}
themeBtn.addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
let savedTheme = 'light';
try { savedTheme = localStorage.getItem('zhiming.onepage.theme') || 'light'; } catch { /* private mode */ }
setTheme(savedTheme);

loadSample();