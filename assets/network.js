(async function () {
  const [INST, PEOPLE] = await Promise.all([
    fetch('/data/institutions.json').then(r => r.json()),
    fetch('/data/people.json').then(r => r.json())
  ]);
  const instById = Object.fromEntries(INST.map(i => [i.id, i]));
  const personById = Object.fromEntries(PEOPLE.map(p => [p.id, p]));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const initials = n => n.split(/\s+/).filter(w => !/\.$/.test(w)).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const isManual = p => !/BiotroNiS database/.test(p.source || '');

  const state = { tab: 'inst', q: '', country: '', series: '', inst: null, person: null };

  // filters
  const countries = [...new Set(INST.map(i => i.country))].sort();
  const series = [...new Set(PEOPLE.flatMap(p => (p.events || []).map(e => e.series)))].sort();
  const fC = document.getElementById('fCountry'), fS = document.getElementById('fSeries');
  countries.forEach(c => fC.insertAdjacentHTML('beforeend', `<option>${esc(c)}</option>`));
  series.forEach(s => fS.insertAdjacentHTML('beforeend', `<option>${esc(s)}</option>`));

  const personMatchesSeries = p => !state.series || (p.events || []).some(e => e.series === state.series) || (p.announced2027 || []).some(e => e.series === state.series);
  const peopleAt = id => PEOPLE.filter(p => p.institution === id && personMatchesSeries(p))
    .sort((a, b) => ((b.stats?.editions || 0) - (a.stats?.editions || 0)) || a.name.localeCompare(b.name));
  const instVisible = i => (!state.country || i.country === state.country) && peopleAt(i.id).length > 0;

  // map
  const map = L.map('map', { worldCopyJump: true, minZoom: 2, zoomControl: true }).setView([30, 10], 2);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19, className: 'base-tiles'
  }).addTo(map);
  const cluster = L.markerClusterGroup({
    showCoverageOnHover: false, maxClusterRadius: 38, spiderfyOnMaxZoom: true,
    iconCreateFunction: c => {
      const n = c.getAllChildMarkers().reduce((s, m) => s + m.options.count, 0);
      const d = Math.min(56, 30 + Math.sqrt(n) * 3);
      return L.divIcon({ html: `<div class="marker-cluster-custom" style="width:${d}px;height:${d}px">${n}</div>`, className: '', iconSize: [d, d] });
    }
  });
  map.addLayer(cluster);
  const markers = {};
  function drawMarkers() {
    cluster.clearLayers();
    for (const i of INST) {
      if (!instVisible(i)) continue;
      const n = peopleAt(i.id).length, d = Math.min(40, 18 + Math.sqrt(n) * 5);
      const m = L.marker([i.lat, i.lng], {
        count: n,
        icon: L.divIcon({ className: '', html: `<div class="inst-marker ${state.inst === i.id ? 'sel' : ''}" style="width:${d}px;height:${d}px">${n}</div>`, iconSize: [d, d] })
      });
      m.bindTooltip(`<b>${esc(i.name)}</b><br>${esc(i.city)}, ${esc(i.country)} · ${n} ${n === 1 ? 'person' : 'people'}`, { direction: 'top', offset: [0, -d / 2] });
      m.on('click', () => openInst(i.id));
      markers[i.id] = m;
      cluster.addLayer(m);
    }
  }

  // panel
  const body = document.getElementById('body');
  function stats() {
    const placed = PEOPLE.filter(p => p.institution).length;
    document.getElementById('pstats').innerHTML =
      `<span><b>${PEOPLE.length}</b> people</span><span><b>${INST.length}</b> institutions</span><span><b>${countries.length}</b> countries</span><span><b>${PEOPLE.length - placed}</b> unplaced</span>`;
  }

  function personCard(p, open) {
    const i = instById[p.institution];
    const s = p.stats;
    const events = (p.events || []).map(e => {
      const srcs = String(e.source || '').split(/;\s*/).filter(Boolean).map((u, k) => `<a href="${esc(u)}" target="_blank" rel="noopener">source${k ? ' ' + (k + 1) : ''}</a>`).join(' · ');
      const aff = e.affiliationAtSource && e.affiliationAtSource !== p.affiliationAsListed ? `<div class="ev-note">listed as: ${esc(e.affiliationAtSource)}</div>` : '';
      return `<li><span class="yr">${esc(e.year)}</span><div><b>${esc(e.series)}</b> · ${esc(e.role)}${aff}<div class="ev-src">${srcs}</div></div></li>`;
    }).join('');
    const fut = (p.announced2027 || []).map(e => `<li><span class="yr">${esc(e.year)}</span><div><b>${esc(e.series)}</b> · ${esc(e.role)} <span class="badge">announced</span><div class="ev-src"><a href="${esc(e.source)}" target="_blank" rel="noopener">source</a></div></div></li>`).join('');
    const extra = [
      p.position && `<div><b>Position:</b> ${esc(p.position)}</div>`,
      p.department && `<div><b>Department:</b> ${esc(p.department)}</div>`,
      p.researchFocus && `<div><b>Research focus:</b> ${esc(p.researchFocus)}</div>`,
      p.website && `<div><a href="${esc(p.website)}" target="_blank" rel="noopener">Profile / website ↗</a></div>`,
      p.affiliationSource?.url && `<div><a href="${esc(p.affiliationSource.url)}" target="_blank" rel="noopener">${p.affiliationSource.type === 'OpenAlex' ? 'OpenAlex profile' : 'Web page'} (affiliation source) ↗</a></div>`,
      p.notes && `<div class="ev-note">${esc(p.notes)}</div>`,
      p.alsoListedAs && `<div class="ev-note">Also listed as: ${esc(p.alsoListedAs.join(', '))}</div>`
    ].filter(Boolean).join('');
    const sub = s ? `${s.editions} documented edition${s.editions === 1 ? '' : 's'} · ${s.series} series · latest ${s.latestYear}` : (p.position || (p.announced2027?.length ? 'Announced for 2027' : ''));
    return `<details class="pcard" id="p-${esc(p.id)}" ${open ? 'open' : ''}>
      <summary><div class="avatar">${esc(initials(p.name))}</div><div class="grow"><div class="name">${esc(p.name)} ${p.affiliationStatus === 'looked-up-unverified' ? '<span class="badge unverified" title="Affiliation found by automated lookup (OpenAlex or web search), not yet checked">unverified</span>' : isManual(p) ? '<span class="badge added">added</span>' : ''}</div>
      <div class="sub">${esc(sub)}</div>${!state.inst && i ? `<div class="sub">${esc(i.name)}</div>` : ''}</div></summary>
      <div class="body">
        ${s ? `<div class="kv"><div><b>${s.editions}</b><span>editions</span></div><div><b>${s.series}</b><span>series</span></div><div><b>${s.keynotes}</b><span>plenary/keynote</span></div><div><b>${s.organizerRoles}</b><span>organizer/chair</span></div></div>` : ''}
        ${extra ? `<div style="margin-bottom:10px;display:grid;gap:4px">${extra}</div>` : ''}
        ${events || fut ? `<ul class="events">${events}${fut}</ul>` : ''}
        <div class="ev-note" style="margin-top:8px">${esc(p.source || '')}</div>
      </div></details>`;
  }

  function render() {
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === state.tab));
    const q = norm(state.q);
    if (state.inst) {
      const i = instById[state.inst], ps = peopleAt(i.id);
      body.innerHTML = `<button class="back" id="back">← All ${state.tab === 'people' ? 'people' : 'institutions'}</button>
        <div class="inst-head"><span class="badge">${esc(i.type)}</span>${/approx/.test(i.locationPrecision) ? ' <span class="badge warn">location approximate</span>' : ''}
        <h2>${esc(i.name)}</h2><div class="loc">${esc(i.city)}, ${esc(i.country)} · ${ps.length} ${ps.length === 1 ? 'person' : 'people'}</div></div>
        ${ps.map(p => personCard(p, p.id === state.person || ps.length === 1)).join('')}`;
      document.getElementById('back').onclick = () => { state.inst = null; state.person = null; setHash(); render(); drawMarkers(); };
      if (state.person) document.getElementById('p-' + state.person)?.scrollIntoView({ block: 'center' });
      return;
    }
    if (state.tab === 'inst') {
      const list = INST.filter(instVisible).map(i => ({ i, n: peopleAt(i.id).length }))
        .filter(({ i }) => !q || norm(i.name + ' ' + i.city + ' ' + i.country).includes(q) || peopleAt(i.id).some(p => norm(p.name).includes(q)))
        .sort((a, b) => b.n - a.n || a.i.name.localeCompare(b.i.name));
      body.innerHTML = list.length ? list.map(({ i, n }) => `<button class="list-item" data-inst="${esc(i.id)}"><div class="grow"><div class="t">${esc(i.name)}</div><div class="s">${esc(i.city)}, ${esc(i.country)}</div></div><span class="count">${n}</span></button>`).join('') : '<p class="muted small" style="padding:10px">No institutions match.</p>';
    } else {
      const unplaced = state.tab === 'unplaced';
      const list = PEOPLE.filter(p => unplaced ? !p.institution : !!p.institution)
        .filter(personMatchesSeries)
        .filter(p => !state.country || (p.institution && instById[p.institution].country === state.country))
        .filter(p => !q || norm(p.name + ' ' + (p.affiliationAsListed || '') + ' ' + (instById[p.institution]?.name || '') + ' ' + (instById[p.institution]?.city || '')).includes(q))
        .sort((a, b) => a.name.localeCompare(b.name));
      const head = unplaced ? `<p class="muted small" style="padding:6px 10px">These people appear in conference programmes, but the source did not list an affiliation. Give Claude a name to look up and they will be added to the map.</p>` : '';
      body.innerHTML = head + (unplaced ? list.slice(0, 400).map(p => personCard(p, false)).join('')
        : list.map(p => { const i = instById[p.institution]; return `<button class="list-item" data-inst="${esc(i.id)}" data-person="${esc(p.id)}"><div class="avatar" style="width:34px;height:34px;font-size:.75rem">${esc(initials(p.name))}</div><div class="grow"><div class="t">${esc(p.name)}</div><div class="s">${esc(i.name)} · ${esc(i.country)}</div></div></button>`; }).join(''))
        + (list.length ? '' : '<p class="muted small" style="padding:10px">No people match.</p>');
    }
    body.querySelectorAll('[data-inst]').forEach(b => b.onclick = () => openInst(b.dataset.inst, b.dataset.person));
  }

  function openInst(id, personId) {
    state.inst = id; state.person = personId || null; setHash(); render(); drawMarkers();
    const i = instById[id];
    map.flyTo([i.lat, i.lng], Math.max(map.getZoom(), 9), { duration: .8 });
  }
  function setHash() {
    const h = state.inst ? `#inst=${state.inst}${state.person ? '&person=' + state.person : ''}` : '';
    history.replaceState(null, '', location.pathname + h);
  }

  document.getElementById('q').addEventListener('input', e => { state.q = e.target.value; state.inst = null; setHash(); render(); });
  fC.onchange = () => { state.country = fC.value; state.inst = null; render(); drawMarkers(); fitVisible(); };
  fS.onchange = () => { state.series = fS.value; state.inst = null; render(); drawMarkers(); };
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => { state.tab = b.dataset.t; state.inst = null; setHash(); render(); });
  function fitVisible() {
    const pts = INST.filter(instVisible).map(i => [i.lat, i.lng]);
    if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 8 });
  }

  stats(); drawMarkers(); render();
  const hp = new URLSearchParams(location.hash.slice(1));
  if (hp.get('inst') && instById[hp.get('inst')]) openInst(hp.get('inst'), hp.get('person'));
  else if (hp.get('person') && personById[hp.get('person')]?.institution) openInst(personById[hp.get('person')].institution, hp.get('person'));
})();
