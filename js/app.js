import {
  dureeService, minutesEnPlus, minutesEnPlusJour, minutesParJour, dureeSuspecte, formatDuree, recapMois, soldeHeuresSup,
  feriesCompteur, cumulsDepuisDebut, soldeConges, moisDe, estReposTravaille, estFerieTravaille, DUREE_REFERENCE, DEBUT_COMPTEUR_FERIES,
} from './calcul.js';
import { charger, enregistrer, remplacer, nouvelId, donneesIllisibles } from './stockage.js';
import { ALERTE_GRAVE } from './planning.js';
import { texteSauvegarde, lireSauvegarde } from './sauvegarde.js';
import { nomMois, dateCarte, dateLongue, dateCourte, aujourdhui, decalerMois } from './format.js';
import { nomFerie } from './feries.js';

const $ = (id) => document.getElementById(id);

let donnees = charger();
let moisAffiche = moisDe(aujourdhui());
let verification = []; // jours lus sur les captures, en attente de validation

function sauver() {
  enregistrer(donnees);
}

// ---------- Navigation et menu ----------

const TITRES = {
  'vue-services': 'Mes services', 'vue-compteurs': 'Compteurs', 'vue-planning': 'Planning',
  'vue-repos': 'Repos travaillés', 'vue-sauvegarde': 'Sauvegarde',
};

function afficherVue(id) {
  document.querySelectorAll('.vue').forEach((v) => (v.hidden = v.id !== id));
  document.querySelectorAll('[data-vue]').forEach((o) => o.classList.toggle('actif', o.dataset.vue === id));
  $('titre-page').textContent = TITRES[id];
  $('btn-ajouter').hidden = id !== 'vue-services';
  if (id === 'vue-services') afficherServices();
  if (id === 'vue-compteurs') afficherCompteurs();
  if (id === 'vue-planning') afficherPlanning();
  if (id === 'vue-repos') afficherRepos();
  if (id === 'vue-sauvegarde') afficherInfoSauvegarde();
  window.scrollTo(0, 0);
}

function vueActive() {
  return document.querySelector('.vue:not([hidden])').id;
}

function rafraichir() {
  afficherVue(vueActive());
}

document.querySelectorAll('[data-vue]').forEach((o) =>
  o.addEventListener('click', () => {
    if ($('menu').open) $('menu').close();
    afficherVue(o.dataset.vue);
  })
);

$('btn-menu').addEventListener('click', () => {
  $('menu').showModal();
  $('btn-menu').setAttribute('aria-expanded', 'true');
});
$('menu').addEventListener('close', () => $('btn-menu').setAttribute('aria-expanded', 'false'));
// Un appui en dehors du panneau ferme le menu.
$('menu').addEventListener('click', (e) => { if (e.target === $('menu')) $('menu').close(); });

