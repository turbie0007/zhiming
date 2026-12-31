import {
  STEMS, BRANCHES, STEM_ELEMENTS, BRANCH_ELEMENTS, TEN_GOD_SHORT,
  HIDDEN_STEMS, LUNAR_MONTHS, LUNAR_DAYS,
} from './data.js?v=20261167';
import { periodTable, analyzeInteractions, getTenGod, hourPeriod } from './bazi.js?v=20261167';
import { solarToLunar, tsParts } from './astro.js?v=20261167';
import { GLOSSARY } from './glossary.js?v=20261167';
import { esc } from './ui.js?v=20261167';

const DAY_MS = 86400000;
const mod = (n, m) => ((n % m) + m) % m;

function sexagenary(stem, branch) {
  for (let i = 0; i < 60; i++) if (i % 10 === stem && i % 12 === branch) return i;
  return 0;
}

function kongOf(stem, branch) {
  const idx = sexagenary(stem, branch);
  const start = idx - (idx % 10);
  return BRANCHES[mod(start + 10, 12)] + BRANCHES[mod(start + 11, 12)];
}

function hiddenOf(branch, dayStem) {
  return HIDDEN_STEMS[branch].map((s) => ({
    char: STEMS[s],
    god: getTenGod(dayStem, s),
    short: TEN_GOD_SHORT[getTenGod(dayStem, s)],
  }));
}

function gzHtml(stem, branch, stemChar, branchChar) {
  return `<span class="el-${STEM_ELEMENTS[stem]}">${stemChar}</span><span class="el-${BRANCH_ELEMENTS[branch]}">${branchChar}</span>`;
}

function termAttr(full, terms) {
  if (terms) return ` data-term="${esc(full)}" role="button" tabindex="0"`;
  const g = GLOSSARY[full];
  return g ? ` title="${esc(g.text)}"` : '';
}

export function defaultOnePageSel(chart) {
  const luck = chart.current.luckIndex >= 0 ? chart.current.luckIndex : 0;
  return { luck, year: null, monthIndex: null, dayIndex: null, hourBranch: null };
}

export function resolveOnePage(chart, sel) {
  const steps = chart.luck.steps;
  const s = { ...defaultOnePageSel(chart), ...sel };
  if (!steps[s.luck]) s.luck = 0;
  const step = steps[s.luck];
  const years = step.years.map((y) => y.year);
  if (!years.includes(s.year)) {
    const cur = step.years.find((y) => y.isCurrent);
    s.year = cur ? cur.year : years[0];
    s.monthIndex = null;
    s.dayIndex = null;
    s.hourBranch = null;
  }
  const table = periodTable(chart, s.year);
  const nowTs = chart.current.ts;
  if (s.monthIndex == null || !table.months[s.monthIndex] || !table.months[s.monthIndex].days.length) {
    const idx = table.months.findIndex((mo) => mo.startTs != null && nowTs >= mo.startTs && nowTs < mo.endTs);
    s.monthIndex = idx >= 0 ? idx : 0;
    s.dayIndex = null;
    s.hourBranch = null;
  }
  const month = table.months[s.monthIndex];
  const todayTs = Math.floor(nowTs / DAY_MS) * DAY_MS;
  if (s.dayIndex == null || !month.days[s.dayIndex]) {
    const idx = month.days.findIndex((d) => d.ts === todayTs);
    s.dayIndex = idx >= 0 ? idx : 0;
    s.hourBranch = null;
  }
  const day = month.days[s.dayIndex] || null;
  const hours = day ? BRANCHES.map((_, i) => hourPeriod(chart, day.stem, i)) : [];
  if (day && (s.hourBranch == null || !hours[s.hourBranch])) {
    s.hourBranch = day.ts === todayTs ? Math.floor(((new Date(nowTs).getUTCHours() + 1) % 24) / 2) : 0;
  }
  return { sel: s, step, table, year: table.year, month, day, hours, hour: day ? hours[s.hourBranch] : null };
}

export function shiftOnePage(chart, sel, act, value) {
  const r = resolveOnePage(chart, sel);
  const base = { ...r.sel };
  if (act === 'luck') return { ...base, luck: value, year: null, monthIndex: null, dayIndex: null, hourBranch: null };
  if (act === 'year') return { ...base, year: value, monthIndex: null, dayIndex: null, hourBranch: null };
  if (act === 'month') return { ...base, monthIndex: value, dayIndex: null, hourBranch: null };
  if (act === 'day') return { ...base, dayIndex: value, hourBranch: null };
  if (act === 'hour') return { ...base, hourBranch: value };
  return base;
}

function periodColumn(source, p, lines, dayStem) {
  return {
    source,
    stem: p.stem,
    branch: p.branch,
    stemChar: p.stemChar,
    branchChar: p.branchChar,
    god: TEN_GOD_SHORT[p.tenGod] || p.tenGod,
    godFull: p.tenGod,
    master: false,
    hidden: hiddenOf(p.branch, dayStem),
    kong: kongOf(p.stem, p.branch),
    lines,
  };
}

