/* World Clock app.js
   Features:
   - Shows current time for user-selected IANA time zones (or Local)
   - 12/24 hour toggle (persisted)
   - Add from select or manual IANA input
   - Remove single zone or Clear all
   - Persists zone list in localStorage
   - Updates every second, aligned to wall clock
*/
(function(){
  'use strict';

  const DEFAULT_ZONES = ['Local','UTC','Europe/London','America/New_York','Asia/Kolkata','Australia/Sydney'];

  // elements
  const tzSelect = document.getElementById('tzSelect');
  const tzInput = document.getElementById('tzInput');
  const addBtn = document.getElementById('addBtn');
  const clearBtn = document.getElementById('clearBtn');
  const grid = document.getElementById('grid');
  const empty = document.getElementById('empty');
  const formatToggle = document.getElementById('formatToggle');

  const STORAGE_ZONES = 'world-clocks-zones-v1';
  const STORAGE_FORMAT = 'world-clocks-format-24';

  // get list of supported time zones if possible
  function getSupportedTimeZones(){
    if (Intl && typeof Intl.supportedValuesOf === 'function'){
      try { return Intl.supportedValuesOf('timeZone'); } catch(e) { /* ignore */ }
    }
    // fallback curated list
    return [
      'UTC','Africa/Cairo','America/Los_Angeles','America/New_York','America/Chicago','America/Denver',
      'America/Sao_Paulo','Europe/London','Europe/Paris','Europe/Berlin','Asia/Dubai','Asia/Karachi',
      'Asia/Kolkata','Asia/Bangkok','Asia/Shanghai','Asia/Tokyo','Australia/Sydney'
    ];
  }

  const tzList = getSupportedTimeZones();

  // populate select
  (function populateSelect(){
    // show commonly used first
    const common = ['Local','UTC','Europe/London','America/New_York','Asia/Kolkata','Asia/Tokyo','Australia/Sydney'];
    const used = new Set();
    common.forEach(z => { if(tzList.includes(z) || z === 'Local'){ tzSelect.appendChild(new Option(z,z)); used.add(z); } });
    tzList.forEach(z => { if(!used.has(z)) tzSelect.appendChild(new Option(z,z)); });
  })();

  // storage helpers
  function loadZones(){
    try{
      const raw = localStorage.getItem(STORAGE_ZONES);
      if(!raw) return DEFAULT_ZONES.slice();
      const parsed = JSON.parse(raw);
      if(Array.isArray(parsed) && parsed.length>0) return parsed;
    }catch(e){ console.warn('loadZones failed', e); }
    return DEFAULT_ZONES.slice();
  }
  function saveZones(zones){ localStorage.setItem(STORAGE_ZONES, JSON.stringify(zones)); }
  function loadFormat(){ return localStorage.getItem(STORAGE_FORMAT) === 'true'; }
  function saveFormat(v){ localStorage.setItem(STORAGE_FORMAT, v ? 'true' : 'false'); }

  let zones = loadZones();
  formatToggle.checked = loadFormat();

  // normalize inputs like "local"
  function normalizeZoneInput(s){ if(!s) return null; s = String(s).trim(); if(!s) return null; if(/^local$/i.test(s)) return 'Local'; return s; }

  // add, remove, clear
  function addZone(zone){ zone = normalizeZoneInput(zone); if(!zone) return; if(zones.includes(zone)){ flash(`${zone} already added`); return; } zones.push(zone); saveZones(zones); render(); }
  function removeZone(zone){ zones = zones.filter(z => z !== zone); saveZones(zones); render(); }
  function clearZones(){ if(!confirm('Remove all zones?')) return; zones = []; saveZones(zones); render(); }

  // helpers to format time
  function formatTimeForZone(date, tz, use24){
    const opts = { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: !use24 };
    if(tz !== 'Local') opts.timeZone = tz;
    try { return new Intl.DateTimeFormat(undefined, opts).format(date); } catch(e) { return 'Invalid zone'; }
  }
  function formatDateForZone(date, tz){ const opts = { year:'numeric', month:'short', day:'numeric' }; if(tz !== 'Local') opts.timeZone = tz; try{return new Intl.DateTimeFormat(undefined, opts).format(date);}catch(e){return ''; } }
  function offsetForZone(tz, date = new Date()){
    try{
      if(tz === 'Local'){ const localOffset = -date.getTimezoneOffset(); return minutesToOffset(localOffset); }
      const utc = new Date(date.toLocaleString('en-US', { timeZone: 'UTC' }));
      const local = new Date(date.toLocaleString('en-US', { timeZone: tz }));
      const diffMins = Math.round((local - utc) / 60000);
      return minutesToOffset(diffMins);
    }catch(e){ return ''; }
  }
  function minutesToOffset(mins){ const sign = mins >= 0 ? '+' : '-'; const abs = Math.abs(Math.round(mins)); const h = String(Math.floor(abs/60)).padStart(2,'0'); const m = String(abs%60).padStart(2,'0'); return `UTC${sign}${h}:${m}`; }

  // render grid
  function render(){
    grid.innerHTML = '';
    if(!zones || zones.length === 0){ empty.style.display = 'block'; return; } else { empty.style.display = 'none'; }

    zones.forEach(zone => {
      const card = document.createElement('article'); card.className = 'card';
      const title = document.createElement('div'); title.className = 'tz-title';
      const name = document.createElement('div'); name.className = 'tz-name'; name.textContent = (zone === 'Local') ? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local') + ' (Local)' : zone;
      const remove = document.createElement('button'); remove.className = 'remove-btn'; remove.textContent = 'Remove'; remove.title = 'Remove zone'; remove.addEventListener('click', ()=> removeZone(zone));
      title.appendChild(name); title.appendChild(remove);

      const timeEl = document.createElement('div'); timeEl.className = 'time'; timeEl.setAttribute('aria-live','polite');
      const meta = document.createElement('div'); meta.className = 'tz-meta';

      card.appendChild(title); card.appendChild(timeEl); card.appendChild(meta);
      grid.appendChild(card);

      // attach data for updates
      card._tz = zone; card._timeEl = timeEl; card._meta = meta;
    });

    updateAll();
  }

  function updateAll(){
    const now = new Date(); const use24 = formatToggle.checked;
    const cards = grid.querySelectorAll('.card');
    cards.forEach(card => {
      const tz = card._tz;
      card._timeEl.textContent = formatTimeForZone(now, tz, use24);
      const dateStr = formatDateForZone(now, tz);
      const offset = offsetForZone(tz, now);
      card._meta.textContent = `${dateStr} • ${offset}`;
    });
  }

  // precisely align updates to start of next second
  (function tick(){ function loop(){ updateAll(); const now = Date.now(); const delay = 1000 - (now % 1000) + 5; setTimeout(loop, delay); } loop(); })();

  // UI handlers
  addBtn.addEventListener('click', ()=>{ const pick = tzSelect.value; const manual = tzInput.value.trim(); if(manual){ addZone(manual); tzInput.value = ''; } else if(pick){ addZone(pick); } });
  tzInput.addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); addBtn.click(); } });
  clearBtn.addEventListener('click', ()=>{ clearZones(); });
  formatToggle.addEventListener('change', ()=>{ saveFormat(formatToggle.checked); updateAll(); });

  // flash small notification
  function flash(msg){ const el = document.createElement('div'); el.textContent = msg; el.style.position='fixed'; el.style.right='12px'; el.style.bottom='12px'; el.style.padding='10px 14px'; el.style.background='rgba(2,6,23,0.8)'; el.style.color='#fff'; el.style.borderRadius='8px'; el.style.zIndex='9999'; document.body.appendChild(el); setTimeout(()=> el.style.opacity='0',1500); setTimeout(()=> el.remove(),2100); }

  // initialize
  render();
  // ensure persisted format value exists
  saveFormat(formatToggle.checked);

  // expose simple API for debugging
  window.worldClock = { zones: () => loadZones(), add: (z)=> addZone(z), remove: (z)=> removeZone(z) };
})();