// Boutons « Annuler » des formulaires.
document.querySelectorAll('[data-fermer]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

// ---------- Éléments d'affichage ----------

function badge(texte, classe) {
  const b = document.createElement('span');
  b.className = `badge ${classe}`;
  b.textContent = texte;
  return b;
}

function texte(el, classe, contenu) {
  const s = document.createElement(el);
  if (classe) s.className = classe;
  s.textContent = contenu;
  return s;
}

function textePrevu(p) {
  if (!p) return '';
  if (p.type === 'repos') return 'Prévu : repos (RH)';
  const h = p.prise && p.fin ? ` · ${p.prise}–${p.fin}` : '';
  return `Prévu : ${p.code || '?'}${h}`;
}

// Une carte de jour : date à gauche, prévu + réel au milieu, durée et badges à droite.
function carteJour({ date, prevu, principal, details, droite, classe, label, action }) {
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `service ${classe || ''}`;
  const { jour, numero } = dateCarte(date);

  const colDate = texte('span', 'service-date', '');
  colDate.append(texte('span', 'jour', jour), texte('span', 'numero', numero));

  const milieu = document.createElement('span');
  if (prevu) milieu.append(texte('span', 'service-prevu', prevu), document.createElement('br'));
  milieu.append(principal);
  if (details) milieu.append(document.createElement('br'), texte('span', 'service-details', details));

  const colDroite = texte('span', 'service-droite', '');
  colDroite.append(...droite);

  b.append(colDate, milieu, colDroite);
  // Pas d'aria-label (il masquerait les badges) : l'action est ajoutée en texte caché.
  if (label) b.append(texte('span', 'visuellement-cache', `, ${label}`));
  b.addEventListener('click', action);
  li.append(b);
  return li;
}

// plusJour : minutes en plus de toute la journée (affichées sur le dernier service du jour),
// 0 pour les autres services du même jour.
function elementService(s, prevu, plusJour = null) {
  const planning = donnees.planning;
  const duree = dureeService(s);
  const plus = plusJour ?? minutesEnPlus(s, planning);
  const horaires = s.coupure ? `${s.prise}–${s.fin}\n${s.prise2}–${s.fin2}` : `${s.prise}–${s.fin}`;
  const details = [s.numeroService, s.voiture && `Voiture ${s.voiture}`, s.coquille && `Coquille ${s.coquille}`]
    .filter(Boolean).join(' · ');
  const droite = [texte('span', 'service-duree', duree === null ? '—' : formatDuree(duree))];
  if (plus > 0) droite.push(badge(`+${formatDuree(plus)}`, 'badge-plus'));
  if (estReposTravaille(s, planning)) droite.push(badge('Repos', 'badge-repos'));
  if (estFerieTravaille(s.date)) droite.push(badge('Férié', 'badge-ferie'));
  return carteJour({
    date: s.date,
    prevu,
    principal: texte('span', 'service-horaires', horaires),
    details: details || (s.coupure ? 'Avec coupure' : ''),
    droite,
    label: 'modifier',
    action: () => ouvrirService(s),
  });
}

// Jour posé : CA (congé annuel) ou TS (récupération, −7h22).
function elementJourPose(j, type, prevu) {
  const ca = type === 'ca';
  return carteJour({
    date: j.date,
    prevu,
    principal: texte('span', 'service-horaires', ca ? 'Congé (CA)' : 'TS'),
    droite: ca ? [badge('CA', 'badge-conge')] : [badge('TS', 'badge-conge'), badge(`-${formatDuree(DUREE_REFERENCE)}`, 'badge-moins')],
    label: 'modifier ou annuler',
    action: () => ouvrirJour(type, j),
  });
}

function elementPrevuSeul(date, p) {
  const droite = [];
  if (nomFerie(date)) droite.push(badge('Férié', 'badge-ferie'));
  const passe = date <= aujourdhui();
  const principal = texte('span', 'service-attente', p.type === 'repos' ? 'Repos' : passe ? 'Service réel pas encore noté' : 'À venir');
  return carteJour({
    date,
    prevu: textePrevu(p),
    principal,
    droite,
    classe: 'planning-seul',
    label: 'noter le service réel, poser un CA ou un TS',
    action: () => ouvrirChoix(date),
  });
}

// ---------- Services du mois ----------

function afficherServices() {
  const r = recapMois(donnees, moisAffiche);
  $('titre-mois').textContent = nomMois(moisAffiche);
  $('stat-plus').textContent = formatDuree(r.minutesEnPlus);
  const detail = [
    r.minutesAjustements && `${r.minutesAjustements > 0 ? '+' : ''}${formatDuree(r.minutesAjustements)} d'ajouts et retraits`,
    r.ts.length && `${formatDuree(r.minutesTS)} de TS posé${r.ts.length > 1 ? 's' : ''}`,
  ].filter(Boolean);
  $('stat-plus-detail').textContent = detail.length ? `dont ${detail.join(' · ')}` : '';
  $('stat-jours').textContent = r.joursTravailles;
  $('stat-repos').textContent = r.reposTravailles.length;

  // Tous les jours du mois qui ont quelque chose : service, congé ou planning.
  const planning = donnees.planning;
  const dates = new Set([
    ...r.services.map((s) => s.date),
    ...r.conges.map((c) => c.date),
    ...r.ts.map((t) => t.date),
    ...Object.keys(planning).filter((d) => moisDe(d) === moisAffiche),
  ]);
  const elements = [];
  // Les jours les plus récents en haut (les services d'un même jour restent dans l'ordre des heures).
  for (const date of [...dates].sort().reverse()) {
    const prevu = planning[date] ? textePrevu(planning[date]) : '';
    const services = r.services.filter((s) => s.date === date);
    const conge = r.conges.find((c) => c.date === date);
    const ts = r.ts.find((t) => t.date === date);
    services.forEach((s, i) =>
      elements.push(elementService(s, i === 0 ? prevu : '', i === services.length - 1 ? r.parJour.get(date) : 0))
    );
    if (conge) elements.push(elementJourPose(conge, 'ca', services.length ? '' : prevu));
    if (ts) elements.push(elementJourPose(ts, 'ts', services.length || conge ? '' : prevu));
    if (!services.length && !conge && !ts) elements.push(elementPrevuSeul(date, planning[date]));
  }
  $('liste-services').replaceChildren(...elements);
  $('vide-services').hidden = elements.length > 0;

  $('bloc-ajustements').hidden = r.ajustements.length === 0;
  $('liste-ajustements').replaceChildren(...r.ajustements.map((a) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ligne-simple';
    const gauche = texte('span', '', '');
    gauche.append(texte('span', '', dateLongue(a.date)), document.createElement('br'), texte('span', 'doux', a.motif || 'Sans motif'));
    b.append(gauche, badge(`${a.minutes > 0 ? '+' : ''}${formatDuree(a.minutes)}`, a.minutes > 0 ? 'badge-plus' : 'badge-moins'));
    b.setAttribute('aria-label', `${a.minutes > 0 ? 'Ajout' : 'Retrait'} de ${formatDuree(Math.abs(a.minutes))} le ${dateLongue(a.date)}, modifier`);
    b.addEventListener('click', () => ouvrirMinutes(a));
    li.append(b);
    return li;
  }));

  enregistrerNotes(); // une note en cours de frappe est enregistrée avant de recharger le champ
  $('notes-mois').value = donnees.notes[moisAffiche] || '';
  $('notes-etat').textContent = '';
}

$('mois-precedent').addEventListener('click', () => { moisAffiche = decalerMois(moisAffiche, -1); afficherServices(); });
$('mois-suivant').addEventListener('click', () => { moisAffiche = decalerMois(moisAffiche, 1); afficherServices(); });

// Notes : enregistrées automatiquement pendant la saisie (après une courte pause),
// et tout de suite si on change de mois ou si l'application passe en arrière-plan.
let minuteurNotes;
let notesEnAttente = null; // { mois, valeur }

function enregistrerNotes() {
  clearTimeout(minuteurNotes);
  if (!notesEnAttente) return;
  const { mois, valeur } = notesEnAttente;
  notesEnAttente = null;
  if (valeur.trim()) donnees.notes[mois] = valeur;
  else delete donnees.notes[mois];
  sauver();
  if (mois === moisAffiche) $('notes-etat').textContent = 'Notes enregistrées';
}

$('notes-mois').addEventListener('input', () => {
  notesEnAttente = { mois: moisAffiche, valeur: $('notes-mois').value };
  $('notes-etat').textContent = '';
  clearTimeout(minuteurNotes);
  minuteurNotes = setTimeout(enregistrerNotes, 600);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) enregistrerNotes(); });
window.addEventListener('pagehide', enregistrerNotes);

$('btn-pdf').addEventListener('click', async () => {
  const bouton = $('btn-pdf');
  bouton.disabled = true;
  bouton.textContent = 'Préparation du PDF…';
  try {
    const { telechargerPdfMois } = await import('./pdf.js');
    await telechargerPdfMois(donnees, moisAffiche);
  } catch (e) {
    toast(e.message || 'Le PDF n\'a pas pu être créé.');
  } finally {
    bouton.disabled = false;
    bouton.textContent = 'Télécharger le PDF du mois';
  }
});

