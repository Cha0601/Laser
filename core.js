/* Éclat · logique de calcul (sans affichage) : dates, phases, adaptation,
   planning, export .ics, sauvegarde et migrations des données. */
(function (root) {
  'use strict';

  var APP_VERSION = '2.0.0';
  var DATA_VERSION = 2;
  var BACKUP_FORMAT = 'eclat-ipl-sauvegarde';
  var MAINTENANCE_STEPS = [14, 21, 30, 45, 60];
  var EXTEND_WEEKS = 2;
  var BOOST_WEEKS = 4;
  var GOOD_REGROWTH = ['beaucoup_moins', 'presque_rien'];

  var DEFAULT_SETTINGS = {
    program: {
      attaque: { weeks: 4, intervalDays: 2 },
      consolidation: { weeks: 4, intervalDays: 3 },
      entretien: { intervalDays: 14 },
      minGapDays: 2
    },
    backupReminderDays: 14,
    icsHorizonWeeks: 8,
    icsAlarmHour: 19
  };

  // ---------- Dates (chaînes AAAA-MM-JJ, calculs en UTC : pas de souci d'heure d'été)
  function pad(n) { return String(n).padStart(2, '0'); }
  function todayISO(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function isISO(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(toUTC(s)); }
  function toUTC(iso) { var p = iso.split('-').map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); }
  function fromUTC(t) { var d = new Date(t); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function addDays(iso, n) { return fromUTC(toUTC(iso) + n * 86400000); }
  function diffDays(a, b) { return Math.round((toUTC(b) - toUTC(a)) / 86400000); }
  function maxISO(a, b) { return a > b ? a : b; }
  function uid(prefix) { return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function toInt(v, def, min, max) {
    var n = parseInt(v, 10); if (isNaN(n)) n = def;
    if (min != null && n < min) n = min; if (max != null && n > max) n = max; return n;
  }
  function deepMerge(base, over) {
    var out = clone(base) || {};
    if (!over || typeof over !== 'object') return out;
    Object.keys(over).forEach(function (k) {
      var v = over[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') out[k] = deepMerge(out[k], v);
      else if (v !== undefined && v !== null) out[k] = clone(v);
    });
    return out;
  }

  // ---------- Réglages et programme
  function sanitizeProgram(p) {
    p.attaque.weeks = toInt(p.attaque.weeks, 4, 0, 52);
    p.attaque.intervalDays = toInt(p.attaque.intervalDays, 2, 1, 90);
    p.consolidation.weeks = toInt(p.consolidation.weeks, 4, 0, 52);
    p.consolidation.intervalDays = toInt(p.consolidation.intervalDays, 3, 1, 90);
    p.entretien.intervalDays = toInt(p.entretien.intervalDays, 14, 1, 180);
    p.minGapDays = toInt(p.minGapDays, 2, 2, 30); // jamais moins de 48 h
    return p;
  }
  function normalizeSettings(s) {
    var out = deepMerge(DEFAULT_SETTINGS, s || {});
    sanitizeProgram(out.program);
    out.backupReminderDays = toInt(out.backupReminderDays, 14, 1, 365);
    out.icsHorizonWeeks = toInt(out.icsHorizonWeeks, 8, 1, 52);
    out.icsAlarmHour = (out.icsAlarmHour === 'none' || out.icsAlarmHour === -1) ? -1 : toInt(out.icsAlarmHour, 19, 0, 23);
    return out;
  }
  function programFor(zone, settings) {
    var base = normalizeSettings(settings).program;
    if (!zone || !zone.customProgram) return base;
    var p = deepMerge(base, zone.customProgram);
    p.minGapDays = base.minGapDays;
    return sanitizeProgram(p);
  }

  // ---------- Zones
  function zoneInfo(zone, catalogue) {
    var cat = (catalogue || []).find(function (c) { return c.id === zone.catalogId; });
    return {
      tips: zone.custom ? (zone.tips || []) : (cat ? cat.tips : []),
      warnings: zone.custom ? (zone.warnings || []) : (cat ? cat.warnings : [])
    };
  }
  function newZoneFromCatalogue(c, order) {
    return normalizeZone({ id: c.id, catalogId: c.id, custom: false, name: c.name, group: c.group,
      sensitivity: c.sensitivity, startLevel: c.startLevel, level: c.startLevel, color: c.color,
      suggested: !!c.suggested, status: 'inactive', order: order });
  }
  function seedZones(catalogue) { return catalogue.map(function (c, i) { return newZoneFromCatalogue(c, i); }); }
  function ensureCatalogueZones(zones, catalogue) {
    var have = {}; zones.forEach(function (z) { if (z.catalogId) have[z.catalogId] = true; });
    var out = zones.slice();
    catalogue.forEach(function (c, i) { if (!have[c.id]) out.push(newZoneFromCatalogue(c, i)); });
    return out;
  }
  function newCustomZone(fields, order) {
    return normalizeZone({ id: uid('zone'), catalogId: null, custom: true, name: fields.name || 'Zone personnalisée',
      group: 'Personnalisée', sensitivity: fields.sensitivity || 'normale', startLevel: toInt(fields.startLevel, 1, 1, 5),
      level: toInt(fields.startLevel, 1, 1, 5), color: fields.color || '#B8A08C', tips: fields.tips || [],
      warnings: fields.warnings || [], status: 'inactive', order: order != null ? order : 900 });
  }
  function normalizeZone(z) {
    z = clone(z) || {};
    var out = {
      id: z.id || uid('zone'), catalogId: z.catalogId || null, custom: !!z.custom,
      name: String(z.name || 'Zone'), group: z.group || 'Corps',
      sensitivity: z.sensitivity === 'sensible' ? 'sensible' : 'normale',
      startLevel: toInt(z.startLevel, 1, 1, 5), level: toInt(z.level != null ? z.level : z.startLevel, 1, 1, 5),
      color: z.color || '#B8A08C', suggested: !!z.suggested,
      status: ['inactive', 'active', 'paused', 'done'].indexOf(z.status) >= 0 ? z.status : 'inactive',
      launchDate: isISO(z.launchDate) ? z.launchDate : null,
      resumedOn: isISO(z.resumedOn) ? z.resumedOn : null,
      pauses: Array.isArray(z.pauses) ? z.pauses.filter(function (p) { return p && isISO(p.from); }) : [],
      pauseReason: z.pauseReason || '',
      finishedOn: isISO(z.finishedOn) ? z.finishedOn : null,
      extensions: { attaque: toInt(z.extensions && z.extensions.attaque, 0, 0, 52), consolidation: toInt(z.extensions && z.extensions.consolidation, 0, 0, 52) },
      earlyMaintenanceFrom: isISO(z.earlyMaintenanceFrom) ? z.earlyMaintenanceFrom : null,
      maintenanceInterval: z.maintenanceInterval ? toInt(z.maintenanceInterval, 14, 1, 180) : null,
      boost: z.boost && isISO(z.boost.until) ? { until: z.boost.until, intervalDays: toInt(z.boost.intervalDays, 3, 1, 90) } : null,
      customProgram: z.customProgram || null,
      dismissed: Array.isArray(z.dismissed) ? z.dismissed.slice(-200) : [],
      changes: Array.isArray(z.changes) ? z.changes.slice(-200) : [],
      note: z.note || '', order: z.order != null ? z.order : 999
    };
    if (out.custom) { out.tips = Array.isArray(z.tips) ? z.tips : []; out.warnings = Array.isArray(z.warnings) ? z.warnings : []; }
    // On conserve tout champ inconnu (ajouté par une future version) : rien ne se perd.
    Object.keys(z).forEach(function (k) { if (!(k in out)) out[k] = z[k]; });
    return out;
  }
  function normalizeSession(s) {
    s = clone(s) || {};
    var out = { id: s.id || uid('seance'), zoneId: s.zoneId, date: s.date, level: toInt(s.level, 1, 1, 5),
      pain: toInt(s.pain, 0, 0, 5), reaction: s.reaction || 'aucune', regrowth: s.regrowth || 'premiere',
      note: s.note || '', plannedDate: isISO(s.plannedDate) ? s.plannedDate : null, createdAt: s.createdAt || new Date().toISOString() };
    Object.keys(s).forEach(function (k) { if (!(k in out)) out[k] = s[k]; });
    return out;
  }
  function validateSession(s) {
    var e = [];
    if (!s.zoneId) e.push('zone manquante');
    if (!isISO(s.date)) e.push('date invalide');
    if (!(s.level >= 1 && s.level <= 5)) e.push('niveau 1 à 5');
    if (!(s.pain >= 0 && s.pain <= 5)) e.push('douleur 0 à 5');
    if (['aucune', 'legere', 'persistante', 'boutons', 'brulure'].indexOf(s.reaction) < 0) e.push('réaction');
    if (['premiere', 'plus', 'pareil', 'un_peu_moins', 'beaucoup_moins', 'presque_rien'].indexOf(s.regrowth) < 0) e.push('repousse');
    return e;
  }

  // ---------- Changements de statut
  function logChange(z, date, text) { z.changes = (z.changes || []).concat([{ date: date, text: text }]).slice(-200); }
  function activateZone(zone, date, level) {
    var z = normalizeZone(zone);
    z.status = 'active'; z.launchDate = date; z.resumedOn = null; z.pauses = []; z.finishedOn = null;
    z.extensions = { attaque: 0, consolidation: 0 }; z.earlyMaintenanceFrom = null; z.maintenanceInterval = null; z.boost = null;
    z.level = toInt(level != null ? level : z.startLevel, 1, 1, 5);
    logChange(z, date, 'Zone lancée au niveau ' + z.level);
    return z;
  }
  function pauseZone(zone, date, reason) {
    var z = normalizeZone(zone);
    if (z.status !== 'active') return z;
    z.status = 'paused'; z.pauseReason = reason || ''; z.pauses.push({ from: date, to: null });
    logChange(z, date, 'Mise en pause' + (reason ? ' (' + reason + ')' : ''));
    return z;
  }
  function closeOpenPause(z, date) { z.pauses.forEach(function (p) { if (!p.to) p.to = maxISO(date, p.from); }); }
  function resumeZone(zone, date) {
    var z = normalizeZone(zone);
    if (z.status !== 'paused' && z.status !== 'done') return z;
    closeOpenPause(z, date); z.status = 'active'; z.resumedOn = date; z.pauseReason = ''; z.finishedOn = null;
    logChange(z, date, 'Reprise');
    return z;
  }
  function finishZone(zone, date) {
    var z = normalizeZone(zone);
    if (z.status === 'paused') closeOpenPause(z, date);
    z.status = 'done'; z.finishedOn = date; z.pauses.push({ from: date, to: null });
    logChange(z, date, 'Zone terminée');
    return z;
  }

  // ---------- Semaine, phase, rythme
  function pausedDaysBefore(zone, date) {
    var total = 0;
    (zone.pauses || []).forEach(function (p) {
      var from = zone.launchDate ? maxISO(p.from, zone.launchDate) : p.from;
      var to = p.to && p.to < date ? p.to : date;
      if (to > from) total += diffDays(from, to);
    });
    return total;
  }
  function weekAt(zone, date) {
    if (!zone.launchDate || date < zone.launchDate) return 0;
    var eff = Math.max(0, diffDays(zone.launchDate, date) - pausedDaysBefore(zone, date));
    return Math.floor(eff / 7) + 1;
  }
  function phaseAt(zone, date, settings) {
    var w = weekAt(zone, date);
    if (w <= 0) return 'avant';
    if (zone.earlyMaintenanceFrom && date >= zone.earlyMaintenanceFrom) return 'entretien';
    var p = programFor(zone, settings), ext = zone.extensions || { attaque: 0, consolidation: 0 };
    var aEnd = p.attaque.weeks + (ext.attaque || 0);
    var cEnd = aEnd + p.consolidation.weeks + (ext.consolidation || 0);
    if (w <= aEnd) return 'attaque';
    if (w <= cEnd) return 'consolidation';
    return 'entretien';
  }
  function intervalAt(zone, date, settings) {
    var p = programFor(zone, settings), ph = phaseAt(zone, date, settings), iv;
    if (ph === 'entretien') {
      iv = zone.maintenanceInterval || p.entretien.intervalDays;
      if (zone.boost && date < zone.boost.until) iv = Math.min(iv, zone.boost.intervalDays || p.consolidation.intervalDays);
    } else if (ph === 'consolidation') iv = p.consolidation.intervalDays;
    else iv = p.attaque.intervalDays;
    return Math.max(iv, p.minGapDays);
  }
  function sessionsOf(zoneId, sessions) {
    return (sessions || []).filter(function (s) { return s.zoneId === zoneId; }).sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.createdAt) < String(b.createdAt) ? -1 : 1;
    });
  }
  function nextDue(zone, sessions, settings) {
    if (zone.status !== 'active' || !zone.launchDate) return null;
    var list = sessionsOf(zone.id, sessions), last = list[list.length - 1], p = programFor(zone, settings), due;
    if (!last) due = zone.launchDate;
    else due = addDays(last.date, intervalAt(zone, last.date, settings));
    if (zone.resumedOn) due = maxISO(due, zone.resumedOn);
    if (last) due = maxISO(due, addDays(last.date, p.minGapDays));
    return due;
  }
  function zoneState(zone, sessions, settings, today) {
    var list = sessionsOf(zone.id, sessions), next = nextDue(zone, sessions, settings);
    return {
      phase: zone.status === 'active' ? phaseAt(zone, today, settings) : null,
      week: weekAt(zone, today), next: next,
      overdue: next && next < today ? diffDays(next, today) : 0,
      due: !!(next && next <= today),
      doneToday: list.some(function (s) { return s.date === today; }),
      last: list[list.length - 1] || null, count: list.length,
      interval: zone.status === 'active' ? intervalAt(zone, today, settings) : null
    };
  }
  function checkMinGap(zone, sessions, date, settings, excludeId) {
    var p = programFor(zone, settings), worst = null;
    sessionsOf(zone.id, sessions).forEach(function (s) {
      if (s.id === excludeId) return;
      var g = Math.abs(diffDays(s.date, date));
      if (g < p.minGapDays && (worst === null || g < worst.gap)) worst = { gap: g, date: s.date };
    });
    return worst ? { ok: false, gap: worst.gap, date: worst.date, minGapDays: p.minGapDays } : { ok: true };
  }

    // ---------- Indisponibilités et événements personnels
    function normalizeEvent(e) {
      e = clone(e) || {};
      if (!isISO(e.start) || !isISO(e.end) || e.end < e.start) throw new Error('Dates de l’événement invalides.');
      var types = ['absence','soleil','bronzage','plage','personnel'];
      return { id: e.id || uid('event'), type: types.indexOf(e.type) >= 0 ? e.type : 'personnel',
        title: String(e.title || 'Événement'), start: e.start, end: e.end,
        note: String(e.note || ''), blocks: e.blocks !== false && e.type === 'absence',
        createdAt: e.createdAt || new Date().toISOString() };
    }
    function eventOn(e, date) { return e.start <= date && e.end >= date; }
    function blockedOn(events, date) { return (events || []).some(function(e){return e.blocks && eventOn(e,date);}); }
    function nextAvailable(date, events) {
      var d = date, guard = 0;
      while (blockedOn(events,d) && guard++ < 5000) d = addDays(d,1);
      return d;
    }
    function solarPrecautions(sessions, date) {
      return (sessions || []).filter(function(s){return s.date <= date && date <= addDays(s.date,2);})
        .map(function(s){return {zoneId:s.zoneId, sessionDate:s.date};});
    }
    function eventWarnings(e, sessions) {
      var out=[];
      if (['soleil','plage','bronzage'].indexOf(e.type)>=0) {
        if (solarPrecautions(sessions,e.start).length) out.push('Exposition prévue pendant les 48 h de précaution après une séance.');
        if (e.type === 'bronzage') out.push('Après un bronzage, attends au moins 2 semaines avant de reprendre l’IPL et vérifie la notice.');
        if (e.type === 'plage') out.push('La plage peut impliquer une exposition UV : évite de traiter une peau bronzée ou irritée.');
      }
      return out;
    }
  // ---------- Planning
  function projectZone(zone, sessions, settings, today, until, events) {
    var out = [], d = nextDue(zone, sessions, settings), guard = 0;
    if (!d) return out;
    if (d < today) d = today; // séance en retard : on la place aujourd'hui, sans rattrapage
    d = nextAvailable(d, events);
    while (d <= until && guard++ < 1000) { out.push(d); d = nextAvailable(addDays(d, intervalAt(zone, d, settings)), events); }
    return out;
  }
  // Renvoie { 'AAAA-MM-JJ': [{zoneId, status:'fait'|'prevu'|'rate', sessionId?}] }
  function dayPlan(state, from, to, today) {
    var map = {}, rank = { fait: 3, prevu: 2, rate: 1 };
    function add(date, zoneId, status, extra) {
      if (date < from || date > to) return;
      var arr = map[date] = map[date] || [];
      var ex = arr.find(function (i) { return i.zoneId === zoneId; });
      if (ex) { if (rank[status] > rank[ex.status]) { ex.status = status; Object.assign(ex, extra || {}); } return; }
      arr.push(Object.assign({ zoneId: zoneId, status: status }, extra || {}));
    }
    var zoneIds = {}; state.zones.forEach(function (z) { zoneIds[z.id] = z; });
    state.sessions.forEach(function (s) {
      if (!zoneIds[s.zoneId]) return;
      add(s.date, s.zoneId, 'fait', { sessionId: s.id });
      if (s.plannedDate && s.plannedDate < s.date) add(s.plannedDate, s.zoneId, 'rate');
    });
    state.zones.forEach(function (z) {
      if (z.status !== 'active') return;
      var n = nextDue(z, state.sessions, state.settings);
      if (n && n < today) add(n, z.id, 'rate', { late: true });
      if (to >= today) projectZone(z, state.sessions, state.settings, today, to, state.events).forEach(function (d) { add(d, z.id, 'prevu'); });
    });
    return map;
  }
  // Liste des jours à venir avec les zones prévues (pour l'accueil et l'export .ics)
  function planDays(state, today, horizonDays) {
    var until = addDays(today, horizonDays), byDate = {};
    state.zones.forEach(function (z) {
      if (z.status !== 'active') return;
      projectZone(z, state.sessions, state.settings, today, until, state.events).forEach(function (d) {
        (byDate[d] = byDate[d] || []).push({ id: z.id, name: z.name, level: z.level, order: z.order });
      });
    });
    return Object.keys(byDate).sort().map(function (d) {
      return { date: d, zones: byDate[d].sort(function (a, b) { return (a.order - b.order) || a.name.localeCompare(b.name); }) };
    });
  }

  // ---------- Adaptation intelligente (propositions)
  function levelSuggestion(zone, sessions) {
    var list = sessionsOf(zone.id, sessions);
    if (!list.length) return { kind: 'start', level: zone.level, reason: 'Niveau de départ conseillé pour cette zone.' };
    var last = list[list.length - 1], prev = list[list.length - 2], L = last.level;
    if (last.reaction === 'brulure')
      return { kind: 'pause', level: null, reason: "Tu as signalé une brûlure ou une cloque : la peau doit d'abord guérir complètement." };
    if (last.pain >= 4 || last.reaction === 'persistante' || last.reaction === 'boutons') {
      var why = last.pain >= 4 ? 'Douleur ' + last.pain + '/5 à la dernière séance' :
        (last.reaction === 'boutons' ? 'Petits boutons après la dernière séance' : 'Rougeur persistante après la dernière séance');
      if (L <= 1) return { kind: 'same', level: 1, reason: why + ' et tu es déjà au niveau 1 : si cela se reproduit, fais une pause sur cette zone.' };
      return { kind: 'down', level: L - 1, reason: why + " : on redescend d'un niveau pour ménager ta peau." };
    }
    if (last.pain === 3) return { kind: 'same', level: L, reason: 'Douleur moyenne (3/5) : on garde le même niveau.' };
    var comfy = function (s) { return s.pain <= 2 && s.reaction === 'aucune'; };
    if (comfy(last) && prev && comfy(prev)) {
      if (L >= 5) return { kind: 'same', level: 5, reason: 'Tu es déjà au niveau maximum (5).' };
      return { kind: 'up', level: L + 1, reason: 'Tes 2 dernières séances étaient confortables (douleur ≤ 2, aucune réaction) : tu peux monter d\'un niveau.' };
    }
    if (comfy(last)) return { kind: 'same', level: L, reason: 'Séance confortable : on attend une 2e séance confortable de suite avant de monter.' };
    return { kind: 'same', level: L, reason: 'Légère rougeur passagère : on garde ce niveau pour l\'instant.' };
  }
  function regrowthLabel(v) {
    return { plus: 'plus', pareil: 'pareil', un_peu_moins: 'un peu moins', beaucoup_moins: 'beaucoup moins', presque_rien: 'presque plus rien', premiere: '—' }[v] || v;
  }
  function proposalsFor(zone, sessions, settings, today) {
    if (zone.status !== 'active') return [];
    var list = sessionsOf(zone.id, sessions);
    if (!list.length) return [];
    var last = list[list.length - 1], prev = list[list.length - 2], out = [];
    var p = programFor(zone, settings), ph = phaseAt(zone, today, settings), wk = weekAt(zone, today);
    var sug = levelSuggestion(zone, list), phName = { attaque: "d'attaque", consolidation: 'de consolidation' };
    if (sug.kind === 'pause') {
      out.push({ id: 'pause:' + last.id, type: 'pause', urgent: true, title: 'Mettre la zone en pause et arrêter les séances',
        reason: sug.reason, action: { type: 'pause' } });
    } else {
      var extend = null;
      if ((ph === 'attaque' || ph === 'consolidation') && wk > 6 && (last.regrowth === 'pareil' || last.regrowth === 'plus')) {
        var canUp = last.pain <= 2 && last.reaction === 'aucune' && last.level < 5;
        extend = { id: 'extend:' + last.id, type: 'extend',
          title: 'Prolonger la phase ' + phName[ph] + ' de ' + EXTEND_WEEKS + ' semaines' + (canUp ? ' et passer au niveau ' + (last.level + 1) : ''),
          reason: 'En semaine ' + wk + ', la repousse est encore « ' + regrowthLabel(last.regrowth) + ' » : la zone a besoin de plus de temps. Vérifie aussi ta technique (rasage de près, fenêtre bien à plat, flashs bien répartis)' +
            (canUp ? ' ; ta douleur (' + last.pain + '/5) permet de monter d\'un niveau.' : '.'),
          action: { type: 'extend', phase: ph, weeks: EXTEND_WEEKS, setLevel: canUp ? last.level + 1 : null } };
        out.push(extend);
      }
      if (!(extend && extend.action.setLevel) && sug.level !== zone.level) {
        out.push({ id: 'level:' + last.id + ':' + sug.level, type: 'level',
          title: (sug.level > zone.level ? 'Monter' : 'Passer') + ' au niveau ' + sug.level + ' à la prochaine séance',
          reason: sug.reason, action: { type: 'level', level: sug.level } });
      }
      if (ph === 'consolidation' && prev && GOOD_REGROWTH.indexOf(last.regrowth) >= 0 && GOOD_REGROWTH.indexOf(prev.regrowth) >= 0) {
        out.push({ id: 'early:' + last.id, type: 'early', title: "Passer à l'entretien dès maintenant",
          reason: 'La repousse a nettement diminué sur tes 2 dernières séances : la consolidation a fait son travail.', action: { type: 'early' } });
      }
      if (ph === 'entretien') {
        var boosting = zone.boost && today < zone.boost.until;
        if (last.regrowth === 'plus' && !boosting) {
          out.push({ id: 'boost:' + last.id, type: 'boost',
            title: 'Reprendre un rythme soutenu pendant ' + BOOST_WEEKS + ' semaines (tous les ' + p.consolidation.intervalDays + ' jours)',
            reason: 'La repousse revient : quelques séances plus rapprochées aideront à la freiner.',
            action: { type: 'boost', weeks: BOOST_WEEKS, intervalDays: p.consolidation.intervalDays } });
        }
        if (!boosting && prev && last.regrowth === 'presque_rien' && prev.regrowth === 'presque_rien') {
          var cur = zone.maintenanceInterval || p.entretien.intervalDays;
          var nxt = MAINTENANCE_STEPS.find(function (s) { return s > cur; });
          if (nxt) out.push({ id: 'space:' + last.id + ':' + nxt, type: 'space', title: 'Espacer l\'entretien : une séance tous les ' + nxt + ' jours',
            reason: 'Presque plus rien n\'a repoussé sur tes 2 dernières séances : tu peux espacer.', action: { type: 'space', intervalDays: nxt } });
        }
      }
    }
    var dismissed = zone.dismissed || [];
    return out.filter(function (x) { return dismissed.indexOf(x.id) < 0; })
      .map(function (x) { x.zoneId = zone.id; x.zoneName = zone.name; return x; });
  }
  function applyProposal(zone, prop, today) {
    var z = normalizeZone(zone), a = prop.action;
    if (a.type === 'level') z.level = toInt(a.level, z.level, 1, 5);
    else if (a.type === 'pause') return (function () { var r = pauseZone(z, today, 'brûlure / cloque signalée'); return r; })();
    else if (a.type === 'extend') { z.extensions[a.phase] = (z.extensions[a.phase] || 0) + a.weeks; if (a.setLevel) z.level = a.setLevel; }
    else if (a.type === 'early') z.earlyMaintenanceFrom = today;
    else if (a.type === 'boost') z.boost = { until: addDays(today, a.weeks * 7), intervalDays: a.intervalDays };
    else if (a.type === 'space') z.maintenanceInterval = a.intervalDays;
    logChange(z, today, 'Proposition acceptée : ' + prop.title);
    return z;
  }
  function dismissProposal(zone, prop) {
    var z = normalizeZone(zone);
    if (z.dismissed.indexOf(prop.id) < 0) z.dismissed = z.dismissed.concat([prop.id]).slice(-200);
    return z;
  }

  // ---------- Export calendrier (.ics)
  function icsEscape(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function utf8Len(s) { return new TextEncoder().encode(s).length; }
  function foldLine(line) {
    if (utf8Len(line) <= 75) return line;
    var parts = [], cur = '', bytes = 0;
    for (var ch of line) {
      var b = utf8Len(ch);
      if (bytes + b > 75) { parts.push(cur); cur = ' ' + ch; bytes = 1 + b; }
      else { cur += ch; bytes += b; }
    }
    parts.push(cur);
    return parts.join('\r\n');
  }
  function icsStamp(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }
  function buildICS(days, opts) {
    opts = opts || {};
    var stamp = icsStamp(opts.now || new Date()), alarm = opts.alarmHour == null ? 19 : opts.alarmHour;
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Eclat//Suivi IPL//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Séances IPL'];
    days.forEach(function (d) {
      var ymd = d.date.replace(/-/g, ''), names = d.zones.map(function (z) { return z.name; });
      var desc = d.zones.map(function (z) { return z.name + ' : niveau conseillé ' + z.level; }).join('\n') +
        '\n\nOuvre l\'appli Éclat pour le détail et le bilan.';
      L.push('BEGIN:VEVENT', 'UID:ipl-' + ymd + '@eclat-laser', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + ymd,
        'DTEND;VALUE=DATE:' + addDays(d.date, 1).replace(/-/g, ''), 'SUMMARY:' + icsEscape('Séance IPL · ' + names.join(', ')),
        'DESCRIPTION:' + icsEscape(desc), 'TRANSP:TRANSPARENT');
      if (alarm >= 0) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEscape('Séance IPL : ' + names.join(', ')), 'TRIGGER:PT' + alarm + 'H', 'END:VALARM');
      L.push('END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.map(foldLine).join('\r\n') + '\r\n';
  }
  function daySignature(days) { return days.map(function (d) { return d.date + ':' + d.zones.map(function (z) { return z.id + '@' + z.level; }).sort().join('+'); }); }
  function icsChanged(exportInfo, state, today) {
    if (!exportInfo || !exportInfo.end || exportInfo.end < today) return false;
    var cur = daySignature(planDays(state, today, diffDays(today, exportInfo.end)));
    var old = (exportInfo.days || []).filter(function (s) { return s.slice(0, 10) >= today; });
    return cur.join('|') !== old.join('|');
  }

  // ---------- Sauvegarde, restauration, migrations
  var MIGRATIONS = {
    // 0 → 1 : sauvegarde sans numéro de version (sécurité pour d'éventuels anciens fichiers)
    0: function (o) { o.zones = o.zones || []; o.sessions = o.sessions || []; o.settings = o.settings || {}; },
      1: function (o) { o.events = o.events || []; }
  };
  function normalizeState(o) {
    return { dataVersion: DATA_VERSION, settings: normalizeSettings(o.settings),
      zones: (o.zones || []).map(normalizeZone),
      sessions: (o.sessions || []).map(normalizeSession).filter(function (s) { return validateSession(s).length === 0; }),
      events: (o.events || []).map(normalizeEvent) };
  }
  function migrateData(obj) {
    var o = clone(obj) || {}, v = Number(o.dataVersion || 0);
    if (v > DATA_VERSION) throw new Error("Ces données viennent d'une version plus récente de l'appli. Mets d'abord l'appli à jour.");
    while (v < DATA_VERSION) { MIGRATIONS[v](o); v++; o.dataVersion = v; }
    return normalizeState(o);
  }
  function makeBackup(state, meta) {
    return { format: BACKUP_FORMAT, dataVersion: DATA_VERSION, appVersion: APP_VERSION, exportedAt: new Date().toISOString(),
      settings: state.settings, zones: state.zones, sessions: state.sessions, events: state.events || [], meta: meta || {} };
  }
  function parseBackup(text) {
    var o;
    try { o = JSON.parse(text); } catch (e) { throw new Error("Ce fichier n'est pas lisible (ce n'est pas un JSON valide)."); }
    if (!o || o.format !== BACKUP_FORMAT) throw new Error("Ce fichier n'est pas une sauvegarde de l'appli Éclat.");
    var st = migrateData(o);
    st.meta = o.meta && typeof o.meta === 'object' ? o.meta : {};
    return st;
  }

  root.Core = {
    APP_VERSION: APP_VERSION, DATA_VERSION: DATA_VERSION, BACKUP_FORMAT: BACKUP_FORMAT, DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    MAINTENANCE_STEPS: MAINTENANCE_STEPS, todayISO: todayISO, isISO: isISO, toUTC: toUTC, addDays: addDays, diffDays: diffDays, uid: uid, clone: clone,
    normalizeSettings: normalizeSettings, programFor: programFor, zoneInfo: zoneInfo, seedZones: seedZones,
    ensureCatalogueZones: ensureCatalogueZones, newCustomZone: newCustomZone, normalizeZone: normalizeZone,
    normalizeSession: normalizeSession, validateSession: validateSession, activateZone: activateZone, pauseZone: pauseZone,
    resumeZone: resumeZone, finishZone: finishZone, weekAt: weekAt, phaseAt: phaseAt, intervalAt: intervalAt,
    sessionsOf: sessionsOf, nextDue: nextDue, zoneState: zoneState, checkMinGap: checkMinGap, projectZone: projectZone,
    dayPlan: dayPlan, planDays: planDays, levelSuggestion: levelSuggestion, proposalsFor: proposalsFor,
    applyProposal: applyProposal, dismissProposal: dismissProposal, regrowthLabel: regrowthLabel,
    icsEscape: icsEscape, foldLine: foldLine, buildICS: buildICS, daySignature: daySignature, icsChanged: icsChanged,
    normalizeState: normalizeState, migrateData: migrateData, makeBackup: makeBackup, parseBackup: parseBackup,
    normalizeEvent: normalizeEvent, eventOn: eventOn, blockedOn: blockedOn, nextAvailable: nextAvailable, solarPrecautions: solarPrecautions, eventWarnings: eventWarnings
  };
})(typeof window !== 'undefined' ? window : globalThis);
