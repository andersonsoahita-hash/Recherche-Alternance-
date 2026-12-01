/**
 * Serveur de « Alternance by Stephen ».
 * À coller dans le Google Sheet : Extensions > Apps Script.
 * Aucun secret dans ce fichier : les clés restent dans les propriétés du script.
 */
var ONGLETS = {
  Offres: ['ID','Entreprise','Poste','Lieu','Source','Lien','Échéance','Statut','Pièces','Annonce','CV','Prochaine action','Notes','Réf mail','Mis à jour','Kit'],
  CV: ['ID','Nom','Contenu','Mis à jour'],
  Prepa: ['ID','Contenu','Mis à jour']
};
var EXPEDITEUR = 'noreplyomnes@srea.omneseducation.com';
var RECHERCHE = 'from:' + EXPEDITEUR + ' subject:Alternance newer_than:8d';
// Même recherche que la page : réponses de recruteurs des 45 derniers jours.
var REPONSES = 'newer_than:45d -from:me -from:indeed.com -from:linkedin.com -from:glassdoor.com -from:inseec.com -from:hellowork.com -from:welcometothejungle.com -from:formsubmit.co -from:allovoisins.com -from:' + EXPEDITEUR + ' -category:promotions ("candidature" OR "your application" OR "entretien")';
var MODELE = 'claude-sonnet-5-5';
var MAX_CLAUDE_PAR_JOUR = 40;

/** À lancer une fois depuis l'éditeur. Crée les onglets manquants et affiche la clé. */
function installer() {
  var classeur = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(ONGLETS).forEach(function (nom) {
    var f = classeur.getSheetByName(nom) || classeur.insertSheet(nom);
    if (!f.getRange(1, 1).getValue()) f.getRange(1, 1, 1, ONGLETS[nom].length).setValues([ONGLETS[nom]]);
  });
  GmailApp.search(RECHERCHE, 0, 1); // demande l'autorisation Gmail dès l'installation
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('CLE')) p.setProperty('CLE', genererCle_());
  Logger.log('Ta clé (à coller dans la page, à ne partager avec personne) : ' + p.getProperty('CLE'));
}

/** À lancer si la clé a fuité : l'ancienne ne marche plus. */
function nouvelleCle() {
  var cle = genererCle_();
  PropertiesService.getScriptProperties().setProperty('CLE', cle);
  Logger.log('Nouvelle clé : ' + cle);
}

function genererCle_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function doGet() {
  return reponse_({ ok: false, code: 'interdit' });
}

function doPost(e) {
  try {
    var brut = (e && e.postData && e.postData.contents) || '';
    if (brut.length > 600000) throw erreur_('trop_long');
    var d = JSON.parse(brut);
    if (!cleValide_(d.cle)) { Utilities.sleep(1500); throw erreur_('cle'); }
    var actions = { ping: ping_, get_values: lire_, update_values: ecrire_, search_threads: chercherMails_, get_thread: lireMail_, reponses: lireReponses_, sample: demanderClaude_ };
    if (!Object.prototype.hasOwnProperty.call(actions, d.action)) throw erreur_('action');
    return reponse_({ ok: true, payload: actions[d.action](d.input || {}) });
  } catch (err) {
    console.error(String(err && err.stack || err));
    return reponse_({ ok: false, code: (err && err.code) || 'serveur' });
  }
}

function reponse_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function erreur_(code) {
  var e = new Error(code);
  e.code = code;
  return e;
}

/** Comparaison à durée constante. */
function cleValide_(recue) {
  var bonne = PropertiesService.getScriptProperties().getProperty('CLE');
  if (!bonne || typeof recue !== 'string' || recue.length !== bonne.length) return false;
  var diff = 0;
  for (var i = 0; i < bonne.length; i++) diff |= bonne.charCodeAt(i) ^ recue.charCodeAt(i);
  return diff === 0;
}

function ping_() {
  return { claude: !!PropertiesService.getScriptProperties().getProperty('CLE_ANTHROPIC') };
}

/** Seules les plages des trois onglets de la plateforme sont accessibles. */
function plage_(texte) {
  var m = /^(Offres|CV|Prepa)!A([1-9]\d{0,2}):([A-P])([1-9]\d{0,2})$/.exec(String(texte));
  if (!m) throw erreur_('plage');
  var debut = Number(m[2]), fin = Number(m[4]), colonnes = m[3].charCodeAt(0) - 64;
  if (fin < debut || colonnes > ONGLETS[m[1]].length) throw erreur_('plage');
  var f = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(m[1]);
  if (!f) throw erreur_('onglet');
  return { feuille: f, debut: debut, lignes: fin - debut + 1, colonnes: colonnes };
}