// ---------- Bouton Ajouter ----------

// Choix de ce qu'on ajoute. Avec une date : depuis un jour prévu au planning.
let dateChoisie = null;
function ouvrirChoix(date = null) {
  dateChoisie = date;
  $('titre-choix').textContent = date ? `${dateLongue(date)} : que veux-tu faire ?` : 'Que veux-tu ajouter ?';
  $('choix-service').textContent = date ? 'Noter le service réel' : 'Un service';
  $('choix-minutes').hidden = Boolean(date);
  const d = $('dialogue-choix');
  d.returnValue = '';
  d.showModal();
}

$('btn-ajouter').addEventListener('click', () => ouvrirChoix());
$('dialogue-choix').addEventListener('close', () => {
  const choix = $('dialogue-choix').returnValue;
  if (choix === 'service') ouvrirService(null, dateChoisie);
  if (choix === 'ca' || choix === 'ts') ouvrirJour(choix, null, dateChoisie);
  if (choix === 'minutes') ouvrirMinutes();
});

// Date proposée par défaut : aujourd'hui si on regarde le mois en cours, sinon le 1er du mois affiché.
function dateParDefaut() {
  const a = aujourdhui();
  return moisDe(a) === moisAffiche ? a : `${moisAffiche}-01`;
}

// ---------- Formulaire service ----------

const dialogueService = $('dialogue-service');
const formService = $('formulaire-service');
const champs = formService.elements;
let serviceEnCours = null;
let prerempli = null; // horaires mis automatiquement, tant qu'ils ne sont pas modifiés

// Codes connus et leurs horaires : planning et services déjà notés (sans coupure).
function codesConnus() {
  const codes = new Map();
  for (const p of Object.values(donnees.planning)) {
    if (p.type === 'service' && p.code && p.prise && p.fin) codes.set(p.code, { prise: p.prise, fin: p.fin });
  }
  for (const s of [...donnees.services].sort((a, b) => a.date.localeCompare(b.date))) {
    if (s.numeroService && s.prise && s.fin && !s.coupure) codes.set(s.numeroService, { prise: s.prise, fin: s.fin });
  }
  return codes;
}

function lireService() {
  return {
    date: champs.date.value,
    numeroService: champs.numeroService.value.trim().replace(/\s+/g, ' '),
    voiture: champs.voiture.value.trim(),
    coquille: champs.coquille.value.trim(),
    prise: champs.prise.value,
    fin: champs.fin.value,
    coupure: champs.coupure.checked,
    prise2: champs.coupure.checked ? champs.prise2.value : '',
    fin2: champs.coupure.checked ? champs.fin2.value : '',
    // Case verrouillée = repos prévu au planning : le planning suffit, on n'enregistre pas la coche
    // (sinon elle resterait si la date ou le planning changent ensuite).
    reposTravaille: champs.reposTravaille.checked && !champs.reposTravaille.disabled,
  };
}

function horairesIntacts() {
  return !champs.prise.value && !champs.fin.value ||
    (prerempli && champs.prise.value === prerempli.prise && champs.fin.value === prerempli.fin);
}

// source : 'planning' ou 'code' (code tapé par l'utilisateur).
function preremplir(horaires, origine, source) {
  champs.prise.value = horaires.prise;
  champs.fin.value = horaires.fin;
  prerempli = { prise: horaires.prise, fin: horaires.fin, source };
  $('info-prerempli').textContent = `Horaires préremplis ${origine} : corrige-les si le service réel a été différent.`;
  $('info-prerempli').hidden = false;
}

// Planning du jour choisi. Ce qui a été rempli automatiquement suit la date ;
// ce que l'utilisateur a saisi lui-même n'est jamais effacé.
function appliquerPlanning() {
  const p = donnees.planning[champs.date.value];
  const repos = p?.type === 'repos';
  $('prevu-formulaire').hidden = !p;
  $('prevu-formulaire').textContent = p ? textePrevu(p) : '';
  $('info-repos').hidden = !repos;
  // Prévu RH : c'est forcément un repos travaillé, la case est cochée et verrouillée.
  champs.reposTravaille.disabled = repos;
  if (repos) {
    if (!champs.reposTravaille.checked) champs.reposTravaille.dataset.auto = '1';
    champs.reposTravaille.checked = true;
  } else if (champs.reposTravaille.dataset.auto === '1') {
    champs.reposTravaille.checked = false;
    delete champs.reposTravaille.dataset.auto;
  }
  if (serviceEnCours) return;
  const service = p?.type === 'service';
  if (service && p.code && (!champs.numeroService.value || champs.numeroService.dataset.auto === '1')) {
    champs.numeroService.value = p.code;
    champs.numeroService.dataset.auto = '1';
  } else if (!service && champs.numeroService.dataset.auto === '1') {
    champs.numeroService.value = '';
    delete champs.numeroService.dataset.auto;
  }
  // Les horaires venus du planning suivent la date ; ceux venus d'un code tapé ou saisis à la main restent.
  const horairesDuPlanning = prerempli?.source === 'planning' && horairesIntacts();
  const horairesVides = !champs.prise.value && !champs.fin.value;
  if (service && p.prise && p.fin && (horairesVides || horairesDuPlanning)) {
    preremplir(p, 'depuis le planning', 'planning');
  } else if (!service && horairesDuPlanning) {
    champs.prise.value = champs.fin.value = '';
    prerempli = null;
    $('info-prerempli').hidden = true;
  }
}

