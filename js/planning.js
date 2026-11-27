// Transforme le texte lu sur les captures de « Mon Planning » en jours de planning.
// Fonctions pures (testées) : la lecture des images elle-même est dans ocr.js.
// Principe : ne jamais deviner en silence. Tout ce qui est douteux porte une alerte,
// et l'utilisateur vérifie avant d'enregistrer.

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
// Noms de mois sans accents (le texte est comparé sans accents : « dècembre » = « decembre »).
const MOIS = [
  ['janv', 1], ['fev', 2], ['mars', 3], ['avr', 4], ['mai', 5], ['juin', 6],
  ['juil', 7], ['aout', 8], ['sept', 9], ['oct', 10], ['nov', 11], ['dec', 12],
];

// Le jour : « lundi 23 », « lundi23 ». Chiffres parfois lus l, I ou O.
const RE_JOUR = /(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s*([0-9lIO]{1,2})(?![0-9])/i;
const RE_MOIS = new RegExp(`\\b(${MOIS.map(([m]) => m).join('|')})`, 'i');
// Horaires : il faut au moins un séparateur d'heure (« 05:30 12:18 ») ou un tiret
// (« 0552 — 13:34 ») : « 027 101 » n'est pas un horaire.
const RE_HORAIRES = [
  /(\d{1,2})\s*[:h.]\s*(\d{2})\s*[—–\-_~=]*\s*(\d{1,2})\s*[:h.]?\s*(\d{2})/,
  /(\d{1,2})\s*[:h.]?\s*(\d{2})\s*[—–\-~=]+\s*(\d{1,2})\s*[:h.]?\s*(\d{2})/,
];
// Code de service : « 16_062 101 ». Le « _ » est parfois lu comme un espace, le 0 comme un O.
const RE_SERVICE = /(\d{1,3})\s*[_\s]\s*([0-9Oo]{3})\s*([A-Z0-9][A-Z0-9oO]{2})/i;
const RE_REPOS = /\bR\s?H\s*[8B3]{3}\b/i;
const RE_AUTRE = /\b(DDD|D\s?\d)\s*(\d{3})\b/i;

const p2 = (n) => String(n).padStart(2, '0');
const sansAccents = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '');

// Alertes graves : le jour est décoché par défaut dans l'écran de vérification.
export const ALERTE_GRAVE = ['Date impossible', 'Mois illisible : choisis la bonne date'];

function heure(h, m) {
  const hh = Number(h);
  const mm = Number(m);
  return hh <= 23 && mm <= 59 ? `${p2(hh)}:${p2(mm)}` : null;
}

function iso(d) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

function versDate(isoDate) {
  const [a, m, j] = isoDate.split('-').map(Number);
  return new Date(a, m - 1, j);
}

// Les captures ne montrent pas l'année : on prend l'année où le jour de la semaine
// correspond, la plus proche de la date d'import.
export function deduireAnnee(mois, jour, nomJour, reference) {
  const base = reference.getFullYear();
  const candidats = [base - 1, base, base + 1].map((a) => new Date(a, mois - 1, jour));
  // Seulement les dates qui existent vraiment (le 29 février 2027 n'existe pas : new Date
  // le transformerait en 1er mars).
  const reelles = candidats.filter((d) => d.getMonth() === mois - 1);
  const valides = reelles.filter((d) => !nomJour || JOURS[d.getDay()] === nomJour);
  const liste = valides.length ? valides : reelles.length ? reelles : candidats;
  liste.sort((a, b) => Math.abs(a - reference) - Math.abs(b - reference));
  return { annee: liste[0].getFullYear(), jourCoherent: valides.length > 0, dateExiste: reelles.length > 0 };
}

