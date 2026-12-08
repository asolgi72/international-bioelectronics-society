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
  const RL = S.revenueLogic || seed.revenueLogic;
  const tierCard = t => `<div class="tier aud-${esc((t.audience || '').toLowerCase())}">
      <div class="aud">${esc(t.audience || '')}</div><div class="tn">${esc(t.name)}</div><div class="td">${esc(t.desc)}</div>
      <div class="pr-range">${esc(t.priceRange || ('€' + fee(t).toLocaleString('en-GB') + (t.plus ? '+' : '') + ' per year'))}</div>
      ${t.benefits ? `<div class="kk">What they gain</div><ul class="small">${t.benefits.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
      ${t.paidFrom ? `<div class="kk">Usually paid from</div><p class="small" style="margin:0;color:var(--ink-2)">${esc(t.paidFrom)}</p>` : ''}
    </div>`;
  document.getElementById('pub-tiers').innerHTML = `<div class="section-head"><span class="eyebrow">Proposed membership</span><h2>Who joins, what they gain, who pays</h2><p>Price ranges under discussion. Voting rights stay with individual scientific members (students, researchers, clinicians). Company and partner memberships bring visibility and partnership benefits, not governance rights.</p></div>
    ${RL ? `<div class="rl-box"><div><span class="eyebrow" style="margin-bottom:6px">Core value</span><h3 style="margin:0">${esc(RL.core)}</h3></div><ul>${RL.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></div>` : ''}
    <div class="tiers pub-tiers">${S.tiers.map(tierCard).join('')}</div>
    ${RL && RL.partnerExamples ? `<p class="muted small" style="margin-top:14px"><b>Partner programme:</b> ${esc(RL.partnerExamples)}</p>` : ''}`;
})();