function mettreAJourApercu() {
  const s = lireService();
  $('partie2').hidden = !s.coupure;
  $('legende-partie1').textContent = s.coupure ? '1re partie' : 'Horaires';
  const duree = dureeService(s);
  if (duree === null) { $('apercu').textContent = ''; return; }
  // Calcul sur toute la journée : les autres services déjà notés ce jour-là comptent aussi.
  const autres = donnees.services.filter((x) => x.date === s.date && x.id !== serviceEnCours);
  const plus = minutesEnPlusJour([...autres, s], donnees.planning);
  $('apercu').textContent = estReposTravaille(s, donnees.planning)
    ? `Durée ${formatDuree(duree)} · repos travaillé : +${formatDuree(plus)} en plus`
    : plus > 0
      ? `Durée ${formatDuree(duree)} · +${formatDuree(plus)} en plus`
      : `Durée ${formatDuree(duree)} · compté comme ${formatDuree(DUREE_REFERENCE)}`;
}

function ouvrirService(service = null, date = null) {
  serviceEnCours = service?.id ?? null;
  prerempli = null;
  formService.reset();
  delete champs.numeroService.dataset.auto;
  delete champs.reposTravaille.dataset.auto;
  champs.reposTravaille.disabled = false;
  $('erreur-formulaire').hidden = true;
  $('info-prerempli').hidden = true;
  $('titre-formulaire').textContent = service ? 'Modifier le service' : 'Nouveau service';
  $('btn-supprimer').hidden = !service;
  $('codes-connus').replaceChildren(...[...codesConnus().keys()].sort().map((c) => {
    const o = document.createElement('option');
    o.value = c;
    return o;
  }));
  const valeurs = service ?? { date: date || dateParDefaut() };
  for (const [cle, valeur] of Object.entries(valeurs)) {
    const champ = champs[cle];
    if (!champ || !champ.type) continue;
    if (champ.type === 'checkbox') champ.checked = Boolean(valeur);
    else champ.value = valeur ?? '';
  }
  appliquerPlanning();
  mettreAJourApercu();
  dialogueService.showModal();
}

function erreur(id, message) {
  $(id).textContent = message;
  $(id).hidden = false;
}

formService.addEventListener('input', (e) => {
  if (e.target === champs.date) appliquerPlanning();
  if (e.target === champs.reposTravaille) delete champs.reposTravaille.dataset.auto;
  if (e.target === champs.numeroService) {
    delete champs.numeroService.dataset.auto;
    const connu = codesConnus().get(champs.numeroService.value.trim().replace(/\s+/g, ' '));
    if (connu && !champs.coupure.checked && horairesIntacts()) preremplir(connu, `d'après le code ${champs.numeroService.value.trim()}`, 'code');
  }
  mettreAJourApercu();
});

formService.addEventListener('submit', async (e) => {
  e.preventDefault();
  const s = lireService();
  if (!s.date) return erreur('erreur-formulaire', 'Indique la date du service.');
  if (!s.prise || !s.fin) return erreur('erreur-formulaire', 'Indique la prise et la fin de service.');
  if (s.coupure && (!s.prise2 || !s.fin2)) return erreur('erreur-formulaire', 'Indique les horaires de la 2e partie, ou décoche « Service avec coupure ».');

  const dateAvant = donnees.services.find((x) => x.id === serviceEnCours)?.date;
  const nouvelleDate = s.date !== dateAvant;
  const duree = dureeService(s);
  if (dureeSuspecte(duree) && !(await demander(`La durée du service est de ${formatDuree(duree)}. C'est bien ça ?`, 'Oui, enregistrer', false, 'Corriger'))) return;
  const doublon = donnees.services.find((x) => x.date === s.date && x.id !== serviceEnCours);
  if (doublon && nouvelleDate && !(await demander(`Un service est déjà noté le ${dateLongue(s.date)}. L'enregistrer quand même ? Les deux services du jour s'additionnent.`, 'Enregistrer'))) return;
  const pose = jourPose(s.date);
  if (pose && nouvelleDate && !(await demander(`Un ${pose} est posé le ${dateLongue(s.date)}. Noter quand même ce service ?`, 'Enregistrer'))) return;

  if (serviceEnCours) {
    donnees.services = donnees.services.map((x) => (x.id === serviceEnCours ? { ...x, ...s } : x));
  } else {
    donnees.services.push({ id: nouvelId(), ...s });
  }
  sauver();
  moisAffiche = moisDe(s.date);
  dialogueService.close();
  rafraichir();
  toast('Service enregistré');
});

$('btn-supprimer').addEventListener('click', async () => {
  if (!(await demander('Supprimer ce service ?', 'Supprimer', true))) return;
  donnees.services = donnees.services.filter((x) => x.id !== serviceEnCours);
  sauver();
  dialogueService.close();
  rafraichir();
  toast('Service supprimé');
});

// ---------- Jour posé : CA ou TS ----------

const formConge = $('formulaire-conge');
let jourEnCours = null; // { type: 'ca' | 'ts', id }

const listeJours = (type) => (type === 'ca' ? donnees.conges.jours : donnees.recups);

// "CA", "TS" ou null pour une date.
function jourPose(date) {
  if (donnees.conges.jours.some((c) => c.date === date)) return 'CA';
  if (donnees.recups.some((t) => t.date === date)) return 'TS';
  return null;
}

// Texte d'information de la fenêtre CA/TS, recalculé quand la date change.
function infoJour() {
  const { type, id } = jourEnCours;
  const ca = type === 'ca';
  const date = formConge.elements.date.value;
  const cg = donnees.conges;
  const solde = soldeConges(donnees);
  let info;
  const avantDepart = ca && date && cg.dateDepart && date < cg.dateDepart;
  if (id && avantDepart) info = `Ce CA est avant le solde de départ (${dateCourte(cg.dateDepart)}) : il n'est pas compté dans le solde.`;
  else if (id) info = ca ? 'Annuler ce CA rend 1 jour au compteur de congés.' : "Annuler ce TS rend 7h22 au compteur d'heures supplémentaires.";
  else if (!ca) info = `Retire 7h22 du compteur d'heures supplémentaires (solde actuel : ${formatDuree(soldeHeuresSup(donnees))}).`;
  else if (solde === null) info = 'Retire 1 jour du compteur de congés. Saisis ton solde de départ dans Compteurs pour suivre les jours restants.';
  else if (avantDepart) info = `Cette date est avant le solde de départ (${dateCourte(cg.dateDepart)}) : ce CA ne sera pas retiré du compteur.`;
  else info = `Solde actuel : ${solde} jour(s). Ce CA en retirera 1.`;
  $('info-conge').textContent = info;
}