// Lit le contenu d'une case (code, horaires) dans un morceau de texte.
function lireContenu(jp, texte) {
  const s = RE_SERVICE.exec(texte);
  const repos = !s && RE_REPOS.test(texte);
  const a = !s && !repos ? RE_AUTRE.exec(texte) : null;
  if (s || repos || a) {
    if (jp.type) {
      // Un deuxième contenu dans la même case : la date du jour suivant n'a sans doute
      // pas été lue. On n'attribue plus rien à ce jour.
      jp.doublon = true;
      jp.ferme = true;
      return;
    }
    if (s) {
      // Dans la dernière partie du code, un « o » lu à la place d'un zéro (Yo2 -> Y02).
      const fin = s[3].toUpperCase().replace(/(?<=.)O/g, '0');
      jp.type = 'service';
      jp.code = `${Number(s[1])}_${s[2].replace(/o/gi, '0')} ${fin}`;
      texte = texte.replace(s[0], ' ');
    } else if (repos) {
      jp.type = 'repos';
      jp.code = 'RH 888';
    } else {
      jp.type = 'autre';
      jp.code = `${a[1].replace(/\s/g, '').toUpperCase()} ${a[2]}`;
      texte = texte.replace(a[0], ' ');
    }
  }
  if (jp.type && jp.type !== 'repos' && !jp.prise && !jp.ferme) {
    for (const re of RE_HORAIRES) {
      const h = re.exec(texte);
      if (h) {
        jp.prise = heure(h[1], h[2]);
        jp.fin = heure(h[3], h[4]);
        break;
      }
    }
  }
}

function numeroJour(brut) {
  return Number(brut.replace(/[lI]/g, '1').replace(/O/g, '0'));
}

// Un « 8 » collé au chiffre et lu comme une lettre : « lundi2s » -> 28.
function huitColle(texte, match) {
  const suivant = texte[match.index + match[0].length];
  return match[2].length === 1 && /[sSB]/.test(suivant || '') ? `${match[2]}8` : match[2];
}

// lignes : [{ texte, y }] dans l'ordre de lecture d'une capture.
// Renvoie [{ date, type, code, prise, fin, alertes }].
export function analyserCapture(lignes, reference = new Date()) {
  const jours = [];
  let courant = null;
  for (const { texte } of [...lignes].sort((a, b) => a.y - b.y)) {
    // « rn » est souvent lu à la place de « m » (rnardi, dirnanche).
    let reste = sansAccents(texte).replace(/rn/g, 'm');
    const j = RE_JOUR.exec(reste);
    if (j) {
      courant = { nomJour: j[1].toLowerCase(), jour: numeroJour(huitColle(reste, j)), mois: null, type: null, code: '', prise: null, fin: null };
      jours.push(courant);
      reste = reste.replace(j[0], ' ');
    }
    if (!courant) continue; // haut de la capture : case coupée sans date
    if (!courant.mois) {
      const m = RE_MOIS.exec(reste);
      if (m) {
        courant.mois = MOIS.find(([nom]) => nom === m[1].toLowerCase())[1];
        reste = reste.replace(m[0], ' ');
      }
    }
    lireContenu(courant, reste);
  }

  // Un mois illisible : on reprend celui du jour lisible le plus proche (les jours se suivent).
  // Sans aucun mois lisible dans la capture, le jour est gardé avec une alerte grave.
  const lisibles = jours.filter((j) => j.mois);
  jours.forEach((j, i) => {
    if (j.mois) return;
    let voisin = null;
    let distance = Infinity;
    for (const v of lisibles) {
      const d = Math.abs(jours.indexOf(v) - i);
      if (d < distance) { voisin = v; distance = d; }
    }
    if (voisin) {
      const avant = jours.indexOf(voisin) < i;
      let mois = voisin.mois + (avant && j.jour < voisin.jour ? 1 : 0) - (!avant && j.jour > voisin.jour ? 1 : 0);
      if (mois === 13) mois = 1;
      if (mois === 0) mois = 12;
      j.mois = mois;
      j.moisDevine = true;
    } else {
      j.mois = reference.getMonth() + 1;
      j.moisIllisible = true;
    }
  });

  // Numéro du jour illisible : on ne peut pas placer ce jour, mais on le signale sur le suivant.
  jours.forEach((j, i) => {
    if (!(j.jour >= 1 && j.jour <= 31) && jours[i + 1]) jours[i + 1].precedentIllisible = true;
  });

  const resultats = jours
    .filter((j) => j.mois && j.jour >= 1 && j.jour <= 31)
    .map((j) => {
      const { annee, jourCoherent, dateExiste } = deduireAnnee(j.mois, j.jour, j.nomJour, reference);
      const date = `${annee}-${p2(j.mois)}-${p2(j.jour)}`;
      const alertes = [];
      if (!dateExiste) alertes.push('Date impossible');
      else if (!jourCoherent) alertes.push('Jour de la semaine incohérent');
      if (Math.abs(versDate(date) - reference) > 75 * 86400000) alertes.push('Date éloignée : vérifie le jour, le mois et l\'année');
      if (j.moisIllisible) alertes.push('Mois illisible : choisis la bonne date');
      if (j.moisDevine) alertes.push('Mois mal lu : vérifie la date');
      if (j.precedentIllisible) alertes.push('Le jour juste avant celui-ci est illisible : vérifie la capture');
      if (j.doublon) alertes.push('Deux contenus lus pour ce jour : un jour manque peut-être juste après');
      if (!j.type) alertes.push('Contenu non reconnu');
      if (j.type === 'service' && (!j.prise || !j.fin)) alertes.push('Horaires manquants');
      return { date, type: j.type || 'autre', code: j.code, prise: j.prise || '', fin: j.fin || '', alertes };
    });

  // Sur « Mon Planning », les jours se suivent : un saut ou un retour en arrière veut dire
  // qu'un jour a été perdu ou mal lu.
  for (let i = 1; i < resultats.length; i++) {
    const attendu = versDate(resultats[i - 1].date);
    attendu.setDate(attendu.getDate() + 1);
    const ecart = Math.round((versDate(resultats[i].date) - attendu) / 86400000);
    if (ecart > 0 && ecart <= 31) resultats[i].alertes.push(`Jour(s) manquant(s) avant ce jour : à partir du ${iso(attendu).split('-').reverse().slice(0, 2).join('/')}`);
    else if (ecart !== 0) resultats[i].alertes.push('Ne suit pas le jour précédent de la capture : vérifie la date');
  }
  return resultats;
}

