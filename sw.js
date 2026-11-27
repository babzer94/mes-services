// Fait fonctionner l'application sans connexion. Changer VERSION à chaque mise à jour
// pour que les téléphones récupèrent les nouveaux fichiers.
const VERSION = 'v5';
const FICHIERS = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'js/app.js',
  'js/calcul.js',
  'js/decompte.js',
  'js/feries.js',
  'js/format.js',
  'js/ocr.js',
  'js/pdf.js',
  'js/planning.js',
  'js/pretraitement.js',
  'js/sauvegarde.js',
  'js/stockage.js',
  'vendor/jspdf.umd.min.js',
  'vendor/jspdf.plugin.autotable.min.js',
  'icones/icone-192.png',
  'icones/icone-512.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' : on ignore le cache HTTP (10 min sur GitHub Pages) pour ne pas mélanger
  // anciens et nouveaux fichiers dans la nouvelle version.
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((c) => c !== VERSION).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

// L'outil de lecture des captures (vendor/tesseract, ~9 Mo) n'est pas préchargé :
// il est mis en cache au premier import du planning.

// Réseau d'abord (pour avoir les mises à jour), cache si pas de connexion.
// La page d'accueil sert de secours seulement pour une page : jamais pour un script
// ou un fichier, sinon un fichier absent hors ligne recevrait du HTML.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((reponse) => {
        if (reponse.ok) {
          const copie = reponse.clone();
          caches.open(VERSION).then((c) => c.put(e.request, copie));
        }
        return reponse;
      })
      .catch(() =>
        caches.match(e.request).then((r) => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))
      )
  );
});