function ouvrirJour(type, jour = null, date = null) {
  jourEnCours = { type, id: jour?.id ?? null };
  const ca = type === 'ca';
  formConge.reset();
  $('erreur-conge').hidden = true;
  formConge.elements.date.value = jour?.date || date || dateParDefaut();
  $('titre-conge').textContent = jour ? (ca ? 'Congé annuel (CA) posé' : 'TS posé') : ca ? 'Poser un CA' : 'Poser un TS';
  $('btn-supprimer-conge').hidden = !jour;
  infoJour();
  $('dialogue-conge').showModal();
}

formConge.addEventListener('input', infoJour);

formConge.addEventListener('submit', async (e) => {
  e.preventDefault();
  const { type, id } = jourEnCours;
  const date = formConge.elements.date.value;
  if (!date) return erreur('erreur-conge', 'Indique la date.');
  if (donnees.conges.jours.some((c) => c.date === date && !(type === 'ca' && c.id === id))) {
    return erreur('erreur-conge', 'Un CA est déjà posé ce jour-là.');
  }
  if (donnees.recups.some((t) => t.date === date && !(type === 'ts' && t.id === id))) {
    return erreur('erreur-conge', 'Un TS est déjà posé ce jour-là.');
  }
  const dateAvant = listeJours(type).find((j) => j.id === id)?.date;
  if (date !== dateAvant && donnees.services.some((s) => s.date === date) &&
    !(await demander(`Un service est déjà noté le ${dateLongue(date)}. Poser quand même un ${type === 'ca' ? 'CA' : 'TS'} ce jour-là ?`, 'Poser'))) return;
  const liste = listeJours(type);
  if (id) liste.splice(liste.findIndex((j) => j.id === id), 1, { id, date });
  else liste.push({ id: nouvelId(), date });
  sauver();
  moisAffiche = moisDe(date);
  $('dialogue-conge').close();
  rafraichir();
  toast(type === 'ca' ? 'CA posé' : 'TS posé : 7h22 retirées');
});

$('btn-supprimer-conge').addEventListener('click', async () => {
  const { type, id } = jourEnCours;
  const message = type === 'ca'
    ? 'Annuler ce CA ? Le jour sera rendu au compteur de congés.'
    : "Annuler ce TS ? Les 7h22 seront rendues au compteur d'heures supplémentaires.";
  if (!(await demander(message, type === 'ca' ? 'Annuler le CA' : 'Annuler le TS', true, 'Garder'))) return;
  const liste = listeJours(type);
  liste.splice(liste.findIndex((j) => j.id === id), 1);
  sauver();
  $('dialogue-conge').close();
  rafraichir();
  toast(type === 'ca' ? 'CA annulé' : 'TS annulé');
});

// ---------- Formulaire ajout / retrait de minutes ----------

const formMinutes = $('formulaire-minutes');
let ajustementEnCours = null;

function ouvrirMinutes(a = null) {
  ajustementEnCours = a?.id ?? null;
  formMinutes.reset();
  $('erreur-minutes').hidden = true;
  const f = formMinutes.elements;
  f.date.value = a?.date || dateParDefaut();
  if (a) {
    f.sens.value = a.minutes < 0 ? 'retirer' : 'ajouter';
    f.heures.value = Math.floor(Math.abs(a.minutes) / 60);
    f.minutes.value = Math.abs(a.minutes) % 60;
    f.motif.value = a.motif || '';
  }
  $('btn-supprimer-minutes').hidden = !a;
  $('dialogue-minutes').showModal();
}

formMinutes.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = formMinutes.elements;
  const total = (Number(f.heures.value) || 0) * 60 + (Number(f.minutes.value) || 0);
  if (!f.date.value) return erreur('erreur-minutes', 'Indique la date.');
  if (total <= 0) return erreur('erreur-minutes', 'Indique une durée.');
  if (Number(f.minutes.value) > 59) return erreur('erreur-minutes', 'Les minutes vont de 0 à 59.');
  const retrait = f.sens.value === 'retirer';
  const avant = donnees.ajustements.find((x) => x.id === ajustementEnCours);
  const nouveauRetrait = retrait && (!avant || avant.minutes !== -total);
  if (nouveauRetrait && !(await demander(`Voulez-vous vraiment retirer ${formatDuree(total)} du compteur d'heures supplémentaires ?`, 'Retirer', true))) return;
  const ajustement = { date: f.date.value, minutes: retrait ? -total : total, motif: f.motif.value.trim() };
  if (ajustementEnCours) {
    donnees.ajustements = donnees.ajustements.map((x) => (x.id === ajustementEnCours ? { ...x, ...ajustement } : x));
  } else {
    donnees.ajustements.push({ id: nouvelId(), ...ajustement });
  }
  sauver();
  moisAffiche = moisDe(ajustement.date);
  $('dialogue-minutes').close();
  rafraichir();
  toast(retrait ? `${formatDuree(total)} retirées` : `${formatDuree(total)} ajoutées`);
});

$('btn-supprimer-minutes').addEventListener('click', async () => {
  if (!(await demander('Supprimer cet ajout ou retrait de minutes ?', 'Supprimer', true))) return;
  donnees.ajustements = donnees.ajustements.filter((x) => x.id !== ajustementEnCours);
  sauver();
  $('dialogue-minutes').close();
  rafraichir();
  toast('Supprimé');
});

// ---------- Compteurs ----------

