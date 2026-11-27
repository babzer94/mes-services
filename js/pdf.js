// PDF du mois : page 1 relevé personnel (heures et minutes),
// page 2 format décompte (heures en centièmes) pour comparer avec l'entreprise.

import {
  recapMois, soldeHeuresSup, feriesCompteur, DEBUT_COMPTEUR_FERIES, soldeConges, dureeService, estReposTravaille,
  estFerieTravaille, formatDuree, formatCentiemes, DUREE_REFERENCE,
} from './calcul.js';
import { lignesDecompte } from './decompte.js';
import { nomMois, dateCourte } from './format.js';
import { nomFerie } from './feries.js';

const VENDOR = new URL('../vendor/', import.meta.url).href;
const JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const VERT = [15, 110, 100];

// Les polices du PDF ne connaissent que le jeu de caractères WinAnsi (le latin courant).
// Un seul caractère hors de ce jeu (flèche, emoji…) rendrait toute la ligne illisible :
// on le remplace avant d'écrire.
const SPECIAUX_WINANSI = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const REMPLACEMENTS = { '→': '->', '←': '<-', '⇒': '=>', '−': '-', '‐': '-', '‑': '-', '✓': 'v', '✔': 'v', '×': 'x', '\t': ' ' };
export function winAnsi(texte) {
  return [...String(texte ?? '')]
    .map((c) => {
      if (REMPLACEMENTS[c]) return REMPLACEMENTS[c];
      const code = c.codePointAt(0);
      if (c === '\n' || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || SPECIAUX_WINANSI.includes(c)) return c;
      return '';
    })
    .join('');
}

// Options communes à tous les tableaux : texte nettoyé, lignes jamais coupées entre deux pages.
const TABLEAU = {
  rowPageBreak: 'avoid',
  didParseCell: (d) => { d.cell.text = d.cell.text.map(winAnsi); },
};

