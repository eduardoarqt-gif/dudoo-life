// Service worker: guarda a "casca" do app para abrir offline. Os dados não passam por aqui.
const VERSAO = "dudoolife-v156";
const CASCA = ["./", "index.html", "styles.css", "app.js", "dados.js", "sync.js", "github.js", "trava.js", "ferramentas.js", "aniversario.js", "garagem3d.js", "vendor/three.min.js", "vendor/GLTFLoader.js", "vendor/OrbitControls.js", "img/abertura1.jpg", "img/abertura2.jpg", "img/abertura3.jpg", "img/abertura4.jpg", "assistente.js", "pessoal.js", "abastecimentos.js", "exames.js", "financas.js", "rateio.js", "rateio_tela.js", "treino.js", "precos.js", "fundos.js", "closet.js", "guarda_roupa.js", "img/closet/cena.webp", "img/closet/cabide.webp", "img/closet/cabide-calca.webp", "img/closet/camisa.webp", "img/closet/camiseta.webp", "img/closet/tricot.webp", "img/closet/jeans.webp", "img/closet/calca.webp", "img/closet/tenis.webp", "img/closet/tenis-sola.webp", "img/closet/sapato.webp", "img/closet/sapato-sola.webp", "img/closet/bota.webp", "img/closet/bota-sola.webp", "vinhos.js", "lugares_fotos.js", "ordenar.js", "mapa_core.js", "geo_paises.json", "config.js", "mascaras.js", "manifest.webmanifest", "icon.svg", "icon-180.png"];

// 11/12/2026: sempre pergunta ao servidor se há versão nova (o GitHub Pages deixa o navegador guardar o index.html por 10 min).
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(CASCA.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;   // Graph/Google Fonts: direto da rede
  e.respondWith(
    fetch(e.request, { cache: "no-cache" }).then((r) => { const c = r.clone(); caches.open(VERSAO).then((x) => x.put(e.request, c)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html", { ignoreSearch: true })))   // 15/12/2026: o index pede app.js?v=..., a casca guarda app.js; sem ignoreSearch o offline dava tela branca
  );
});