function ligneSimple(gauche, droite, doux) {
  const li = document.createElement('li');
  const d = texte('div', 'ligne-simple', '');
  const g = texte('span', '', gauche);
  if (doux) g.append(document.createElement('br'), texte('span', 'doux', doux));
  d.append(g, texte('span', 'doux', droite));
  li.append(d);
  return li;
}

function afficherCompteurs() {
  const mois = moisDe(aujourdhui());
  const annee = Number(mois.slice(0, 4));
  const r = recapMois(donnees, mois);
  const feries = feriesCompteur();
  const cumuls = cumulsDepuisDebut(donnees);
  const jours = (n) => `${n} jour${n > 1 ? 's' : ''}`;
  $('c-ts-mois').textContent = formatDuree(r.ts.length * DUREE_REFERENCE);
  $('c-ts-mois-libelle').textContent = `${jours(r.ts.length)} · ${nomMois(mois).toLowerCase()}`;
  $('c-ts-cumul').textContent = formatDuree(cumuls.minutesTS);
  $('c-ts-cumul-libelle').textContent = `${jours(cumuls.ts)} · depuis le 01/08/2026`;
  $('c-rt-mois').textContent = jours(new Set(r.reposTravailles.map((x) => x.date)).size);
  $('c-rt-mois-libelle').textContent = nomMois(mois).toLowerCase();
  $('c-rt-cumul').textContent = jours(cumuls.reposTravailles);

  $('c-hs-mois').textContent = formatDuree(r.minutesEnPlus);
  $('c-hs-mois-libelle').textContent = nomMois(mois).toLowerCase();
  $('c-hs-solde').textContent = formatDuree(soldeHeuresSup(donnees));
  const hs = donnees.soldeHS;
  const detailMois = [
    `${formatDuree(r.minutesServices)} de services`,
    r.minutesAjustements && `${r.minutesAjustements > 0 ? '+' : ''}${formatDuree(r.minutesAjustements)} d'ajouts et retraits`,
    r.ts.length && `${formatDuree(r.minutesTS)} de TS`,
  ].filter(Boolean).join(', ');
  $('c-hs-detail').textContent = (hs
    ? `Solde : ${formatDuree(hs.minutes)} au ${dateCourte(hs.date)} (appli RATP), plus ce qui est noté après.`
    : 'Solde : tout ce qui est noté dans l\'application. Saisis le chiffre de l\'appli RATP pour partir du bon solde.') +
    ` Ce mois : ${detailMois}.`;
  $('btn-solde-hs').textContent = hs ? 'Modifier le solde RATP' : 'Saisir le solde RATP';

  const cg = donnees.conges;
  const solde = soldeConges(donnees);
  $('c-ca-solde').textContent = solde === null ? '—' : solde;
  $('c-ca-detail').textContent = solde === null
    ? 'Saisis ton solde de départ pour suivre les jours restants.'
    : `Solde de départ : ${cg.depart} jour(s) au ${dateCourte(cg.dateDepart)}.`;
  $('btn-solde-depart').textContent = solde === null ? 'Saisir le solde de départ' : 'Modifier le solde de départ';
  const pris = cg.jours.filter((j) => !cg.dateDepart || j.date >= cg.dateDepart).sort((a, b) => b.date.localeCompare(a.date));
  $('c-ca-liste').replaceChildren(...pris.map((j) => {
    const li = document.createElement('li');
    const b = texte('button', 'ligne-simple', '');
    b.type = 'button';
    b.append(texte('span', '', dateLongue(j.date)), badge('Congé', 'badge-conge'));
    b.addEventListener('click', () => ouvrirJour('ca', j));
    li.append(b);
    return li;
  }));

  $('c-ts-liste').replaceChildren(...[...donnees.recups].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12).map((t) => {
    const li = document.createElement('li');
    const b = texte('button', 'ligne-simple', '');
    b.type = 'button';
    b.append(texte('span', '', dateLongue(t.date)), badge(`TS -${formatDuree(DUREE_REFERENCE)}`, 'badge-moins'));
    b.addEventListener('click', () => ouvrirJour('ts', t));
    li.append(b);
    return li;
  }));

  const h = (n) => formatDuree(n * DUREE_REFERENCE);
  $('c-jf-mois').textContent = `${r.feries.length} · ${h(r.feries.length)}`;
  $('c-jf-mois-libelle').textContent = nomMois(mois).toLowerCase();
  $('c-jf-annee').textContent = `${feries.length} · ${h(feries.length)}`;
  $('c-jf-annee-libelle').textContent = `depuis le ${dateCourte(DEBUT_COMPTEUR_FERIES)}/${DEBUT_COMPTEUR_FERIES.slice(0, 4)}`;
  $('c-jf-liste').replaceChildren(...[...feries].reverse().map((d) => ligneSimple(nomFerie(d), '7h22', dateLongue(d))));
}

$('btn-solde-depart').addEventListener('click', () => {
  const f = $('formulaire-solde').elements;
  $('erreur-solde').hidden = true;
  f.depart.value = donnees.conges.depart ?? '';
  f.dateDepart.value = donnees.conges.dateDepart || aujourdhui();
  $('dialogue-solde').showModal();
});

$('formulaire-solde').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = $('formulaire-solde').elements;
  const depart = Number(f.depart.value);
  if (f.depart.value === '' || !Number.isFinite(depart) || depart < 0) return erreur('erreur-solde', 'Indique un nombre de jours.');
  if (!f.dateDepart.value) return erreur('erreur-solde', 'Indique la date.');
  donnees.conges.depart = depart;
  donnees.conges.dateDepart = f.dateDepart.value;
  sauver();
  $('dialogue-solde').close();
  afficherCompteurs();
  toast('Solde enregistré');
});