function lire_(input) {
  var p = plage_(input.range);
  var lignes = Math.min(p.lignes, p.feuille.getMaxRows() - p.debut + 1);
  if (lignes < 1) return { values: [] };
  var v = p.feuille.getRange(p.debut, 1, lignes, p.colonnes).getDisplayValues();
  v = v.map(function (r) { while (r.length && r[r.length - 1] === '') r.pop(); return r; });
  while (v.length && !v[v.length - 1].length) v.pop();
  return { values: v };
}

function ecrire_(input) {
  var p = plage_(input.range), v = input.values;
  if (!Array.isArray(v) || v.length !== p.lignes) throw erreur_('valeurs');
  var propres = v.map(function (r) {
    if (!Array.isArray(r) || r.length !== p.colonnes) throw erreur_('valeurs');
    return r.map(function (x) {
      var s = String(x === null || x === undefined ? '' : x);
      if (s.length > 50000) throw erreur_('trop_long');
      return /^[=+\-@]/.test(s) ? "'" + s : s; // jamais de formule venue de la page
    });
  });
  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var manque = p.debut + p.lignes - 1 - p.feuille.getMaxRows();
    if (manque > 0) p.feuille.insertRowsAfter(p.feuille.getMaxRows(), manque);
    p.feuille.getRange(p.debut, 1, p.lignes, p.colonnes).setNumberFormat('@').setValues(propres);
  } finally {
    verrou.releaseLock();
  }
  return { status: 'success' };
}

/** Gmail : uniquement les mails d'offres de l'école, en lecture. */
function chercherMails_() {
  return { threads: GmailApp.search(RECHERCHE, 0, 30).map(function (t) { return { id: t.getId() }; }) };
}

function lireMail_(input) {
  var fil = GmailApp.getThreadById(String(input.threadId || ''));
  if (!fil) throw erreur_('mail');
  var m = fil.getMessages()[0];
  if (m.getFrom().toLowerCase().indexOf(EXPEDITEUR) < 0 || !/^Alternance/i.test(m.getSubject())) throw erreur_('interdit');
  return { messages: [{ subject: m.getSubject(), date: m.getDate().toISOString(), plaintextBody: m.getPlainBody() }] };
}

/** Lecture seule : extraits des mails qui parlent de candidature ou d'entretien. Aucune recherche libre. */
function lireReponses_() {
  return { mails: GmailApp.search(REPONSES, 0, 50).map(function (t) {
    var tous = t.getMessages(), m = tous[tous.length - 1];
    return { id: t.getId(), subject: m.getSubject(), sender: m.getFrom(), date: m.getDate().toISOString(), texte: m.getPlainBody().slice(0, 4000) };
  }) };
}

/** Facultatif et payant : propriété du script CLE_ANTHROPIC (clé API Claude). */
function demanderClaude_(input) {
  var props = PropertiesService.getScriptProperties();
  var cle = props.getProperty('CLE_ANTHROPIC');
  if (!cle) throw erreur_('sans_claude');
  var texte = String(input.prompt || '');
  if (!texte || texte.length > 150000) throw erreur_('trop_long');
  var jour = Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd');
  var verrou = LockService.getScriptLock();
  verrou.waitLock(10000);
  try {
    var compte = (props.getProperty('COMPTE') || '').split(':');
    var n = compte[0] === jour ? Number(compte[1]) : 0;
    if (n >= MAX_CLAUDE_PAR_JOUR) throw erreur_('rate_limited');
    props.setProperty('COMPTE', jour + ':' + (n + 1));
  } finally {
    verrou.releaseLock();
  }
  var r = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-api-key': cle, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: MODELE, max_tokens: 8000, messages: [{ role: 'user', content: texte }] }),
    muteHttpExceptions: true
  });
  if (r.getResponseCode() === 429) throw erreur_('rate_limited');
  if (r.getResponseCode() !== 200) { console.error(r.getContentText()); throw erreur_('claude'); }
  var corps = JSON.parse(r.getContentText());
  return { text: corps.content.filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('') };
}
