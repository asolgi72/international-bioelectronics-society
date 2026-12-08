/* Society Services & Financial Strategy module.
   Seed data: /data/strategy.json. Edits are kept in localStorage (this browser only)
   and can be exported/imported as JSON. All figures are computed from the inputs. */
(async function () {
  'use strict';
  const KEY = 'ibs-strategy-v1';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = n => (n < 0 ? '−' : '') + '€' + Math.round(Math.abs(n)).toLocaleString('en-GB');
  const int = n => Math.round(n).toLocaleString('en-GB');
  const clone = o => JSON.parse(JSON.stringify(o));

  const seed = await fetch('/data/strategy.json', { cache: 'no-cache' }).then(r => r.json());
  let S = load() || clone(seed);
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.version === seed.version ? s : null; } catch (e) { return null; }
  }
  let saveTimer;
  function save() {
    S.savedAt = new Date().toISOString();
    localStorage.setItem(KEY, JSON.stringify(S));
    clearTimeout(saveTimer);
    const el = $('#saved'); if (el) { el.textContent = 'Saved in this browser'; saveTimer = setTimeout(() => el.textContent = '', 2500); }
  }

  /* ---------- labels and states ---------- */
  const LABELS = ['Existing BiotroniS Saxony capability', 'Proposed BiotroniS service', 'Approved BiotroniS service', 'Future opportunity'];
  const lblClass = l => ({ 'Existing BiotroniS Saxony capability': 'existing', 'Proposed BiotroniS service': 'proposed', 'Approved BiotroniS service': 'approved', 'Future opportunity': 'future' }[l] || 'proposed');
  const lbl = l => `<span class="lbl lbl-${lblClass(l)}">${esc(l)}</span>`;
  const pill = s => `<span class="st-pill status-${esc(String(s).replace(/\s+/g, '-'))}">${esc(s)}</span>`;
  const AUD = ['Researchers', 'Students', 'Institutions', 'Startups', 'Industry', 'Clinicians'];
  const INCL = ['Included', 'Discounted', 'Paid separately'];
  const PHASES = ['2027 H1', '2027 H2', '2028', 'Long-term'];
  const SVC_STATUS = ['Proposed', 'Approved', 'In development', 'Active'];
  const PRIO = ['High', 'Medium', 'Low'];
  const BEN = ['Included', 'Discounted', 'Optional paid add-on', 'Not available', 'Planned'];
  const BEN_TXT = { Planned: 'Planned, not yet available' };
  const DEC_STATUS = ['Open', 'Under discussion', 'Approved', 'Rejected'];
  const APPR = ['Open', 'In progress', 'Approved', 'Rejected'];
  const FEED_NAME = { workshops: 'Workshops and training (operating)', jobs: 'Job advertisements (operating)', commercial: 'Industry services (operating)', event: 'Event P&L (separate)' };
  const COVER_NAME = id => (S.expenseLines.find(e => e.id === id) || {}).name;

  /* ---------- model ---------- */
  const fee = t => Math.round(t.fee * S.feeMultiplier);
  const svcPaid = s => s.feeds && s.feeds !== 'event' && s.scenarioPrice != null && s.scenarioPrice !== '';
  const svcRevenue = s => (s.scenarioPrice != null && s.scenarioPrice !== '') ? (+s.scenarioPrice) * (+s.demand || 0) : 0;
  const svcMargin = s => svcRevenue(s) - (+s.deliveryCost || 0);
  const catalogueRevenue = feed => S.services.filter(s => s.feeds === feed).reduce((a, s) => a + svcRevenue(s), 0);
  // delivery costs of paid services that feed operating income (included services are covered by budget lines)
  const catalogueDelivery = () => S.services.filter(s => s.feeds && s.feeds !== 'event').reduce((a, s) => a + (+s.deliveryCost || 0), 0);

  function eventPL(ev = S.event) {
    const a = ev.attendees, memberFee = Math.max(0, ev.fees.nonmember - ev.memberDiscount);
    const reg = { member: a.member * memberFee, nonmember: a.nonmember * ev.fees.nonmember, student: a.student * ev.fees.student };
    const registrations = reg.member + reg.nonmember + reg.student;
    const exhibitions = ev.booths * ev.boothPrice;
    const revenue = registrations + exhibitions + (+ev.sponsorship || 0);
    const people = a.member + a.nonmember + a.student;
    const variable = people * ev.perHead;
    const base = variable + (+ev.fixed || 0) + (+ev.speakers || 0) + (+ev.staff || 0);
    const contingency = base * (ev.contingencyPct || 0) / 100;
    const costs = base + contingency;
    const net = revenue - costs;
    const perHeadCost = people ? costs / people : 0;
    const beFee = people ? (costs - exhibitions - ev.sponsorship) / people : 0;
    return { memberFee, reg, registrations, exhibitions, sponsorship: +ev.sponsorship || 0, revenue, people, variable, contingency, costs, net, perHeadCost, beFee };
  }

  function calc(sc, year = 1) {
    const g = (p) => Math.pow(1 + (p || 0) / 100, year - 1);
    const tiers = S.tiers.map(t => {
      const units = Math.round((+sc.units[t.id] || 0) * (sc.volume || 1) * g(sc.memberGrowth));
      return { id: t.id, name: t.name, fee: fee(t), units, revenue: units * fee(t) };
    });
    const membership = tiers.reduce((a, t) => a + t.revenue, 0);
    const members = tiers.reduce((a, t) => a + t.units, 0);
    const lines = S.revenueLines.map(r => {
      const base = r.fromCatalogue ? catalogueRevenue(r.id) : (+sc.revenue[r.id] || 0);
      return { ...r, value: r.restricted ? base : base * g(sc.otherGrowth) };
    });
    const unrestrictedOther = lines.filter(l => !l.restricted).reduce((a, l) => a + l.value, 0);
    const restricted = lines.filter(l => l.restricted).reduce((a, l) => a + l.value, 0);
    const exp = S.expenseLines.map(e => ({ ...e, value: (e.fromCatalogue ? catalogueDelivery() + (+sc.expenses[e.id] || 0) : (+sc.expenses[e.id] || 0)) * g(sc.costGrowth) }));
    const opex = exp.reduce((a, e) => a + e.value, 0);
    const ev = eventPL();
    const evRev = S.event.include ? ev.revenue : 0, evCost = S.event.include ? ev.costs : 0;
    const restrictedSpend = +sc.restrictedSpend || 0;
    const unrestrictedRevenue = membership + unrestrictedOther + evRev;
    const unrestrictedCosts = opex + evCost;
    const unrestrictedResult = unrestrictedRevenue - unrestrictedCosts;
    const restrictedBalance = restricted - restrictedSpend;
    const gross = unrestrictedRevenue + restricted;
    const totalCosts = unrestrictedCosts + restrictedSpend;
    const avgFee = members ? membership / members : 0;
    const membershipNeeded = Math.max(0, unrestrictedCosts - (unrestrictedOther + evRev));
    const membersNeeded = avgFee ? Math.ceil(membershipNeeded / avgFee) : 0;
    return { tiers, membership, members, lines, unrestrictedOther, restricted, exp, opex, ev, evRev, evCost, unrestrictedRevenue, unrestrictedCosts, unrestrictedResult, restrictedSpend, restrictedBalance, gross, totalCosts, result: gross - totalCosts, avgFee, membershipNeeded, membersNeeded, gap: Math.max(0, unrestrictedCosts - unrestrictedRevenue) };
  }
  function projection(sc) {
    let cash = +sc.openingCash || 0, restrictedCash = 0;
    return [1, 2, 3].map(y => { const c = calc(sc, y); cash += c.unrestrictedResult; restrictedCash += c.restrictedBalance; return { year: y, c, cash, restrictedCash }; });
  }
  const active = () => S.scenarios[S.activeScenario];

  /* ---------- binding ---------- */
  function getPath(path) { return path.split('.').reduce((o, k) => o?.[k], S); }
  function setPath(path, v) {
    const ks = path.split('.'), last = ks.pop();
    const o = ks.reduce((o, k) => o[k], S); o[last] = v;
  }
  function onInput(e) {
    const el = e.target, p = el.dataset.bind;
    if (!p) return;
    let v;
    if (el.dataset.list) {
      const arr = new Set(getPath(p) || []); el.checked ? arr.add(el.value) : arr.delete(el.value); v = AUD.filter(a => arr.has(a));
    } else if (el.type === 'checkbox') v = el.checked;
    else if (el.type === 'number' || el.type === 'range') v = el.value === '' ? (el.dataset.nullable ? null : 0) : parseFloat(el.value);
    else v = el.value;
    setPath(p, v);
    save();
    if (el.dataset.rerender) renderAll(); else refresh();
  }
  document.addEventListener('input', onInput);
  document.addEventListener('change', e => { if (e.target.tagName === 'SELECT' && e.target.dataset.bind) { /* handled by input */ } });

  const num = (path, opts = {}) => { const v = getPath(path); return `<input type="number" data-bind="${path}" value="${v ?? ''}" ${opts.step ? `step="${opts.step}"` : 'step="any"'} min="${opts.min ?? 0}" ${opts.nullable ? 'data-nullable="1" placeholder="set price"' : ''} ${opts.rr ? 'data-rerender="1"' : ''} aria-label="${esc(opts.label || path)}">`; };
  const txt = (path, label) => `<input type="text" data-bind="${path}" value="${esc(getPath(path))}" aria-label="${esc(label || path)}">`;
  const area = (path, label) => `<textarea data-bind="${path}" aria-label="${esc(label || path)}">${esc(getPath(path))}</textarea>`;
  const sel = (path, opts, rr) => { const v = getPath(path); return `<select data-bind="${path}" ${rr ? 'data-rerender="1"' : ''}>${opts.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`; };

  /* ---------- outputs (refreshed on every input) ---------- */
  function refresh() {
    const out = outputs();
    const act = document.activeElement;
    $$('[data-out]').forEach(el => {
      const k = el.dataset.out; if (!(k in out)) return;
      if (!el.querySelector('[data-bind]')) { el.innerHTML = out[k]; return; }
      // keep the live input elements (focus, caret, half-typed values) and swap everything around them
      const tmp = document.createElement('div'); tmp.innerHTML = out[k];
      tmp.querySelectorAll('[data-bind]').forEach(n => { const live = el.querySelector(`[data-bind="${CSS.escape(n.dataset.bind)}"]`); if (live) n.replaceWith(live); });
      el.replaceChildren(...tmp.childNodes);
    });
    if (act && act !== document.activeElement && document.contains(act)) act.focus({ preventScroll: true });
  }
  function outputs() {
    const o = {};
    S.services.forEach((s, i) => {
      o['svc-rev-' + i] = svcRevenue(s) ? eur(svcRevenue(s)) : '—';
      o['svc-mar-' + i] = `<span class="${svcMargin(s) < 0 ? 'neg' : ''}">${(svcRevenue(s) || s.deliveryCost) ? eur(svcMargin(s)) : '—'}</span>`;
      o['svc-cost-' + i] = s.deliveryCost ? eur(s.deliveryCost) : (s.coveredBy ? 'in budget' : '—');
      o['svc-price-' + i] = esc(s.priceText) + (s.scenarioPrice != null && s.scenarioPrice !== '' ? ` <span class="st-pill">scenario: ${eur(s.scenarioPrice)}</span>` : '');
    });
    S.tiers.forEach((t, i) => { o['tier-fee-' + i] = eur(fee(t)) + (t.plus ? '+' : ''); });
    o['fee-mult'] = (S.feeMultiplier >= 1 ? '+' : '−') + Math.round(Math.abs(S.feeMultiplier - 1) * 100) + '%';
    const sc = active(), c = calc(sc);
    o.kpis = kpis(c);
    o.revchart = hbars([
      ...c.tiers.map(t => ({ label: t.name, value: t.revenue, tip: `${t.name}: ${int(t.units)} × ${eur(t.fee)} = ${eur(t.revenue)}<br>Membership dues` })),
      ...c.lines.map(l => ({ label: l.name, value: l.value, tip: `${l.name}: ${eur(l.value)}<br>${l.stream}` })),
      ...(S.event.include ? [{ label: 'Event revenue (from event P&L)', value: c.evRev, tip: 'Registrations, exhibitions and event sponsorship' }] : [])
    ], 'var(--accent)');
    o.expchart = hbars([...c.exp.map(e => ({ label: e.name, value: e.value, tip: `${e.name}: ${eur(e.value)}` })), ...(S.event.include ? [{ label: 'Event costs (from event P&L)', value: c.evCost }] : []), ...(c.restrictedSpend ? [{ label: 'Grant-funded spending', value: c.restrictedSpend }] : [])], 'var(--blue-2)');
    o.memchart = hbars(c.tiers.map(t => ({ label: `${t.name} (${int(t.units)})`, value: t.revenue, tip: `${int(t.units)} members × ${eur(t.fee)}` })), 'var(--accent)');
    o.fintable = finTable(c);
    o.proj = projView(sc);
    o.scencompare = scenCompare();
    o.breakeven = breakEven(c);
    o.event = eventView();
    S.scenarios.forEach((s, i) => { o['vol-' + i] = (s.volume || 1).toFixed(2) + '×'; o['mg-' + i] = (s.memberGrowth || 0) + '%'; o['cg-' + i] = (s.costGrowth || 0) + '%'; o['og-' + i] = (s.otherGrowth || 0) + '%'; });
    o.dcbudget = dcBudget();
    o.approvals = approvals();
    o.roadcost = roadCost();
    o.gantt = gantt();
    o.svccount = '';
    return o;
  }

  /* ---------- charts ---------- */
  function hbars(items, color) {
    const max = Math.max(1, ...items.map(i => i.value));
    return `<div class="hb">${items.map(i => `<div class="lab" title="${esc(i.label)}">${esc(i.label)}</div><div class="track" data-tip="${esc(i.tip || i.label + ': ' + eur(i.value))}"><div class="bar" style="width:${(i.value / max * 100).toFixed(1)}%;background:${i.value ? color : 'transparent'}"></div></div><div class="val">${i.value ? eur(i.value) : '<span class="muted">€0</span>'}</div>`).join('')}</div>`;
  }
  function cols(groups) { // groups: [{label, rev, cost}]
    const max = Math.max(1, ...groups.flatMap(g => [g.rev, g.cost]));
    return `<div class="legend"><span><i class="c-rev"></i>Revenue</span><span><i class="c-cost"></i>Costs</span></div>
      <div class="cols" role="img" aria-label="Revenue and costs by year">${groups.map(g => `<div class="grp"><div class="c c-rev" style="height:${g.rev / max * 100}%" data-tip="${esc(g.label)}<br>Revenue ${eur(g.rev)}<br>Costs ${eur(g.cost)}<br>Result ${eur(g.rev - g.cost)}"></div><div class="c c-cost" style="height:${g.cost / max * 100}%" data-tip="${esc(g.label)}<br>Revenue ${eur(g.rev)}<br>Costs ${eur(g.cost)}<br>Result ${eur(g.rev - g.cost)}"></div></div>`).join('')}</div>
      <div class="cols-x">${groups.map(g => `<div>${esc(g.label)}<br><b class="${g.rev - g.cost < 0 ? 'neg' : 'pos'}">${eur(g.rev - g.cost)}</b></div>`).join('')}</div>`;
  }
  const tip = $('#tip');
  document.addEventListener('mousemove', e => {
    const t = e.target.closest?.('[data-tip]');
    if (!t || !tip) { if (tip) tip.style.display = 'none'; return; }
    tip.innerHTML = t.dataset.tip; tip.style.display = 'block';
    tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = (e.clientY + 14) + 'px';
  });

  /* ---------- finance views ---------- */
  function kpis(c) {
    const k = (v, label, sub, cls = '') => `<div class="kpi"><div class="k">${label}</div><div class="v ${cls}">${v}</div>${sub ? `<div class="s">${sub}</div>` : ''}</div>`;
    return k(eur(c.gross), 'Annual gross revenue', `${eur(c.membership)} from membership dues`) +
      k(eur(c.totalCosts), 'Operating costs', S.event.include ? 'incl. event costs' : 'excl. events') +
      k(eur(c.unrestrictedResult), 'Operating surplus / deficit', 'unrestricted funds', c.unrestrictedResult < 0 ? 'neg' : 'pos') +
      k(eur(c.gap), 'Revenue gap to break even', c.gap ? 'additional unrestricted income needed' : 'break-even reached') +
      k(int(c.membersNeeded), 'Members needed to break even', `at current mix, avg. ${eur(c.avgFee)}; now ${int(c.members)}`);
  }
  function finTable(c) {
    const sc = active(), si = S.activeScenario, P = `scenarios.${si}`;
    const row = (name, cell, val, note = '') => `<tr><td>${name}${note ? `<div class="ro">${note}</div>` : ''}</td><td>${cell}</td><td class="n">${eur(val)}</td></tr>`;
    let h = `<table class="tbl"><thead><tr><th>Line</th><th>Input</th><th class="n">Year 1</th></tr></thead><tbody>`;
    h += `<tr class="group"><td colspan="3">Membership dues (fees set under Membership)</td></tr>`;
    c.tiers.forEach(t => h += row(`${t.name} memberships`, `${num(`${P}.units.${t.id}`, { label: t.name + ' members', step: 1 })}<div class="ro" style="text-align:right">members × ${eur(t.fee)} × volume</div>`, t.revenue));
    h += `<tr class="group"><td colspan="3">Other unrestricted income</td></tr>`;
    c.lines.filter(l => !l.restricted).forEach(l => h += row(l.name, l.fromCatalogue ? `<span class="ro">From service catalogue (price × demand)</span>` : num(`${P}.revenue.${l.id}`, { label: l.name, step: 100 }), l.value, l.stream));
    h += `<tr class="group"><td colspan="3">Restricted funds</td></tr>`;
    c.lines.filter(l => l.restricted).forEach(l => h += row(l.name, num(`${P}.revenue.${l.id}`, { label: l.name, step: 100 }), l.value, 'Earmarked for funded projects'));
    h += row('Grant-funded spending', num(`${P}.restrictedSpend`, { label: 'Grant-funded spending', step: 100 }), c.restrictedSpend, 'Costs paid from restricted funds');
    h += `<tr class="group"><td colspan="3">Events (separate cost centre)</td></tr>`;
    h += `<tr><td>Congress registrations, exhibitions, event sponsorship and event costs<div class="ro">Modelled in the event P&L below</div></td><td><label class="small"><input type="checkbox" data-bind="event.include" ${S.event.include ? 'checked' : ''} data-rerender="1"> Include event result</label></td><td class="n">${S.event.include ? eur(c.ev.net) : '<span class="muted">excluded</span>'}</td></tr>`;
    h += `<tr class="group"><td colspan="3">Operating expenses</td></tr>`;
    c.exp.forEach(e => h += row(e.name, num(`${P}.expenses.${e.id}`, { label: e.name, step: 100 }), e.value, e.fromCatalogue ? `+ ${eur(catalogueDelivery())} delivery costs of paid catalogue services` : ''));
    h += `<tr class="total"><td>Gross revenue</td><td></td><td class="n">${eur(c.gross)}</td></tr>`;
    h += `<tr><td><b>Total costs</b></td><td></td><td class="n"><b>${eur(c.totalCosts)}</b></td></tr>`;
    h += `<tr><td><b>Unrestricted surplus / deficit</b></td><td></td><td class="n ${c.unrestrictedResult < 0 ? 'neg' : 'pos'}"><b>${eur(c.unrestrictedResult)}</b></td></tr>`;
    h += `<tr><td>Change in restricted funds</td><td></td><td class="n">${eur(c.restrictedBalance)}</td></tr>`;
    return h + `</tbody></table>`;
  }
  function breakEven(c) {
    const ind = S.tiers.find(t => t.id === 'individual');
    return `<table class="tbl"><tbody>
      <tr><td>Unrestricted costs to cover</td><td class="n">${eur(c.unrestrictedCosts)}</td></tr>
      <tr><td>Unrestricted revenue now</td><td class="n">${eur(c.unrestrictedRevenue)}</td></tr>
      <tr><td><b>Revenue required to break even</b></td><td class="n"><b>${eur(c.unrestrictedCosts)}</b> <span class="ro">(gap ${eur(c.gap)})</span></td></tr>
      <tr><td>Membership dues required</td><td class="n">${eur(c.membershipNeeded)}</td></tr>
      <tr><td><b>Members required</b> at current tier mix</td><td class="n"><b>${int(c.membersNeeded)}</b> <span class="ro">vs ${int(c.members)} now</span></td></tr>
      <tr><td>…or as Academic / Individual equivalents</td><td class="n">${ind && fee(ind) ? int(Math.ceil(c.membershipNeeded / fee(ind))) : '—'}</td></tr>
    </tbody></table>`;
  }
  function projView(sc) {
    const p = projection(sc);
    return cols(p.map(y => ({ label: 'Year ' + y.year, rev: y.c.gross, cost: y.c.totalCosts }))) +
      `<div class="tbl-wrap" style="margin-top:14px"><table class="tbl"><thead><tr><th></th>${p.map(y => `<th class="n">Year ${y.year}</th>`).join('')}</tr></thead><tbody>
      <tr><td>Members</td>${p.map(y => `<td class="n">${int(y.c.members)}</td>`).join('')}</tr>
      <tr><td>Membership dues</td>${p.map(y => `<td class="n">${eur(y.c.membership)}</td>`).join('')}</tr>
      <tr><td>Gross revenue</td>${p.map(y => `<td class="n">${eur(y.c.gross)}</td>`).join('')}</tr>
      <tr><td>Total costs</td>${p.map(y => `<td class="n">${eur(y.c.totalCosts)}</td>`).join('')}</tr>
      <tr><td>Unrestricted result</td>${p.map(y => `<td class="n ${y.c.unrestrictedResult < 0 ? 'neg' : ''}">${eur(y.c.unrestrictedResult)}</td>`).join('')}</tr>
      <tr><td><b>Unrestricted cash available</b> (end of year)</td>${p.map(y => `<td class="n ${y.cash < 0 ? 'neg' : ''}"><b>${eur(y.cash)}</b></td>`).join('')}</tr>
      <tr><td>Restricted funds held</td>${p.map(y => `<td class="n">${eur(y.restrictedCash)}</td>`).join('')}</tr>
      </tbody></table></div>`;
  }
  function scenCompare() {
    return `<table class="tbl"><thead><tr><th>Scenario</th><th class="n">Members</th><th class="n">Gross revenue</th><th class="n">Costs</th><th class="n">Year-1 result</th><th class="n">Cash after 3 years</th></tr></thead><tbody>${S.scenarios.map((s, i) => { const c = calc(s), p = projection(s); return `<tr${i === S.activeScenario ? ' style="background:var(--blue-soft)"' : ''}><td><b>${esc(s.name)}</b></td><td class="n">${int(c.members)}</td><td class="n">${eur(c.gross)}</td><td class="n">${eur(c.totalCosts)}</td><td class="n ${c.unrestrictedResult < 0 ? 'neg' : 'pos'}">${eur(c.unrestrictedResult)}</td><td class="n ${p[2].cash < 0 ? 'neg' : ''}">${eur(p[2].cash)}</td></tr>`; }).join('')}</tbody></table>`;
  }
  function eventView() {
    const e = eventPL(), ev = S.event;
    const r = (a, b, c = '') => `<tr><td>${a}</td><td>${b}</td><td class="n">${c}</td></tr>`;
    return `<table class="tbl"><thead><tr><th>Item</th><th>Input</th><th class="n">Amount</th></tr></thead><tbody>
      <tr class="group"><td colspan="3">Revenue</td></tr>
      ${r('Member registrations', `${num('event.attendees.member', { step: 1, label: 'Member attendees' })}<div class="ro" style="text-align:right">× ${eur(e.memberFee)} (non-member fee − discount)</div>`, eur(e.reg.member))}
      ${r('Non-member registrations', `${num('event.attendees.nonmember', { step: 1, label: 'Non-member attendees' })}<div class="ro" style="text-align:right">× fee ${num('event.fees.nonmember', { step: 10, label: 'Non-member fee' })}</div>`, eur(e.reg.nonmember))}
      ${r('Student registrations', `${num('event.attendees.student', { step: 1, label: 'Student attendees' })}<div class="ro" style="text-align:right">× fee ${num('event.fees.student', { step: 10, label: 'Student fee' })}</div>`, eur(e.reg.student))}
      ${r('Member discount per registration', num('event.memberDiscount', { step: 5, label: 'Member discount' }), '')}
      ${r('Exhibition booths', `${num('event.booths', { step: 1, label: 'Booths' })}<div class="ro" style="text-align:right">× ${num('event.boothPrice', { step: 100, label: 'Booth price' })}</div>`, eur(e.exhibitions))}
      ${r('Event sponsorship', num('event.sponsorship', { step: 500, label: 'Event sponsorship' }), eur(e.sponsorship))}
      <tr class="total"><td>Event revenue</td><td></td><td class="n">${eur(e.revenue)}</td></tr>
      <tr class="group"><td colspan="3">Costs</td></tr>
      ${r('Catering and materials per participant', num('event.perHead', { step: 5, label: 'Cost per head' }), eur(e.variable))}
      ${r('Venue and fixed costs', num('event.fixed', { step: 500, label: 'Fixed costs' }), eur(+ev.fixed || 0))}
      ${r('Speakers and travel', num('event.speakers', { step: 500, label: 'Speakers' }), eur(+ev.speakers || 0))}
      ${r('Organisation and staff', num('event.staff', { step: 500, label: 'Staff' }), eur(+ev.staff || 0))}
      ${r('Contingency (%)', num('event.contingencyPct', { step: 1, label: 'Contingency percent' }), eur(e.contingency))}
      <tr class="total"><td>Event costs</td><td></td><td class="n">${eur(e.costs)}</td></tr>
      <tr><td><b>Event result</b></td><td class="ro">${e.people} participants · cost per head ${eur(e.perHeadCost)} · break-even average fee ${eur(Math.max(0, e.beFee))}</td><td class="n ${e.net < 0 ? 'neg' : 'pos'}"><b>${eur(e.net)}</b></td></tr>
      </tbody></table>`;
  }

  /* ---------- sections ---------- */
  const state = { tab: (location.hash.slice(1) || 'decisions'), cat: 'All', q: '', label: '', status: '', phase: '', aud: '' };

  function renderServices() {
    const f = s => (state.cat === 'All' || s.category === state.cat) && (!state.label || s.label === state.label) && (!state.status || s.status === state.status) && (!state.phase || s.phase === state.phase) && (!state.aud || s.audience.includes(state.aud)) && (!state.q || (s.name + ' ' + s.description + ' ' + s.notes).toLowerCase().includes(state.q.toLowerCase()));
    const list = S.services.map((s, i) => [s, i]).filter(([s]) => f(s));
    const opt = (k, arr, all) => `<select data-filter="${k}"><option value="">${all}</option>${arr.map(a => `<option ${state[k] === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>`;
    $('#services').innerHTML = `
      <div class="section-head"><span class="eyebrow">A · Service catalogue</span><h2>What BiotroniS could offer</h2><p>Every card is editable. Price ranges stay as assumptions until you set a scenario price; revenue is then price × annual demand and feeds the financial model.</p></div>
      <div class="fbar">${['All', ...S.categories.map(c => c.id)].map(c => `<button class="chipf ${state.cat === c ? 'on' : ''}" data-cat="${c}">${c}</button>`).join('')}</div>
      <div class="fbar"><input type="search" placeholder="Search services" value="${esc(state.q)}" data-filter="q">${opt('label', LABELS, 'All labels')}${opt('status', SVC_STATUS, 'All statuses')}${opt('phase', PHASES, 'All phases')}${opt('aud', AUD, 'All audiences')}<span class="muted small">${list.length} of ${S.services.length}</span><button class="sbtn primary" data-act="add-service" style="margin-left:auto">+ Add service</button></div>
      ${state.cat !== 'All' ? `<p class="muted">${esc(S.categories.find(c => c.id === state.cat)?.desc)}</p>` : ''}
      <div class="svc-grid">${list.map(([s, i]) => svcCard(s, i)).join('') || '<p class="muted">No services match.</p>'}</div>`;
    refresh();
  }
  function svcCard(s, i) {
    const P = `services.${i}`;
    return `<article class="svc" id="svc-${esc(s.id)}"><div class="svc-top">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span class="svc-cat">${esc(s.category)}</span>${lbl(s.label)}</div>
      <h3>${esc(s.name)}</h3><p>${esc(s.description)}</p>
      <div class="svc-meta">${pill(s.status)}<span class="st-pill">${esc(s.phase)}</span><span class="st-pill">Priority: ${esc(s.priority)}</span><span class="st-pill">${esc(s.inclusion)}</span></div>
      <div class="svc-price" data-out="svc-price-${i}"></div>
      <div class="small muted" style="margin-top:4px">${esc(s.audience.join(' · '))}</div>
      ${s.feeds ? `<div class="small" style="margin-top:4px;color:var(--blue)">Feeds: ${esc(FEED_NAME[s.feeds])}</div>` : s.coveredBy ? `<div class="small muted" style="margin-top:4px">Cost covered by budget line: ${esc(COVER_NAME(s.coveredBy))}</div>` : ''}
    </div>
    <div class="svc-nums"><div><b data-out="svc-cost-${i}"></b><span>Delivery cost / yr</span></div><div><b data-out="svc-rev-${i}"></b><span>Revenue / yr</span></div><div><b data-out="svc-mar-${i}"></b><span>Contribution</span></div></div>
    <details><summary>Edit details</summary><div class="form">
      <label class="full">Service name${txt(P + '.name')}</label>
      <label class="full">Description${area(P + '.description')}</label>
      <label>Category${sel(P + '.category', S.categories.map(c => c.id), 1)}</label>
      <label>Label${sel(P + '.label', LABELS, 1)}</label>
      <label class="full">Target audience<div class="aud">${AUD.map(a => `<label><input type="checkbox" data-bind="${P}.audience" data-list="1" value="${a}" ${s.audience.includes(a) ? 'checked' : ''} data-rerender="1">${a}</label>`).join('')}</div></label>
      <label>Membership inclusion${sel(P + '.inclusion', INCL, 1)}</label>
      <label>Proposed price / range${txt(P + '.priceText')}</label>
      <label>Scenario price (€)${num(P + '.scenarioPrice', { nullable: 1, step: 10 })}</label>
      <label>Annual demand (${esc(s.priceUnit || 'units')})${num(P + '.demand', { step: 1 })}</label>
      <label>Delivery cost per year (€)${num(P + '.deliveryCost', { step: 100 })}</label>
      <label>Feeds revenue line${`<select data-bind="${P}.feeds" data-rerender="1"><option value="" ${!s.feeds ? 'selected' : ''}>None (covered by budget)</option>${Object.entries(FEED_NAME).map(([k, v]) => `<option value="${k}" ${s.feeds === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`}</label>
      <label>Delivery priority${sel(P + '.priority', PRIO, 1)}</label>
      <label>Launch phase${sel(P + '.phase', PHASES, 1)}</label>
      <label>Status${sel(P + '.status', SVC_STATUS, 1)}</label>
      <label>Responsible workstream${txt(P + '.workstream')}</label>
      <label class="full">Required personnel / resources${txt(P + '.personnel')}</label>
      <label class="full">KPI${txt(P + '.kpi')}</label>
      <label class="full">Notes, risks and assumptions${area(P + '.notes')}</label>
      <div class="full" style="display:flex;justify-content:flex-end"><button class="sbtn small danger" data-act="del-service" data-i="${i}">Delete service</button></div>
    </div></details></article>`;
  }

  function renderMembership() {
    const cols = S.tiers;
    const groups = [...new Set(S.benefits.map(b => b.group))];
    $('#membership').innerHTML = `
      <div class="section-head"><span class="eyebrow">B · Membership model</span><h2>Membership tiers and benefits</h2><p>Fees are global: changing them here updates every projection. Scientific rights such as voting are kept apart from commercial privileges, so sponsorship never buys governance influence.</p></div>
      <div class="box" style="margin-bottom:16px"><div class="slider"><span><b>Adjust all fees</b> <span class="muted">(applies on top of the base fees)</span></span><b data-out="fee-mult"></b><input type="range" min="0.5" max="2" step="0.05" value="${S.feeMultiplier}" data-bind="feeMultiplier" aria-label="Fee multiplier"></div>
      <div class="tiers">${cols.map((t, i) => `<div class="tier aud-${esc((t.audience || '').toLowerCase())}">${t.audience ? `<div class="aud">${esc(t.audience)}</div>` : ''}<div class="tn">${esc(t.name)}</div><div class="td">${esc(t.desc)}</div><div class="tf" data-out="tier-fee-${i}"></div><div class="small muted">per year · model fee (€)</div>${num(`tiers.${i}.fee`, { step: 5, label: t.name + ' fee' })}${t.priceRange ? `<div class="pr-range" style="font-size:.8rem">Range: ${esc(t.priceRange)}</div>` : ''}</div>`).join('')}</div></div>
      ${S.revenueLogic ? `<div class="rl-box"><div><span class="eyebrow" style="margin-bottom:6px">Revenue logic</span><h3 style="margin:0">${esc(S.revenueLogic.core)}</h3></div><ul>${S.revenueLogic.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>` : ''}
      <div class="tbl-wrap" style="margin-bottom:16px"><table class="tbl"><thead><tr><th>Tier</th><th>What they gain</th><th>Usually paid from</th><th>Price range</th></tr></thead><tbody>${cols.map(t => `<tr><td><b>${esc(t.name)}</b></td><td>${esc((t.benefits || []).join(' · '))}</td><td>${esc(t.paidFrom || '')}</td><td>${esc(t.priceRange || '')}</td></tr>`).join('')}</tbody></table></div>
      <div class="tbl-wrap"><table class="tbl mx"><thead><tr><th>Benefit</th>${cols.map(t => `<th style="text-align:center">${esc(t.name)}</th>`).join('')}<th></th></tr></thead><tbody>
      ${groups.map(g => `<tr class="group"><td colspan="${cols.length + 2}">${esc(g)}</td></tr>` + S.benefits.map((b, bi) => b.group !== g ? '' : `<tr><td><input type="text" data-bind="benefits.${bi}.name" value="${esc(b.name)}" style="border:0;padding:2px;font-weight:600" aria-label="Benefit name"></td>${cols.map(t => { const v = b.states[t.id] || 'Not available'; return `<td class="cell"><button class="st-${v.split(' ')[0]}" data-act="cycle" data-b="${bi}" data-t="${t.id}" title="Click to change">${esc(BEN_TXT[v] || v)}</button></td>`; }).join('')}<td><button class="sbtn small" data-act="del-benefit" data-b="${bi}" title="Remove row">✕</button></td></tr>`).join('') + `<tr><td colspan="${cols.length + 2}"><button class="sbtn small" data-act="add-benefit" data-g="${esc(g)}">+ Add benefit</button></td></tr>`).join('')}
      </tbody></table></div>
      <p class="muted small" style="margin-top:8px">Click a cell to cycle: Included → Discounted → Optional paid add-on → Not available → Planned, not yet available.</p>`;
    refresh();
  }

  function renderFinance() {
    const si = S.activeScenario, sc = active(), P = `scenarios.${si}`;
    $('#finance').innerHTML = `
      <div class="section-head"><span class="eyebrow">C · Financial dashboard</span><h2>Operating-year financial model</h2><p>A hypothetical full operating year. Membership dues, donations, sponsorship, commercial income and grants are kept apart, and the congress has its own profit-and-loss so its income is never counted twice.</p></div>
      <div class="caveat"><b>Illustrative only.</b> These projections are not a financial forecast. They exclude VAT and other taxes. Membership dues, donations, sponsorship and commercial service income may be taxed differently under German nonprofit rules; confirm with a tax advisor.</div>
      <div class="scen-tabs">${S.scenarios.map((s, i) => `<button class="${i === si ? 'on' : ''}" data-act="scenario" data-i="${i}"><b>${esc(s.name)}</b><small>${esc(s.desc)}</small></button>`).join('')}</div>
      <div class="kpis" data-out="kpis"></div>
      <div class="panel2">
        <div class="box"><h3>Scenario levers · ${esc(sc.name)}</h3>
          <div class="slider"><span>Membership volume</span><b data-out="vol-${si}"></b><input type="range" min="0.25" max="3" step="0.05" value="${sc.volume || 1}" data-bind="${P}.volume" aria-label="Membership volume"></div>
          <div class="slider"><span>Member growth per year</span><b data-out="mg-${si}"></b><input type="range" min="-20" max="60" step="1" value="${sc.memberGrowth}" data-bind="${P}.memberGrowth"></div>
          <div class="slider"><span>Cost growth per year</span><b data-out="cg-${si}"></b><input type="range" min="0" max="40" step="1" value="${sc.costGrowth}" data-bind="${P}.costGrowth"></div>
          <div class="slider"><span>Other income growth per year</span><b data-out="og-${si}"></b><input type="range" min="-20" max="60" step="1" value="${sc.otherGrowth}" data-bind="${P}.otherGrowth"></div>
          <div class="form" style="padding:0"><label>Scenario name${txt(P + '.name')}</label><label>Opening cash (€)${num(P + '.openingCash', { step: 500, min: -1e9 })}</label><label class="full">Description${txt(P + '.desc')}</label></div>
        </div>
        <div class="box"><h3>Break-even</h3><div data-out="breakeven"></div></div>
        <div class="box"><h3>Revenue by category</h3><div data-out="revchart"></div></div>
        <div class="box"><h3>Costs by category</h3><div data-out="expchart"></div></div>
        <div class="box"><h3>Membership breakdown</h3><div data-out="memchart"></div></div>
        <div class="box"><h3>Three-year projection</h3><div data-out="proj"></div></div>
      </div>
      <h3 style="margin-top:28px">Assumptions · ${esc(sc.name)}</h3>
      <div class="tbl-wrap" data-out="fintable"></div>
      <h3 style="margin-top:28px">Scenario comparison</h3>
      <div class="tbl-wrap" data-out="scencompare"></div>
      <div class="section-head" style="margin-top:40px"><span class="eyebrow">Separate cost centre</span><h2 style="font-size:1.4rem">Congress / event profit and loss</h2><p>Registrations, exhibitions and event sponsorship live here, not in the operating income. Quantities start at zero. ${`<button class="sbtn small" data-act="event-example">Load an illustrative example</button> <button class="sbtn small" data-act="event-zero">Reset to zero</button>`}</p></div>
      <div class="tbl-wrap" data-out="event"></div>`;
    refresh();
  }

  function renderBenchmark() {
    const B = S.benchmark;
    $('#benchmark').innerHTML = `
      <div class="section-head"><span class="eyebrow">D · Benchmarking</span><h2>How comparable organisations work</h2><p>Facts for other organisations come only from the linked pages (reviewed ${esc(B.accessed)}). Where a page states no fee, none is shown. The BiotroniS column is a proposal, and the relevance row is our own assessment.</p></div>
      <div class="tbl-wrap"><table class="tbl" style="min-width:1100px"><thead><tr><th style="width:150px"></th>${B.orgs.map(o => `<th>${esc(o.name)}<div class="ro" style="text-transform:none;letter-spacing:0;font-weight:500">${esc(o.kind)}</div><span class="lbl lbl-existing" style="margin-top:4px">Sourced fact</span></th>`).join('')}<th style="background:var(--blue-soft)">BiotroniS (proposed)<div class="ro" style="text-transform:none;letter-spacing:0;font-weight:500">International Bioelectronics Society</div><span class="lbl lbl-proposed" style="margin-top:4px">Assumption</span></th></tr></thead><tbody>
      ${B.dimensions.map(([k, name]) => `<tr><td><b>${esc(name)}</b></td>${B.orgs.map(o => { const v = o.facts[k] || ''; return `<td class="${/^Not (stated|mentioned|described|applicable)|^No prices/.test(v) ? 'muted' : ''}">${esc(v)}</td>`; }).join('')}<td style="background:#F7F9FD">${esc(B.ibs[k])}</td></tr>`).join('')}
      <tr><td><b>Relevance to BiotroniS</b><div class="ro">BiotroniS assessment</div></td>${B.orgs.map(o => `<td><i>${esc(B.relevance[o.name])}</i></td>`).join('')}<td style="background:#F7F9FD">—</td></tr>
      <tr><td><b>Sources</b></td>${B.orgs.map(o => `<td>${o.sources.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\/(www\.)?/, ''))}</a>`).join('<br>')}</td>`).join('')}<td style="background:#F7F9FD"><a href="https://biotronis.de/" target="_blank" rel="noopener">biotronis.de</a><div class="ro">initiating network</div></td></tr>
      </tbody></table></div>`;
  }

  // roadmap
  const mIdx = m => { const [y, mo] = m.split('-').map(Number); return y * 12 + mo - 1; };
  const G0 = mIdx('2026-11'), G1 = mIdx('2030-07');
  const pct = i => ((i - G0) / (G1 - G0) * 100).toFixed(2) + '%';
  function gantt() {
    const phases = [...new Set(S.roadmap.map(t => t.phase))];
    const years = [2027, 2028, 2029, 2030].map(y => mIdx(y + '-01'));
    const now = new Date(), nowI = now.getFullYear() * 12 + now.getMonth();
    const grid = years.map(y => `<div class="g-grid" style="left:${pct(y)}"></div>`).join('') + (nowI >= G0 && nowI <= G1 ? `<div class="g-today" style="left:${pct(nowI + now.getDate() / 31)}" title="Today"></div>` : '');
    return `<div class="g-inner"><div class="g-row g-head"><div class="g-name">Task</div><div class="g-track">${years.map(y => `<div class="g-year" style="left:${pct(y)}">${Math.floor(y / 12)}</div>`).join('')}</div></div>
      ${phases.map(ph => `<div class="g-row g-phase"><div class="g-name">${esc(ph)}</div><div class="g-track">${grid}</div></div>` + S.roadmap.filter(t => t.phase === ph).map(t => {
        const a = mIdx(t.start), b = mIdx(t.end) + 1;
        const tipTxt = `${esc(t.name)}<br>${esc(t.start)} → ${esc(t.end)}<br>Owner: ${esc(t.owner)}<br>Approval: ${esc(t.approval)}${t.cost ? '<br>Cost: ' + eur(t.cost) : ''}<br>Milestone: ${esc(t.milestone)}`;
        return `<div class="g-row"><div class="g-name">${t.isMilestone ? '◆' : ''} ${esc(t.name)}</div><div class="g-track">${grid}${t.isMilestone ? `<div class="g-ms" style="left:${pct((a + b) / 2)}" data-tip="${esc(tipTxt)}"></div>` : `<div class="g-bar ${t.approval === 'Approved' ? 'approved' : ''}" style="left:${pct(a)};width:calc(${pct(b)} - ${pct(a)})" data-tip="${esc(tipTxt)}"></div>`}</div></div>`;
      }).join('')).join('')}</div>`;
  }
  function roadCost() {
    const phases = [...new Set(S.roadmap.map(t => t.phase))];
    return phases.map(p => `<span class="st-pill">${esc(p)}: ${eur(S.roadmap.filter(t => t.phase === p).reduce((a, t) => a + (+t.cost || 0), 0))}</span>`).join(' ') + ` <span class="st-pill"><b>Total ${eur(S.roadmap.reduce((a, t) => a + (+t.cost || 0), 0))}</b></span>`;
  }
  function renderRoadmap() {
    $('#roadmap').innerHTML = `
      <div class="section-head"><span class="eyebrow">E · Roadmap and implementation</span><h2>From founding to an established society</h2><p>All items are planned, not yet operational. Bars turn green when approved; diamonds are milestones. Expected costs are one-off implementation costs on top of the operating budget.</p></div>
      <div class="gantt" data-out="gantt"></div>
      <div class="chips" style="margin:14px 0" data-out="roadcost"></div>
      <div class="tbl-wrap"><table class="tbl road" style="min-width:1500px"><thead><tr><th>Task</th><th>Phase</th><th>Start</th><th>End</th><th>Owner</th><th>Depends on</th><th>Approval</th><th class="n">Expected cost (€)</th><th>Measurable milestone</th><th></th></tr></thead><tbody>
      ${S.roadmap.map((t, i) => { const P = `roadmap.${i}`; return `<tr><td style="min-width:220px">${txt(P + '.name')}</td><td>${sel(P + '.phase', [...new Set(S.roadmap.map(x => x.phase))])}</td><td><input type="month" data-bind="${P}.start" value="${esc(t.start)}"></td><td><input type="month" data-bind="${P}.end" value="${esc(t.end)}"></td><td>${txt(P + '.owner')}</td><td>${txt(P + '.depends')}</td><td>${sel(P + '.approval', APPR)}</td><td>${num(P + '.cost', { step: 100 })}</td><td style="min-width:220px">${txt(P + '.milestone')}</td><td><button class="sbtn small" data-act="del-task" data-i="${i}" title="Remove">✕</button></td></tr>`; }).join('')}
      </tbody></table></div><button class="sbtn" style="margin-top:10px" data-act="add-task">+ Add task</button>`;
    refresh();
  }

  // decision center
  function dcBudget() {
    const sc = S.scenarios.find(s => s.name === 'Base') || active(), c = calc(sc);
    return `<div class="kpis" style="grid-template-columns:repeat(2,1fr)">
      <div class="kpi"><div class="k">Membership dues</div><div class="v">${eur(c.membership)}</div><div class="s">${int(c.members)} members</div></div>
      <div class="kpi"><div class="k">Operating budget</div><div class="v">${eur(c.totalCosts)}</div><div class="s">base operating year</div></div>
      <div class="kpi"><div class="k">Result</div><div class="v ${c.unrestrictedResult < 0 ? 'neg' : 'pos'}">${eur(c.unrestrictedResult)}</div><div class="s">unrestricted</div></div>
      <div class="kpi"><div class="k">Break-even</div><div class="v">${int(c.membersNeeded)}</div><div class="s">members at current mix</div></div></div>
      <p class="small muted" style="margin:0">${esc(sc.name)} scenario. Illustrative, excludes taxes and events.</p>`;
  }
  function approvals() {
    const count = (arr, k, v) => arr.filter(x => x[k] === v).length;
    return `<span class="st-pill status-Open">${count(S.decisions, 'status', 'Open')} open</span><span class="st-pill status-Under-discussion">${count(S.decisions, 'status', 'Under discussion')} under discussion</span><span class="st-pill status-Approved">${count(S.decisions, 'status', 'Approved')} approved</span><span class="st-pill status-Rejected">${count(S.decisions, 'status', 'Rejected')} rejected</span>`;
  }
  const launchServices = () => S.services.filter(s => s.label !== 'Existing BiotroniS Saxony capability' && /2027/.test(s.phase) && s.priority === 'High');
  function renderDecisions() {
    $('#vp').textContent = S.valueProposition;
    $('#decisions').innerHTML = `
      <div class="section-head"><span class="eyebrow">F · Core-team decision center</span><h2>For the founding partners</h2><p>A one-page view for the founding partners. Use <b>▶ Present</b> for a short meeting, or <b>Print summary</b> for a handout.</p></div>
      <div class="dc-grid">
        <div class="box"><h3>Why BiotroniS</h3><ul class="dlist plain">
          <li>Bioelectronics spans materials, devices, neuroscience and medicine, but there is no international society that brings these communities together.</li>
          <li>The network map already shows ${'<span id="dc-people">hundreds of</span>'} active researchers across many countries and institutions.</li>
          <li>Dresden offers a strong base, with the BiotroniS Saxony network as initiator and an independent German e.V. as legal home.</li>
          <li>Services link research, industry and medicine, from first contact to translation.</li></ul></div>
        <div class="box"><h3>Year-one budget (operating year)</h3><div data-out="dcbudget"></div></div>
        <div class="box w12"><h3>Six proposed service pillars</h3><div class="pillars">${S.categories.map(c => `<div class="pillar"><b>${esc(c.id)}</b><span>${esc(c.desc)}</span></div>`).join('')}</div></div>
        <div class="box w4"><h3>Proposed membership tiers</h3><ul class="dlist">${S.tiers.map((t, i) => `<li><span style="flex:1">${esc(t.name)}</span><b data-out="tier-fee-${i}"></b></li>`).join('')}</ul></div>
        <div class="box w4"><h3>Priority services for launch</h3><ul class="dlist">${launchServices().map(s => `<li><span style="flex:1">${esc(s.name)}</span><span class="st-pill">${esc(s.phase)}</span></li>`).join('')}</ul></div>
        <div class="box w4"><h3>Dependencies and risks</h3><ul class="dlist">${S.risks.map(r => `<li><span class="st-pill ${r.kind === 'Risk' ? 'status-Open' : 'status-Under-discussion'}">${esc(r.kind)}</span><span>${esc(r.title)}</span></li>`).join('')}</ul></div>
        <div class="box w12"><h3>Open decisions requiring approval</h3><div class="appr" data-out="approvals"></div>
          <div class="tbl-wrap"><table class="tbl dec" style="min-width:1400px"><thead><tr><th>Decision</th><th>Proposed choice</th><th>Rationale</th><th>Alternatives</th><th>Status</th><th>Owner</th><th>Notes</th></tr></thead><tbody>
          ${S.decisions.map((d, i) => { const P = `decisions.${i}`; return `<tr><td style="min-width:170px"><b>${esc(d.title)}</b></td><td>${area(P + '.proposed')}</td><td>${area(P + '.rationale')}</td><td>${area(P + '.alternatives')}</td><td style="min-width:150px">${sel(P + '.status', DEC_STATUS, 1)}</td><td>${txt(P + '.owner')}</td><td>${area(P + '.notes')}</td></tr>`; }).join('')}
          </tbody></table></div></div>
      </div>`;
    fetch('/data/people.json').then(r => r.json()).then(p => { const el = $('#dc-people'); if (el) el.textContent = p.length.toLocaleString('en-GB'); }).catch(() => {});
    refresh();
  }

  const renders = { decisions: renderDecisions, services: renderServices, membership: renderMembership, finance: renderFinance, benchmark: renderBenchmark, roadmap: renderRoadmap };
  function show(tab) {
    if (!renders[tab]) tab = 'decisions';
    state.tab = tab;
    $$('.st-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    $$('.st-section').forEach(s => s.hidden = s.id !== 'tab-' + tab);
    renders[tab]();
    if (location.hash.slice(1) !== tab) history.replaceState(null, '', '#' + tab);
  }
  function renderAll() {
    const y = scrollY, f = document.activeElement?.dataset?.bind;
    renders[state.tab]();
    scrollTo(0, y);
    if (f) { const el = $(`[data-bind="${CSS.escape(f)}"]`); if (el && el.type !== 'checkbox') el.focus(); }
  }

  /* ---------- actions ---------- */
  let resetArmed = false;
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-tab],[data-act],[data-cat]');
    if (!t) { if (!e.target.closest('#menu')) $('#menu')?.classList.remove('open'); return; }
    if (t.dataset.tab) return show(t.dataset.tab);
    if (t.dataset.cat) { state.cat = t.dataset.cat; return renderServices(); }
    const a = t.dataset.act, i = +t.dataset.i;
    if (a === 'scenario') { S.activeScenario = i; save(); renderFinance(); }
    if (a === 'add-service') {
      const cat = state.cat === 'All' ? 'Connect' : state.cat;
      S.services.unshift({ id: 'svc-' + Date.now(), category: cat, name: 'New service', description: '', audience: [], inclusion: 'Included', priceText: 'To be defined', priceRange: null, priceUnit: '', scenarioPrice: null, deliveryCost: 0, demand: 0, personnel: '', priority: 'Medium', phase: 'Long-term', status: 'Proposed', label: 'Proposed BiotroniS service', workstream: '', kpi: '', notes: '', feeds: null, coveredBy: null });
      save(); state.label = state.status = state.phase = state.aud = state.q = ''; renderServices(); const d = $('.svc details'); if (d) d.open = true;
    }
    if (a === 'del-service') { if (t.dataset.armed) { S.services.splice(i, 1); save(); renderServices(); } else { t.dataset.armed = 1; t.textContent = 'Click again to delete'; } }
    if (a === 'cycle') { const b = S.benefits[+t.dataset.b], cur = b.states[t.dataset.t] || 'Not available'; b.states[t.dataset.t] = BEN[(BEN.indexOf(cur) + 1) % BEN.length]; save(); renderMembership(); }
    if (a === 'add-benefit') { S.benefits.push({ group: t.dataset.g, name: 'New benefit', states: Object.fromEntries(S.tiers.map(x => [x.id, 'Not available'])) }); save(); renderMembership(); }
    if (a === 'del-benefit') { S.benefits.splice(+t.dataset.b, 1); save(); renderMembership(); }
    if (a === 'add-task') { S.roadmap.push({ id: 't' + Date.now(), phase: S.roadmap.at(-1)?.phase || 'Phase 1', name: 'New task', start: '2027-01', end: '2027-03', owner: '', depends: '', approval: 'Open', cost: 0, milestone: '', isMilestone: false }); save(); renderRoadmap(); }
    if (a === 'del-task') { S.roadmap.splice(i, 1); save(); renderRoadmap(); }
    if (a === 'event-example') { Object.assign(S.event, clone(S.eventExample || seed.eventExample), { attendees: clone((S.eventExample || seed.eventExample).attendees) }); save(); renderFinance(); }
    if (a === 'event-zero') { Object.assign(S.event, { attendees: { member: 0, nonmember: 0, student: 0 }, booths: 0, sponsorship: 0, fixed: 0, speakers: 0, staff: 0 }); save(); renderFinance(); }
    if (a === 'export-json') download('ibs-strategy.json', JSON.stringify(S, null, 1), 'application/json');
    if (a === 'export-services') exportServices();
    if (a === 'export-finance') exportFinance();
    if (a === 'reset') {
      if (!resetArmed) { resetArmed = true; t.textContent = 'Click again: discard all edits'; setTimeout(() => { resetArmed = false; t.textContent = 'Reset to default data'; }, 4000); return; }
      localStorage.removeItem(KEY); S = clone(seed); resetArmed = false; t.textContent = 'Reset to default data'; show(state.tab); $('#menu').classList.remove('open');
    }
  });
  $('#btn-menu')?.addEventListener('click', e => { e.stopPropagation(); $('#menu').classList.toggle('open'); });
  document.addEventListener('input', e => {
    const f = e.target.dataset?.filter; if (!f) return;
    state[f] = e.target.value;
    if (f === 'q') { const pos = e.target.selectionStart; renderServices(); const s = $('[data-filter="q"]'); s.focus(); s.setSelectionRange(pos, pos); } else renderServices();
  });
  $('#import')?.addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const d = JSON.parse(await f.text()); if (!d.services || !d.scenarios || !d.tiers) throw new Error('Not a strategy export'); S = d; S.version = seed.version; save(); show(state.tab); $('#menu').classList.remove('open'); }
    catch (err) { $('#saved').textContent = 'Import failed: ' + err.message; }
    e.target.value = '';
  });

  function download(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const csv = rows => '﻿' + rows.map(r => r.map(v => { v = v == null ? '' : String(v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\n');
  function exportServices() {
    const h = ['Category', 'Service', 'Label', 'Description', 'Target audience', 'Membership inclusion', 'Proposed price', 'Scenario price (EUR)', 'Annual demand', 'Demand unit', 'Delivery cost per year (EUR)', 'Revenue per year (EUR)', 'Contribution (EUR)', 'Feeds', 'Personnel/resources', 'Priority', 'Launch phase', 'Status', 'Workstream', 'KPI', 'Notes'];
    download('ibs-service-catalogue.csv', csv([h, ...S.services.map(s => [s.category, s.name, s.label, s.description, s.audience.join('; '), s.inclusion, s.priceText, s.scenarioPrice, s.demand, s.priceUnit, s.deliveryCost, svcRevenue(s), svcMargin(s), s.feeds ? FEED_NAME[s.feeds] : (s.coveredBy ? 'Budget: ' + COVER_NAME(s.coveredBy) : ''), s.personnel, s.priority, s.phase, s.status, s.workstream, s.kpi, s.notes])]), 'text/csv');
  }
  function exportFinance() {
    const rows = [['Section', 'Item', ...S.scenarios.map(s => s.name)]];
    const cs = S.scenarios.map(s => calc(s));
    S.tiers.forEach(t => rows.push(['Membership fee (EUR, after global adjustment)', t.name, ...S.scenarios.map(() => fee(t))]));
    S.tiers.forEach((t, k) => rows.push(['Members (year 1)', t.name, ...cs.map(c => c.tiers[k].units)]));
    S.revenueLines.forEach((r, k) => rows.push(['Revenue: ' + r.stream, r.name, ...cs.map(c => Math.round(c.lines[k].value))]));
    S.expenseLines.forEach((e, k) => rows.push(['Expense', e.name, ...cs.map(c => Math.round(c.exp[k].value))]));
    rows.push(['Scenario', 'Membership volume factor', ...S.scenarios.map(s => s.volume)], ['Scenario', 'Member growth % per year', ...S.scenarios.map(s => s.memberGrowth)], ['Scenario', 'Cost growth % per year', ...S.scenarios.map(s => s.costGrowth)], ['Scenario', 'Other income growth % per year', ...S.scenarios.map(s => s.otherGrowth)], ['Scenario', 'Opening cash', ...S.scenarios.map(s => s.openingCash)], ['Scenario', 'Grant-funded spending', ...S.scenarios.map(s => s.restrictedSpend)]);
    rows.push(['Result', 'Gross revenue', ...cs.map(c => Math.round(c.gross))], ['Result', 'Total costs', ...cs.map(c => Math.round(c.totalCosts))], ['Result', 'Unrestricted surplus/deficit', ...cs.map(c => Math.round(c.unrestrictedResult))], ['Result', 'Members needed to break even', ...cs.map(c => c.membersNeeded)]);
    rows.push(['Event P&L', 'Included in operating view', ...S.scenarios.map(() => S.event.include ? 'yes' : 'no')], ['Event P&L', 'Event result', ...S.scenarios.map(() => Math.round(eventPL().net))]);
    rows.push(['Note', 'Illustrative only; not a financial forecast; excludes VAT and other taxes', ...S.scenarios.map(() => '')]);
    download('ibs-financial-assumptions.csv', csv(rows), 'text/csv');
  }

  /* ---------- presentation ---------- */
  let slide = 0;
  function slides() {
    const base = S.scenarios.find(s => s.name === 'Base') || active(), c = calc(base), p = projection(base);
    const decided = S.decisions.filter(d => d.status !== 'Approved' && d.status !== 'Rejected');
    return [
      `<span class="eyebrow">International Bioelectronics Society · in foundation</span><h2>${esc(S.valueProposition)}</h2><p class="big">An international scientific society for bioelectronics, with its legal home in Dresden as an independent German e.V. Initiated by the BiotroniS network.</p>`,
      `<span class="eyebrow">What we would offer</span><h2>Six service pillars</h2><div class="pillars">${S.categories.map(x => `<div class="pillar"><b>${esc(x.id)}</b><span>${esc(x.desc)}</span></div>`).join('')}</div>`,
      `<span class="eyebrow">Proposed membership</span><h2>${S.tiers.length} tiers, one community</h2><div class="tiers">${S.tiers.map(t => `<div class="tier"><div class="tn">${esc(t.name)}</div><div class="td">${esc(t.desc)}</div><div class="tf">${eur(fee(t))}${t.plus ? '+' : ''}</div><div class="small muted">per year</div></div>`).join('')}</div><p class="big" style="margin-top:20px;font-size:1.1rem">Matchmaking between clinicians, researchers, start-ups and companies is the core. Voting rights stay with individual scientific members; sponsorship never buys governance influence.</p>`,
      `<span class="eyebrow">Operating year · ${esc(base.name)} scenario · illustrative</span><h2>Can it pay for itself?</h2><div class="kpis"><div class="kpi"><div class="k">Membership dues</div><div class="v">${eur(c.membership)}</div><div class="s">${int(c.members)} members</div></div><div class="kpi"><div class="k">Operating costs</div><div class="v">${eur(c.totalCosts)}</div></div><div class="kpi"><div class="k">Result</div><div class="v ${c.unrestrictedResult < 0 ? 'neg' : 'pos'}">${eur(c.unrestrictedResult)}</div></div><div class="kpi"><div class="k">Break-even</div><div class="v">${int(c.membersNeeded)}</div><div class="s">members at current mix</div></div></div><div style="max-width:640px">${cols(p.map(y => ({ label: 'Year ' + y.year, rev: y.c.gross, cost: y.c.totalCosts })))}</div><p class="small muted">Not a forecast. Excludes taxes and congress income, which is planned as a separate cost centre.</p>`,
      `<span class="eyebrow">Launch in H2 2027</span><h2>Priority services</h2><ul class="dlist big">${launchServices().map(s => `<li>${esc(s.name)} <span class="lbl lbl-${lblClass(s.label)}" style="margin-left:auto">${esc(s.label)}</span></li>`).join('')}</ul><p class="big" style="font-size:1.1rem;margin-top:16px">Public introduction at the Bioelectronics Symposium, Dresden, 19–21 May 2027.</p>`,
      `<span class="eyebrow">What could hold us back</span><h2>Dependencies and risks</h2><ul class="dlist big">${S.risks.map(r => `<li><span class="st-pill ${r.kind === 'Risk' ? 'status-Open' : 'status-Under-discussion'}">${esc(r.kind)}</span>${esc(r.title)}</li>`).join('')}</ul>`,
      `<span class="eyebrow">For decision today</span><h2>${decided.length} open decisions</h2><ul class="dlist">${decided.map(d => `<li style="font-size:1.05rem"><b style="min-width:300px">${esc(d.title)}</b><span style="flex:1">${esc(d.proposed)}</span>${pill(d.status)}</li>`).join('')}</ul>`
    ];
  }
  function showSlide() {
    const s = slides(); slide = Math.max(0, Math.min(slide, s.length - 1));
    $('#pv-slide').innerHTML = s[slide];
    $('#pv-dots').innerHTML = s.map((_, i) => `<span class="${i === slide ? 'on' : ''}"></span>`).join('');
    $('#pv-next').textContent = slide === s.length - 1 ? 'Finish' : 'Next →';
  }
  function present(on) {
    $('#present').classList.toggle('on', on); document.body.style.overflow = on ? 'hidden' : '';
    if (on) { slide = 0; showSlide(); document.documentElement.requestFullscreen?.().catch(() => {}); } else if (document.fullscreenElement) document.exitFullscreen?.();
  }
  $('#btn-present')?.addEventListener('click', () => present(true));
  $('#pv-close')?.addEventListener('click', () => present(false));
  $('#pv-prev')?.addEventListener('click', () => { slide--; showSlide(); });
  $('#pv-next')?.addEventListener('click', () => { if (slide === slides().length - 1) return present(false); slide++; showSlide(); });
  document.addEventListener('keydown', e => {
    if (!$('#present')?.classList.contains('on')) return;
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); if (slide < slides().length - 1) { slide++; showSlide(); } }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { slide--; showSlide(); }
    if (e.key === 'Escape') present(false);
  });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && $('#present')?.classList.contains('on')) present(false); });

  /* ---------- print summary ---------- */
  function printSummary() {
    const base = S.scenarios.find(s => s.name === 'Base') || active(), c = calc(base), p = projection(base), ev = eventPL();
    $('#print-summary').innerHTML = `<div style="display:flex;align-items:center;gap:10px"><img src="/assets/biotronis-logo.png" style="height:30px;width:auto" alt="BiotroniS"><b>International Bioelectronics Society · in foundation</b></div>
      <h1>Society Services &amp; Financial Strategy</h1><p><i>${esc(S.valueProposition)}</i></p>
      <p class="small">Management summary for the founding partners, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. Working draft: the society is not yet registered; leadership, services and fees are proposals until approved. The BiotroniS Saxony network is the initiator, not the legal owner of the society.</p>
      <h2>Service pillars and launch priorities</h2><table class="tbl"><tbody>${S.categories.map(x => `<tr><td><b>${esc(x.id)}</b></td><td>${esc(x.desc)}</td><td>${S.services.filter(s => s.category === x.id).map(s => esc(s.name) + ` (${esc(s.label.replace(' BiotroniS service', '').replace(' BiotroniS capability', ' BiotroniS'))}, ${esc(s.phase)})`).join('; ')}</td></tr>`).join('')}</tbody></table>
      <h2>Membership tiers (per year)</h2><table class="tbl"><tbody><tr>${S.tiers.map(t => `<td><b>${esc(t.name)}</b><br>${eur(fee(t))}${t.plus ? '+' : ''}</td>`).join('')}</tr></tbody></table>
      <h2>Operating-year model · ${esc(base.name)} scenario (illustrative)</h2>
      <table class="tbl"><tbody><tr><td>Membership dues (${int(c.members)} members)</td><td class="n">${eur(c.membership)}</td></tr>${c.lines.filter(l => l.value).map(l => `<tr><td>${esc(l.name)} (${esc(l.stream)})</td><td class="n">${eur(l.value)}</td></tr>`).join('')}<tr class="total"><td>Gross revenue</td><td class="n">${eur(c.gross)}</td></tr>${c.exp.filter(e => e.value).map(e => `<tr><td>${esc(e.name)}</td><td class="n">${eur(e.value)}</td></tr>`).join('')}<tr class="total"><td>Total costs</td><td class="n">${eur(c.totalCosts)}</td></tr><tr><td><b>Unrestricted result</b></td><td class="n"><b>${eur(c.unrestrictedResult)}</b></td></tr><tr><td>Members needed to break even (current mix)</td><td class="n">${int(c.membersNeeded)}</td></tr><tr><td>Unrestricted cash after 3 years</td><td class="n">${eur(p[2].cash)}</td></tr></tbody></table>
      <p class="small">Scenarios: ${S.scenarios.map(s => { const x = calc(s); return `${esc(s.name)} ${eur(x.unrestrictedResult)}`; }).join(' · ')}. Congress P&L kept separate (current result ${eur(ev.net)}${S.event.include ? ', included' : ', not included'}). Not a financial forecast; excludes VAT and other taxes; dues, donations, sponsorship and commercial income may be taxed differently.</p>
      <h2>Decisions requiring approval</h2><table class="tbl"><thead><tr><th>Decision</th><th>Proposed choice</th><th>Status</th><th>Owner</th></tr></thead><tbody>${S.decisions.map(d => `<tr><td>${esc(d.title)}</td><td>${esc(d.proposed)}</td><td>${esc(d.status)}</td><td>${esc(d.owner)}</td></tr>`).join('')}</tbody></table>
      <h2>Dependencies and risks</h2><ul>${S.risks.map(r => `<li>${esc(r.kind)}: ${esc(r.title)}</li>`).join('')}</ul>
      <h2>Roadmap</h2><table class="tbl"><tbody>${[...new Set(S.roadmap.map(t => t.phase))].map(ph => `<tr><td><b>${esc(ph)}</b></td><td>${S.roadmap.filter(t => t.phase === ph).map(t => esc(t.name)).join('; ')}</td></tr>`).join('')}</tbody></table>`;
  }
  $('#btn-print')?.addEventListener('click', () => { printSummary(); window.print(); });
  window.addEventListener('beforeprint', printSummary);

  $('#vp').textContent = S.valueProposition;
  window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  show(state.tab);
  window.BT_STRATEGY = { calc, eventPL, get state() { return S; } }; // for testing in the console
})();
