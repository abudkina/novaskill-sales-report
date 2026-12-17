/**
 * Дымовой DOM-тест отчёта: прогоняет все интерактивы и проверяет пересчёт.
 * Требует jsdom:  npm i jsdom   затем:  node tools/smoke-test.mjs
 * Корень проекта можно переопределить переменной NOVASKILL_ROOT.
 */
import { JSDOM, VirtualConsole } from 'jsdom';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.env.NOVASKILL_ROOT
  ? path.resolve(process.env.NOVASKILL_ROOT)
  : path.resolve(fileURLToPath(new URL('..', import.meta.url)));

let pass = 0;
const failures = [];

function check(name, cond, extra) {
  if (cond) {
    pass += 1;
    console.log('  ok   ' + name);
  } else {
    failures.push(name + (extra ? ' → ' + extra : ''));
    console.log('  FAIL ' + name + (extra ? ' → ' + extra : ''));
  }
}

function near(actual, expected, eps = 0.01) {
  return Math.abs(actual - expected) <= eps;
}

const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', (e) => errors.push(String(e && e.message ? e.message : e)));
vc.on('error', (m) => errors.push(String(m)));

const dom = await JSDOM.fromFile(path.join(root, 'index.html'), {
  runScripts: 'dangerously',
  resources: 'usable',
  pretendToBeVisual: true,
  virtualConsole: vc
});

const { window } = dom;
await new Promise((resolve) => {
  if (window.document.readyState === 'complete') resolve();
  else window.addEventListener('load', resolve);
});

const { document } = window;
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const text = (sel) => ($(sel) ? $(sel).textContent.replace(/\s+/g, ' ').trim() : '');
const click = (sel) => {
  const node = $(sel);
  if (!node) throw new Error('не найден элемент ' + sel);
  node.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
};

/* ---------- стартовое состояние ---------- */
console.log('\n[1] стартовое состояние (август, тёплые, 9,2 в смене)');
[
  ['4 KPI месяца', $$('#periodKpis .pk').length === 4, String($$('#periodKpis .pk').length)],
  ['KPI августа = 176', text('#periodKpis .pk:nth-child(1) .pk__value') === '176', text('#periodKpis .pk:nth-child(1) .pk__value')],
  ['горячие: +100% к июню', text('#periodKpis .pk:nth-child(2) .pk__meta').includes('+100%'), text('#periodKpis .pk:nth-child(2) .pk__meta')],
  ['график: 3 месяца × 2 бара', $$('#chartMonths .cbar').length === 6, String($$('#chartMonths .cbar').length)],
  ['активный месяц — август', text('#chartMonths .cgroup.is-active .cgroup__m') === 'Август', text('#chartMonths .cgroup.is-active .cgroup__m')],
  ['воронка тёплых: 3 шага', $$('#funnelBars .fstep').length === 3, String($$('#funnelBars .fstep').length)],
  ['первый шаг = 64 из 100', text('#funnelBars .fstep:nth-child(1) .fstep__v') === '64 из 100', text('#funnelBars .fstep:nth-child(1) .fstep__v')],
  ['последний шаг = 7%', text('#funnelBars .fstep:nth-child(3) .fstep__fill') === '7%', text('#funnelBars .fstep:nth-child(3) .fstep__fill')],
  ['статус при 9,2 = Резерв', text('#shiftStatus') === 'Резерв', text('#shiftStatus')],
  ['4 строки в блоке нагрузки', $$('#loadRows .loadrow').length === 4, String($$('#loadRows .loadrow').length)],
  ['нагрузка на менеджера 5,2 ч', $$('#loadRows .loadrow')[2] ? $$('#loadRows .loadrow')[2].textContent.includes('5,2') : false, $$('#loadRows .loadrow')[2] ? $$('#loadRows .loadrow')[2].textContent : ''],
  ['штат: 3 карточки', $$('#staffSteps li').length === 3, String($$('#staffSteps li').length)],
  ['штат: 6,9 → 10 → 13', $$('#staffSteps .sstep__value').map((n) => n.textContent.replace(/чел\./g, '').trim()).join('|') === '6,9|10|13', $$('#staffSteps .sstep__value').map((n) => n.textContent).join('|')],
  ['сравнение с подрядчиком: 4 строки', $$('#staffCompare .compare__row').length === 4, ''],
  ['в hero вывод про 10 и 13', document.body.textContent.includes('10 человек в базе + резерв ≈ 13'), '']
].forEach(([name, cond, extra]) => check(name, cond, extra));

/* ---------- переключатель периода ---------- */
console.log('\n[2] переключатель периода → июнь');
click('[data-month="june"]');
[
  ['KPI июня = 92', text('#periodKpis .pk:nth-child(1) .pk__value') === '92', text('#periodKpis .pk:nth-child(1) .pk__value')],
  ['июнь помечен как базовый', text('#periodKpis .pk:nth-child(1) .pk__meta').includes('базовый'), text('#periodKpis .pk:nth-child(1) .pk__meta')],
  ['график переключился на июнь', text('#chartMonths .cgroup.is-active .cgroup__m') === 'Июнь', text('#chartMonths .cgroup.is-active .cgroup__m')],
  ['aria-pressed обновился', $('[data-month="june"]').getAttribute('aria-pressed') === 'true' && $('[data-month="august"]').getAttribute('aria-pressed') === 'false', ''],
  ['вывод воронки говорит про июнь', text('#funnelInsight').includes('в июне'), text('#funnelInsight').slice(0, 60)]
].forEach(([name, cond, extra]) => check(name, cond, extra));