// 450 -> "07:30" ; -30 -> "-00:30"
function hhmm(minutes) {
  const a = Math.abs(minutes);
  return `${minutes < 0 ? '-' : ''}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

function chargerScript(src) {
  return new Promise((ok, echec) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = ok;
    s.onerror = () => echec(new Error('Impossible de préparer le PDF. Vérifie la connexion internet.'));
    document.head.append(s);
  });
}

async function chargerJsPDF() {
  if (!window.jspdf) await chargerScript(VENDOR + 'jspdf.umd.min.js');
  if (!window.jspdf.jsPDF.API.autoTable) await chargerScript(VENDOR + 'jspdf.plugin.autotable.min.js');
  return window.jspdf.jsPDF;
}

function jourDate(date) {
  const [a, m, j] = date.split('-').map(Number);
  return `${JOURS[new Date(a, m - 1, j).getDay()]} ${String(j).padStart(2, '0')}/${String(m).padStart(2, '0')}/${a}`;
}

function texteprevu(p) {
  if (!p) return '';
  if (p.type === 'repos') return 'Repos (RH)';
  return [p.code, p.prise && p.fin ? `${p.prise}-${p.fin}` : ''].filter(Boolean).join(' ');
}

function horaires(s) {
  const h = `${s.prise || '?'}-${s.fin || '?'}`;
  return s.coupure ? `${h} / ${s.prise2 || '?'}-${s.fin2 || '?'}` : h;
}

function titre(doc, texte, sousTitre) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...VERT);
  doc.text(winAnsi(texte), 14, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(winAnsi(sousTitre), 14, 22);
  doc.setTextColor(0);
}

function pageReleve(doc, donnees, mois) {
  const r = recapMois(donnees, mois);
  const annee = mois.slice(0, 4);
  // Compteur des fériés (depuis son début) jusqu'à la fin du mois du relevé.
  const feries = feriesCompteur(`${mois}-31`);
  const hs = donnees.soldeHS;
  const solde = soldeConges(donnees);
  const planning = donnees.planning || {};

  titre(doc, `Mes services - ${nomMois(mois)}`, `Relevé personnel, édité le ${new Date().toLocaleDateString('fr-FR')}. Durées en heures et minutes.`);

  const resume = [
    ['Heures en plus du mois', `${formatDuree(r.minutesEnPlus)}  (services ${formatDuree(r.minutesServices)}, ajouts/retraits ${formatDuree(r.minutesAjustements)}, TS ${formatDuree(r.minutesTS)})`],
    ['Solde heures sup', `${formatDuree(soldeHeuresSup(donnees))}${hs ? `  (${formatDuree(hs.minutes)} au ${dateCourte(hs.date)} selon l'appli RATP, plus ce qui est noté après)` : ''}`],
    ['Jours travaillés', String(r.joursTravailles)],
    ['Repos travaillés', r.reposTravailles.length ? `${r.reposTravailles.length} : ${r.reposTravailles.map((s) => dateCourte(s.date)).join(', ')}` : '0'],
    ['Jours fériés du mois', r.feries.length ? `${r.feries.length} (${formatDuree(r.feries.length * DUREE_REFERENCE)}) : ${r.feries.map((d) => `${dateCourte(d)} ${nomFerie(d)}`).join(', ')}` : '0'],
    [`Compteur jours fériés à fin ${nomMois(mois).split(' ')[0].toLowerCase()} (depuis le ${dateCourte(DEBUT_COMPTEUR_FERIES)}/${DEBUT_COMPTEUR_FERIES.slice(0, 4)})`, `${feries.length} (${formatDuree(feries.length * DUREE_REFERENCE)})`],
    ['CA posés ce mois', r.conges.length ? `${r.conges.length} : ${r.conges.map((x) => dateCourte(x.date)).join(', ')}` : '0'],
    ['TS posés ce mois', r.ts.length ? `${r.ts.length} (${formatDuree(r.minutesTS)}) : ${r.ts.map((x) => dateCourte(x.date)).join(', ')}` : '0'],
    ['Solde de congés annuels', solde === null ? 'non renseigné' : `${solde} jour(s)`],
  ];
  doc.autoTable({
    ...TABLEAU,
    startY: 27, body: resume, theme: 'plain', styles: { fontSize: 9, cellPadding: 1.2 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 52 } },
  });

  const lignes = [
    ...r.services.map((s, i) => {
      const remarques = [
        estReposTravaille(s, planning) && 'Repos travaillé',
        estFerieTravaille(s.date) && `Férié (${nomFerie(s.date)})`,
        s.coupure && 'Coupure',
        [s.voiture && `Voit. ${s.voiture}`, s.coquille && `Coq. ${s.coquille}`].filter(Boolean).join(' '),
      ].filter(Boolean).join(', ');
      const d = dureeService(s);
      // Les minutes en plus sont celles de la journée : affichées sur le dernier service du jour.
      const dernierDuJour = r.services[i + 1]?.date !== s.date;
      const plus = dernierDuJour ? r.parJour.get(s.date) : 0;
      return [s.date, jourDate(s.date), texteprevu(planning[s.date]), s.numeroService || '', horaires(s), d === null ? '' : formatDuree(d), plus ? `+${formatDuree(plus)}` : '', remarques];
    }),
    ...r.conges.map((x) => [x.date, jourDate(x.date), texteprevu(planning[x.date]), 'CONGÉ (CA)', '', '', '', '']),
    ...r.ts.map((x) => [x.date, jourDate(x.date), texteprevu(planning[x.date]), 'TS', '', '', `-${formatDuree(DUREE_REFERENCE)}`, '']),
  ].sort((a, b) => a[0].localeCompare(b[0])).map((l) => l.slice(1));

  doc.autoTable({
    ...TABLEAU,
    startY: doc.lastAutoTable.finalY + 4,
    head: [['Date', 'Prévu', 'Service effectué', 'Horaires', 'Durée', 'En plus', 'Remarques']],
    body: lignes.length ? lignes : [['Aucun service ce mois-ci', '', '', '', '', '', '']],
    styles: { fontSize: 8, cellPadding: 1.3 },
    columnStyles: { 0: { cellWidth: 25 } },
    headStyles: { fillColor: VERT },
  });

  if (r.ajustements.length) {
    doc.autoTable({
      ...TABLEAU,
      startY: doc.lastAutoTable.finalY + 4,
      head: [['Ajouts et retraits de minutes', 'Durée', 'Motif']],
      body: r.ajustements.map((a) => [jourDate(a.date), `${a.minutes > 0 ? '+' : ''}${formatDuree(a.minutes)}`, a.motif || '']),
      styles: { fontSize: 8, cellPadding: 1.3 },
      headStyles: { fillColor: VERT },
    });
  }

  // Notes du mois : sur autant de pages que nécessaire.
  const note = (donnees.notes || {})[mois];
  if (note && note.trim()) {
    let y = doc.lastAutoTable.finalY + 8;
    if (y > 270) { doc.addPage('a4', 'portrait'); y = 20; }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Notes du mois', 14, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    y += 6;
    for (const ligne of doc.splitTextToSize(winAnsi(note.trim()), 180)) {
      if (y > 285) { doc.addPage('a4', 'portrait'); y = 20; }
      doc.text(ligne, 14, y);
      y += 4.5;
    }
  }
}

function pageDecompte(doc, donnees, mois) {
  const { lignes, totaux } = lignesDecompte(donnees, mois);
  titre(doc, `Format décompte - ${nomMois(mois)}`, 'Heures en centièmes, comme sur le décompte de l\'entreprise (7h22 = 07,37). Les lignes 27, 62, 91 et 180 donnent la prime articulé.');

  const c = (min) => (min ? formatCentiemes(min) : '');
  const n = (v) => (v ? String(v) : '');
  const corps = lignes.map((l) => [
    jourDate(l.date), l.effectue, l.prevu, l.debut, l.fin, c(l.tte), c(l.nuit), n(l.deuxFois),
    n(l.samedi), n(l.dimanche), c(l.articule), n(l.ferie), c(l.ts), n(l.jtrav),
  ]);
  const ligneTotal = (f) => ['Total', '', '', '', '', f(totaux.tte), f(totaux.nuit), n(totaux.deuxFois), n(totaux.samedi), n(totaux.dimanche), f(totaux.articule), n(totaux.ferie), f(totaux.ts), n(totaux.jtrav)];
  const hm = (min) => (min ? hhmm(min) : '');

  doc.autoTable({
    ...TABLEAU,
    startY: 27,
    head: [['Jour  Date', 'Service effectué', 'Prévu', 'Début', 'Fin', 'TTE', 'Nuit', 'Serv 2 fois', 'P samedi', 'P Dim', 'P articulé', 'Férié', 'TS', 'Jtrav']],
    body: corps,
    foot: [ligneTotal(c), ligneTotal(hm)],
    styles: { fontSize: 7, cellPadding: 0.9, halign: 'center' },
    columnStyles: { 0: { halign: 'left', cellWidth: 26 }, 1: { halign: 'left' }, 2: { halign: 'left' } },
    headStyles: { fillColor: VERT, fontSize: 7 },
    footStyles: { fillColor: [230, 240, 238], textColor: 0, fontStyle: 'bold' },
    didParseCell: (d) => {
      TABLEAU.didParseCell(d);
      if (d.section === 'body' && lignes[d.row.index].date && new Date(lignes[d.row.index].date + 'T12:00').getDay() === 0) {
        d.cell.styles.fillColor = [225, 225, 225];
      }
    },
  });
}

export async function telechargerPdfMois(donnees, mois) {
  const JsPDF = await chargerJsPDF();
  const doc = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pageReleve(doc, donnees, mois);
  doc.addPage('a4', 'landscape');
  pageDecompte(doc, donnees, mois);
  doc.save(`mes-services-${mois}.pdf`);
}
