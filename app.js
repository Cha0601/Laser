/* Éclat · interface de l'appli */
(function () {
  'use strict';
  var C = window.Core, D = window.Data, DB = window.AppDB;
  var S = null; // { settings, zones, sessions, events, meta }
  var ui = { view: 'today', zoneId: null, calMonth: null, calDay: null, reg: null, waiting: false, persisted: null, bodyMode: 'programme', bodySide: 'face' };

  // ---------- Petits outils
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function T() { return C.todayISO(); }
  function fmt(iso, o) { return new Intl.DateTimeFormat('fr-FR', Object.assign({ timeZone: 'UTC' }, o)).format(new Date(C.toUTC(iso))); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function fmtLong(iso) { return fmt(iso, { weekday: 'long', day: 'numeric', month: 'long' }); }
  function fmtFull(iso) { return fmt(iso, { day: 'numeric', month: 'long', year: 'numeric' }); }
  function rel(iso) {
    var d = C.diffDays(T(), iso);
    if (d === 0) return "aujourd'hui"; if (d === 1) return 'demain'; if (d === -1) return 'hier';
    if (d > 1 && d < 7) return fmt(iso, { weekday: 'long' });
    return 'le ' + fmt(iso, { day: 'numeric', month: 'long' }) + (iso.slice(0, 4) !== T().slice(0, 4) ? ' ' + iso.slice(0, 4) : '');
  }
  function plural(n, w) { return n + ' ' + w + (n > 1 ? 's' : ''); }
  function toast(msg, kind) {
    var t = document.createElement('div'); t.className = 'toast ' + (kind || ''); t.textContent = msg;
    document.body.appendChild(t); requestAnimationFrame(function () { t.classList.add('show'); });
    setTimeout(function () { t.classList.remove('show'); setTimeout(function () { t.remove(); }, 400); }, 3200);
  }
  function zone(id) { return S.zones.find(function (z) { return z.id === id; }); }
  function info(z) { return C.zoneInfo(z, D.CATALOGUE); }
  function st(z) { return C.zoneState(z, S.sessions, S.settings, T()); }
  function sortZ(a) { return a.slice().sort(function (x, y) { return (x.order - y.order) || x.name.localeCompare(y.name, 'fr'); }); }
  function byStatus(s) { return sortZ(S.zones.filter(function (z) { return z.status === s; })); }
  function dot(z, big) { return '<span class="dot' + (big ? ' big' : '') + '" style="--c:' + esc(z.color) + '"></span>'; }
  function painOf(v) { return D.PAIN.find(function (p) { return p.v === v; }) || D.PAIN[0]; }
  function reactOf(v) { return D.REACTIONS.find(function (p) { return p.v === v; }) || D.REACTIONS[0]; }
  function growOf(v) { return D.REGROWTH.find(function (p) { return p.v === v; }) || D.REGROWTH[0]; }
  function statusInfo(z) {
    if (z.status === 'inactive') return { key: 'inactive', label: 'Non lancée' };
    if (z.status === 'paused') return { key: 'pause', label: 'En pause' };
    if (z.status === 'done') return { key: 'done', label: 'Terminée' };
    var s = st(z);
    if (s.phase === 'avant') return { key: 'avant', label: 'Lancement ' + rel(z.launchDate) };
    return { key: s.phase, label: D.PHASES[s.phase].label + ' · sem. ' + s.week };
  }
  function chip(z) { var i = statusInfo(z); return '<span class="chip ph-' + i.key + '">' + esc(i.label) + '</span>'; }
  function allProposals() {
    var out = [];
    sortZ(S.zones).forEach(function (z) { out = out.concat(C.proposalsFor(z, S.sessions, S.settings, T())); });
    return out.sort(function (a, b) { return (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0); });
  }

  // ---------- Enregistrement
  async function putZone(z) {
    var i = S.zones.findIndex(function (x) { return x.id === z.id; });
    if (i >= 0) S.zones[i] = z; else S.zones.push(z);
    await DB.put('zones', z);
  }
  async function setMeta(k, v) { S.meta[k] = v; await DB.setMeta(k, v); }
  async function safely(fn) {
    try { await fn(); } catch (e) { console.error(e); toast('Oups : ' + (e && e.message ? e.message : e), 'err'); }
  }

  // ---------- Démarrage et données
  async function loadData() {
    await DB.open();
    var raw = await DB.loadRaw(), state;
    if (!raw.meta.dataVersion && raw.zones.length === 0) {
      state = C.normalizeState({ dataVersion: C.DATA_VERSION, settings: {}, zones: C.seedZones(D.CATALOGUE), sessions: [], events: [] });
      await DB.replaceAll(state, { createdAt: new Date().toISOString() });
      raw.meta.createdAt = new Date().toISOString();
    } else {
      var v = raw.meta.dataVersion || 0, obj = { dataVersion: v, settings: raw.meta.settings, zones: raw.zones, sessions: raw.sessions, events: raw.events };
      if (v < C.DATA_VERSION) {
        // Copie de sécurité avant migration : aucune donnée n'est perdue.
        await DB.setMeta('copieAvantMigration_v' + v, { at: new Date().toISOString(), data: obj });
        state = C.migrateData(obj);
        await DB.replaceAll(state);
      } else state = C.migrateData(obj);
      var before = state.zones.length;
      state.zones = C.ensureCatalogueZones(state.zones, D.CATALOGUE);
      if (state.zones.length !== before) await DB.putMany(state.zones.slice(before).map(function (z) { return { store: 'zones', value: z }; }));
    }
    S = { settings: state.settings, zones: state.zones, sessions: state.sessions, events: state.events, meta: raw.meta };
  }

  // ---------- Navigation
  var TITLES = { today: "Aujourd'hui", calendar: 'Calendrier', zones: 'Zones', conseils: 'Conseils & notice', reglages: 'Réglages', corps: 'Mon corps' };
  function go(view, zoneId) {
    ui.view = view; ui.zoneId = zoneId || null;
    render(); window.scrollTo(0, 0);
  }
  function render() {
    if (!S) return;
    var v = ui.view, html;
    if (v === 'zone' && !zone(ui.zoneId)) v = ui.view = 'zones';
    html = v === 'today' ? viewToday() : v === 'calendar' ? viewCalendar() : v === 'zones' ? viewZones() :
      v === 'zone' ? viewZone(zone(ui.zoneId)) : v === 'corps' ? viewCorps() : v === 'conseils' ? viewConseils() : viewReglages();
    $('#main').innerHTML = html;
    var navKey = v === 'zone' ? 'zones' : v;
    $$('[data-nav]').forEach(function (b) { b.classList.toggle('active', b.dataset.nav === navKey); });
    document.title = 'Éclat · ' + (v === 'zone' ? zone(ui.zoneId).name : TITLES[v]);
  }

  // ---------- Bandeaux
  function banners() {
    var out = '';
    if (ui.waiting) out += '<div class="banner accent"><div><b>Nouvelle version prête.</b> Touche « Mettre à jour » pour la charger (tes données sont conservées).</div><button class="btn primary sm" data-act="applyUpdate">Mettre à jour</button></div>';
    var hasData = S.sessions.length > 0 || S.zones.some(function (z) { return z.status !== 'inactive'; });
    var last = S.meta.lastBackupAt, days = S.settings.backupReminderDays;
    if (hasData && (!last || C.diffDays(last.slice(0, 10), T()) >= days)) {
      out += '<div class="banner"><div>💾 <b>Pense à sauvegarder.</b> ' + (last ? 'Dernière sauvegarde ' + rel(last.slice(0, 10)) + '.' : 'Aucune sauvegarde pour l\'instant.') + '</div><button class="btn sm" data-act="backup">Sauvegarder</button></div>';
    }
    if (S.meta.icsExport && C.icsChanged(S.meta.icsExport, S, T())) {
      out += '<div class="banner"><div>📅 <b>Ton planning a changé</b> depuis ton dernier export vers l\'app Calendrier.</div><button class="btn sm" data-act="exportIcs">Refaire l\'export</button></div>';
    }
    return out;
  }

  // ---------- Écran Aujourd'hui
  function tipsBlock(z) {
    var i = info(z), key = (i.warnings[0] || i.tips[0] || '');
    var more = i.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') +
      i.warnings.map(function (t) { return '<li class="warn">' + esc(t) + '</li>'; }).join('') +
      D.GENERAL_WARNINGS.map(function (t) { return '<li class="warn">' + esc(t) + '</li>'; }).join('');
    return (key ? '<div class="keytip">' + (i.warnings[0] ? '⚠️ ' : '💡 ') + esc(key) + '</div>' : '') +
      '<details class="tips"><summary>Tous les conseils pour cette zone</summary><ul>' + more + '</ul></details>';
  }
  function dueRow(z) {
    var s = st(z);
    var late = s.overdue ? '<span class="chip late">En retard de ' + plural(s.overdue, 'jour') + '</span>' : '';
    var first = s.count === 0 ? '<span class="chip soft">1re séance</span>' : '';
    return '<div class="zrow due">' + dot(z) + '<div class="zmain"><div class="zline"><button class="linklike zname" data-act="openZone" data-zone="' + z.id + '">' + esc(z.name) + '</button>' + chip(z) + late + first + '</div>' +
      '<div class="zlevel">Niveau conseillé <span class="lvl">' + z.level + '</span><span class="muted"> / 5</span></div>' + tipsBlock(z) + '</div></div>';
  }
  function onboarding() {
    var sugg = sortZ(S.zones.filter(function (z) { return z.status === 'inactive' && z.suggested; }));
    if (!sugg.length) return '';
    var started = S.zones.some(function (z) { return z.status !== 'inactive'; });
    return '<section class="card"><h2>' + (started ? 'Zones prévues, pas encore lancées' : 'Lance tes premières zones') + '</h2><p class="muted">Chaque zone a son propre programme. Lance-les quand tu veux, une par une : choisis la date de départ puis touche « Lancer ».</p>' +
      sugg.map(function (z) {
        return '<div class="zrow">' + dot(z) + '<div class="zmain"><div class="zline"><b>' + esc(z.name) + '</b><span class="chip soft">' + (z.sensitivity === 'sensible' ? 'Sensible' : 'Normale') + ' · départ niv. ' + z.startLevel + '</span></div></div>' +
          '<input type="date" class="inp date-sm" id="ql-' + z.id + '" value="' + T() + '"><button class="btn primary sm" data-act="quickLaunch" data-zone="' + z.id + '">Lancer</button></div>';
      }).join('') + '<button class="btn ghost" data-nav="zones">Voir toutes les zones</button></section>';
  }
  function proposalCard(p) {
    var z = zone(p.zoneId);
    return '<div class="prop' + (p.urgent ? ' urgent' : '') + '"><div class="prop-head">' + dot(z) + '<b>' + esc(p.zoneName) + '</b></div>' +
      '<div class="prop-title">' + esc(p.title) + '</div><div class="prop-why"><b>Pourquoi ?</b> ' + esc(p.reason) + '</div>' +
      (p.urgent ? '<div class="prop-alert">Arrête de traiter cette zone. Si la brûlure ou la cloque persiste ou t\'inquiète, demande l\'avis d\'un professionnel de santé (médecin, pharmacien).</div>' : '') +
      '<div class="prop-actions"><button class="btn primary" data-act="acceptProp" data-zone="' + p.zoneId + '" data-pid="' + esc(p.id) + '">' + (p.urgent ? 'Mettre en pause' : 'Accepter') + '</button>' +
      '<button class="btn ghost" data-act="refuseProp" data-zone="' + p.zoneId + '" data-pid="' + esc(p.id) + '">Non merci</button></div></div>';
  }
  function viewToday() {
    var t = T(), act = byStatus('active');
    var due = act.filter(function (z) { var s = st(z); return s.due && !s.doneToday && !C.blockedOn(S.events,T()); });
    var doneToday = S.sessions.filter(function (s) { return s.date === t; });
    var props = allProposals(), html = '';
    if(C.blockedOn(S.events,t)) html += '<div class="banner accent">⏸️ Indisponibilité aujourd’hui : les séances sont reportées.</div>'; 
    html += '<header class="page-head"><div class="eyebrow">' + cap(fmtLong(t)) + '</div><h1>Aujourd\'hui</h1></header>' + banners();
    if (act.length && !S.sessions.length && !S.meta.patchTestDone) {
      html += '<div class="banner soft"><div>🧪 <b>Toute première utilisation ?</b> La notice de l\'Air 2 demande de tester l\'appareil sur une petite surface de peau et de vérifier la réaction après 2 heures avant de continuer.</div><button class="btn sm" data-act="patchDone">C\'est fait</button></div>';
    }
    if (props.length) html += '<section class="card"><h2>À valider</h2><p class="muted">Des propositions basées sur tes derniers bilans. Rien ne change tant que tu n\'as pas accepté.</p>' + props.map(proposalCard).join('') + '</section>';
    html += '<section class="card hero">';
    if (due.length) {
      html += '<h2>Séance du jour</h2><p class="muted">' + plural(due.length, 'zone') + ' à traiter. Rase, nettoie et sèche ta peau, puis mets tes lunettes.</p>' +
        due.map(dueRow).join('') + '<button class="btn primary xl" data-act="openBilan">✓ J\'ai fait ma séance</button>';
    } else if (act.length) {
      var next = C.planDays(S, C.addDays(t, 1), 120)[0];
      html += '<h2>'+(C.blockedOn(S.events,t)?'Journée indisponible ⏸️':'Rien de prévu aujourd\'hui 🌿')+'</h2>' + (next ? '<p>Prochaine séance <b>' + rel(next.date) + '</b> : ' + next.zones.map(function (z) { return esc(z.name); }).join(', ') + '.</p>' : '<p class="muted">Aucune séance à venir.</p>') +
        '<button class="btn ghost" data-act="openBilan">Enregistrer quand même une séance</button>';
    } else {
      html += '<h2>Bienvenue dans Éclat ✨</h2><p>Ton suivi d\'épilation à la lumière pulsée, zone par zone. Commence par lancer une zone : l\'appli calculera ensuite toutes tes dates.</p>';
    }
    html += '</section>';
    if (doneToday.length) {
      html += '<section class="card"><h2>Déjà fait aujourd\'hui</h2>' + doneToday.map(function (s) {
        var z = zone(s.zoneId); if (!z) return '';
        return '<div class="zrow">' + dot(z) + '<div class="zmain"><div class="zline"><b>' + esc(z.name) + '</b><span class="chip ok">Fait ✓</span></div><div class="muted">Niveau ' + s.level + ' · ' + painOf(s.pain).emoji + ' ' + esc(painOf(s.pain).label) + ' · ' + esc(reactOf(s.reaction).label) + '</div></div>' +
          '<button class="btn ghost sm" data-act="editSession" data-sid="' + s.id + '">Modifier</button></div>';
      }).join('') + '</section>';
    }
    var upcoming = C.planDays(S, C.addDays(t, 1), 7).slice(0, 7);
    if (upcoming.length) {
      html += '<section class="card"><h2>Les 7 prochains jours</h2><div class="uplist">' + upcoming.map(function (d) {
        return '<div class="upday"><div class="update">' + cap(fmt(d.date, { weekday: 'short', day: 'numeric' })) + '</div><div>' +
          d.zones.map(function (zz) { var z = zone(zz.id); return '<span class="pill">' + dot(z) + esc(z.name) + ' · niv. ' + z.level + '</span>'; }).join('') + '</div></div>';
      }).join('') + '</div></section>';
    }
    html += onboarding();
    return html;
  }

  // ---------- Bilan de séance
  function radios(name, options, checked, cls) {
    return '<div class="choices ' + (cls || '') + '">' + options.map(function (o) {
      var id = name + '-' + String(o.v).replace(/\W/g, '');
      return '<label class="choice" for="' + id + '"><input type="radio" id="' + id + '" name="' + name + '" value="' + o.v + '"' + (String(checked) === String(o.v) ? ' checked' : '') + '>' +
        '<span>' + (o.emoji ? '<i>' + o.emoji + '</i>' : '') + esc(o.label) + '</span></label>';
    }).join('') + '</div>';
  }
  function bilanSection(z, s, hidden) {
    var k = z.id, first = C.sessionsOf(z.id, S.sessions).length === 0;
    s = s || { level: z.level, pain: null, reaction: null, regrowth: first ? 'premiere' : null, note: '' };
    var lv = [1, 2, 3, 4, 5].map(function (n) { return { v: n, label: String(n) }; });
    return '<section class="bsec" data-zone="' + k + '"' + (hidden ? ' hidden' : '') + '><h3>' + dot(z) + esc(z.name) + '<span class="muted sm"> · conseillé : niveau ' + z.level + '</span></h3>' +
      '<div class="field"><div class="flabel">Niveau utilisé</div>' + radios('lv_' + k, lv, s.level, 'seg') + '</div>' +
      '<div class="field"><div class="flabel">Douleur</div>' + radios('pain_' + k, D.PAIN.map(function (p) { return { v: p.v, label: p.v + ' · ' + p.label, emoji: p.emoji }; }), s.pain, 'pain') + '</div>' +
      '<div class="field"><div class="flabel">Rougeur / réaction</div>' + radios('re_' + k, D.REACTIONS, s.reaction) + '</div>' +
      '<div class="field"><div class="flabel">Repousse par rapport à la séance précédente</div>' + radios('gr_' + k, D.REGROWTH, s.regrowth) + '</div>' +
      '<div class="field"><div class="flabel">Note (facultatif)</div><textarea class="inp" id="note_' + k + '" rows="2" placeholder="Ex. : un peu chaud sur le tibia">' + esc(s.note) + '</textarea></div></section>';
  }
  function openBilan(onlyZoneId) {
    var t = T(), act = byStatus('active');
    if (!act.length) { toast('Lance d\'abord une zone (écran Zones).'); return; }
    var pre = {};
    act.forEach(function (z) { var s = st(z); pre[z.id] = onlyZoneId ? z.id === onlyZoneId : (s.due && !s.doneToday); });
    if (!Object.keys(pre).some(function (k) { return pre[k]; })) pre[act[0].id] = true;
    var html = '<h2>Bilan de la séance</h2>' +
      '<div class="field"><div class="flabel">Date de la séance</div><input type="date" class="inp" id="b-date" value="' + t + '" max="' + t + '"></div>' +
      '<div class="field"><div class="flabel">Zones traitées</div><div class="zchecks">' + act.map(function (z) {
        var s = st(z), tag = s.doneToday ? 'déjà faite aujourd\'hui' : s.overdue ? 'en retard' : s.due ? 'prévue' : 'non prévue';
        return '<label class="zcheck"><input type="checkbox" data-bzone="' + z.id + '"' + (pre[z.id] ? ' checked' : '') + '><span>' + dot(z) + esc(z.name) + ' <em>' + tag + '</em></span></label>';
      }).join('') + '</div></div>' + act.map(function (z) { return bilanSection(z, null, !pre[z.id]); }).join('') +
      '<button class="btn primary xl" data-act="saveBilan">Enregistrer le bilan</button>';
    openSheet(html);
  }
  function readSection(k) {
    function val(n) { var r = $('input[name="' + n + '_' + k + '"]:checked'); return r ? r.value : null; }
    return { level: val('lv'), pain: val('pain'), reaction: val('re'), regrowth: val('gr'), note: ($('#note_' + k) || {}).value || '' };
  }
  async function saveBilan(editId) {
    var date = $('#b-date').value, t = T();
    if (!C.isISO(date)) { toast('Choisis une date.'); return; }
    if (date > t) { toast('La date ne peut pas être dans le futur.'); return; }
    var ids = editId ? [S.sessions.find(function (s) { return s.id === editId; }).zoneId] :
      $$('[data-bzone]').filter(function (c) { return c.checked; }).map(function (c) { return c.dataset.bzone; });
    if (!ids.length) { toast('Coche au moins une zone.'); return; }
    var newSessions = [], warn = [];
    for (var i = 0; i < ids.length; i++) {
      var z = zone(ids[i]), r = readSection(z.id);
      if (r.level == null || r.pain == null || r.reaction == null || r.regrowth == null) { toast('Complète le bilan de « ' + z.name + ' » (niveau, douleur, réaction, repousse).'); return; }
      var gap = C.checkMinGap(z, S.sessions, date, S.settings, editId);
      if (!gap.ok) warn.push(z.name + ' (séance ' + rel(gap.date) + ')');
      var old = editId ? S.sessions.find(function (s) { return s.id === editId; }) : null;
      newSessions.push(C.normalizeSession(Object.assign({}, old || {}, {
        id: old ? old.id : C.uid('seance'), zoneId: z.id, date: date, level: +r.level, pain: +r.pain, reaction: r.reaction,
        regrowth: r.regrowth, note: r.note.trim(), plannedDate: old ? old.plannedDate : C.nextDue(z, S.sessions, S.settings),
        createdAt: old ? old.createdAt : new Date().toISOString()
      })));
    }
    if (warn.length && !confirm('Moins de 48 h depuis la dernière séance sur : ' + warn.join(', ') + '.\n\nLa règle est d\'attendre au moins 48 h sur une même zone. Enregistrer quand même ?')) return;
    await DB.putMany(newSessions.map(function (s) { return { store: 'sessions', value: s }; }));
    newSessions.forEach(function (s) {
      var i = S.sessions.findIndex(function (x) { return x.id === s.id; });
      if (i >= 0) S.sessions[i] = s; else S.sessions.push(s);
    });
    closeSheet(); render();
    var props = [];
    ids.forEach(function (id) { props = props.concat(C.proposalsFor(zone(id), S.sessions, S.settings, T())); });
    showAfterSave(ids, props, !!editId);
  }
  function showAfterSave(ids, props, edited) {
    var html = '<h2>' + (edited ? 'Séance modifiée ✓' : 'Séance enregistrée ✓') + '</h2><p class="muted">Voici ton bilan et les conseils pour la prochaine séance.</p>' +
      ids.map(function (id) { var z = zone(id), n = C.nextDue(z, S.sessions, S.settings); if(n) n=C.nextAvailable(n,S.events); return '<div class="zrow">' + dot(z) + '<div class="zmain"><b>' + esc(z.name) + '</b><div class="muted">' + (function(){var l=C.sessionsOf(id,S.sessions),x=l[l.length-1];var advice=C.levelSuggestion(z,l);return x?'Niveau '+x.level+'/5 · Douleur '+x.pain+'/5 · '+esc(reactOf(x.reaction).label)+'<br><b>Prochain niveau : '+(advice.level||'pause')+'</b> · '+esc(advice.reason)+'<br>':'';})() + (n ? 'Prochaine séance ' + rel(n) + ' (' + fmtFull(n) + ')' : '—') + '</div></div></div>'; }).join('');
    if (props.length) html += '<h3 class="mt">Propositions</h3>' + props.map(proposalCard).join('');
    html += '<div class="callout">🧴 Après la séance : gel d\'aloe vera ou crème neutre, et pas de soleil direct sur les zones traitées (au moins 24 à 48 h).</div>' +
      '<button class="btn primary xl" data-act="closeSheet">Terminer</button>';
    openSheet(html);
  }
  function openSessionEdit(sid) {
    var s = S.sessions.find(function (x) { return x.id === sid; }); if (!s) return;
    var z = zone(s.zoneId);
    openSheet('<h2>Modifier la séance</h2><div class="field"><div class="flabel">Date de la séance</div><input type="date" class="inp" id="b-date" value="' + s.date + '" max="' + T() + '"></div>' +
      bilanSection(z, s, false) + '<button class="btn primary xl" data-act="saveEdit" data-sid="' + sid + '">Enregistrer</button>' +
      '<button class="btn danger-ghost" data-act="deleteSession" data-sid="' + sid + '">Supprimer cette séance</button>');
  }

  // ---------- Calendrier
  var MONTHS_FMT = { month: 'long', year: 'numeric' };
  function viewCalendar() {
    var t = T(), m = ui.calMonth || t.slice(0, 7), first = m + '-01';
    var dow = (new Date(C.toUTC(first)).getUTCDay() + 6) % 7, start = C.addDays(first, -dow);
    var nextMonth = C.addDays(first, 32).slice(0, 7) + '-01', end = C.addDays(start, 41);
    var plan = C.dayPlan(S, start, end, t), sel = ui.calDay || (t.slice(0, 7) === m ? t : first);
    var cells = '';
    for (var i = 0; i < 42; i++) {
      var d = C.addDays(start, i), items = plan[d] || [];
      if (i === 35 && d >= nextMonth) break;
      cells += '<button class="cell' + (d.slice(0, 7) !== m ? ' other' : '') + (d === t ? ' today' : '') + (d === sel ? ' sel' : '') + '" data-act="calDay" data-date="' + d + '"><span class="num">' + (+d.slice(8)) + '</span><span class="dots">' +
        items.slice(0, 8).map(function (it) { var z = zone(it.zoneId); return '<i class="cd ' + it.status + '" style="--c:' + esc(z ? z.color : '#999') + '"></i>'; }).join('') + '</span><span class="cal-flags">' + (S.events.some(function(e){return C.eventOn(e,d);}) ? '✦' : '') + (C.solarPrecautions(S.sessions,d).length ? '☀' : '') + '</span></button>';
    }
    var act = sortZ(S.zones.filter(function (z) { return z.status === 'active' || z.status === 'paused'; }));
    return '<header class="page-head"><div class="eyebrow">Planning</div><h1>Calendrier</h1></header>' + banners() +
      '<div class="cal-layout"><section class="card"><div class="cal-head"><button class="icon-btn" data-act="calPrev" aria-label="Mois précédent">‹</button><h2>' + cap(fmt(first, MONTHS_FMT)) + '</h2><button class="icon-btn" data-act="calNext" aria-label="Mois suivant">›</button></div>' +
      '<div class="cal-grid wd">' + ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div><div class="cal-grid">' + cells + '</div>' +
      '<div class="legend"><span><i class="cd fait" style="--c:var(--accent)"></i>fait</span><span><i class="cd prevu" style="--c:var(--accent)"></i>prévu</span><span><i class="cd rate" style="--c:var(--accent)"></i>raté / en retard</span></div>' +
      (act.length ? '<div class="legend zl">' + act.map(function (z) { return '<span>' + dot(z) + esc(z.name) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="row gap"><button class="btn primary sm" data-act="newEvent">＋ Événement</button><button class="btn ghost sm" data-act="calToday">Aujourd\'hui</button><button class="btn ghost sm" data-act="exportIcs">📅 Exporter vers Calendrier</button></div></section>' +
      '<section class="card dayd">' + dayDetail(sel, plan[sel] || []) + '</section></div>';
  }
  function dayDetail(d, items) {
    var t = T(), html = '<h2>' + cap(fmtLong(d)) + '</h2>';
    var evs = S.events.filter(function(e){return C.eventOn(e,d);});
    html += evs.map(function(e){return '<div class="event-row"><b>'+(e.blocks?'⏸️ ':'✦ ')+esc(e.title)+'</b><div class="muted">'+esc(e.note)+'</div><button class="btn ghost sm" data-act="editEvent" data-id="'+e.id+'">Modifier</button></div>';}).join('');
    var solar=C.solarPrecautions(S.sessions,d);
    if(solar.length) html += '<div class="callout">☀️ Précaution UV après séance : protège les zones traitées et évite le soleil direct pendant 48 h.</div>';
    if (!items.length) return html + '<p class="muted">Aucune séance ce jour-là.</p><button class="btn ghost sm" data-act="newEvent" data-date="'+d+'">＋ Ajouter un événement</button>';
    html += items.map(function (it) {
      var z = zone(it.zoneId); if (!z) return '';
      var body = '';
      if (it.status === 'fait') {
        var s = S.sessions.find(function (x) { return x.id === it.sessionId; });
        body = '<span class="chip ok">Fait</span><div class="muted">Niveau ' + s.level + ' · ' + painOf(s.pain).emoji + ' douleur ' + s.pain + '/5 · ' + esc(reactOf(s.reaction).label) + ' · repousse : ' + esc(growOf(s.regrowth).label.toLowerCase()) + '</div>' + (s.note ? '<div class="note">« ' + esc(s.note) + ' »</div>' : '');
        return '<div class="zrow">' + dot(z) + '<div class="zmain"><div class="zline"><b>' + esc(z.name) + '</b>' + body + '</div><button class="linklike sm" data-act="editSession" data-sid="' + s.id + '">Modifier</button></div></div>';
      }
      if (it.status === 'prevu') body = '<span class="chip soft">Prévu</span><div class="muted">Niveau conseillé ' + z.level + '</div>';
      else body = '<span class="chip late">' + (it.late ? 'En retard' : 'Raté') + '</span><div class="muted">' + (it.late ? 'Pas de rattrapage en double : fais-la dès que possible, le planning repartira de la date réelle.' : 'Séance faite plus tard que prévu.') + '</div>';
      return '<div class="zrow">' + dot(z) + '<div class="zmain"><div class="zline"><button class="linklike zname" data-act="openZone" data-zone="' + z.id + '">' + esc(z.name) + '</button>' + body + '</div></div></div>';
    }).join('');
    html += '<button class="btn ghost sm" data-act="newEvent" data-date="'+d+'">＋ Ajouter un événement</button>';
    if (d === t && items.some(function (i) { return i.status === 'prevu' || i.late; })) html += '<button class="btn primary xl" data-act="openBilan">✓ J\'ai fait ma séance</button>';
    return html;
  }

  // ---------- Zones
  function zoneListRow(z) {
    var s = st(z), extra = '';
    if (z.status === 'active') extra = s.next ? (s.doneToday ? 'Fait aujourd\'hui · prochaine ' + rel(s.next) : 'Prochaine séance ' + rel(s.next)) + ' · niveau ' + z.level : '';
    if (z.status === 'paused') extra = z.pauseReason ? 'Pause : ' + z.pauseReason : 'En pause';
    if (z.status === 'done') extra = s.count ? plural(s.count, 'séance') : '';
    if (z.status === 'inactive') extra = (z.sensitivity === 'sensible' ? 'Zone sensible' : 'Zone normale') + ' · départ niveau ' + z.startLevel;
    return '<button class="zrow tap" data-act="openZone" data-zone="' + z.id + '">' + dot(z) + '<div class="zmain"><div class="zline"><b>' + esc(z.name) + '</b>' + chip(z) + '</div><div class="muted">' + esc(extra) + '</div></div><span class="chev">›</span></button>';
  }
  function viewZones() {
    var groups = [
      ['En cours', byStatus('active')], ['À lancer (tes zones prévues)', sortZ(S.zones.filter(function (z) { return z.status === 'inactive' && z.suggested; }))],
      ['En pause', byStatus('paused')], ['Terminées', byStatus('done')],
      ['Autres zones disponibles', sortZ(S.zones.filter(function (z) { return z.status === 'inactive' && !z.suggested; }))]
    ];
    return '<header class="page-head"><div class="eyebrow">Programme par zone</div><h1>Zones</h1></header>' +
      groups.filter(function (g) { return g[1].length; }).map(function (g) { return '<section class="card list"><h2>' + g[0] + '</h2>' + g[1].map(zoneListRow).join('') + '</section>'; }).join('') +
      '<button class="btn ghost xl" data-act="newZone">＋ Ajouter une zone personnalisée</button>';
  }
  function lineChart(title, pts, min, max, fmtY, color) {
    if (pts.length < 1) return '';
    var W = 320, H = 120, pl = 26, pr = 10, pt = 12, pb = 20;
    var xs = function (i) { return pts.length === 1 ? (pl + (W - pl - pr) / 2) : pl + i * (W - pl - pr) / (pts.length - 1); };
    var ys = function (v) { return pt + (max - v) * (H - pt - pb) / (max - min); };
    var grid = '';
    for (var v = min; v <= max; v++) grid += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + ys(v) + '" y2="' + ys(v) + '" class="gl"/><text x="' + (pl - 6) + '" y="' + (ys(v) + 3.5) + '" class="gt" text-anchor="end">' + fmtY(v) + '</text>';
    var valid = pts.map(function (p, i) { return p.v == null ? null : [xs(i), ys(p.v)]; });
    var path = valid.filter(Boolean).map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var dots = valid.map(function (p) { return p ? '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="3.5"/>' : ''; }).join('');
    var lbl = pts.length > 1 ? '<text x="' + pl + '" y="' + (H - 4) + '" class="gt">' + fmt(pts[0].d, { day: 'numeric', month: 'short' }) + '</text><text x="' + (W - pr) + '" y="' + (H - 4) + '" class="gt" text-anchor="end">' + fmt(pts[pts.length - 1].d, { day: 'numeric', month: 'short' }) + '</text>' : '';
    return '<figure class="chart"><figcaption>' + title + '</figcaption><svg viewBox="0 0 ' + W + ' ' + H + '" style="--c:' + color + '">' + grid + '<path d="' + path + '" class="ln"/>' + dots + lbl + '</svg></figure>';
  }
  function viewZone(z) {
    var s = st(z), i = info(z), list = C.sessionsOf(z.id, S.sessions), p = C.programFor(z, S.settings), props = C.proposalsFor(z, S.sessions, S.settings, T());
    var facts = [];
    if (z.launchDate) facts.push(['Lancement', fmtFull(z.launchDate)]);
    if (z.status === 'active') {
      if(s.next) s.next=C.nextAvailable(s.next,S.events);
      facts.push(['Phase', s.phase === 'avant' ? 'Démarre ' + rel(z.launchDate) : D.PHASES[s.phase].label + ' · semaine ' + s.week]);
      facts.push(['Prochaine séance', s.next ? (s.overdue ? "Aujourd'hui (prévue " + rel(s.next) + ')' : cap(rel(s.next))) : '—']);
      facts.push(['Rythme actuel', 'tous les ' + s.interval + ' jours']);
    }
    facts.push(['Niveau conseillé', z.level + ' / 5']);
    facts.push(['Sensibilité', z.sensitivity === 'sensible' ? 'Sensible' : 'Normale']);
    facts.push(['Programme', z.customProgram ? 'Personnalisé' : 'De base']);
    facts.push(['Séances', String(list.length)]);
    var actions = '';
    if (z.status === 'inactive') actions = '<button class="btn primary" data-act="launchZone" data-zone="' + z.id + '">Lancer cette zone</button>';
    if (z.status === 'active') actions = '<button class="btn primary" data-act="openBilanZone" data-zone="' + z.id + '">Ajouter une séance</button><button class="btn" data-act="pauseZone" data-zone="' + z.id + '">Mettre en pause</button><button class="btn" data-act="finishZone" data-zone="' + z.id + '">Terminer</button>';
    if (z.status === 'paused') actions = '<button class="btn primary" data-act="resumeZone" data-zone="' + z.id + '">Reprendre</button><button class="btn" data-act="finishZone" data-zone="' + z.id + '">Terminer</button>';
    if (z.status === 'done') actions = '<button class="btn primary" data-act="resumeZone" data-zone="' + z.id + '">Réactiver</button>';
    actions += '<button class="btn ghost" data-act="editZone" data-zone="' + z.id + '">Modifier la zone</button><button class="btn ghost" data-act="zoneProgram" data-zone="' + z.id + '">Programme de la zone</button>';
    var pts = list.map(function (x) { return { d: x.date, s: x }; });
    var charts = list.length ? '<section class="card"><h2>Évolution</h2><div class="charts">' +
      lineChart('Niveau utilisé', pts.map(function (p) { return { d: p.d, v: p.s.level }; }), 1, 5, String, z.color) +
      lineChart('Douleur (0 à 5)', pts.map(function (p) { return { d: p.d, v: p.s.pain }; }), 0, 5, String, z.color) +
      lineChart('Repousse (en haut = plus de poils)', pts.map(function (p) { return { d: p.d, v: growOf(p.s.regrowth).score }; }), 0, 4, function (v) { return ['≈0', '−−', '−', '=', '+'][v]; }, z.color) +
      '</div></section>' : '';
    var hist = list.slice().reverse().map(function (x) {
      return '<button class="hrow tap" data-act="editSession" data-sid="' + x.id + '"><div class="hdate">' + cap(fmt(x.date, { weekday: 'short', day: 'numeric', month: 'short' })) + '</div><div class="hbody">Niveau <b>' + x.level + '</b> · ' + painOf(x.pain).emoji + ' ' + x.pain + '/5 · ' + esc(reactOf(x.reaction).label) + ' · repousse : ' + esc(growOf(x.regrowth).label.toLowerCase()) + (x.note ? '<div class="note">« ' + esc(x.note) + ' »</div>' : '') + '</div><span class="chev">›</span></button>';
    }).join('');
    return '<button class="back" data-nav="zones">‹ Zones</button><header class="page-head zhead">' + dot(z, true) + '<div><div class="eyebrow">' + esc(z.group) + '</div><h1>' + esc(z.name) + '</h1>' + chip(z) + '</div></header>' +
      (props.length ? '<section class="card"><h2>À valider</h2>' + props.map(proposalCard).join('') + '</section>' : '') +
      '<section class="card"><div class="facts">' + facts.map(function (f) { return '<div><span>' + f[0] + '</span><b>' + esc(f[1]) + '</b></div>'; }).join('') + '</div>' +
      (z.note ? '<div class="note">' + esc(z.note) + '</div>' : '') + '<div class="actions">' + actions + '</div></section>' +
      '<section class="card"><h2>Conseils pour cette zone</h2><ul class="tiplist">' + i.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') +
      i.warnings.concat(D.GENERAL_WARNINGS).map(function (t) { return '<li class="warn">' + esc(t) + '</li>'; }).join('') + '</ul></section>' + charts +
      '<section class="card list"><h2>Historique</h2>' + (hist || '<p class="muted">Aucune séance pour l\'instant.</p>') + '</section>' +
      (z.changes.length ? '<section class="card"><h2>Journal des changements</h2><ul class="journal">' + z.changes.slice().reverse().slice(0, 20).map(function (c) { return '<li><span>' + fmt(c.date, { day: 'numeric', month: 'short' }) + '</span>' + esc(c.text) + '</li>'; }).join('') + '</ul></section>' : '') +
      '<p class="muted small">Programme : attaque ' + p.attaque.weeks + ' sem. (tous les ' + p.attaque.intervalDays + ' j) · consolidation ' + p.consolidation.weeks + ' sem. (tous les ' + p.consolidation.intervalDays + ' j) · entretien tous les ' + (z.maintenanceInterval || p.entretien.intervalDays) + ' j.</p>';
  }
  function openLaunch(id) {
    var z = zone(id), lv = [1, 2, 3, 4, 5].map(function (n) { return { v: n, label: String(n) }; });
    openSheet('<h2>Lancer « ' + esc(z.name) + ' »</h2><p class="muted">La semaine 1 commence à cette date. Les séances suivantes seront calculées à partir des dates réelles de tes séances.</p>' +
      '<div class="field"><div class="flabel">Date de lancement</div><input type="date" class="inp" id="l-date" value="' + T() + '"></div>' +
      '<div class="field"><div class="flabel">Niveau de départ (conseillé : ' + z.startLevel + ')</div>' + radios('l-level', lv, z.startLevel, 'seg') + '</div>' +
      '<button class="btn primary xl" data-act="confirmLaunch" data-zone="' + id + '">Lancer la zone</button>');
  }
  function openZoneForm(id) {
    var z = id ? zone(id) : null, custom = !z || z.custom, i = z ? info(z) : { tips: [], warnings: [] };
    var lv = [1, 2, 3, 4, 5].map(function (n) { return { v: n, label: String(n) }; });
    var color = z ? z.color : D.COLORS[S.zones.length % D.COLORS.length];
    openSheet('<h2>' + (z ? 'Modifier la zone' : 'Nouvelle zone personnalisée') + '</h2>' +
      '<div class="field"><div class="flabel">Nom</div><input class="inp" id="z-name" value="' + esc(z ? z.name : '') + '" placeholder="Ex. : Sourcils (non !), Pommettes…"></div>' +
      '<div class="field"><div class="flabel">Sensibilité</div>' + radios('z-sens', [{ v: 'normale', label: 'Normale' }, { v: 'sensible', label: 'Sensible' }], z ? z.sensitivity : 'sensible', 'seg') + '</div>' +
      '<div class="field"><div class="flabel">Niveau de départ conseillé</div>' + radios('z-start', lv, z ? z.startLevel : 1, 'seg') + '</div>' +
      (z && z.status !== 'inactive' ? '<div class="field"><div class="flabel">Niveau conseillé actuel</div>' + radios('z-level', lv, z.level, 'seg') + '</div>' : '') +
      (z && z.launchDate ? '<div class="field"><div class="flabel">Date de lancement</div><input type="date" class="inp" id="z-launch" value="' + z.launchDate + '"></div>' : '') +
      '<div class="field"><div class="flabel">Couleur</div><div class="swatches">' + D.COLORS.map(function (c) { return '<label><input type="radio" name="z-color" value="' + c + '"' + (c === color ? ' checked' : '') + '><i style="--c:' + c + '"></i></label>'; }).join('') + '</div></div>' +
      (custom ? '<div class="field"><div class="flabel">Conseils (un par ligne)</div><textarea class="inp" id="z-tips" rows="3">' + esc(i.tips.join('\n')) + '</textarea></div>' +
        '<div class="field"><div class="flabel">Avertissements (un par ligne)</div><textarea class="inp" id="z-warn" rows="3">' + esc(i.warnings.join('\n')) + '</textarea></div>' : '') +
      '<div class="field"><div class="flabel">Note personnelle</div><textarea class="inp" id="z-note" rows="2">' + esc(z ? z.note : '') + '</textarea></div>' +
      '<button class="btn primary xl" data-act="saveZoneForm" data-zone="' + (id || '') + '">Enregistrer</button>' +
      (z && z.custom ? '<button class="btn danger-ghost" data-act="deleteZone" data-zone="' + id + '">Supprimer cette zone</button>' : ''));
  }
  function programFields(p, prefix) {
    function per(iv) { var n = 7 / Math.max(2, iv); return '<span class="muted sm"> ≈ ' + (Math.round(n * 10) / 10).toString().replace('.', ',') + ' séance' + (n >= 2 ? 's' : '') + ' par semaine</span>'; }
    function num(id, v, min, max) { return '<input type="number" inputmode="numeric" class="inp num" id="' + prefix + id + '" value="' + v + '" min="' + min + '" max="' + max + '">'; }
    return '<div class="pgrid">' +
      '<div class="pcard"><h3>Attaque</h3><label>Durée ' + num('aw', p.attaque.weeks, 0, 52) + ' semaines</label><label>Une séance tous les ' + num('ai', p.attaque.intervalDays, 2, 90) + ' jours' + per(p.attaque.intervalDays) + '</label></div>' +
      '<div class="pcard"><h3>Consolidation</h3><label>Durée ' + num('cw', p.consolidation.weeks, 0, 52) + ' semaines</label><label>Une séance tous les ' + num('ci', p.consolidation.intervalDays, 2, 90) + ' jours' + per(p.consolidation.intervalDays) + '</label></div>' +
      '<div class="pcard"><h3>Entretien</h3><label>Une séance tous les ' + num('ei', p.entretien.intervalDays, 2, 180) + ' jours</label><p class="muted sm">L\'appli te proposera d\'espacer quand la repousse devient très faible.</p></div></div>';
  }
  function readProgram(prefix) {
    function v(id) { return parseInt($('#' + prefix + id).value, 10); }
    return { attaque: { weeks: v('aw'), intervalDays: v('ai') }, consolidation: { weeks: v('cw'), intervalDays: v('ci') }, entretien: { intervalDays: v('ei') } };
  }
  function openZoneProgram(id) {
    var z = zone(id), p = C.programFor(z, S.settings);
    openSheet('<h2>Programme de « ' + esc(z.name) + ' »</h2><p class="muted">' + (z.customProgram ? 'Cette zone a un programme personnalisé.' : 'Cette zone suit le programme de base. Modifie les valeurs pour créer un programme personnalisé.') + ' Minimum 48 h entre deux séances, quoi qu\'il arrive.</p>' +
      programFields(p, 'zp-') + '<button class="btn primary xl" data-act="saveZoneProgram" data-zone="' + id + '">Enregistrer le programme de la zone</button>' +
      (z.customProgram ? '<button class="btn ghost" data-act="resetZoneProgram" data-zone="' + id + '">Revenir au programme de base</button>' : ''));
  }

  // ---------- Corps interactif : points de sélection superposés à l'illustration
  var BODY_SPOTS = [
    ['aisselles',35,22,'face'],['maillot_integral',50,47,'face'],['maillot_classique',50,44,'face'],
    ['jambes',40,70,'face'],['demi_jambes',39,77,'face'],['cuisses',60,57,'face'],
    ['bras',24,33,'face'],['avant_bras',76,36,'face'],['ventre',50,35,'face'],
    ['torse',50,25,'face'],['mains',18,48,'face'],['pieds',40,95,'face'],
    ['levre',50,9,'face'],['menton',50,12,'face'],['joues',43,10,'face'],
    ['dos',50,30,'dos'],['bas_dos',50,40,'dos'],['fesses',50,51,'dos'],['nuque',50,15,'dos']
  ];
  function bodyColor(z) {
    if(ui.bodyMode === 'resultats') {
      var list=C.sessionsOf(z.id,S.sessions), last=list[list.length-1];
      return !last || last.regrowth==='premiere' ? '#B9B2AD' :
        ({plus:'#C87568',pareil:'#D9B17B',un_peu_moins:'#B2C79E',beaucoup_moins:'#73AD91',presque_rien:'#3E9B79'}[last.regrowth] || '#B9B2AD');
    }
    return ({inactive:'#B9B2AD',paused:'#A88EC6',done:'#7B9DBB'}[z.status] ||
      ({avant:'#B9B2AD',attaque:'#E28E78',consolidation:'#E3B765',entretien:'#70B59B'}[st(z).phase]));
  }
  function viewCorps() {
    var side=ui.bodySide, spots=BODY_SPOTS.filter(function(a){return a[3]===side;});
    var active=sortZ(S.zones.filter(function(z){return z.status!=='inactive';}));
    return '<header class="page-head"><div class="eyebrow">Ta progression en un regard</div><h1>Mon corps</h1></header>'+
      '<section class="card"><p class="muted">Touche une pastille pour ouvrir la fiche de la zone. Les couleurs représentent ton programme ou les observations de repousse, pas une mesure médicale.</p>'+
      '<div class="body-toolbar"><button class="btn '+(side==='face'?'primary':'')+'" data-act="bodySide" data-side="face">De face</button><button class="btn '+(side==='dos'?'primary':'')+'" data-act="bodySide" data-side="dos">De dos</button></div>'+
      '<div class="body-toolbar"><button class="btn sm '+(ui.bodyMode==='programme'?'primary':'')+'" data-act="bodyMode" data-mode="programme">Programme</button><button class="btn sm '+(ui.bodyMode==='resultats'?'primary':'')+'" data-act="bodyMode" data-mode="resultats">Résultats</button></div>'+
      '<div class="body-map"><img src="'+(side==='face'?'corps-face.png':'corps-dos.png')+'" alt="Illustration anatomique de '+(side==='face'?'face':'dos')+'">'+
      spots.map(function(a){var z=zone(a[0]);return z?'<button class="body-spot" style="left:'+a[1]+'%;top:'+a[2]+'%;--spot:'+bodyColor(z)+'" data-act="openZone" data-zone="'+z.id+'" aria-label="'+esc(z.name)+'" title="'+esc(z.name)+'"></button>':'';}).join('')+'</div>'+
      '<div class="body-legend">'+(ui.bodyMode==='programme'?'⚪ Non lancée · 🟠 Attaque · 🟡 Consolidation · 🟢 Entretien · 🟣 Pause':'Rouge : plus de repousse · Vert : moins de repousse · Gris : pas de bilan')+'</div></section>'+
      '<section class="card list"><h2>Mes zones actives</h2>'+(active.length?active.map(zoneListRow).join(''):'<p class="muted">Lance une zone depuis l’onglet Zones.</p>')+'</section>';
  }
  function eventForm(id, date) {
    var e=id?S.events.find(function(x){return x.id===id;}):null, d=date||T();
    var options=[['absence','⏸️ Indisponibilité complète'],['soleil','☀️ Exposition solaire'],['plage','🏖️ Plage / vacances'],['bronzage','🌞 Bronzage'],['personnel','📝 Autre événement']];
    openSheet('<h2>'+(e?'Modifier':'Ajouter')+' un événement</h2><p class="muted">Une indisponibilité reporte les séances de toutes les zones. Les événements soleil et bronzage affichent des précautions et des suggestions, sans décaler automatiquement.</p>'+
      '<div class="field"><div class="flabel">Type</div><select class="inp" id="ev-type">'+options.map(function(x){return '<option value="'+x[0]+'"'+((e?e.type:'absence')===x[0]?' selected':'')+'>'+x[1]+'</option>';}).join('')+'</select></div>'+
      '<div class="field"><div class="flabel">Titre</div><input class="inp" id="ev-title" value="'+esc(e?e.title:'Indisponibilité')+'"></div>'+
      '<div class="field"><div class="flabel">Du</div><input type="date" class="inp" id="ev-start" value="'+(e?e.start:d)+'"></div>'+
      '<div class="field"><div class="flabel">Au (inclus)</div><input type="date" class="inp" id="ev-end" value="'+(e?e.end:d)+'"></div>'+
      '<div class="field"><div class="flabel">Note facultative</div><textarea class="inp" id="ev-note">'+esc(e?e.note:'')+'</textarea></div>'+
      '<button class="btn primary xl" data-act="saveEvent" data-id="'+(id||'')+'">Enregistrer</button>'+
      (e?'<button class="btn danger-ghost" data-act="deleteEvent" data-id="'+id+'">Supprimer cet événement</button>':''));
  }
  // ---------- Conseils
  function viewConseils() {
    return '<header class="page-head"><div class="eyebrow">Ulike Air 2</div><h1>Conseils & notice</h1></header>' +
      '<div class="callout">' + esc(D.SOURCE) + '</div><div class="cgrid">' + D.CONSEILS.map(function (c) {
        return '<section class="card conseil"><h2><span class="cicon">' + c.icon + '</span>' + esc(c.title) + '</h2><ul>' + c.items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></section>';
      }).join('') + '</div>';
  }

  // ---------- Réglages
  function viewReglages() {
    var s = S.settings, p = s.program, lb = S.meta.lastBackupAt, ie = S.meta.icsExport;
    var hours = [{ v: -1, label: 'Aucun' }].concat([8, 9, 12, 18, 19, 20, 21].map(function (h) { return { v: h, label: h + ' h' }; }));
    return '<header class="page-head"><div class="eyebrow">Éclat</div><h1>Réglages</h1></header>' + banners() +
      '<section class="card"><h2>Programme de base</h2><p class="muted">Appliqué à toutes les zones, sauf celles qui ont un programme personnalisé. Au moins ' + p.minGapDays * 24 + ' h entre deux séances sur une même zone.</p>' +
      programFields(p, 'gp-') + '<button class="btn primary" data-act="saveProgram">Enregistrer le programme</button> <button class="btn ghost" data-act="resetProgram">Valeurs Ulike par défaut</button></section>' +
      '<section class="card"><h2>Sauvegarde</h2><p>' + (lb ? 'Dernière sauvegarde : <b>' + fmtFull(lb.slice(0, 10)) + '</b>.' : 'Aucune sauvegarde pour l\'instant.') + ' Rappel toutes les <input type="number" class="inp num" id="r-backup" value="' + s.backupReminderDays + '" min="1" max="365"> jours.</p>' +
      '<div class="actions"><button class="btn primary" data-act="backup">💾 Sauvegarder (fichier JSON)</button><label class="btn">📂 Restaurer une sauvegarde<input type="file" id="restoreFile" accept=".json,application/json" hidden></label></div>' +
      '<p class="muted sm">Enregistre le fichier dans l\'app Fichiers (idéalement iCloud Drive). La restauration remplace les données actuelles ; une copie de sécurité est gardée dans l\'appli avant.</p></section>' +
      '<section class="card"><h2>Exporter vers l\'app Calendrier</h2><p>Crée un fichier .ics avec tes séances des <input type="number" class="inp num" id="r-horizon" value="' + s.icsHorizonWeeks + '" min="1" max="52"> prochaines semaines (un événement par jour avec les zones).</p>' +
      '<div class="field"><div class="flabel">Alerte le jour de la séance</div>' + radios('r-alarm', hours, s.icsAlarmHour, 'seg wrap') + '</div>' +
      '<div class="actions"><button class="btn primary" data-act="exportIcs">📅 Exporter mes prochaines séances</button><button class="btn ghost" data-act="icsHelp">Comment l\'importer ?</button></div>' +
      (ie ? '<p class="muted sm">Dernier export : ' + fmtFull(ie.exportedAt.slice(0, 10)) + '. Refais l\'export dès que ton planning change (l\'appli te le rappellera).</p>' : '') +
      '<button class="btn" data-act="saveReminders">Enregistrer ces réglages</button></section>' +
      '<section class="card"><h2>Version & mises à jour</h2><div class="facts"><div><span>Version installée</span><b>' + C.APP_VERSION + '</b></div><div><span>Version des données</span><b>' + C.DATA_VERSION + '</b></div>' +
      '<div><span>Stockage protégé</span><b>' + (ui.persisted === true ? 'Oui' : ui.persisted === false ? 'Non garanti' : '—') + '</b></div><div><span>Données</span><b>' + plural(S.sessions.length, 'séance') + '</b></div></div>' +
      '<div id="vcheck" class="muted sm">' + (ui.vcheck || '') + '</div><div class="actions"><button class="btn" data-act="checkVersion">Vérifier la version publiée</button><a class="btn ghost" href="tests.html">🧪 Page de tests</a></div></section>' +
      '<p class="muted small center">Éclat · suivi IPL personnel · données stockées uniquement sur cet iPad.</p>';
  }

  // ---------- Fichiers (partage / téléchargement)
  async function shareOrDownload(filename, text, mime) {
    var blob = new Blob([text], { type: mime });
    try {
      var file = new File([blob], filename, { type: mime });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: filename }); return 'shared'; }
        catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
      }
    } catch (e) { /* on passe au téléchargement */ }
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 5000);
    return 'downloaded';
  }
  async function doBackup() {
    var meta = { lastBackupAt: S.meta.lastBackupAt || null, icsExport: S.meta.icsExport || null, patchTestDone: !!S.meta.patchTestDone, createdAt: S.meta.createdAt || null };
    var data = C.makeBackup({ settings: S.settings, zones: S.zones, sessions: S.sessions, events: S.events }, meta);
    var res = await shareOrDownload('eclat-sauvegarde-' + T() + '.json', JSON.stringify(data, null, 2), 'application/json');
    if (res === 'cancel') return;
    await setMeta('lastBackupAt', new Date().toISOString());
    toast('Sauvegarde créée ✓'); render();
  }
  async function doRestore(file) {
    var text = await file.text(), st2;
    try { st2 = C.parseBackup(text); } catch (e) { alert(e.message); return; }
    var n = st2.sessions.length, nz = st2.zones.filter(function (z) { return z.status !== 'inactive'; }).length;
    if (!confirm('Restaurer cette sauvegarde ?\n\n• ' + plural(n, 'séance') + '\n• ' + plural(nz, 'zone') + ' lancée(s)\n\nTes données actuelles seront remplacées (une copie de sécurité est gardée dans l\'appli).')) return;
    await DB.setMeta('copieAvantRestauration', { at: new Date().toISOString(), data: { dataVersion: C.DATA_VERSION, settings: S.settings, zones: S.zones, sessions: S.sessions, events: S.events } });
    st2.zones = C.ensureCatalogueZones(st2.zones, D.CATALOGUE);
    var keep = {}; ['lastBackupAt', 'icsExport', 'patchTestDone', 'createdAt'].forEach(function (k) { if (st2.meta[k] != null) keep[k] = st2.meta[k]; });
    await DB.replaceAll(st2, keep);
    Object.assign(S.meta, keep);
    S.settings = st2.settings; S.zones = st2.zones; S.sessions = st2.sessions; S.events = st2.events;
    toast('Sauvegarde restaurée ✓'); go('today');
  }
  async function doExportIcs() {
    var s = S.settings, days = C.planDays(S, T(), s.icsHorizonWeeks * 7);
    if (!days.length) { toast('Aucune séance prévue à exporter.'); return; }
    var ics = C.buildICS(days, { alarmHour: s.icsAlarmHour });
    var res = await shareOrDownload('seances-ipl.ics', ics, 'text/calendar');
    if (res === 'cancel') return;
    await setMeta('icsExport', { exportedAt: new Date().toISOString(), end: C.addDays(T(), s.icsHorizonWeeks * 7), days: C.daySignature(days) });
    render(); icsHelp(days.length);
  }
  function icsHelp(n) {
    openSheet('<h2>Ajouter à l\'app Calendrier</h2>' + (n ? '<p><b>' + plural(n, 'journée') + ' de séances</b> dans le fichier.</p>' : '') +
      '<ol class="steps"><li>Dans la fenêtre de partage, choisis <b>« Enregistrer dans Fichiers »</b>.</li><li>Ouvre l\'app <b>Fichiers</b> et touche <b>seances-ipl.ics</b>.</li><li>Touche <b>« Ajouter tout »</b> et choisis ton calendrier (idéalement un calendrier dédié « IPL »).</li></ol>' +
      '<p class="muted">Si l\'iPad ne propose pas « Ajouter tout » depuis Fichiers : envoie-toi le fichier par Mail et touche la pièce jointe dans l\'app Mail.</p>' +
      '<div class="callout">🔁 Quand ton planning change (séance décalée, zone lancée ou en pause), refais l\'export. Pour éviter les doublons : dans l\'app Calendrier, supprime le calendrier « IPL », recrée-le, puis importe le nouveau fichier.</div>' +
      '<button class="btn primary xl" data-act="closeSheet">J\'ai compris</button>');
  }
  async function checkVersion() {
    var el = $('#vcheck'); if (el) el.textContent = 'Vérification…';
    function set(h) { ui.vcheck = h; var e2 = $('#vcheck'); if (e2) e2.innerHTML = h; }
    try {
      var r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }), j = await r.json();
      var same = j.version === C.APP_VERSION;
      set('Publiée sur GitHub : <b>' + esc(j.version) + '</b> · installée sur l\'iPad : <b>' + C.APP_VERSION + '</b> ' + (same ? '✓ tout est à jour.' :
        '→ la nouvelle version est publiée mais pas encore chargée. Ferme complètement l\'appli et rouvre-la, puis touche « Mettre à jour » quand le bandeau apparaît.'));
      if (!same && ui.reg) ui.reg.update();
    } catch (e) { set('Impossible de vérifier (pas de connexion ?).'); }
  }

  // ---------- Feuilles (fenêtres)
  function openSheet(html) {
    closeSheet();
    var bd = document.createElement('div'); bd.className = 'backdrop';
    bd.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><button class="sheet-close" data-act="closeSheet" aria-label="Fermer">✕</button>' + html + '</div>';
    bd.addEventListener('click', function (e) { if (e.target === bd) closeSheet(); });
    document.body.appendChild(bd); document.body.classList.add('noscroll');
    requestAnimationFrame(function () { bd.classList.add('show'); });
  }
  function closeSheet() { $$('.backdrop').forEach(function (b) { b.remove(); }); document.body.classList.remove('noscroll'); }

  // ---------- Actions
  var A = {
    bodySide: function(d){ui.bodySide=d.side;render();},
    bodyMode: function(d){ui.bodyMode=d.mode;render();},
    newEvent: function(d){eventForm(null,d.date);},
    editEvent: function(d){eventForm(d.id);},
    saveEvent: async function(d){
      var type=$('#ev-type').value, start=$('#ev-start').value, end=$('#ev-end').value;
      var old=d.id?S.events.find(function(e){return e.id===d.id;}):null;
      var e=C.normalizeEvent({id:old?old.id:null,createdAt:old?old.createdAt:null,type:type,start:start,end:end,
        title:$('#ev-title').value.trim() || type,note:$('#ev-note').value.trim(),blocks:type==='absence'});
      var warnings=C.eventWarnings(e,S.sessions);
      await DB.put('events',e);
      if(old) S.events[S.events.findIndex(function(x){return x.id===old.id;})]=e; else S.events.push(e);
      closeSheet();render();toast('Événement enregistré ✓');
      if(warnings.length) openSheet('<h2>Précautions à connaître</h2><div class="callout">'+warnings.map(esc).join('<br><br>')+'</div><button class="btn primary xl" data-act="closeSheet">Compris</button>');
    },
    deleteEvent: async function(d){if(!confirm('Supprimer cet événement ?'))return;await DB.del('events',d.id);S.events=S.events.filter(function(x){return x.id!==d.id;});closeSheet();render();},
    closeSheet: closeSheet,
    openBilan: function () { openBilan(); },
    openBilanZone: function (d) { openBilan(d.zone); },
    saveBilan: function () { return saveBilan(null); },
    saveEdit: function (d) { return saveBilan(d.sid); },
    editSession: function (d) { openSessionEdit(d.sid); },
    deleteSession: async function (d) {
      if (!confirm('Supprimer définitivement cette séance ?')) return;
      await DB.del('sessions', d.sid); S.sessions = S.sessions.filter(function (s) { return s.id !== d.sid; });
      closeSheet(); render(); toast('Séance supprimée');
    },
    openZone: function (d) { closeSheet(); go('zone', d.zone); },
    quickLaunch: async function (d) {
      var date = $('#ql-' + d.zone).value || T(); await putZone(C.activateZone(zone(d.zone), date));
      toast('« ' + zone(d.zone).name + ' » lancée ✓'); render();
    },
    launchZone: function (d) { openLaunch(d.zone); },
    confirmLaunch: async function (d) {
      var date = $('#l-date').value, lv = $('input[name="l-level"]:checked');
      if (!C.isISO(date)) { toast('Choisis une date.'); return; }
      await putZone(C.activateZone(zone(d.zone), date, lv ? +lv.value : undefined)); closeSheet(); render(); toast('Zone lancée ✓');
    },
    pauseZone: async function (d) { await putZone(C.pauseZone(zone(d.zone), T(), 'mise en pause manuelle')); render(); toast('Zone en pause'); },
    resumeZone: async function (d) { await putZone(C.resumeZone(zone(d.zone), T())); render(); toast('Zone reprise ✓ : prochaine séance dès aujourd\'hui'); },
    finishZone: async function (d) {
      if (!confirm('Marquer « ' + zone(d.zone).name + ' » comme terminée ? Tu pourras la réactiver plus tard.')) return;
      await putZone(C.finishZone(zone(d.zone), T())); render();
    },
    editZone: function (d) { openZoneForm(d.zone); },
    newZone: function () { openZoneForm(null); },
    saveZoneForm: async function (d) {
      var name = $('#z-name').value.trim(); if (!name) { toast('Donne un nom à la zone.'); return; }
      function rv(n) { var r = $('input[name="' + n + '"]:checked'); return r ? r.value : null; }
      function lines(id) { var el = $('#' + id); return el ? el.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean) : null; }
      var z;
      if (d.zone) {
        z = C.normalizeZone(zone(d.zone));
        z.name = name; z.sensitivity = rv('z-sens'); z.startLevel = +rv('z-start'); z.color = rv('z-color') || z.color; z.note = $('#z-note').value.trim();
        if (rv('z-level')) z.level = +rv('z-level');
        if ($('#z-launch') && C.isISO($('#z-launch').value)) z.launchDate = $('#z-launch').value;
        if (z.custom) { z.tips = lines('z-tips'); z.warnings = lines('z-warn'); }
        if (z.status === 'inactive') z.level = z.startLevel;
      } else {
        z = C.newCustomZone({ name: name, sensitivity: rv('z-sens'), startLevel: rv('z-start'), color: rv('z-color'), tips: lines('z-tips'), warnings: lines('z-warn') }, 900 + S.zones.length);
        z.note = $('#z-note').value.trim();
      }
      await putZone(z); closeSheet(); go('zone', z.id); toast('Zone enregistrée ✓');
    },
    deleteZone: async function (d) {
      var n = C.sessionsOf(d.zone, S.sessions).length;
      if (!confirm('Supprimer cette zone' + (n ? ' et ses ' + plural(n, 'séance') : '') + ' ? C\'est définitif.')) return;
      var ids = C.sessionsOf(d.zone, S.sessions).map(function (s) { return s.id; });
      for (var i = 0; i < ids.length; i++) await DB.del('sessions', ids[i]);
      await DB.del('zones', d.zone);
      S.sessions = S.sessions.filter(function (s) { return s.zoneId !== d.zone; }); S.zones = S.zones.filter(function (z) { return z.id !== d.zone; });
      closeSheet(); go('zones');
    },
    zoneProgram: function (d) { openZoneProgram(d.zone); },
    saveZoneProgram: async function (d) {
      var z = C.normalizeZone(zone(d.zone)); z.customProgram = readProgram('zp-');
      z.customProgram = { attaque: C.programFor(z, S.settings).attaque, consolidation: C.programFor(z, S.settings).consolidation, entretien: C.programFor(z, S.settings).entretien };
      z.changes.push({ date: T(), text: 'Programme personnalisé enregistré' });
      await putZone(z); closeSheet(); render(); toast('Programme de la zone enregistré ✓');
    },
    resetZoneProgram: async function (d) { var z = C.normalizeZone(zone(d.zone)); z.customProgram = null; z.changes.push({ date: T(), text: 'Retour au programme de base' }); await putZone(z); closeSheet(); render(); },
    saveProgram: async function () {
      var p = readProgram('gp-'); p.minGapDays = S.settings.program.minGapDays;
      S.settings = C.normalizeSettings(Object.assign({}, S.settings, { program: p }));
      await DB.setMeta('settings', S.settings); render(); toast('Programme de base enregistré ✓');
    },
    resetProgram: async function () {
      if (!confirm('Remettre le programme de base aux valeurs par défaut ?')) return;
      S.settings.program = C.clone(C.DEFAULT_SETTINGS.program); S.settings = C.normalizeSettings(S.settings);
      await DB.setMeta('settings', S.settings); render();
    },
    saveReminders: async function () {
      var a = $('input[name="r-alarm"]:checked');
      S.settings = C.normalizeSettings(Object.assign({}, S.settings, { backupReminderDays: $('#r-backup').value, icsHorizonWeeks: $('#r-horizon').value, icsAlarmHour: a ? +a.value : S.settings.icsAlarmHour }));
      await DB.setMeta('settings', S.settings); render(); toast('Réglages enregistrés ✓');
    },
    backup: doBackup,
    exportIcs: doExportIcs,
    icsHelp: function () { icsHelp(0); },
    checkVersion: checkVersion,
    patchDone: async function () { await setMeta('patchTestDone', true); render(); },
    acceptProp: async function (d) {
      var z = zone(d.zone), p = C.proposalsFor(z, S.sessions, S.settings, T()).find(function (x) { return x.id === d.pid; });
      if (!p) return;
      await putZone(C.applyProposal(z, p, T())); closeSheet(); render(); toast(p.urgent ? 'Zone mise en pause' : 'C\'est noté ✓');
    },
    refuseProp: async function (d) {
      var z = zone(d.zone), p = C.proposalsFor(z, S.sessions, S.settings, T()).find(function (x) { return x.id === d.pid; });
      if (!p) return;
      await putZone(C.dismissProposal(z, p)); var el = document.querySelector('[data-pid="' + CSS.escape(d.pid) + '"]');
      if (el && el.closest('.sheet')) el.closest('.prop').remove(); else render();
    },
    calPrev: function () { var m = ui.calMonth || T().slice(0, 7); ui.calMonth = C.addDays(m + '-01', -1).slice(0, 7); ui.calDay = null; render(); },
    calNext: function () { var m = ui.calMonth || T().slice(0, 7); ui.calMonth = C.addDays(m + '-01', 32).slice(0, 7); ui.calDay = null; render(); },
    calToday: function () { ui.calMonth = null; ui.calDay = null; render(); },
    calDay: function (d) { ui.calDay = d.date; render(); var dd = $('.dayd'); if (dd && window.innerWidth < 900) dd.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    applyUpdate: function () { if (ui.reg && ui.reg.waiting) ui.reg.waiting.postMessage('SKIP_WAITING'); else location.reload(); }
  };

  document.addEventListener('click', function (e) {
    var nav = e.target.closest('[data-nav]');
    if (nav) { e.preventDefault(); closeSheet(); go(nav.dataset.nav); return; }
    var el = e.target.closest('[data-act]');
    if (!el || !A[el.dataset.act]) return;
    e.preventDefault();
    safely(function () { return A[el.dataset.act](el.dataset, el); });
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.matches('[data-bzone]')) { var sec = $('.bsec[data-zone="' + t.dataset.bzone + '"]'); if (sec) sec.hidden = !t.checked; }
    if (t.id === 'restoreFile' && t.files && t.files[0]) safely(function () { return doRestore(t.files[0]); });
  });

  // ---------- Mises à jour (service worker)
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      ui.reg = reg;
      function markWaiting() { if (reg.waiting && navigator.serviceWorker.controller) { ui.waiting = true; render(); } }
      markWaiting();
      reg.addEventListener('updatefound', function () {
        var w = reg.installing; if (!w) return;
        w.addEventListener('statechange', function () { if (w.state === 'installed') markWaiting(); });
      });
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') reg.update().catch(function () {}); });
    }).catch(function (e) { console.warn('SW', e); });
    var reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (reloading) return; reloading = true; location.reload(); });
  }

  // ---------- Lancement
  async function start() {
    try {
      await loadData();
    } catch (e) {
      $('#main').innerHTML = '<section class="card"><h2>Impossible d\'ouvrir les données</h2><p>' + esc(e.message || e) + '</p><p>Ferme l\'appli et rouvre-la. Si le problème continue, ne supprime pas l\'appli : tes données sont peut-être encore là.</p></section>';
      return;
    }
    render();
    $$('.appver').forEach(function (el) { el.textContent = 'v' + C.APP_VERSION; });
    registerSW();
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persisted().then(function (p) { return p || navigator.storage.persist(); }).then(function (p) { ui.persisted = !!p; if (ui.view === 'reglages') render(); }).catch(function () {});
    }
    // Changement de jour pendant que l'appli est ouverte
    var day = T();
    setInterval(function () { if (T() !== day) { day = T(); render(); } }, 60000);
  }
  window.EclatApp = { _state: function () { return S; }, go: go };
  start();
})();
