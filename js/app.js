import { dureeService, minutesEnPlus, formatDuree, recapMois, moisDe, DUREE_REFERENCE } from './calcul.js';
import { charger, enregistrer, remplacer, nouvelId } from './stockage.js';
import { texteSauvegarde, lireSauvegarde } from './sauvegarde.js';
import { nomMois, dateCarte, dateLongue, aujourdhui, decalerMois } from './format.js';

const $ = (id) => document.getElementById(id);

let donnees = charger();
let moisAffiche = moisDe(aujourdhui());
let serviceEnCours = null; // id du service modifié, null pour un nouveau

// ---------- Navigation ----------

function afficherVue(id) {
  document.querySelectorAll('.vue').forEach((v) => (v.hidden = v.id !== id));
  document.querySelectorAll('.onglet').forEach((o) => o.classList.toggle('actif', o.dataset.vue === id));
  $('btn-ajouter').hidden = id !== 'vue-services';
  if (id === 'vue-repos') afficherRepos();
  if (id === 'vue-sauvegarde') afficherInfoSauvegarde();
  window.scrollTo(0, 0);
}

document.querySelectorAll('.onglet').forEach((o) => o.addEventListener('click', () => afficherVue(o.dataset.vue)));

// ---------- Services du mois ----------

function elementService(s) {
  const li = document.createElement('li');
  const bouton = document.createElement('button');
  bouton.type = 'button';
  bouton.className = 'service';
  const { jour, numero } = dateCarte(s.date);
  const duree = dureeService(s);
  const plus = minutesEnPlus(s);
  const horaires = s.coupure ? `${s.prise}–${s.fin}\n${s.prise2}–${s.fin2}` : `${s.prise}–${s.fin}`;
  const details = [
    s.numeroService && `Service ${s.numeroService}`,
    s.voiture && `Voiture ${s.voiture}`,
    s.coquille && `Coquille ${s.coquille}`,
  ].filter(Boolean).join(' · ');

  bouton.innerHTML = `
    <span class="service-date"><span class="jour"></span><span class="numero"></span></span>
    <span><span class="service-horaires"></span><br><span class="service-details"></span></span>
    <span class="service-droite"></span>`;
  bouton.querySelector('.jour').textContent = jour;
  bouton.querySelector('.numero').textContent = numero;
  bouton.querySelector('.service-horaires').textContent = horaires;
  bouton.querySelector('.service-details').textContent = details || (s.coupure ? 'Avec coupure' : '');

  const droite = bouton.querySelector('.service-droite');
  const d = document.createElement('span');
  d.className = 'service-duree';
  d.textContent = duree === null ? '—' : formatDuree(duree);
  droite.append(d);
  if (plus > 0) droite.append(badge(`+${formatDuree(plus)}`, 'badge-plus'));
  if (s.reposTravaille) droite.append(badge('Repos', 'badge-repos'));

  bouton.setAttribute('aria-label', `${dateLongue(s.date)}, ${horaires}, modifier`);
  bouton.addEventListener('click', () => ouvrirFormulaire(s));
  li.append(bouton);
  return li;
}

function badge(texte, classe) {
  const b = document.createElement('span');
  b.className = `badge ${classe}`;
  b.textContent = texte;
  return b;
}

function afficherServices() {
  const r = recapMois(donnees.services, moisAffiche);
  $('titre-mois').textContent = nomMois(moisAffiche);
  $('stat-plus').textContent = formatDuree(r.minutesEnPlus);
  $('stat-jours').textContent = r.joursTravailles;
  $('stat-repos').textContent = r.reposTravailles.length;
  const liste = $('liste-services');
  // Les plus récents en haut.
  liste.replaceChildren(...[...r.services].reverse().map(elementService));
  $('vide-services').hidden = r.services.length > 0;
}

$('mois-precedent').addEventListener('click', () => { moisAffiche = decalerMois(moisAffiche, -1); afficherServices(); });
$('mois-suivant').addEventListener('click', () => { moisAffiche = decalerMois(moisAffiche, 1); afficherServices(); });

// ---------- Repos travaillés ----------

function afficherRepos() {
  const repos = donnees.services.filter((s) => s.reposTravaille);
  const mois = [...new Set(repos.map((s) => moisDe(s.date)))].sort().reverse();
  const conteneur = $('liste-repos');
  conteneur.replaceChildren(...mois.map((m) => {
    const r = recapMois(donnees.services, m);
    const groupe = document.createElement('div');
    groupe.className = 'groupe-repos';
    const titre = document.createElement('h3');
    titre.textContent = nomMois(m);
    const compte = document.createElement('span');
    compte.textContent = `${r.reposTravailles.length} jour(s)`;
    titre.append(compte);
    const liste = document.createElement('ul');
    liste.className = 'liste';
    liste.append(...[...r.reposTravailles].reverse().map(elementService));
    groupe.append(titre, liste);
    return groupe;
  }));
  $('vide-repos').hidden = repos.length > 0;
}

// ---------- Formulaire ----------

const dialogue = $('dialogue-service');
const formulaire = $('formulaire-service');
const champs = formulaire.elements;

function lireFormulaire() {
  return {
    date: champs.date.value,
    numeroService: champs.numeroService.value.trim(),
    voiture: champs.voiture.value.trim(),
    coquille: champs.coquille.value.trim(),
    prise: champs.prise.value,
    fin: champs.fin.value,
    coupure: champs.coupure.checked,
    prise2: champs.coupure.checked ? champs.prise2.value : '',
    fin2: champs.coupure.checked ? champs.fin2.value : '',
    reposTravaille: champs.reposTravaille.checked,
  };
}