$('btn-solde-hs').addEventListener('click', () => {
  const f = $('formulaire-solde-hs').elements;
  const hs = donnees.soldeHS;
  $('erreur-solde-hs').hidden = true;
  f.signe.value = hs && hs.minutes < 0 ? 'negatif' : 'positif';
  f.heures.value = hs ? Math.floor(Math.abs(hs.minutes) / 60) : '';
  f.minutes.value = hs ? Math.abs(hs.minutes) % 60 : 0;
  f.date.value = hs?.date || aujourdhui();
  $('dialogue-solde-hs').showModal();
});

$('formulaire-solde-hs').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = $('formulaire-solde-hs').elements;
  const heures = Number(f.heures.value);
  const minutes = Number(f.minutes.value) || 0;
  if (f.heures.value === '' || !Number.isInteger(heures) || heures < 0) return erreur('erreur-solde-hs', 'Indique le nombre d\'heures.');
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) return erreur('erreur-solde-hs', 'Les minutes vont de 0 à 59.');
  if (!f.date.value) return erreur('erreur-solde-hs', 'Indique la date.');
  const signe = f.signe.value === 'negatif' ? -1 : 1;
  donnees.soldeHS = { minutes: signe * (heures * 60 + minutes), date: f.date.value };
  sauver();
  $('dialogue-solde-hs').close();
  afficherCompteurs();
  toast('Solde RATP enregistré');
});

// ---------- Planning ----------

function afficherPlanning() {
  const a = aujourdhui();
  const jours = Object.entries(donnees.planning).filter(([d]) => d >= a).sort(([x], [y]) => x.localeCompare(y)).slice(0, 31);
  $('liste-planning').replaceChildren(...jours.map(([d, p]) => {
    const droite = p.type === 'repos' ? 'Repos' : p.prise && p.fin ? `${p.prise}–${p.fin}` : '';
    return ligneSimple(dateLongue(d), droite, p.type === 'repos' ? 'RH 888' : p.code);
  }));
  $('vide-planning').hidden = jours.length > 0;
}

function afficherVerification() {
  const conteneur = $('liste-verification');
  conteneur.replaceChildren(...verification.map((j, i) => {
    const div = document.createElement('div');
    div.className = `verif${j.ignore ? ' ignore' : ''}`;
    div.innerHTML = `
      <div class="verif-entete"><span></span>
        <label class="interrupteur-mini"><input type="checkbox" data-champ="garder"> Garder</label></div>
      <label class="champ champ-large"><span>Date</span><input type="date" data-champ="date"></label>
      <label class="champ"><span>Type</span>
        <select data-champ="type">
          <option value="service">Service</option><option value="repos">Repos (RH)</option><option value="autre">Autre (DDD, D1…)</option>
        </select></label>
      <label class="champ"><span>Code</span><input type="text" data-champ="code" autocomplete="off"></label>
      <label class="champ"><span>Prise</span><input type="time" data-champ="prise"></label>
      <label class="champ"><span>Fin</span><input type="time" data-champ="fin"></label>`;
    const titre = () => (j.alertes.includes('Date impossible') ? `${j.date.split('-').reverse().join('/')} (date impossible)` : dateLongue(j.date));
    div.querySelector('.verif-entete span').textContent = titre();
    const c = (n) => div.querySelector(`[data-champ="${n}"]`);
    c('garder').checked = !j.ignore;
    c('garder').setAttribute('aria-label', `Garder le ${titre()}`);
    c('date').value = j.alertes.includes('Date impossible') ? '' : j.date;
    c('type').value = j.type;
    c('code').value = j.code;
    c('prise').value = j.prise;
    c('fin').value = j.fin;
    c('prise').closest('label').hidden = c('fin').closest('label').hidden = j.type === 'repos';
    for (const a of j.alertes) div.append(texte('p', 'alerte', `⚠ ${a}`));
    div.addEventListener('input', () => {
      j.ignore = !c('garder').checked;
      j.type = c('type').value;
      j.code = c('code').value.trim();
      j.prise = c('prise').value;
      j.fin = c('fin').value;
      if (!c('date').value) {
        // Date effacée : on remet celle qui sera enregistrée, pour qu'il n'y ait pas de surprise.
        if (!j.alertes.includes('Date impossible')) c('date').value = j.date;
      } else if (c('date').value !== j.date) {
        j.date = c('date').value;
        j.alertes = j.alertes.filter((a) => a !== 'Date impossible');
        div.querySelectorAll('.alerte').forEach((p) => { if (p.textContent.includes('Date impossible')) p.remove(); });
        div.querySelector('.verif-entete span').textContent = titre();
        c('garder').setAttribute('aria-label', `Garder le ${titre()}`);
      }
      div.classList.toggle('ignore', j.ignore);
      c('prise').closest('label').hidden = c('fin').closest('label').hidden = j.type === 'repos';
    });
    div.dataset.index = i;
    return div;
  }));
  $('carte-verification').hidden = verification.length === 0;
}

$('fichier-planning').addEventListener('change', async (e) => {
  const fichiers = [...e.target.files];
  e.target.value = '';
  if (!fichiers.length) return;
  const progression = $('planning-progression');
  try {
    const { lireCaptures } = await import('./ocr.js');
    const jours = await lireCaptures(fichiers, (m) => (progression.textContent = m));
    if (!jours.length) {
      progression.textContent = "Aucun jour reconnu sur ces captures. Vérifie qu'il s'agit bien de « Mon Planning ».";
      return;
    }
    verification = jours.map((j) => ({ ...j, ignore: j.alertes.some((a) => ALERTE_GRAVE.includes(a)) }));
    const aVerifier = jours.filter((j) => j.alertes.length).length;
    progression.textContent = `${jours.length} jour(s) lus${aVerifier ? `, dont ${aVerifier} à vérifier (⚠)` : ''}. Vérifie-les ci-dessous.`;
    afficherVerification();
    $('carte-verification').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    progression.textContent = err.message || 'La lecture des captures a échoué.';
  }
});