// Réunit plusieurs captures : un même jour vu deux fois garde la version la plus complète,
// et signale si les lectures ne disent pas la même chose (même avec 3 captures ou plus).
const CONFLIT = 'Lu différemment sur deux captures';
export function fusionner(listes) {
  const parDate = new Map();
  const conflits = new Map(); // date -> messages
  const alertesPropres = (j) => j.alertes.filter((a) => !a.startsWith(CONFLIT));
  const score = (j) => (j.type ? 1 : 0) + (j.code ? 1 : 0) + (j.prise && j.fin ? 2 : 0) - alertesPropres(j).length;
  const resume = (j) => [j.code || j.type, j.prise && j.fin ? `${j.prise}-${j.fin}` : ''].filter(Boolean).join(' ');
  const differents = (a, b) =>
    a.type !== b.type || a.code !== b.code || (a.prise && b.prise && a.prise !== b.prise) || (a.fin && b.fin && a.fin !== b.fin);
  for (const j of listes.flat()) {
    const existant = parDate.get(j.date);
    if (!existant) {
      parDate.set(j.date, j);
      continue;
    }
    const garde = score(j) > score(existant) ? j : existant;
    const autre = garde === j ? existant : j;
    if (differents(existant, j)) {
      const liste = conflits.get(j.date) || new Set();
      liste.add(resume(autre) || 'vide');
      conflits.set(j.date, liste);
    }
    parDate.set(j.date, garde);
  }
  return [...parDate.values()]
    .map((j) => {
      const autres = [...(conflits.get(j.date) || [])].filter((r) => r !== resume(j));
      const alertes = alertesPropres(j);
      if (autres.length) alertes.push(`${CONFLIT} (autre lecture : ${autres.join(' / ')})`);
      return { ...j, alertes };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