function mettreAJourApercu() {
  const s = lireFormulaire();
  $('partie2').hidden = !s.coupure;
  $('legende-partie1').textContent = s.coupure ? '1re partie' : 'Horaires';
  const duree = dureeService(s);
  if (duree === null) { $('apercu').textContent = ''; return; }
  const plus = Math.max(0, duree - DUREE_REFERENCE);
  $('apercu').textContent = plus > 0
    ? `Durée ${formatDuree(duree)} · +${formatDuree(plus)} en plus`
    : `Durée ${formatDuree(duree)} · compté comme ${formatDuree(DUREE_REFERENCE)}`;
}

function ouvrirFormulaire(service = null) {
  serviceEnCours = service?.id ?? null;
  formulaire.reset();
  $('erreur-formulaire').hidden = true;
  $('titre-formulaire').textContent = service ? 'Modifier le service' : 'Nouveau service';
  $('btn-supprimer').hidden = !service;
  const valeurs = service ?? { date: aujourdhui() };
  for (const [cle, valeur] of Object.entries(valeurs)) {
    const champ = champs[cle];
    if (!champ) continue;
    if (champ.type === 'checkbox') champ.checked = Boolean(valeur);
    else champ.value = valeur ?? '';
  }
  mettreAJourApercu();
  dialogue.showModal();
}

function erreur(message) {
  $('erreur-formulaire').textContent = message;
  $('erreur-formulaire').hidden = false;
}

formulaire.addEventListener('input', mettreAJourApercu);
$('btn-ajouter').addEventListener('click', () => ouvrirFormulaire());
$('btn-annuler').addEventListener('click', () => dialogue.close());

formulaire.addEventListener('submit', async (e) => {
  e.preventDefault();
  const s = lireFormulaire();
  if (!s.date) return erreur('Indique la date du service.');
  if (!s.prise || !s.fin) return erreur('Indique la prise et la fin de service.');
  if (s.coupure && (!s.prise2 || !s.fin2)) return erreur('Indique les horaires de la 2e partie, ou décoche « Service avec coupure ».');

  const doublon = donnees.services.find((x) => x.date === s.date && x.id !== serviceEnCours);
  if (doublon && !(await demander(`Un service est déjà noté le ${dateLongue(s.date)}. L'enregistrer quand même ?`, 'Enregistrer'))) return;

  if (serviceEnCours) {
    donnees.services = donnees.services.map((x) => (x.id === serviceEnCours ? { ...x, ...s } : x));
  } else {
    donnees.services.push({ id: nouvelId(), ...s });
  }
  enregistrer(donnees);
  moisAffiche = moisDe(s.date);
  dialogue.close();
  afficherServices();
  if (!$('vue-repos').hidden) afficherRepos();
  toast('Service enregistré');
});

$('btn-supprimer').addEventListener('click', async () => {
  if (!(await demander('Supprimer ce service ?', 'Supprimer', true))) return;
  donnees.services = donnees.services.filter((x) => x.id !== serviceEnCours);
  enregistrer(donnees);
  dialogue.close();
  afficherServices();
  if (!$('vue-repos').hidden) afficherRepos();
  toast('Service supprimé');
});

// ---------- Sauvegarde ----------

function noterSauvegarde() {
  donnees.derniereSauvegarde = new Date().toISOString();
  enregistrer(donnees);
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
  const texte = texteSauvegarde(donnees);
  if (navigator.share) {
    try {
      await navigator.share({ title: `Sauvegarde Mes services ${aujourdhui()}`, text: texte });
      noterSauvegarde();
      toast('Sauvegarde envoyée');
    } catch (e) {
      if (e.name !== 'AbortError') toast('Le partage a échoué. Utilise le fichier de sauvegarde.');
    }
    return;
  }
  // Pas de menu de partage (ordinateur) : on copie le texte.
  try {
    await navigator.clipboard.writeText(texte);
    noterSauvegarde();
    toast('Sauvegarde copiée : colle-la dans OneNote');
  } catch {
    telechargerFichier();
  }
});

$('btn-fichier').addEventListener('click', telechargerFichier);

async function restaurer(texte) {
  try {
    const sauvegarde = lireSauvegarde(texte);
    const n = Array.isArray(sauvegarde.services) ? sauvegarde.services.length : 0;
    if (!(await demander(`Restaurer ${n} service(s) ? Les données actuelles de ce téléphone seront remplacées.`, 'Restaurer', true))) return;
    remplacer(sauvegarde);
    donnees = charger();
    $('texte-restauration').value = '';
    afficherServices();
    toast(`${n} service(s) restauré(s)`);
  } catch (e) {
    toast(e.message || 'Restauration impossible.');
  }
}

$('btn-restaurer-texte').addEventListener('click', () => {
  const texte = $('texte-restauration').value;
  if (!texte.trim()) return toast('Colle d\'abord la note de sauvegarde.');
  restaurer(texte);
});

$('fichier-restauration').addEventListener('change', async (e) => {
  const fichier = e.target.files[0];
  if (fichier) restaurer(await fichier.text());
  e.target.value = '';
});

// ---------- Divers ----------

// Confirmation affichée dans l'application. Renvoie une promesse : true si confirmé.
function demander(message, libelle = 'Confirmer', danger = false) {
  const d = $('dialogue-confirmation');
  $('texte-confirmation').textContent = message;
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
  minuteurToast = setTimeout(() => (t.hidden = true), 3000);
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

afficherServices();
