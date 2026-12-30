/* Éclat · données de référence (zones, libellés, conseils)
   Les conseils proviennent des informations publiques d'Ulike (centre d'aide,
   page « How to use », notice de l'Air 2). La notice officielle fait foi. */
(function (root) {
  'use strict';

  var VISAGE = ["Jamais près des yeux : ni sur les paupières, ni autour des yeux, ni sur les sourcils.",
                "Garde tes lunettes de protection pendant toute la séance."];

  var GENERAL_WARNINGS = [
    "Ne flashe jamais sur les grains de beauté, les grosses taches de rousseur ou taches brunes, ni sur les tatouages.",
    "Ne traite pas une peau bronzée, avec un coup de soleil, irritée ou abîmée."
  ];

  var CATALOGUE = [
    { id: 'aisselles', name: 'Aisselles', group: 'Corps', sensitivity: 'sensible', startLevel: 1, color: '#E58E9B', suggested: true,
      tips: ["Rase la zone (idéalement la veille) et retire tout déodorant : peau propre et sèche.",
             "Lève bien le bras pour tendre la peau et garder la fenêtre à plat.",
             "Zone creuse : avance par petites touches pour garder le contact avec la peau."],
      warnings: ["Pas d'anti-transpirant juste après la séance (recommandation de la notice de l'Air 2)."] },
    { id: 'maillot_integral', name: 'Maillot intégral', group: 'Maillot', sensitivity: 'sensible', startLevel: 1, color: '#B48CD9', suggested: true,
      tips: ["Rase de près, peau propre et sèche.",
             "Tends la peau avec ta main libre pour que la fenêtre reste bien à plat.",
             "Avance lentement, un flash à côté de l'autre, sans repasser plus que conseillé."],
      warnings: ["Ne traite jamais les parties génitales ni les muqueuses : seulement la peau qui porte des poils autour.",
                 "Si la peau y est plus foncée qu'ailleurs, reste à un niveau bas et monte très progressivement."] },
    { id: 'jambes', name: 'Jambes entières', group: 'Jambes', sensitivity: 'normale', startLevel: 2, color: '#6FB3A8', suggested: true,
      tips: ["Travaille en bandes régulières, du bas vers le haut, pour ne rien oublier.",
             "Genoux et tibias sont des zones osseuses : la sensation peut y être plus vive, baisse d'un niveau si besoin.",
             "Grande zone : prévois du temps et fais des pauses si l'appareil chauffe."],
      warnings: ["Évite les varices visibles et toute zone de peau abîmée."] },
    { id: 'bras', name: 'Bras entiers', group: 'Bras', sensitivity: 'normale', startLevel: 2, color: '#E9A86A', suggested: true,
      tips: ["Rase bras et avant-bras, peau propre et sèche.",
             "Pose la fenêtre bien à plat, en avançant d'un flash à l'autre.",
             "Le coude est osseux : sensation parfois plus vive."],
      warnings: [] },

    { id: 'maillot_classique', name: 'Maillot classique', group: 'Maillot', sensitivity: 'sensible', startLevel: 1, color: '#C9A3E6',
      tips: ["Traite uniquement ce qui dépasse du maillot de bain.", "Peau bien tendue, fenêtre à plat."],
      warnings: ["Ne traite jamais les parties génitales ni les muqueuses."] },
    { id: 'demi_jambes', name: 'Demi-jambes', group: 'Jambes', sensitivity: 'normale', startLevel: 2, color: '#86C5B0',
      tips: ["Du genou à la cheville, en bandes régulières.", "Tibia osseux : sensation parfois plus vive."],
      warnings: ["Évite les varices visibles et toute zone de peau abîmée."] },
    { id: 'cuisses', name: 'Cuisses', group: 'Jambes', sensitivity: 'normale', startLevel: 2, color: '#5E9FB8',
      tips: ["Grande surface : travaille en bandes régulières.", "Intérieur des cuisses souvent plus sensible."],
      warnings: [] },
    { id: 'avant_bras', name: 'Avant-bras', group: 'Bras', sensitivity: 'normale', startLevel: 2, color: '#F0BE86',
      tips: ["Peau propre et sèche, fenêtre bien à plat.", "Le poignet est plus fin : avance doucement."],
      warnings: [] },
    { id: 'ventre', name: 'Ventre / ligne ventrale', group: 'Corps', sensitivity: 'normale', startLevel: 2, color: '#E2C26B',
      tips: ["Peau bien tendue (allongée ou debout bien droite).", "Avance flash après flash le long de la ligne."],
      warnings: ["Ne flashe pas sur le nombril."] },
    { id: 'bas_dos', name: 'Bas du dos', group: 'Dos', sensitivity: 'normale', startLevel: 2, color: '#9DB86F',
      tips: ["Zone difficile à voir : un miroir ou une aide est pratique.", "Rase bien toute la zone avant."],
      warnings: [] },
    { id: 'dos', name: 'Dos', group: 'Dos', sensitivity: 'normale', startLevel: 2, color: '#7FA36A',
      tips: ["Zone difficile à atteindre seule : demande de l'aide.", "Rase bien toute la zone avant."],
      warnings: [] },
    { id: 'torse', name: 'Torse', group: 'Corps', sensitivity: 'sensible', startLevel: 1, color: '#D98C7A',
      tips: ["Peau bien tendue, fenêtre à plat.", "Commence prudemment : peau souvent fine."],
      warnings: ["Ne traite jamais les mamelons ni les aréoles."] },
    { id: 'fesses', name: 'Fesses', group: 'Corps', sensitivity: 'normale', startLevel: 2, color: '#E0A0C0',
      tips: ["Un miroir aide à bien couvrir la zone.", "Ne traite pas le sillon entre les fesses (zone intime)."],
      warnings: [] },
    { id: 'pieds', name: 'Pieds et orteils', group: 'Extrémités', sensitivity: 'sensible', startLevel: 1, color: '#A0A8D8',
      tips: ["Zones osseuses : la sensation peut être plus vive.", "Petites surfaces : garde la fenêtre bien à plat sur chaque orteil."],
      warnings: [] },
    { id: 'mains', name: 'Mains et doigts', group: 'Extrémités', sensitivity: 'sensible', startLevel: 1, color: '#8FB8E0',
      tips: ["Retire bagues et bijoux avant la séance.", "Petites surfaces : garde la fenêtre bien à plat."],
      warnings: [] },
    { id: 'levre', name: 'Lèvre supérieure', group: 'Visage', sensitivity: 'sensible', startLevel: 1, color: '#F08A7E',
      tips: ["Peau propre, sans maquillage ni crème.", "Pince doucement la lèvre sur les dents pour tendre la peau."],
      warnings: VISAGE.concat(["Ne flashe pas sur les lèvres elles-mêmes."]) },
    { id: 'menton', name: 'Menton', group: 'Visage', sensitivity: 'sensible', startLevel: 1, color: '#F2A58E',
      tips: ["Peau propre, sans maquillage ni crème."],
      warnings: VISAGE.slice() },
    { id: 'joues', name: 'Joues / contour du visage', group: 'Visage', sensitivity: 'sensible', startLevel: 1, color: '#EDB59A',
      tips: ["Peau propre, sans maquillage ni crème.", "Reste sur le bas du visage, loin des yeux."],
      warnings: VISAGE.slice() },
    { id: 'nuque', name: 'Nuque', group: 'Corps', sensitivity: 'sensible', startLevel: 1, color: '#B8A08C',
      tips: ["Zone difficile à voir : demande de l'aide.", "Attache bien tes cheveux."],
      warnings: ["Ne flashe pas sur les cheveux : la notice déconseille de diriger la fenêtre vers des cheveux ou des poils non rasés."] }
  ];

  var COLORS = ['#E58E9B', '#B48CD9', '#6FB3A8', '#E9A86A', '#5E9FB8', '#E2C26B', '#9DB86F', '#D98C7A',
                '#E0A0C0', '#A0A8D8', '#8FB8E0', '#F08A7E', '#B8A08C', '#7FA36A', '#C9A3E6', '#86C5B0'];

  var PAIN = [
    { v: 0, emoji: '😌', label: 'Rien' },
    { v: 1, emoji: '🙂', label: 'Très légère' },
    { v: 2, emoji: '😐', label: 'Légère' },
    { v: 3, emoji: '😕', label: 'Moyenne' },
    { v: 4, emoji: '😣', label: 'Forte' },
    { v: 5, emoji: '😖', label: 'Très forte' }
  ];

  var REACTIONS = [
    { v: 'aucune', label: 'Aucune', emoji: '✨' },
    { v: 'legere', label: 'Légère rougeur passagère', emoji: '🌸' },
    { v: 'persistante', label: 'Rougeur persistante', emoji: '🔴' },
    { v: 'boutons', label: 'Petits boutons', emoji: '⚠️' },
    { v: 'brulure', label: 'Brûlure / cloque', emoji: '🔥' }
  ];

  var REGROWTH = [
    { v: 'premiere', label: 'Première séance / je ne sais pas', score: null },
    { v: 'plus', label: 'Plus', score: 4 },
    { v: 'pareil', label: 'Pareil', score: 3 },
    { v: 'un_peu_moins', label: 'Un peu moins', score: 2 },
    { v: 'beaucoup_moins', label: 'Beaucoup moins', score: 1 },
    { v: 'presque_rien', label: 'Presque plus rien', score: 0 }
  ];

  var PHASES = {
    avant: { label: 'Pas encore commencée', short: 'Bientôt' },
    attaque: { label: 'Attaque', short: 'Attaque' },
    consolidation: { label: 'Consolidation', short: 'Consolidation' },
    entretien: { label: 'Entretien', short: 'Entretien' }
  };

  var SOURCE = "Ces fiches résument les informations publiques d'Ulike (centre d'aide, page « How to use » et notice de l'Air 2). Elles ne remplacent pas la notice officielle de ton appareil : en cas de différence, c'est la notice qui fait foi.";

  var CONSEILS = [
    { id: 'preparation', icon: '🪒', title: 'Préparation',
      items: ["Rase la zone avant la séance ; Ulike conseille de le faire idéalement la veille pour limiter l'irritation.",
              "Pas de cire ni de pince à épiler pendant la cure : la racine du poil doit rester en place.",
              "Peau propre et parfaitement sèche, sans crème, déodorant, crème solaire ni autobronzant.",
              "Mets les lunettes de protection fournies à chaque séance.",
              "Toute première utilisation : la notice de l'Air 2 demande de tester l'appareil sur une petite surface et de vérifier la réaction de la peau après 2 heures avant de continuer."] },
    { id: 'technique', icon: '✋', title: 'Technique',
      items: ["Pose la fenêtre bien à plat sur la peau (à 90°), en contact complet.",
              "2 à 3 flashs par zone de peau, jamais plus de 4 au cours d'une même séance, puis passe à la zone suivante.",
              "Avance de façon régulière pour couvrir toute la surface sans repasser inutilement.",
              "Ne flashe pas sur des objets ou des vêtements foncés, ni sur des cheveux."] },
    { id: 'niveaux', icon: '🎚️', title: 'Niveaux',
      items: ["Commence bas : la notice recommande de démarrer en douceur lors de la première utilisation.",
              "Monte ensuite jusqu'au niveau le plus élevé qui reste confortable.",
              "Tu peux utiliser un niveau différent pour chaque zone : l'appli suit un niveau par zone.",
              "Une légère chaleur et une légère rougeur après la séance sont normales selon la notice."] },
    { id: 'soleil', icon: '☀️', title: 'Soleil',
      items: ["Après une séance : pas d'exposition directe au soleil pendant au moins 24 h selon le centre d'aide Ulike (la notice de l'Air 2 parle de 48 h d'UV : par prudence, retiens 48 h).",
              "Si tu dois sortir : crème solaire SPF 15 à 30 ou plus, ou vêtements couvrants sur la zone.",
              "Pas de bronzage pendant toute la cure.",
              "Après un bronzage, attends 2 semaines avant de commencer. Après un coup de soleil, Ulike conseille d'attendre au moins 1 mois."] },
    { id: 'contre', icon: '🚫', title: 'Contre-indications',
      items: ["N'utilise jamais l'appareil sur ou près des yeux.",
              "Pas sur les grains de beauté, les taches brunes ou grosses taches de rousseur, les tatouages ni le maquillage permanent.",
              "Pas sur une peau bronzée, brûlée par le soleil, irritée, blessée ou infectée.",
              "Pas sur les mamelons, les parties génitales ni les muqueuses.",
              "La notice de l'Air 2 indique qu'il n'existe pas de données pour les moins de 18 ans.",
              "Grossesse, allaitement, maladie de peau, épilepsie, sensibilité à la lumière ou traitement médicamenteux : vérifie la liste complète de ta notice et demande l'avis d'un médecin en cas de doute."] },
    { id: 'apres', icon: '🧴', title: 'Après la séance',
      items: ["Applique un gel d'aloe vera ou une crème neutre (pH neutre) pour hydrater la peau.",
              "Pas d'anti-transpirant juste après une séance sur les aisselles.",
              "Évite le soleil sur la zone traitée (voir la fiche Soleil).",
              "Nettoie la fenêtre de l'appareil avec un chiffon propre après usage.",
              "En cas de brûlure, de cloque ou de rougeur qui ne passe pas : arrête de traiter la zone et demande l'avis d'un professionnel de santé."] },
    { id: 'rythme', icon: '📅', title: 'Le rythme du programme',
      items: ["Phase d'attaque (semaines 1 à 4) : 3 séances par semaine, idéalement tous les 2 jours.",
              "Phase de consolidation (semaines 5 à 8) : 2 séances par semaine.",
              "Phase d'entretien (dès la semaine 9) : 1 à 2 séances par mois, puis plus espacées selon la repousse.",
              "Au moins 48 h entre deux séances sur la même zone. Séance ratée : on ne double pas, on repart de la date réelle.",
              "Ces valeurs sont modifiables dans Réglages, et zone par zone."] }
  ];

  root.Data = { CATALOGUE: CATALOGUE, GENERAL_WARNINGS: GENERAL_WARNINGS, COLORS: COLORS, PAIN: PAIN,
    REACTIONS: REACTIONS, REGROWTH: REGROWTH, PHASES: PHASES, CONSEILS: CONSEILS, SOURCE: SOURCE };
})(typeof window !== 'undefined' ? window : globalThis);