$('btn-enregistrer-planning').addEventListener('click', () => {
  const gardes = verification.filter((j) => !j.ignore);
  const sansDate = gardes.find((j) => j.alertes.includes('Date impossible'));
  if (sansDate) {
    toast('Corrige la date impossible ou décoche « Garder ».');
    return;
  }
  const incomplet = gardes.find((j) => j.type === 'service' && (!j.code || !j.prise || !j.fin));
  if (incomplet) {
    toast(`Complète le ${dateCourte(incomplet.date)} (code et horaires) ou décoche « Garder ».`);
    return;
  }
  for (const j of gardes) {
    donnees.planning[j.date] = j.type === 'service'
      ? { type: 'service', code: j.code, prise: j.prise, fin: j.fin }
      : j.type === 'repos'
        ? { type: 'repos', code: 'RH 888' }
        : { type: 'autre', code: j.code, ...(j.prise && j.fin ? { prise: j.prise, fin: j.fin } : {}) };
  }
  sauver();
  verification = [];
  afficherVerification();
  $('planning-progression').textContent = '';
  afficherPlanning();
  toast(`${gardes.length} jour(s) ajoutés au planning`);
});

$('btn-annuler-planning').addEventListener('click', () => {
  verification = [];
  afficherVerification();
  $('planning-progression').textContent = '';
});

// ---------- Repos travaillés ----------

function afficherRepos() {
  const repos = donnees.services.filter((s) => estReposTravaille(s, donnees.planning));
  const mois = [...new Set(repos.map((s) => moisDe(s.date)))].sort().reverse();
  $('liste-repos').replaceChildren(...mois.map((m) => {
    const liste = recapMois(donnees, m).reposTravailles;
    const groupe = texte('div', 'groupe-repos', '');
    const titre = texte('h3', '', nomMois(m));
    titre.append(texte('span', '', `${liste.length} jour(s)`));
    const ul = texte('ul', 'liste', '');
    const parJour = minutesParJour(donnees.services.filter((s) => moisDe(s.date) === m), donnees.planning);
    ul.append(...liste.map((s, i) => elementService(s, '', liste[i + 1]?.date === s.date ? 0 : parJour.get(s.date))));
    groupe.append(titre, ul);
    return groupe;
  }));
  $('vide-repos').hidden = repos.length > 0;
}

// ---------- Sauvegarde ----------

function noterSauvegarde() {
  donnees.derniereSauvegarde = new Date().toISOString();
  sauver();
  afficherInfoSauvegarde();
}

function afficherInfoSauvegarde() {
  const d = donnees.derniereSauvegarde;
  $('derniere-sauvegarde').textContent = d
    ? `Dernière sauvegarde : ${new Date(d).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}`
    : 'Aucune sauvegarde faite pour l\'instant.';
}

function telechargerFichier() {
  const blob = new Blob([JSON.stringify(donnees, null, 2)], { type: 'application/json' });
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(blob);
  lien.download = `mes-services-${aujourdhui()}.json`;
  lien.click();
  setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
  noterSauvegarde();
}

$('btn-partager').addEventListener('click', async () => {
  const contenu = texteSauvegarde(donnees);
  if (navigator.share) {
    try {
      await navigator.share({ title: `Sauvegarde Mes services ${aujourdhui()}`, text: contenu });
      noterSauvegarde();
      toast('Sauvegarde envoyée');
    } catch (e) {
      if (e.name !== 'AbortError') toast('Le partage a échoué. Utilise le fichier de sauvegarde.');
    }
    return;
  }
  // Pas de menu de partage (ordinateur) : on copie le texte.
  try {
    await navigator.clipboard.writeText(contenu);
    noterSauvegarde();
    toast('Sauvegarde copiée : colle-la dans OneNote');
  } catch {
    telechargerFichier();
  }
});

$('btn-fichier').addEventListener('click', telechargerFichier);

async function restaurer(contenu) {
  try {
    const sauvegarde = lireSauvegarde(contenu);
    const n = Array.isArray(sauvegarde.services) ? sauvegarde.services.length : 0;
    if (!(await demander(`Restaurer ${n} service(s) ? Les données actuelles de ce téléphone seront remplacées (une copie est gardée).`, 'Restaurer', true))) return;
    enregistrerNotes();
    remplacer(sauvegarde);
    donnees = charger();
    $('texte-restauration').value = '';
    rafraichir();
    toast(`${n} service(s) restauré(s)`);
  } catch (e) {
    toast(e.message || 'Restauration impossible.');
  }
}

$('btn-restaurer-texte').addEventListener('click', () => {
  const contenu = $('texte-restauration').value;
  if (!contenu.trim()) return toast('Colle d\'abord la note de sauvegarde.');
  restaurer(contenu);
});

$('fichier-restauration').addEventListener('change', async (e) => {
  const fichier = e.target.files[0];
  if (fichier) restaurer(await fichier.text());
  e.target.value = '';
});

// ---------- Divers ----------

// Confirmation affichée dans l'application. Renvoie une promesse : true si confirmé.
function demander(message, libelle = 'Confirmer', danger = false, libelleNon = 'Annuler') {
  const d = $('dialogue-confirmation');
  $('texte-confirmation').textContent = message;
  $('btn-refuser').textContent = libelleNon;
  const bouton = $('btn-confirmer');
  bouton.textContent = libelle;
  bouton.classList.toggle('btn-danger-plein', danger);
  d.returnValue = '';
  d.showModal();
  return new Promise((resoudre) => {
    d.addEventListener('close', () => resoudre(d.returnValue === 'oui'), { once: true });
  });
}

let minuteurToast;
function toast(message) {
  const t = $('toast');
  t.textContent = message;
  t.hidden = false;
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => (t.hidden = true), 3500);
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

afficherVue('vue-services');

if (donneesIllisibles) {
  demander(
    "Les données enregistrées sur ce téléphone n'ont pas pu être lues. Une copie a été mise de côté. Restaure ta dernière sauvegarde OneNote.",
    'Aller à Sauvegarde', false, 'Plus tard'
  ).then((oui) => oui && afficherVue('vue-sauvegarde'));
}
