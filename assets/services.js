/* Public-facing view of the proposed service catalogue (read-only). Uses the
   strategy workspace edits saved in this browser, or the default data. */
(async function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const seed = await fetch('/data/strategy.json', { cache: 'no-cache' }).then(r => r.json());
  let S = seed;
  try { const s = JSON.parse(localStorage.getItem('ibs-strategy-v1')); if (s && s.version === seed.version) S = s; } catch (e) {}
  const when = p => ({ '2027 H1': 'Planned for early 2027', '2027 H2': 'Planned from late 2027', '2028': 'Planned from 2028', 'Long-term': 'Future opportunity' }[p] || p);
  const tag = s => s.label === 'Approved BiotroniS service' ? '<span class="lbl lbl-approved">Approved, launching soon</span>' : s.label === 'Future opportunity' ? '<span class="lbl lbl-future">Future opportunity</span>' : '<span class="lbl lbl-proposed">Proposed</span>';
  const own = S.services.filter(s => s.label !== 'Existing BiotroniS Saxony capability' && s.status !== 'Rejected');
  const bt = S.services.filter(s => s.label === 'Existing BiotroniS Saxony capability');
  document.getElementById('vp').textContent = S.valueProposition;
  document.getElementById('pub').innerHTML = S.categories.map(c => {
    const items = own.filter(s => s.category === c.id);
    if (!items.length) return '';
    return `<div class="pub-pillar"><div><h3>${esc(c.id)}</h3><p class="muted">${esc(c.desc)}</p></div><div class="pub-list">${items.map(s => `<div class="pub-item"><div style="margin-bottom:6px">${tag(s)}</div><b>${esc(s.name)}</b><p>${esc(s.description)}</p><div class="pr">${esc(s.priceText)}</div><div class="small muted">${esc(when(s.phase))} · for ${esc(s.audience.join(', ').toLowerCase())}</div></div>`).join('')}</div></div>`;
  }).join('') + (bt.length ? `<div class="pub-pillar"><div><h3 style="color:#333">From the initiating network</h3><p class="muted">Existing offerings of BiotroniS Saxony, the regional network that initiated the society. It is a separate organisation.</p></div><div class="pub-list">${bt.map(s => `<div class="pub-item"><div style="margin-bottom:6px"><span class="lbl lbl-existing">BiotroniS, existing</span></div><b>${esc(s.name)}</b><p>${esc(s.description.replace(/ Source:.*$/, ''))}</p></div>`).join('')}</div></div>` : '');
  const fee = t => Math.round(t.fee * (S.feeMultiplier || 1));
  const perks = t => S.benefits.filter(b => b.states[t.id] === 'Included' || b.states[t.id] === 'Discounted').map(b => b.name + (b.states[t.id] === 'Discounted' ? ' (discounted)' : ''));
  document.getElementById('pub-tiers').innerHTML = `<div class="section-head"><span class="eyebrow">Proposed membership</span><h2>Membership tiers</h2><p>Annual fees under discussion. Voting rights stay with individual scientific members; corporate and partner tiers carry visibility and partnership benefits, not governance rights.</p></div>
    <div class="tiers" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">${S.tiers.map(t => `<div class="tier"><div class="tn">${esc(t.name)}</div><div class="td">${esc(t.desc)}</div><div class="tf">€${fee(t).toLocaleString('en-GB')}${t.plus ? '+' : ''}</div><div class="small muted" style="margin-bottom:8px">per year, proposed</div><ul class="small" style="padding-left:18px;margin:0;color:var(--ink-2)">${perks(t).map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>`).join('')}</div>`;
})();
