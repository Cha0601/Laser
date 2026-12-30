/* Éclat · tests automatiques. Fonctionne dans la page tests.html (et en ligne de commande).
   Les tests de stockage utilisent une base séparée : tes vraies données ne sont jamais touchées. */
(function (root) {
  'use strict';
  var C = root.Core, D = root.Data, tests = [];
  function test(group, name, fn) { tests.push({ group: group, name: name, fn: fn }); }
  function ok(c, m) { if (!c) throw new Error(m || 'condition fausse'); }
  function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m ? m + ' : ' : '') + 'attendu ' + JSON.stringify(b) + ', obtenu ' + JSON.stringify(a)); }
  function throwsMsg(fn, part) { try { fn(); } catch (e) { if (part && e.message.indexOf(part) < 0) throw new Error('message inattendu : ' + e.message); return; } throw new Error('aucune erreur levée'); }

  var SET = C.normalizeSettings({});
  function Z(extra) { return C.normalizeZone(Object.assign({ id: 'z1', name: 'Aisselles', status: 'active', launchDate: '2027-01-04', level: 2, startLevel: 1 }, extra || {})); }
  function SS(zoneId, date, o) { return C.normalizeSession(Object.assign({ id: 's_' + zoneId + date + Math.random(), zoneId: zoneId, date: date, level: 2, pain: 1, reaction: 'aucune', regrowth: 'pareil', createdAt: date + 'T10:00:00Z' }, o || {})); }

  // ---------- Dates
  test('Dates', 'Ajout de jours sur fin de mois et année bissextile', function () {
    eq(C.addDays('2027-01-30', 2), '2027-02-01'); eq(C.addDays('2028-02-28', 1), '2028-02-29'); eq(C.addDays('2026-12-31', 1), '2027-01-01');
  });
  test('Dates', "Passage à l'heure d'été sans décalage", function () {
    eq(C.addDays('2027-03-27', 1), '2027-03-28'); eq(C.addDays('2027-03-28', 1), '2027-03-29'); eq(C.diffDays('2027-03-20', '2027-04-03'), 14);
    eq(C.addDays('2027-10-30', 2), '2027-11-01');
  });
  test('Dates', 'Écart entre deux dates', function () { eq(C.diffDays('2027-01-01', '2027-01-08'), 7); eq(C.diffDays('2027-01-08', '2027-01-01'), -7); });

  // ---------- Phases
  test('Phases', 'Semaines et phases depuis la date de lancement', function () {
    var z = Z();
    eq(C.weekAt(z, '2027-01-03'), 0); eq(C.phaseAt(z, '2027-01-03', SET), 'avant');
    eq(C.weekAt(z, '2027-01-04'), 1); eq(C.phaseAt(z, '2027-01-04', SET), 'attaque');
    eq(C.weekAt(z, '2027-01-31'), 4); eq(C.phaseAt(z, '2027-01-31', SET), 'attaque');
    eq(C.weekAt(z, '2027-02-01'), 5); eq(C.phaseAt(z, '2027-02-01', SET), 'consolidation');
    eq(C.phaseAt(z, '2027-02-28', SET), 'consolidation'); eq(C.phaseAt(z, '2027-03-01', SET), 'entretien');
  });
  test('Phases', 'Prolongation de phase', function () {
    var z = Z({ extensions: { attaque: 0, consolidation: 2 } });
    eq(C.phaseAt(z, '2027-03-01', SET), 'consolidation'); eq(C.phaseAt(z, '2027-03-15', SET), 'entretien');
  });
  test('Phases', "Passage anticipé à l'entretien", function () {
    var z = Z({ earlyMaintenanceFrom: '2027-02-10' });
    eq(C.phaseAt(z, '2027-02-09', SET), 'consolidation'); eq(C.phaseAt(z, '2027-02-10', SET), 'entretien');
  });
  test('Phases', 'Les jours de pause ne comptent pas dans les semaines', function () {
    var z = Z({ pauses: [{ from: '2027-01-11', to: '2027-01-25' }] });
    eq(C.weekAt(z, '2027-01-25'), 2, 'semaine après 14 jours de pause'); eq(C.weekAt(z, '2027-02-01'), 3);
  });
  test('Phases', 'Programme personnalisé pour une zone', function () {
    var z = Z({ customProgram: { attaque: { weeks: 6, intervalDays: 3 } } });
    eq(C.phaseAt(z, '2027-02-01', SET), 'attaque'); eq(C.intervalAt(z, '2027-01-10', SET), 3);
    eq(C.phaseAt(Z(), '2027-02-01', SET), 'consolidation', 'les autres zones gardent le programme de base');
  });
  test('Phases', 'Programme de base modifié dans les réglages', function () {
    var s = C.normalizeSettings({ program: { attaque: { weeks: 2 }, consolidation: { intervalDays: 4 } } });
    eq(C.phaseAt(Z(), '2027-01-18', s), 'consolidation'); eq(C.intervalAt(Z(), '2027-01-18', s), 4);
  });

  // ---------- Calcul des dates
  test('Dates de séance', 'Première séance = date de lancement', function () { eq(C.nextDue(Z(), [], SET), '2027-01-04'); });
  test('Dates de séance', 'Attaque : tous les 2 jours à partir de la date réelle', function () {
    eq(C.nextDue(Z(), [SS('z1', '2027-01-04')], SET), '2027-01-06');
  });
  test('Dates de séance', 'Consolidation : tous les 3 jours ; entretien : 14 jours', function () {
    eq(C.nextDue(Z(), [SS('z1', '2027-02-02')], SET), '2027-02-05');
    eq(C.nextDue(Z(), [SS('z1', '2027-03-02')], SET), '2027-03-16');
  });
  test('Dates de séance', 'Séance ratée : pas de rattrapage, on repart de la date réelle', function () {
    var z = Z(), s = [SS('z1', '2027-01-04')];
    eq(C.nextDue(z, s, SET), '2027-01-06');
    s.push(SS('z1', '2027-01-10')); // faite avec 4 jours de retard
    eq(C.nextDue(z, s, SET), '2027-01-12');
    var proj = C.projectZone(z, [SS('z1', '2027-01-04')], SET, '2027-01-10', '2027-01-14');
    eq(proj, ['2027-01-10', '2027-01-12', '2027-01-14'], 'une seule séance en retard, placée aujourd\'hui');
  });
  test('Dates de séance', 'Jamais moins de 48 h entre deux séances', function () {
    var z = Z({ customProgram: { attaque: { intervalDays: 1 } } });
    eq(C.nextDue(z, [SS('z1', '2027-01-04')], SET), '2027-01-06');
    eq(C.normalizeSettings({ program: { minGapDays: 1 } }).program.minGapDays, 2);
    var g = C.checkMinGap(Z(), [SS('z1', '2027-01-04')], '2027-01-05', SET); ok(!g.ok, 'alerte attendue'); eq(g.gap, 1);
    ok(C.checkMinGap(Z(), [SS('z1', '2027-01-04')], '2027-01-06', SET).ok);
  });
  test('Dates de séance', 'Zone en pause ou non lancée : aucune date', function () {
    eq(C.nextDue(Z({ status: 'paused' }), [], SET), null); eq(C.nextDue(Z({ status: 'inactive', launchDate: null }), [], SET), null);
  });
  test('Dates de séance', 'Reprise après pause : séance dès le jour de reprise', function () {
    var z = C.pauseZone(Z(), '2027-01-06', 'test'); z = C.resumeZone(z, '2027-01-20');
    eq(C.nextDue(z, [SS('z1', '2027-01-04')], SET), '2027-01-20'); eq(z.pauses[0].to, '2027-01-20');
  });
  test('Dates de séance', 'Lancement dans le futur', function () {
    var z = Z({ launchDate: '2027-02-01' }); eq(C.nextDue(z, [], SET), '2027-02-01');
    eq(C.zoneState(z, [], SET, '2027-01-20').due, false);
  });
  test('Dates de séance', 'Zones du même jour regroupées dans une seule séance', function () {
    var st = { settings: SET, sessions: [], zones: [Z({ id: 'a', name: 'Aisselles', order: 0 }), Z({ id: 'b', name: 'Bras', order: 3 }), Z({ id: 'c', name: 'Jambes', launchDate: '2027-01-05', order: 2 })] };
    var days = C.planDays(st, '2027-01-04', 4);
    eq(days.map(function (d) { return d.date; }), ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']);
    eq(days[0].zones.map(function (z) { return z.id; }), ['a', 'b']); eq(days[1].zones.map(function (z) { return z.id; }), ['c']);
  });
  test('Dates de séance', 'Calendrier : fait / prévu / raté', function () {
    var z = Z(), s1 = SS('z1', '2027-01-04', { plannedDate: '2027-01-04' }), s2 = SS('z1', '2027-01-08', { plannedDate: '2027-01-06' });
    var plan = C.dayPlan({ settings: SET, zones: [z], sessions: [s1, s2] }, '2027-01-01', '2027-01-14', '2027-01-09');
    eq(plan['2027-01-04'][0].status, 'fait'); eq(plan['2027-01-06'][0].status, 'rate'); eq(plan['2027-01-08'][0].status, 'fait');
    eq(plan['2027-01-10'][0].status, 'prevu'); ok(!plan['2027-01-09'], 'rien le 9');
    var late = C.dayPlan({ settings: SET, zones: [z], sessions: [s1] }, '2027-01-01', '2027-01-14', '2027-01-09');
    eq(late['2027-01-06'][0].status, 'rate'); eq(late['2027-01-09'][0].status, 'prevu');
  });

  // ---------- Adaptation du niveau
  function sug(list, lvl) { var z = Z({ level: lvl || 2 }); return C.levelSuggestion(z, list); }
  test('Adaptation', '+1 niveau après 2 séances confortables', function () {
    var r = sug([SS('z1', '2027-01-04', { pain: 1 }), SS('z1', '2027-01-06', { pain: 2 })]); eq(r.kind, 'up'); eq(r.level, 3); ok(r.reason.length > 10);
  });
  test('Adaptation', 'Pas de hausse après une seule séance confortable', function () { eq(sug([SS('z1', '2027-01-04', { pain: 0 })]).kind, 'same'); });
  test('Adaptation', 'Pas de hausse si légère rougeur', function () {
    eq(sug([SS('z1', '2027-01-04', { pain: 1 }), SS('z1', '2027-01-06', { pain: 1, reaction: 'legere' })]).kind, 'same');
  });
  test('Adaptation', 'Maximum 5', function () {
    var r = sug([SS('z1', '2027-01-04', { level: 5, pain: 1 }), SS('z1', '2027-01-06', { level: 5, pain: 1 })], 5); eq(r.level, 5); eq(r.kind, 'same');
  });
  test('Adaptation', 'Douleur 3 : même niveau', function () { var r = sug([SS('z1', '2027-01-04', { level: 3, pain: 3 })], 3); eq(r.kind, 'same'); eq(r.level, 3); });
  test('Adaptation', 'Douleur ≥ 4 : −1 niveau', function () { var r = sug([SS('z1', '2027-01-04', { level: 3, pain: 4 })], 3); eq(r.kind, 'down'); eq(r.level, 2); });
  test('Adaptation', 'Rougeur persistante ou boutons : −1 niveau', function () {
    eq(sug([SS('z1', '2027-01-04', { level: 3, pain: 1, reaction: 'persistante' })], 3).level, 2);
    eq(sug([SS('z1', '2027-01-04', { level: 3, pain: 1, reaction: 'boutons' })], 3).level, 2);
  });
  test('Adaptation', 'Jamais en dessous du niveau 1', function () { eq(sug([SS('z1', '2027-01-04', { level: 1, pain: 5 })], 1).level, 1); });
  test('Adaptation', 'Brûlure / cloque : proposition de pause', function () {
    var z = Z(), list = [SS('z1', '2027-01-04', { reaction: 'brulure' })];
    eq(C.levelSuggestion(z, list).kind, 'pause');
    var p = C.proposalsFor(z, list, SET, '2027-01-05'); eq(p.length, 1); eq(p[0].type, 'pause'); ok(p[0].urgent);
    var z2 = C.applyProposal(z, p[0], '2027-01-05'); eq(z2.status, 'paused'); eq(C.nextDue(z2, list, SET), null);
  });
  test('Adaptation', 'Proposition de niveau : acceptation et refus', function () {
    var z = Z({ level: 2 }), list = [SS('z1', '2027-01-04', { pain: 1 }), SS('z1', '2027-01-06', { pain: 1 })];
    var p = C.proposalsFor(z, list, SET, '2027-01-07'); eq(p.length, 1); eq(p[0].type, 'level'); eq(p[0].action.level, 3);
    eq(C.applyProposal(z, p[0], '2027-01-07').level, 3, 'acceptée');
    var zr = C.dismissProposal(z, p[0]); eq(C.proposalsFor(zr, list, SET, '2027-01-07').length, 0, 'refusée : ne revient pas');
    eq(zr.level, 2, 'refus : niveau inchangé');
  });

  // ---------- Adaptation du rythme
  test('Rythme', "Repousse très faible 2 fois en consolidation : entretien plus tôt", function () {
    var z = Z(), list = [SS('z1', '2027-02-02', { regrowth: 'beaucoup_moins', level: 2 }), SS('z1', '2027-02-05', { regrowth: 'presque_rien', level: 2 })];
    var p = C.proposalsFor(z, list, SET, '2027-02-06').find(function (x) { return x.type === 'early'; }); ok(p, 'proposition attendue');
    var z2 = C.applyProposal(z, p, '2027-02-06'); eq(C.phaseAt(z2, '2027-02-06', SET), 'entretien');
    ok(!C.proposalsFor(z, [list[1]], SET, '2027-02-06').some(function (x) { return x.type === 'early'; }), 'une seule séance ne suffit pas');
  });
  test('Rythme', 'Repousse pareille après la semaine 6 : prolonger + vérifier la technique', function () {
    var z = Z(), list = [SS('z1', '2027-02-16', { regrowth: 'pareil', pain: 1, level: 2 })];
    var p = C.proposalsFor(z, list, SET, '2027-02-17').find(function (x) { return x.type === 'extend'; }); ok(p, 'proposition attendue');
    ok(/technique/.test(p.reason)); eq(p.action.setLevel, 3, 'douleur faible : +1 niveau');
    var z2 = C.applyProposal(z, p, '2027-02-17'); eq(z2.extensions.consolidation, 2); eq(z2.level, 3);
    ok(!C.proposalsFor(z, [SS('z1', '2027-02-02', { regrowth: 'pareil' })], SET, '2027-02-03').some(function (x) { return x.type === 'extend'; }), 'pas avant la semaine 7');
    var p3 = C.proposalsFor(z, [SS('z1', '2027-02-16', { regrowth: 'plus', pain: 3 })], SET, '2027-02-17').find(function (x) { return x.type === 'extend'; });
    eq(p3.action.setLevel, null, 'douleur 3 : pas de hausse');
  });
  test('Rythme', 'Entretien : la repousse revient → rythme soutenu temporaire', function () {
    var z = Z(), list = [SS('z1', '2027-03-10', { regrowth: 'plus' })];
    var p = C.proposalsFor(z, list, SET, '2027-03-11').find(function (x) { return x.type === 'boost'; }); ok(p);
    var z2 = C.applyProposal(z, p, '2027-03-11'); eq(z2.boost.until, '2027-04-08'); eq(C.intervalAt(z2, '2027-03-12', SET), 3);
    eq(C.intervalAt(z2, '2027-04-08', SET), 14, 'retour au rythme normal après 4 semaines');
  });
  test('Rythme', "Entretien : presque plus rien 2 fois → espacer", function () {
    var z = Z(), list = [SS('z1', '2027-03-02', { regrowth: 'presque_rien' }), SS('z1', '2027-03-16', { regrowth: 'presque_rien' })];
    var p = C.proposalsFor(z, list, SET, '2027-03-17').find(function (x) { return x.type === 'space'; }); ok(p); eq(p.action.intervalDays, 21);
    eq(C.intervalAt(C.applyProposal(z, p, '2027-03-17'), '2027-03-20', SET), 21);
  });
  test('Rythme', 'Chaque proposition explique pourquoi', function () {
    var z = Z(), list = [SS('z1', '2027-03-02', { regrowth: 'presque_rien', pain: 4, level: 3 }), SS('z1', '2027-03-16', { regrowth: 'presque_rien', pain: 4, level: 3 })];
    C.proposalsFor(z, list, SET, '2027-03-17').forEach(function (p) { ok(p.reason && p.reason.length > 15, p.type); });
  });

  // ---------- Statuts
  test('Statuts', 'Lancer, mettre en pause, reprendre, terminer', function () {
    var z = C.normalizeZone({ id: 'x', name: 'Bras', startLevel: 2 });
    eq(z.status, 'inactive'); z = C.activateZone(z, '2027-01-04'); eq(z.status, 'active'); eq(z.level, 2);
    z = C.pauseZone(z, '2027-01-10'); eq(z.status, 'paused'); z = C.resumeZone(z, '2027-01-12'); eq(z.status, 'active');
    z = C.finishZone(z, '2027-04-01'); eq(z.status, 'done'); z = C.resumeZone(z, '2027-05-01'); eq(z.status, 'active'); ok(z.changes.length >= 5);
  });

  // ---------- Catalogue
  test('Catalogue', 'Toutes les zones demandées sont présentes', function () {
    var ids = D.CATALOGUE.map(function (c) { return c.id; });
    ['aisselles', 'maillot_integral', 'jambes', 'bras', 'maillot_classique', 'demi_jambes', 'cuisses', 'avant_bras', 'ventre', 'bas_dos', 'dos', 'torse', 'fesses', 'pieds', 'mains', 'levre', 'menton', 'joues', 'nuque']
      .forEach(function (id) { ok(ids.indexOf(id) >= 0, id); });
    eq(D.CATALOGUE.filter(function (c) { return c.suggested; }).map(function (c) { return c.id; }), ['aisselles', 'maillot_integral', 'jambes', 'bras']);
    eq(new Set(ids).size, ids.length, 'identifiants uniques');
  });
  test('Catalogue', 'Chaque zone a sensibilité, niveau de départ et conseils', function () {
    D.CATALOGUE.forEach(function (c) { ok(['sensible', 'normale'].indexOf(c.sensitivity) >= 0, c.id); ok(c.startLevel >= 1 && c.startLevel <= 5, c.id); ok(c.tips.length > 0, c.id); });
  });
  test('Catalogue', 'Avertissements essentiels', function () {
    function w(id) { return D.CATALOGUE.find(function (c) { return c.id === id; }).warnings.join(' '); }
    ok(/génitales/.test(w('maillot_integral')) && /génitales/.test(w('maillot_classique'))); ok(/yeux/.test(w('levre') + w('menton') + w('joues')));
    ok(/mamelons/.test(w('torse'))); ok(/grains de beauté/.test(D.GENERAL_WARNINGS.join(' ')) && /tatouages/.test(D.GENERAL_WARNINGS.join(' ')));
  });
  test('Catalogue', 'Zone personnalisée', function () {
    var z = C.newCustomZone({ name: 'Pommettes', sensitivity: 'sensible', startLevel: 1, tips: ['a'], warnings: ['b'] });
    ok(z.custom); eq(C.zoneInfo(z, D.CATALOGUE), { tips: ['a'], warnings: ['b'] }); eq(z.status, 'inactive');
  });
  test('Catalogue', 'Nouvelles zones ajoutées sans toucher aux existantes', function () {
    var zones = C.seedZones(D.CATALOGUE).slice(0, 3); zones[0].status = 'active'; zones[0].level = 4;
    var out = C.ensureCatalogueZones(zones, D.CATALOGUE); eq(out.length, D.CATALOGUE.length); eq(out[0].level, 4);
  });

  // ---------- Export .ics
  test('Export .ics', 'Un événement par jour avec les zones', function () {
    var days = [{ date: '2027-01-04', zones: [{ id: 'a', name: 'Aisselles', level: 1 }, { id: 'b', name: 'Bras entiers', level: 2 }] }, { date: '2027-01-06', zones: [{ id: 'a', name: 'Aisselles', level: 1 }] }];
    var ics = C.buildICS(days, { now: new Date('2027-01-01T10:00:00Z'), alarmHour: 19 });
    eq((ics.match(/BEGIN:VEVENT/g) || []).length, 2); ok(ics.indexOf('DTSTART;VALUE=DATE:20270104') > 0); ok(ics.indexOf('DTEND;VALUE=DATE:20270105') > 0);
    ok(ics.indexOf('Aisselles\\, Bras entiers') > 0, 'virgule échappée'); ok(ics.indexOf('TRIGGER:PT19H') > 0);
    ok(/^BEGIN:VCALENDAR\r\n/.test(ics) && /END:VCALENDAR\r\n$/.test(ics)); ok(ics.split('\r\n').every(function (l) { return l.indexOf('\n') < 0; }), 'fins de ligne CRLF');
    eq(C.buildICS(days, { alarmHour: -1 }).indexOf('VALARM'), -1, 'sans alerte');
  });
  test('Export .ics', 'Lignes longues repliées (≤ 75 octets)', function () {
    var long = 'DESCRIPTION:' + 'Épilation très très longue description avec accents éèà '.repeat(4);
    var f = C.foldLine(long); f.split('\r\n').forEach(function (l) { ok(new TextEncoder().encode(l).length <= 75, 'ligne trop longue'); });
    eq(f.split('\r\n').map(function (l, i) { return i ? l.slice(1) : l; }).join(''), long, 'contenu intact');
  });
  test('Export .ics', 'Rappel de refaire l\'export quand le planning change', function () {
    var st = { settings: SET, zones: [Z()], sessions: [] }, days = C.planDays(st, '2027-01-04', 14);
    var exp = { end: '2027-01-18', days: C.daySignature(days) };
    ok(!C.icsChanged(exp, st, '2027-01-04'), 'inchangé');
    ok(!C.icsChanged(exp, { settings: SET, zones: [Z()], sessions: [SS('z1', '2027-01-04')] }, '2027-01-05'), 'séance faite à l\'heure : inchangé');
    ok(C.icsChanged(exp, { settings: SET, zones: [Z()], sessions: [SS('z1', '2027-01-05')] }, '2027-01-05'), 'séance décalée : changé');
  });

  // ---------- Sauvegarde
  function sample() {
    var zones = C.seedZones(D.CATALOGUE); zones[0] = C.activateZone(zones[0], '2027-01-04');
    return { settings: C.normalizeSettings({ backupReminderDays: 10 }), zones: zones, sessions: [SS('aisselles', '2027-01-04', { note: 'RAS « ok »' })] };
  }
  test('Sauvegarde', 'Aller-retour sauvegarde → restauration identique', function () {
    var st = sample(), b = C.makeBackup(st, { lastBackupAt: '2027-01-05T10:00:00Z' }), r = C.parseBackup(JSON.stringify(b));
    eq(r.zones, st.zones); eq(r.sessions, st.sessions); eq(r.settings, st.settings); eq(r.meta.lastBackupAt, '2027-01-05T10:00:00Z');
    eq(b.dataVersion, C.DATA_VERSION); eq(b.format, C.BACKUP_FORMAT);
  });
  test('Sauvegarde', 'Fichiers invalides refusés avec un message clair', function () {
    throwsMsg(function () { C.parseBackup('pas du json'); }, 'JSON');
    throwsMsg(function () { C.parseBackup('{"format":"tricot"}'); }, 'Éclat');
    throwsMsg(function () { C.parseBackup(JSON.stringify({ format: C.BACKUP_FORMAT, dataVersion: 99 })); }, 'plus récente');
  });
  test('Sauvegarde', 'Migration : ancienne sauvegarde sans numéro de version', function () {
    var r = C.parseBackup(JSON.stringify({ format: C.BACKUP_FORMAT, zones: [{ id: 'q', name: 'Bras', status: 'active', launchDate: '2027-01-01', futurChamp: 42 }] }));
    eq(r.dataVersion, C.DATA_VERSION); eq(r.sessions, []); eq(r.zones[0].futurChamp, 42, 'champ inconnu conservé'); eq(r.settings.program.attaque.weeks, 4);
  });

  // ---------- V2 : événements, indisponibilités et migration
  test('V2', 'Indisponibilité : toutes les zones sont décalées', function () {
    var ev=C.normalizeEvent({type:'absence',title:'Voyage',start:'2027-01-04',end:'2027-01-08'});
    var st={settings:SET,zones:[Z({id:'z1'}),Z({id:'z2'})],sessions:[],events:[ev]};
    var days=C.planDays(st,'2027-01-04',12);
    eq(days[0].date,'2027-01-09');eq(days[0].zones.length,2);
    ok(!days.some(function(d){return d.date<='2027-01-08';}));
  });
  test('V2','Événement soleil : avertissement sans blocage automatique',function(){
    var e=C.normalizeEvent({type:'soleil',title:'Jardin',start:'2027-01-05',end:'2027-01-05'});
    ok(!e.blocks);ok(C.eventWarnings(e,[SS('z1','2027-01-04')]).length>0);
    ok(!C.blockedOn([e],'2027-01-05'));
  });
  test('V2','Brûlure et rougeur légère : pas de montée de niveau',function(){
    var z=Z(), ss=[SS('z1','2027-02-16',{pain:1,reaction:'legere',regrowth:'pareil'})];
    eq(C.levelSuggestion(z,ss).kind,'same');
    var x=C.proposalsFor(z,ss,SET,'2027-02-17').find(function(p){return p.type==='extend';});
    ok(x);eq(x.action.setLevel,null);
  });
  test('V2','Migration V1 vers V2 sans perte de séances ni réglages',function(){
    var old=sample();var migrated=C.migrateData({dataVersion:1,zones:old.zones,sessions:old.sessions,settings:old.settings});
    eq(migrated.dataVersion,2);eq(migrated.events,[]);eq(migrated.sessions,old.sessions);eq(migrated.settings,old.settings);
    var backup=C.parseBackup(JSON.stringify(C.makeBackup(Object.assign({},migrated,{events:[C.normalizeEvent({type:'absence',title:'Voyage',start:'2027-01-04',end:'2027-01-05'})]}))));
    eq(backup.events.length,1);
  });
  // ---------- Stockage (navigateur uniquement)
  var IS_BROWSER = typeof indexedDB !== 'undefined' && !!root.AppDB;
  if (IS_BROWSER) {
    var TESTDB = 'eclat-ipl-tests';
    test('Stockage', 'Écriture, lecture et restauration complète (base de test séparée)', async function () {
      var DB = root.AppDB; await DB.deleteDatabase(TESTDB); await DB.open(TESTDB);
      try {
        var st = sample(); st.dataVersion = C.DATA_VERSION;
        await DB.replaceAll(st, { lastBackupAt: 'x' });
        var raw = await DB.loadRaw(); eq(raw.zones.length, st.zones.length); eq(raw.sessions.length, 1); eq(raw.meta.dataVersion, C.DATA_VERSION);
        await DB.put('sessions', SS('aisselles', '2027-01-06')); eq((await DB.loadRaw()).sessions.length, 2);
        var back = C.parseBackup(JSON.stringify(C.makeBackup(st))); back.dataVersion = C.DATA_VERSION;
        await DB.replaceAll(back); raw = await DB.loadRaw(); eq(raw.sessions.length, 1, 'restauration = remplacement exact');
        eq(raw.sessions[0].note, 'RAS « ok »');
      } finally { await DB.deleteDatabase(TESTDB); }
    });
  }

  async function run(onResult) {
    var res = [];
    for (var i = 0; i < tests.length; i++) {
      var t = tests[i], r = { group: t.group, name: t.name, ok: true, err: '' };
      try { await t.fn(); } catch (e) { r.ok = false; r.err = e && e.message ? e.message : String(e); }
      res.push(r); if (onResult) onResult(r);
    }
    return res;
  }
  root.EclatTests = { run: run, count: function () { return tests.length; } };

  if (typeof module !== 'undefined' && typeof window === 'undefined') {
    run().then(function (res) {
      var bad = res.filter(function (r) { return !r.ok; });
      res.forEach(function (r) { console.log((r.ok ? '✓ ' : '✗ ') + r.group + ' · ' + r.name + (r.ok ? '' : '  → ' + r.err)); });
      console.log('\n' + (res.length - bad.length) + ' / ' + res.length + ' tests réussis');
      if (bad.length) process.exitCode = 1;
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