function pillarColumn(source, p, gender) {
  const master = p.tenGod === '日主';
  return {
    source,
    stem: p.stem,
    branch: p.branch,
    stemChar: p.stemChar,
    branchChar: p.branchChar,
    god: master ? (gender === 'male' ? '元男' : '元女') : TEN_GOD_SHORT[p.tenGod],
    godFull: p.tenGod,
    master,
    hidden: p.hidden.map((h) => ({ char: h.char, god: h.god, short: TEN_GOD_SHORT[h.god] })),
    kong: kongOf(p.stem, p.branch),
    lines: null,
  };
}

function stemCell(c, terms) {
  if (!c) return '<div class="op-stem"><span class="op-glyph op-muted">—</span></div>';
  const tag = terms ? 'button' : 'sup';
  return `<div class="op-stem"><span class="op-glyph el-${STEM_ELEMENTS[c.stem]}">${c.stemChar}</span>` +
    `<${tag} class="op-god${c.master ? ' is-master' : ''}"${termAttr(c.godFull, terms)}>${c.god}</${tag}></div>`;
}

function branchCell(c, terms) {
  if (!c) return '<div class="op-branch"><span class="op-glyph op-muted">—</span></div>';
  const tag = terms ? 'button' : 'span';
  return `<div class="op-branch" title="藏干 ${c.hidden.map((h) => h.char).join('')}">` +
    `<span class="op-glyph el-${BRANCH_ELEMENTS[c.branch]}">${c.branchChar}</span>` +
    `<span class="op-hidden">${c.hidden.map((h) => `<${tag} class="op-hidden-item"${termAttr(h.god, terms)}>${h.short}</${tag}>`).join('')}</span></div>`;
}

function railCell(act, i, top, gz, sel, extraCls = '') {
  return `<button type="button" class="op-cell${sel ? ' ' + (extraCls || 'is-sel') : ''}" data-op="${act}" data-i="${i}" aria-pressed="${sel}">` +
    `<span class="op-cell-top">${top}</span><span class="op-cell-gz">${gz}</span></button>`;
}