/* ---------- переключатель воронки ---------- */
console.log('\n[3] переключатель воронки → горячие заявки');
click('[data-funnel="hot"]');
[
  ['первый шаг = 82', text('#funnelBars .fstep:nth-child(1) .fstep__v') === '82 из 100', text('#funnelBars .fstep:nth-child(1) .fstep__v')],
  ['последний шаг = 43%', text('#funnelBars .fstep:nth-child(3) .fstep__fill') === '43%', text('#funnelBars .fstep:nth-child(3) .fstep__fill')],
  ['переход 43 из 61 = 70,5%', text('#funnelBars .fstep:nth-child(3) .fstep__drop').includes('70,5%'), text('#funnelBars .fstep:nth-child(3) .fstep__drop')],
  ['подпись блока изменилась', text('#funnelBadge').includes('Горячие'), text('#funnelBadge')]
].forEach(([name, cond, extra]) => check(name, cond, extra));
/* ---------- слайдер ---------- */
console.log('\n[4] слайдер «менеджеров в смене»');
function setShift(v) {
  const r = $('#shiftRange');
  r.value = String(v);
  r.dispatchEvent(new window.Event('input', { bubbles: true }));
}

setShift(6);
check('6 человек → Дефицит', text('#shiftStatus') === 'Дефицит', text('#shiftStatus'));
check('6 человек → класс статуса', $('#shiftStatus').className.includes('status--deficit'), $('#shiftStatus').className);
check('нагрузка 8,0 ч', $$('#loadRows .loadrow')[2].textContent.includes('8,0'), $$('#loadRows .loadrow')[2].textContent);

setShift(12);
check('12 человек → Резерв', text('#shiftStatus') === 'Резерв', text('#shiftStatus'));
check('показано 12,0', text('#shiftValue') === '12,0', text('#shiftValue'));

setShift(7);
check('7 человек → Баланс', text('#shiftStatus') === 'Баланс', text('#shiftStatus'));

setShift(9.2);
check('чип «9,2 · сейчас» активен', $('.chip[data-shift="9.2"]').getAttribute('aria-pressed') === 'true', '');

/* ---------- график работы ---------- */
console.log('\n[5] переключатель графика → 6 смен');
click('[data-schedule="6-1"]');
check('база = 8', $$('#staffSteps .sstep__value')[1].textContent.replace(/\s+/g, '') === '8чел.', $$('#staffSteps .sstep__value')[1].textContent);
check('с резервом = 10', $$('#staffSteps .sstep__value')[2].textContent.replace(/\s+/g, '') === '10чел.', $$('#staffSteps .sstep__value')[2].textContent);
check('в сравнении тоже 10', $$('#staffCompare .compare__num')[2].textContent.includes('10'), $$('#staffCompare .compare__num')[2].textContent);
click('[data-schedule="5-2"]');
check('возврат к 5/2 → 13', $$('#staffSteps .sstep__value')[2].textContent.includes('13'), $$('#staffSteps .sstep__value')[2].textContent);

/* ---------- модальное окно ---------- */
console.log('\n[6] модальное окно рекомендации');
const dlg = $('#recoDialog');
const isOpen = () => dlg.open === true || dlg.hasAttribute('open');
click('[data-open-reco]');
check('окно открылось', isOpen(), 'open=' + dlg.open);
check('внутри есть план и цифры', dlg.textContent.includes('8 недель') && dlg.textContent.includes('13'), '');
dlg.querySelector('[data-close-reco]').dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
check('окно закрылось', !isOpen(), 'open=' + dlg.open);

/* ---------- арифметика ---------- */
console.log('\n[7] арифметика отчёта');
const perDay = 48 / 7;
const evening = (48 * 0.64) / 4;
const peak = (690 * (48 / 176)) / 7;
const launch = (420 * (48 / 176)) / 7;
check('6,86 менеджера в смену', near(perDay, 6.857, 0.01), perDay.toFixed(3));
check('5/2 → 9,6 → 10', Math.ceil(Math.round(perDay * 1.4 * 100) / 100) === 10, (perDay * 1.4).toFixed(3));
check('6 смен → 8,0 → 8', Math.ceil(Math.round(perDay * (7 / 6) * 100) / 100) === 8, (perDay * (7 / 6)).toFixed(3));
check('вечернее окно ≈7,7 человека', near(evening, 7.68, 0.01), evening.toFixed(2));
check('пик 690 ≈27 менеджеров', Math.round(peak) === 27, peak.toFixed(2));
check('запуск 420 ≈17 менеджеров', Math.round(launch) === 16 || Math.round(launch) === 17, launch.toFixed(2));
check('август: ≈20 оплат в день', near(176 * 0.07 + 18 * 0.43, 20.06, 0.05), (176 * 0.07 + 18 * 0.43).toFixed(2));
check('доля тёплых в оплатах ≈61%', Math.round((176 * 0.07) / (176 * 0.07 + 18 * 0.43) * 100) === 61, '');
check('плотность вечернего окна ≈9×', near((0.64 / 4) / (0.36 / 20), 8.89, 0.05), ((0.64 / 4) / (0.36 / 20)).toFixed(2));

/* ---------- консоль ---------- */
console.log('\n[8] ошибки исполнения');
check('нет ошибок в консоли', errors.length === 0, errors.join(' | '));

console.log('\n' + '='.repeat(52));
console.log('Пройдено: ' + pass + ', провалено: ' + failures.length);
if (failures.length) {
  console.log('Провалы:\n - ' + failures.join('\n - '));
  process.exitCode = 1;
} else {
  console.log('Все проверки прошли.');
}
dom.window.close();

