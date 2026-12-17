/* NovaSkill · interactive decision report — logic
   No dependencies. All figures come from the brief (июнь—август 2026). */
(function () {
  'use strict';

  /* ---------------- data (из брифа) ---------------- */
  var MONTHS = [
    { id: 'june',   name: 'Июнь',   in: 'в июне',   warm: 92,  hot: 9  },
    { id: 'july',   name: 'Июль',   in: 'в июле',   warm: 127, hot: 14 },
    { id: 'august', name: 'Август', in: 'в августе', warm: 176, hot: 18 }
  ];

  var FUNNELS = {
    warm: {
      base: 100,
      label: '100 тёплых контактов',
      steps: [
        { name: 'Начали диалог', v: 64 },
        { name: 'Оформили заказ или внесли деньги', v: 18 },
        { name: 'Полностью оплатили за 14 дней', v: 7 }
      ]
    },
    hot: {
      base: 100,
      label: '100 горячих заявок',
      steps: [
        { name: 'Начали диалог', v: 82 },
        { name: 'Оформили заказ или внесли деньги', v: 61 },
        { name: 'Полностью оплатили за 14 дней', v: 43 }
      ]
    }
  };

  /* конверсии из воронки */
  var PAID_WARM = 0.07, PAID_HOT = 0.43;
  var ORDER_WARM = 0.18, ORDER_HOT = 0.61;

  /* операционные допущения брифа */
  var WORK_HOURS = 48;          // полезных часов работы в сутки
  var HOURS_PER_MANAGER = 7;    // полезных часов за смену
  var DEPT_DAYS = 7;            // отдел работает 7 дней в неделю
  var EVENING_SHARE = 0.64;     // доля потока в окне 18:30–22:30
  var EVENING_HOURS = 4;        // длина вечернего окна
  var RESERVE = 0.25;           // резерв: отпуска, болезни, пики
  var VENDOR_STAFF = 12;        // менеджеров в штате подрядчика
  var VENDOR_SHIFT = 9.2;       // в среднем в смене

  var state = { month: 'august', funnel: 'warm', schedule: '5-2' };

  /* ---------------- helpers ---------------- */
  var nf1 = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var nf0 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });

  function fmt1(n) { return nf1.format(n); }
  function fmt0(n) { return nf0.format(n); }

  function pctValue(part, total) { return Math.round((part / total) * 1000) / 10; }

  function pctStr(part, total) {
    var p = pctValue(part, total);
    return String(Number.isInteger(p) ? p : fmt1(p)) + '%';
  }

  function monthById(id) {
    for (var i = 0; i < MONTHS.length; i++) if (MONTHS[i].id === id) return MONTHS[i];
    return MONTHS[MONTHS.length - 1];
  }

  function prevMonth(m) {
    var i = MONTHS.indexOf(m);
    return i > 0 ? MONTHS[i - 1] : null;
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function each(selector, fn) {
    var list = document.querySelectorAll(selector);
    Array.prototype.forEach.call(list, fn);
  }
  /* ---------------- 01 · динамика ---------------- */
  var chartMax = 0;
  MONTHS.forEach(function (m) { chartMax = Math.max(chartMax, m.warm); });

  function renderChart() {
    var host = document.getElementById('chartMonths');
    if (!host) return;
    host.textContent = '';

    MONTHS.forEach(function (m) {
      var group = el('div', 'cgroup' + (m.id === state.month ? ' is-active' : ''));
      var bars = el('div', 'cbars');

      [['warm', m.warm], ['hot', m.hot]].forEach(function (pair) {
        var bar = el('div', 'cbar cbar--' + pair[0]);
        bar.style.height = Math.max(6, Math.round((pair[1] / chartMax) * 160)) + 'px';
        bar.appendChild(el('span', 'cbar__v', fmt0(pair[1])));
        bars.appendChild(bar);
      });

      group.appendChild(bars);
      group.appendChild(el('span', 'cgroup__m', m.name));
      host.appendChild(group);
    });

    var alt = document.getElementById('chartAlt');
    if (alt) {
      alt.textContent = MONTHS.map(function (m) {
        return m.name + ': ' + m.warm + ' тёплых контактов и ' + m.hot + ' горячих заявок в день';
      }).join('; ') + '. Выбран ' + monthById(state.month).name + '.';
    }
  }

  function kpiCard(label, value, metaHtml) {
    var card = el('div', 'pk');
    card.appendChild(el('p', 'pk__label', label));
    card.appendChild(el('p', 'pk__value', value));
    var meta = el('p', 'pk__meta');
    meta.innerHTML = metaHtml;
    card.appendChild(meta);
    return card;
  }

  function renderMonth() {
    var host = document.getElementById('periodKpis');
    if (!host) return;

    var m = monthById(state.month);
    var base = MONTHS[0];
    var ratio = m.warm / m.hot;
    var paidPerDay = m.warm * PAID_WARM + m.hot * PAID_HOT;
    var ordersPerDay = m.warm * ORDER_WARM + m.hot * ORDER_HOT;
    var isBase = m.id === base.id;

    host.textContent = '';
    host.appendChild(kpiCard(
      'Новые тёплые контакты в день',
      fmt0(m.warm),
      isBase ? '<span class="up">базовый месяц</span> периода'
             : '<span class="up">+' + Math.round((m.warm / base.warm - 1) * 100) + '%</span> к июню'
    ));
    host.appendChild(kpiCard(
      'Горячие заявки в день',
      fmt0(m.hot),
      isBase ? '<span class="up">базовый месяц</span> периода'
             : '<span class="up">+' + Math.round((m.hot / base.hot - 1) * 100) + '%</span> к июню'
    ));
    host.appendChild(kpiCard(
      'Тёплых контактов на одну горячую',
      fmt1(ratio),
      'доля горячих — ' + pctStr(m.hot, m.warm)
    ));
    host.appendChild(kpiCard(
      'Оплат за 14 дней в день',
      '≈' + fmt1(paidPerDay),
      'оценка по воронке, заказов ≈' + fmt1(ordersPerDay)
    ));

    var prev = prevMonth(m);
    var note = 'Полезной работы в сутки — ' + fmt0(WORK_HOURS) + ' ч, это ' +
      fmt1(WORK_HOURS / HOURS_PER_MANAGER) + ' менеджера в смене, то есть 7 человек на линии. ';
    if (prev) {
      note += 'К «' + prev.name.toLowerCase() + '» поток тёплых вырос на ' +
        Math.round((m.warm / prev.warm - 1) * 100) + '%, горячих — на ' +
        Math.round((m.hot / prev.hot - 1) * 100) + '%. ';
    }
    note += 'Соотношение тёплых и горячих — ' + fmt1(ratio) + ' к 1.';

    var noteEl = document.getElementById('periodNote');
    if (noteEl) noteEl.textContent = note;

    renderChart();
  }

  /* ---------------- 02 · воронка ---------------- */
  function renderFunnel() {
    var host = document.getElementById('funnelBars');
    if (!host) return;

    var f = FUNNELS[state.funnel];
    host.textContent = '';

    f.steps.forEach(function (step, i) {
      var row = el('div', 'fstep');
      var top = el('div', 'fstep__top');
      top.appendChild(el('span', 'fstep__name', step.name));
      top.appendChild(el('span', 'fstep__v', fmt0(step.v) + ' из ' + f.base));
      row.appendChild(top);

      var track = el('div', 'fstep__track');
      var fill = el('div', 'fstep__fill fstep__fill--' + (i + 1));
      fill.style.width = Math.max(4, (step.v / f.base) * 100) + '%';
      fill.textContent = pctStr(step.v, f.base);
      track.appendChild(fill);
      row.appendChild(track);

      var drop = el('p', 'fstep__drop');
      if (i === 0) {
        drop.textContent = 'База воронки: ' + f.label;
      } else {
        var before = f.steps[i - 1];
        drop.textContent = 'Переход с прошлого шага — ' + pctStr(step.v, before.v) +
          ' · потерь ' + fmt0(before.v - step.v) + ' из ' + fmt0(before.v);
      }
      row.appendChild(drop);
      host.appendChild(row);
    });

    var m = monthById(state.month);
    var badge = document.getElementById('funnelBadge');
    var insight = document.getElementById('funnelInsight');
    var paidWarm = m.warm * PAID_WARM;
    var paidHot = m.hot * PAID_HOT;

    if (state.funnel === 'warm') {
      var share = Math.round((paidWarm / (paidWarm + paidHot)) * 100);
      if (badge) badge.textContent = 'Тёплые — двигатель объёма';
      if (insight) {
        insight.innerHTML =
          'Сейчас (' + m.in + ') ' + m.warm + ' тёплых контактов в день дают <b>≈' + fmt1(paidWarm) +
          ' оплаты</b> — это ' + share + '% всех оплат, хотя горячих заявок всего ' + m.hot + '. ' +
          'При этом <b>36%</b> не начинают диалог, а до оплаты доходит 1 из 14. ' +
          'Один процентный пункт конверсии здесь — <b>+' + fmt1(m.warm / 100) + ' оплаты в день</b>.';
      }
    } else {
      if (badge) badge.textContent = 'Горячие — самый качественный сегмент';
      if (insight) {
        insight.innerHTML =
          'Из 100 горячих заявок <b>82</b> начинают диалог и <b>43</b> оплачивают — в 6 раз лучше тёплых. ' +
          'Сейчас (' + m.in + ') это ' + m.hot + ' заявок в день и <b>≈' + fmt1(paidHot) + ' оплаты</b>. ' +
          'Проблема не в конверсии, а в скорости: только 6% получают ответ за 15 минут, ' +
          'медиана — 8 ч 40 мин. Этот разрыв и закрывает своя вечерняя смена.';
      }
    }
  }
  /* ---------------- 03 · нагрузка ---------------- */
  function statusFor(loadPerManager) {
    if (loadPerManager > HOURS_PER_MANAGER + 0.001) {
      return { key: 'deficit', title: 'Дефицит', cls: 'status--deficit' };
    }
    if (loadPerManager < HOURS_PER_MANAGER * 0.86) {
      return { key: 'reserve', title: 'Резерв', cls: 'status--reserve' };
    }
    return { key: 'ok', title: 'Баланс', cls: 'status--ok' };
  }

  function renderLoad() {
    var range = document.getElementById('shiftRange');
    if (!range) return;

    var n = parseFloat(range.value);
    var capacity = n * HOURS_PER_MANAGER;
    var loadPer = WORK_HOURS / n;
    var util = WORK_HOURS / capacity;
    var st = statusFor(loadPer);

    var out = document.getElementById('shiftValue');
    if (out) out.textContent = fmt1(n);

    var pill = document.getElementById('shiftStatus');
    if (pill) {
      pill.className = 'status ' + st.cls;
      var txt = pill.querySelector('.status__text');
      if (txt) txt.textContent = st.title;
    }

    var rows = document.getElementById('loadRows');
    if (rows) {
      rows.textContent = '';
      [
        ['Полезных часов в смене', fmt1(capacity) + ' ч'],
        ['Нужно в сутки', fmt0(WORK_HOURS) + ' ч'],
        ['Нагрузка на менеджера', fmt1(loadPer) + ' ч'],
        ['Запас / перегрузка', (capacity >= WORK_HOURS ? '+' : '−') +
          fmt1(Math.abs(capacity - WORK_HOURS)) + ' ч']
      ].forEach(function (pair) {
        var row = el('div', 'loadrow');
        row.appendChild(el('dt', null, pair[0]));
        row.appendChild(el('dd', null, pair[1]));
        rows.appendChild(row);
      });
    }

    var fill = document.getElementById('loadMeterFill');
    if (fill) {
      fill.style.width = Math.min(100, util * 100) + '%';
      fill.className = 'meter__fill' +
        (st.key === 'deficit' ? ' is-deficit' : st.key === 'reserve' ? ' is-reserve' : '');
    }

    var eveningNeed = (WORK_HOURS * EVENING_SHARE) / EVENING_HOURS;
    var minShift = Math.ceil(WORK_HOURS / HOURS_PER_MANAGER);
    var summary;
    if (st.key === 'deficit') {
      summary = 'Загрузка ' + Math.round(util * 100) + '%: смена не успевает обработать ' +
        fmt0(WORK_HOURS) + ' ч работы. Нужно минимум ' + minShift + ' человек в смене.';
    } else if (st.key === 'reserve') {
      summary = 'Загрузка ' + Math.round(util * 100) + '%: суточный объём закрыт, запас ' +
        fmt1(capacity - WORK_HOURS) + ' ч. Но в окне 18:30–22:30 одновременно нужно ≈' +
        fmt1(eveningNeed) + ' менеджера — это вопрос расписания, а не численности.';
    } else {
      summary = 'Загрузка ' + Math.round(util * 100) + '%: ' + fmt1(loadPer) +
        ' ч полезной работы на человека при норме ' + HOURS_PER_MANAGER +
        ' ч. Рабочая точка без запаса на болезни и дни запусков.';
    }

    var capEl = document.getElementById('loadSummary');
    if (capEl) capEl.textContent = summary;

    each('.chip[data-shift]', function (chip) {
      var v = parseFloat(chip.getAttribute('data-shift'));
      chip.setAttribute('aria-pressed', Math.abs(v - n) < 0.05 ? 'true' : 'false');
    });
  }
  /* ---------------- 04 · расчёт штата ---------------- */
  function headcount(schedule) {
    var perDay = WORK_HOURS / HOURS_PER_MANAGER;
    var workDays = schedule === '6-1' ? 6 : 5;
    /* округляем до сотых, иначе 6,857 × 7/6 даёт 8,000000000000002 и лишнего человека */
    var baseExact = Math.round(perDay * (DEPT_DAYS / workDays) * 100) / 100;
    var base = Math.ceil(baseExact);
    return {
      perDay: perDay,
      workDays: workDays,
      baseExact: baseExact,
      base: base,
      withReserve: Math.ceil(Math.round(base * (1 + RESERVE) * 100) / 100)
    };
  }

  function renderStaff() {
    var host = document.getElementById('staffSteps');
    if (!host) return;

    var hc = headcount(state.schedule);
    host.textContent = '';

    var cards = [
      {
        label: 'Потребность в смену',
        value: fmt1(hc.perDay),
        unit: 'чел.',
        hint: fmt0(WORK_HOURS) + ' ч работы ÷ ' + HOURS_PER_MANAGER +
          ' ч с менеджера = ' + fmt1(hc.perDay) + ' → в смену ставим 7'
      },
      {
        label: 'Базовый штат · ' + (state.schedule === '6-1' ? '6 смен' : '5/2'),
        value: fmt0(hc.base),
        unit: 'чел.',
        hint: fmt1(hc.perDay) + ' × ' + DEPT_DAYS + '/' + hc.workDays + ' = ' +
          fmt1(hc.baseExact) + ': отдел работает 7 дней, сотрудник — ' + hc.workDays + ' дней'
      },
      {
        label: 'Штат с резервом',
        value: fmt0(hc.withReserve),
        unit: 'чел.',
        hint: '+' + Math.round(RESERVE * 100) + '% на отпуска, болезни и пики запусков',
        final: true
      }
    ];

    cards.forEach(function (c) {
      var li = el('li');
      var card = el('div', 'sstep' + (c.final ? ' sstep--final' : ''));
      card.appendChild(el('p', 'sstep__label', c.label));
      var val = el('p', 'sstep__value', c.value);
      val.appendChild(el('small', null, c.unit));
      card.appendChild(val);
      card.appendChild(el('p', 'sstep__hint', c.hint));
      if (!c.final) card.appendChild(el('span', 'sstep__arrow', '→'));
      li.appendChild(card);
      host.appendChild(li);
    });

    var compare = document.getElementById('staffCompare');
    if (compare) {
      compare.textContent = '';
      [
        ['Подрядчик · в штате', VENDOR_STAFF + ' чел.', ''],
        ['Подрядчик · в смене', fmt1(VENDOR_SHIFT) + ' чел.', ''],
        ['Свой отдел · в штате', fmt0(hc.withReserve) + ' чел.', 'is-own'],
        ['Свой отдел · в смене', '7 чел.', 'is-own']
      ].forEach(function (r) {
        var li = el('li', 'compare__row');
        li.appendChild(el('span', 'compare__who', r[0]));
        li.appendChild(el('span', 'compare__num ' + r[2], r[1]));
        compare.appendChild(li);
      });
    }

    var note = document.getElementById('staffNote');
    if (note) {
      note.textContent = 'Численность почти не меняется — экономии на людях не будет. ' +
        'Меняется управляемость: смены под вечернее окно, свой SLA, свой приоритет горячих заявок.';
    }
  }
  /* ---------------- события ---------------- */
  function pressOnly(selector, active) {
    each(selector, function (b) {
      b.setAttribute('aria-pressed', b === active ? 'true' : 'false');
    });
  }

  function bindSwitches() {
    each('[data-month]', function (btn) {
      btn.addEventListener('click', function () {
        state.month = btn.getAttribute('data-month');
        pressOnly('[data-month]', btn);
        renderMonth();
        renderFunnel();
      });
    });

    each('[data-funnel]', function (btn) {
      btn.addEventListener('click', function () {
        state.funnel = btn.getAttribute('data-funnel');
        pressOnly('[data-funnel]', btn);
        renderFunnel();
      });
    });

    each('[data-schedule]', function (btn) {
      btn.addEventListener('click', function () {
        state.schedule = btn.getAttribute('data-schedule');
        pressOnly('[data-schedule]', btn);
        renderStaff();
      });
    });

    var range = document.getElementById('shiftRange');
    if (range) range.addEventListener('input', renderLoad);

    each('.chip[data-shift]', function (chip) {
      chip.addEventListener('click', function () {
        if (!range) return;
        range.value = chip.getAttribute('data-shift');
        renderLoad();
      });
    });
  }

  /* ---------------- модальное окно ---------------- */
  function bindModal() {
    var dlg = document.getElementById('recoDialog');
    if (!dlg) return;
    var lastFocus = null;

    function open() {
      if (dlg.open) return;
      lastFocus = document.activeElement;
      if (typeof dlg.showModal === 'function') {
        try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
      } else {
        dlg.setAttribute('open', '');
      }
      document.body.style.overflow = 'hidden';
      var first = dlg.querySelector('.modal__close');
      if (first && first.focus) first.focus();
    }

    function close() {
      if (typeof dlg.close === 'function' && dlg.open) {
        dlg.close();
      } else {
        dlg.removeAttribute('open');
      }
      document.body.style.overflow = '';
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    each('[data-open-reco]', function (btn) { btn.addEventListener('click', open); });
    each('[data-close-reco]', function (btn) { btn.addEventListener('click', close); });

    dlg.addEventListener('click', function (e) {
      if (e.target === dlg) close();
    });
    dlg.addEventListener('close', function () {
      document.body.style.overflow = '';
    });
    dlg.addEventListener('cancel', function () {
      document.body.style.overflow = '';
    });
  }
  /* ---------------- активный пункт навигации ---------------- */
  function bindNav() {
    if (!('IntersectionObserver' in window)) return;
    var links = document.querySelectorAll('.topnav a');
    if (!links.length) return;

    var map = {};
    Array.prototype.forEach.call(links, function (link) {
      var id = link.getAttribute('href').replace('#', '');
      map[id] = link;
    });

    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var active = map[entry.target.id];
        if (!active) return;
        Object.keys(map).forEach(function (k) { map[k].classList.remove('is-active'); });
        active.classList.add('is-active');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });

    Object.keys(map).forEach(function (id) {
      var section = document.getElementById(id);
      if (section) obs.observe(section);
    });
  }

  /* ---------------- старт ---------------- */
  function init() {
    renderMonth();
    renderFunnel();
    renderLoad();
    renderStaff();
    bindSwitches();
    bindModal();
    bindNav();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();