export function onePageMarkup(chart, sel, opts = {}) {
  const terms = !!opts.terms;
  const { sel: s, step, table, year, month, day, hours, hour } = resolveOnePage(chart, sel);
  const dayStem = chart.dayMaster.stem;
  const nowBadge = '<span class="op-now">今</span>';
  const cols = [];

  if (day) {
    const p = tsParts(day.ts);
    const lunar = solarToLunar(p.y, p.m, p.d);
    cols.push(periodColumn('流日', day, [LUNAR_DAYS[lunar.day - 1], `${p.m}月${p.d}日`], dayStem));
  } else {
    cols.push(null);
  }
  const dayParts = day ? tsParts(day.ts) : null;
  const mLunar = dayParts ? solarToLunar(dayParts.y, dayParts.m, dayParts.d) : null;
  const mStart = tsParts(month.startTs);
  cols.push(periodColumn('流月', month, [
    mLunar ? `${mLunar.isLeap ? '閏' : ''}${LUNAR_MONTHS[mLunar.month - 1]}` : '—',
    `${mStart.m}月`,
  ], dayStem));
  cols.push(periodColumn('流年', year, [`${s.year - chart.solarDate.y}歲`, `${s.year}`], dayStem));
  cols.push(periodColumn('大運', step, [`${Math.round(step.startAge)}歲`, `${step.startYear}`], dayStem));
  cols.push(pillarColumn('年柱', chart.pillars.year, chart.input.gender));
  cols.push(pillarColumn('月柱', chart.pillars.month, chart.input.gender));
  cols.push(pillarColumn('日柱', chart.pillars.day, chart.input.gender));
  cols.push(chart.pillars.hour ? pillarColumn('時柱', chart.pillars.hour, chart.input.gender) : null);

  const heads = ['日期', '流日', '流月', '流年', '大運', '年柱', '月柱', '日柱', '時柱'];
  let grid = '<div class="op-grid">';
  grid += heads.map((h, i) => i === 0
    ? `<div class="op-rowlabel">${h}</div>`
    : `<div class="op-colhead${i < 5 ? ' is-period' : ''}">${h}</div>`).join('');
  grid += '<div class="op-rowlabel">歲年</div>' + cols.map((c) => c && c.lines
    ? `<div class="op-age">${c.lines.map((l, i) => `<div class="${i ? 'op-age-2' : ''}">${esc(l)}</div>`).join('')}</div>`
    : '<div class="op-age op-muted">—</div>').join('');
  grid += '<div class="op-rowlabel">天干</div>' + cols.map((c) => stemCell(c, terms)).join('');
  grid += '<div class="op-rowlabel">地支</div>' + cols.map((c) => branchCell(c, terms)).join('');
  grid += '<div class="op-rowlabel">空亡</div>' + cols.map((c) => `<div class="op-kong">${c ? c.kong : '—'}</div>`).join('');
  grid += '</div>';

  let rails = '<div class="op-rail"><div class="op-rail-label">大運</div><div class="op-rail-cells cols-10" role="group" aria-label="大運，使用左右方向鍵切換">' +
    chart.luck.steps.map((st, i) => railCell('luck', i,
      `${Math.round(st.startAge)}歲 <b>${st.startYear}</b>${i === chart.current.luckIndex ? nowBadge : ''}`,
      gzHtml(st.stem, st.branch, st.stemChar, st.branchChar), i === s.luck)).join('') +
    '</div></div>';

  rails += '<div class="op-rail"><div class="op-rail-label">流年</div><div class="op-rail-cells cols-10" role="group" aria-label="流年，使用左右方向鍵切換">' +
    step.years.map((y) => railCell('year', y.year,
      `${y.year}${y.isCurrent ? nowBadge : ''}`,
      gzHtml(y.stem, y.branch, y.stemChar, y.branchChar), y.year === s.year)).join('') +
    '</div></div>';

  rails += '<div class="op-rail"><div class="op-rail-label">節氣</div><div class="op-rail-cells cols-12" role="group" aria-label="節氣，使用左右方向鍵切換">' +
    table.months.map((m, i) => {
      const t = tsParts(m.startTs);
      return `<button type="button" class="op-cell${i === s.monthIndex ? ' is-sel-jie' : ''}" data-op="month" data-i="${i}" aria-pressed="${i === s.monthIndex}">` +
        `<span class="op-cell-jie">${m.name}</span><span class="op-cell-top">${t.m}/${t.d}</span></button>`;
    }).join('') +
    '</div></div>';

  rails += '<div class="op-rail"><div class="op-rail-label">流月</div><div class="op-rail-cells cols-12" role="group" aria-label="流月，使用左右方向鍵切換">' +
    table.months.map((m, i) => railCell('month', i,
      TEN_GOD_SHORT[m.tenGod] || '', gzHtml(m.stem, m.branch, m.stemChar, m.branchChar), i === s.monthIndex)).join('') +
    '</div></div>';

  rails += '<div class="op-rail"><div class="op-rail-label">流日</div><div class="op-days" role="group" aria-label="流日，使用左右方向鍵切換">' +
    (month.days.length
      ? month.days.map((d, i) => railCell('day', i, `${d.m}/${d.d}${d.ts === Math.floor(chart.current.ts / DAY_MS) * DAY_MS ? nowBadge : ''}`,
        gzHtml(d.stem, d.branch, d.stemChar, d.branchChar), i === s.dayIndex)).join('')
      : '<span class="op-none">此月超出節氣資料範圍</span>') +
    '</div></div>';

  if (day) {
    rails += '<div class="op-rail"><div class="op-rail-label">流時</div><div class="op-rail-cells cols-12" role="group" aria-label="流時，使用左右方向鍵切換">' +
      hours.map((h, i) => railCell('hour', i, `${BRANCHES[i]}時`,
        gzHtml(h.stem, h.branch, h.stemChar, h.branchChar), i === s.hourBranch)).join('') +
      '</div></div>';
  }

  const items = cols.filter(Boolean).map((c) => ({ stem: c.stem, branch: c.branch, source: c.source }));
  if (hour) items.push({ stem: hour.stem, branch: hour.branch, source: '流時' });
  const inter = analyzeInteractions(items);
  const chip = (t) => `<span class="op-chip kind-${t.kind}" title="${esc(t.sources.join('、'))}">${esc(t.text)}</span>`;
  const stars = (list) => list.length
    ? list.map((st) => `<${terms ? 'button' : 'span'} class="op-chip is-star"${termAttr(st, terms)}>${esc(st)}</${terms ? 'button' : 'span'}>`).join('')
    : '<span class="op-none">無</span>';
  const note = (label, body) => `<div class="op-note"><div class="op-note-label">${label}</div><div class="op-note-body">${body}</div></div>`;

  const notes = '<div class="op-notes">' +
    note('天干留意', inter.stems.length ? inter.stems.map(chip).join('') : '<span class="op-none">無</span>') +
    note('地支留意', inter.branches.length ? inter.branches.map(chip).join('') : '<span class="op-none">無</span>') +
    note('大運神煞', stars(step.shensha)) +
    note('流年神煞', stars(year.shensha)) +
    note('流月神煞', stars(month.shensha)) +
    note('流日神煞', stars(day ? day.shensha : [])) +
    (hour ? note('流時神煞', stars(hour.shensha)) : '') +
    '</div>';

  return grid + rails + notes;
}

export function centerOnePageDay(root) {
  const strip = root.querySelector('.op-days');
  const sel = strip && strip.querySelector('.is-sel');
  if (strip && sel) strip.scrollLeft = sel.offsetLeft - strip.clientWidth / 2 + sel.clientWidth / 2;
}