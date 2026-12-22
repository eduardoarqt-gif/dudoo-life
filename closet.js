// Closet (22/12/2026) — a vista principal do Guarda-roupa: cenário, peças penduradas, gavetas e o espelho com o look.
// Um componente só para o iPhone (guarda_roupa.js) e o computador (closet_desktop.html, janela aberta pelo app). Ele não grava nada:
// lê e age pelo `host` { base, dados(), foto(arq), usar(ids), salvarLook(pecas, fotoUrl), editarPeca(id), novaPeca(), editarLook(id), organizar(), sair(), provar(pedido) }.
// `provar` é opcional: veste a pessoa com as peças escolhidas por IA (rota medida do servidor) e devolve a URL da imagem.
// Cenário e peças neutras (pwa/img/closet) são desenhos próprios; a peça sem foto é pintada com a cor cadastrada.
const Closet = (function () {
  const CIMA = ["camisa", "camiseta", "polo", "moletom", "casaco"], BAIXO = ["calca", "bermuda"];
  const POR_LADO = { cima: 6, baixo: 5 };
  // a ordem importa: o nome mais específico vem antes ("azul-marinho" é marinho, "verde-escuro" não é verde)
  const CORES = [["off", "#e9e3d3"], ["marinho", "#2b3654"], ["grafite", "#4b4b4f"], ["chumbo", "#4b4b4f"], ["oliva", "#7d7a57"], ["militar", "#5e6146"], ["salvia", "#8d9480"], ["verde-escuro", "#1f3a34"], ["verde escuro", "#1f3a34"],
    ["azul-claro", "#a9c3da"], ["azul claro", "#a9c3da"], ["cinza-claro", "#c3c2bc"], ["cinza claro", "#c3c2bc"], ["jeans", "#46597a"], ["vinho", "#6b3138"], ["bordo", "#6b2430"], ["terracota", "#c97f55"], ["caramelo", "#c5955f"], ["caqui", "#b9a274"], ["areia", "#d9c9a6"], ["bege", "#d8c39a"], ["creme", "#ebe0c6"], ["marfim", "#ece4d0"],
    ["pret", "#2c2b2d"], ["branc", "#f3f0ea"], ["cinz", "#96918b"], ["marrom", "#6e4a33"], ["amarel", "#ecd98c"], ["laranj", "#d9793f"], ["vermelh", "#a3322f"], ["rosa", "#edc6c4"], ["rose", "#ecd0c4"], ["rox", "#5b3f72"], ["lilas", "#b8a3cc"], ["verde", "#4d6b4e"], ["azul", "#3f5f93"], ["dourad", "#c9a45a"]];
  const semAcento = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  function corHex(cor) { const t = semAcento(cor), c = CORES.find(([k]) => t.includes(k)); return c ? c[1] : "#b8aea2"; }
  const slot = (r) => (CIMA.includes(r.categoria) ? "cima" : BAIXO.includes(r.categoria) ? "baixo" : r.categoria === "calcado" ? "calcado" : "gaveta");
  // desenho neutro que representa a peça sem foto
  function desenho(r) {
    const n = semAcento(r.nome);
    if (r.categoria === "calcado") return /bota|coturno/.test(n) ? "bota" : /tenis|sneaker/.test(n) ? "tenis" : "sapato";
    if (BAIXO.includes(r.categoria)) return n.includes("jeans") ? "jeans" : "calca";
    if (r.categoria === "moletom") return "tricot";
    if (r.categoria === "camisa" || r.categoria === "casaco") return "camisa";
    return "camiseta";
  }
  // a última página recua para continuar cheia (o varal nunca fica com uma peça só)
  function pagina(lista, pag, por) { const total = Math.max(1, Math.ceil(lista.length / por)), p = ((pag % total) + total) % total; const de = Math.max(0, Math.min(p * por, lista.length - por)); return { itens: lista.slice(de, de + por), pag: p, total }; }
  // look salvo que tem exatamente a parte de cima e a de baixo escolhidas (o calçado só desempata)
  function acharLook(looks, sel) {
    if (!sel.cima || !sel.baixo) return null;
    const serve = looks.filter((l) => (l.pecas || []).includes(sel.cima) && (l.pecas || []).includes(sel.baixo));
    return serve.find((l) => sel.calcado && l.pecas.includes(sel.calcado)) || serve[0] || null;
  }
  // que peça do look vai em cada fatia (casaco vence a camiseta que está por baixo)
  function selecaoDoLook(look, roupas) {
    const sel = { cima: null, baixo: null, calcado: null };
    ((look && look.pecas) || []).forEach((id) => { const r = roupas.find((i) => i.id === id), s = r && slot(r); if (s in sel && (!sel[s] || r.categoria === "casaco")) sel[s] = id; });
    return sel;
  }
  // foto de camisa aberta (mangas esticadas): colunas onde fica o corpo; null se a peça já está "pendurada"
  function colunasDoCorpo(alturas, w, h) {
    const max = Math.max(...alturas); if (!max || w / h < 1.12) return null;
    let a = 0, b = w - 1; while (a < b && alturas[a] < max * 0.72) a++; while (b > a && alturas[b] < max * 0.72) b--;
    return b - a > w * 0.25 && (a > w * 0.06 || w - 1 - b > w * 0.06) ? [a, b] : null;
  }

  // ---- prova virtual: combinação nova (ex.: calça de um look com a camisa de outro) vestida em você pela IA
  const PAPEL = { cima: "TOP", baixo: "BOTTOM", calcado: "SHOES" };
  const chaveDaProva = (s, dentro) => [s.cima, s.baixo, s.calcado].map((x) => x || "-").join("|") + (dentro && s.cima && s.baixo ? "|dentro" : "");
  // foto de referência de uma peça: a foto dela mesma ou a de um look seu em que ela aparece
  function referenciaDaPeca(r, looks) {
    if (r.arquivo) return { arq: r.arquivo, propria: true };
    const l = looks.filter((k) => k.arquivo && (k.pecas || []).includes(r.id)).sort((a, b) => (a.pecas || []).length - (b.pecas || []).length)[0];
    return l ? { arq: l.arquivo, propria: false } : null;
  }
  // { refs: [arquivos na ordem das imagens 2, 3…], instrucao } ou { erro }
  function montarProva(sel, roupas, looks, dentro) {
    const refs = [], linhas = [];
    for (const s of ["cima", "baixo", "calcado"]) {
      const r = sel[s] && roupas.find((i) => i.id === sel[s]); if (!r) continue;
      const nome = String(r.nome || "garment") + (r.cor ? " (" + r.cor + ")" : ""), ref = referenciaDaPeca(r, looks);
      if (!ref) { linhas.push("- " + PAPEL[s] + ": " + nome + " (no reference image: build it from this description)."); continue; }
      let n = refs.indexOf(ref.arq); if (n < 0) { refs.push(ref.arq); n = refs.length - 1; }
      linhas.push("- " + PAPEL[s] + ": " + nome + (ref.propria ? " — image " + (n + 2) + " shows this garment." : " — worn by the person in image " + (n + 2) + "; copy ONLY this item."));
    }
    if (!sel.cima && !sel.baixo) return { erro: "Escolha uma camisa e uma calça para provar." };
    if (!refs.length) return { erro: "Essas peças não têm nenhuma foto para a IA copiar. Cadastre a foto de uma delas." };
    const pes = sel.calcado ? "" : "\nShoes: leave the feet bare, exactly as in image 1.";
    const caimento = !(sel.cima && sel.baixo) ? "" : dentro ? "\nWear the TOP neatly TUCKED INTO the BOTTOM so the waistband is fully visible, with NO belt, even if a reference image shows otherwise." : "\nWear the TOP untucked, hanging over the waistband, even if a reference image shows otherwise.";
    return { refs, instrucao: "Photorealistic virtual try-on edit. Image 1 is the person (base photo). KEEP EXACTLY his face, hair, beard, skin tone, body proportions, pose, framing and plain background from image 1. " +
      "Dress him in the garments below. When a reference image shows a person wearing several items, copy ONLY the item named, never that person, pose, phone or background.\n" + linhas.join("\n") + pes + caimento +
      "\nRespect the exact color, fabric, pattern and cut of every garment, with natural fit, folds and lighting consistent with image 1. No phone in his hands, no extra accessories, no text or watermark. Show the full body, same framing as image 1." };
  }

  const CSS = `
.closet{position:fixed;inset:0;z-index:19;background:#2a150c;overflow:hidden;color:#33251b;font-family:-apple-system,"Segoe UI",system-ui,sans-serif;--papel:#fbf7f0;--serifa:"Didot","Bodoni 72","Playfair Display",Georgia,serif;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.closet *{box-sizing:border-box}.closet button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;width:auto;min-width:0;touch-action:manipulation}
.closet .cl-janela{position:absolute;inset:0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}.closet .cl-janela::-webkit-scrollbar{display:none}
.closet .cl-cena{position:relative;height:max(100vh,56.25vw);height:max(100dvh,56.25vw);width:max(177.78vh,100vw);width:max(177.78dvh,100vw);margin-top:calc((100vh - max(100vh,56.25vw))/2);background-size:100% 100%;transform-origin:50% 48%;transition:transform .9s cubic-bezier(.6,0,.2,1);container-type:size}
.closet .cl-peca{position:absolute;top:14.75%;transform-origin:50% 0;transform:translateX(-50%) perspective(260cqw) rotateY(var(--g));transition:transform .55s cubic-bezier(.3,.8,.3,1);filter:drop-shadow(.7cqw .5cqw .5cqw rgba(45,20,8,.42))}
.closet .cl-peca img{display:block;width:100%;height:auto;pointer-events:none}.closet .cl-peca .cl-cab{position:absolute;left:0;top:0}.closet .cl-peca .cl-roupa{position:relative}
.closet .cl-peca.frente{transform:translateX(-50%) perspective(260cqw) translateZ(8cqw) rotateY(0deg);z-index:30!important}.closet .cl-peca.bermuda .cl-roupa{clip-path:inset(0 0 52% 0)}
.closet button:focus-visible{outline:2px solid #fff;outline-offset:3px;border-radius:6px}
.closet .cl-ok{position:absolute;top:11.4%;width:22px;height:22px;margin-left:-11px;border-radius:50%;background:var(--papel);display:grid;place-items:center;font-size:12px;font-style:normal;box-shadow:0 2px 8px #0005;z-index:31;pointer-events:none}
.closet .cl-sap{position:absolute;filter:drop-shadow(0 .35cqw .3cqw rgba(50,25,10,.45))}.closet .cl-sap img{display:block;width:100%;pointer-events:none}.closet .cl-sap img+img{position:absolute;left:12%;bottom:-6%;z-index:1}.closet .cl-sap .cl-ok{top:-26px;left:50%}
.closet .cl-etq{position:absolute;z-index:40;background:var(--papel);padding:9px 16px 10px;border-radius:3px;box-shadow:0 8px 28px #0006;text-align:center;transform:translate(-50%,-50%);white-space:nowrap;max-width:280px}
.closet .cl-etq b{display:block;font:400 19px/1.15 var(--serifa);overflow:hidden;text-overflow:ellipsis}.closet .cl-etq span{font-size:12px;opacity:.75}.closet [hidden]{display:none!important}
.closet .cl-gaveta{position:absolute;top:74.6%;height:16.8%;width:15.3%}.closet .cl-gaveta span{position:absolute;left:0;right:0;top:56%;text-align:center;font-size:clamp(8px,.78cqw,13px);letter-spacing:.24em;color:#e9c690;text-shadow:0 1px 1px #0009}
.closet .cl-seta{position:absolute;top:57.5%;width:44px;height:44px;margin-left:-22px;font-size:26px;color:#5a3b25;background:#fbf7f0d9;border-radius:50%;z-index:32}
.closet .cl-espelho{position:absolute;left:39.75%;width:20.5%;top:15.7%;height:75.9%;overflow:hidden;border-radius:10.25cqw 10.25cqw 0 0/18.2cqh 18.2cqh 0 0}
.closet .cl-espelho .cl-eu{position:absolute;left:50%;bottom:4%;height:80%;max-width:none;transform:translateX(-50%);animation:clSurge .6s}.closet .cl-espelho .cl-eu.cheia{inset:0;width:100%;height:100%;object-fit:cover;transform:none}
@keyframes clSurge{from{opacity:0}}@keyframes clSobe{from{transform:translateY(100%)}}
.closet .cl-chao{position:absolute;left:20%;right:16%;height:5%;top:90%;background:radial-gradient(closest-side,#2d150a99,#2d150a00)}
.closet .cl-veste{position:absolute;left:50%;transform:translateX(-50%);filter:drop-shadow(0 .4cqw .6cqw #2d150a55)}.closet .cl-veste img{display:block;width:100%}.closet .cl-veste.bermuda img{clip-path:inset(0 0 52% 0)}
.closet .cl-provar{position:absolute;z-index:41;left:39.75%;width:20.5%;top:85.2%;display:flex;justify-content:center}.closet .cl-provar button{min-height:40px;padding:0 18px;border-radius:99px;background:linear-gradient(#e2b872,#b98a45);color:#2d1a0c;font-size:clamp(11px,1.15cqw,15px);font-weight:600;box-shadow:0 4px 16px #0006}
.closet .cl-provando{position:absolute;inset:0;display:grid;place-items:center;text-align:center;font:italic 400 22px var(--serifa);color:#fff;text-shadow:0 1px 10px #000;background:linear-gradient(110deg,#0000 30%,#ffffff40 50%,#0000 70%) 0 0/250% 100%,#0007;animation:clBrilha 1.6s linear infinite}
@keyframes clBrilha{to{background-position:-150% 0,0 0}}
.closet .cl-brilho{position:absolute;inset:0;background:linear-gradient(115deg,#fff0 30%,#ffffff1c 42%,#fff0 50%),linear-gradient(#ffd9a31c,#fff0 40%);pointer-events:none}
.closet .cl-pilula{position:absolute;bottom:calc(20px + env(safe-area-inset-bottom));z-index:60;min-height:44px;padding:0 20px;border-radius:99px;background:#fbf7f0e6;font-size:14px;box-shadow:0 4px 18px #0004}
.closet .cl-todas{left:20px}.closet .cl-meu{right:20px}
.closet .cl-look{position:absolute;z-index:60;bottom:calc(20px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;align-items:center;color:#fff;text-shadow:0 1px 10px #000,0 0 3px #0009}
.closet .cl-look em{font:italic 400 27px/44px var(--serifa);min-width:210px;max-width:46vw;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.closet .cl-look button{width:44px;height:44px;font-size:28px}
.closet .cl-topo{position:absolute;z-index:60;top:calc(8px + env(safe-area-inset-top));left:10px;right:14px;display:flex;align-items:center;justify-content:space-between;color:#fff;text-shadow:0 1px 8px #000a}.closet .cl-topo button{min-height:44px;padding:0 10px;font-size:15px}.closet .cl-topo .cl-sair{font:400 23px var(--serifa)}
.closet .cl-veu{position:absolute;inset:0;background:#0006;z-index:70}
.closet .cl-folha{position:absolute;z-index:80;left:0;right:0;bottom:0;margin:auto;max-width:760px;max-height:78%;overflow:auto;background:var(--papel);border-radius:22px 22px 0 0;padding:20px 20px calc(24px + env(safe-area-inset-bottom));animation:clSobe .4s cubic-bezier(.3,.8,.3,1);overscroll-behavior:contain}
.closet .cl-folha h2{font:italic 400 25px var(--serifa);margin:0 44px 14px 0;color:inherit}.closet .cl-folha .cl-x{position:absolute;right:12px;top:12px;width:44px;height:44px;font-size:24px}
.closet .cl-filtros{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}.closet .cl-filtros button{min-height:38px;padding:0 14px;border-radius:19px;background:#e4d8c6;color:#33251b;font-size:13px}.closet .cl-filtros button.s{background:#33251b;color:#fbf7f0}
.closet .cl-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px}.closet .cl-grade button{background:#efe6d9;border-radius:14px;padding:12px 8px;text-align:center;font-size:12px}.closet .cl-grade button.s{outline:2px solid #a8713c}
.closet .cl-grade img{height:130px;max-width:100%;object-fit:contain;display:block;margin:0 auto 8px}.closet .cl-grade b{display:block;font:400 16px var(--serifa);overflow:hidden;text-overflow:ellipsis}
.closet .cl-acoes{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}.closet .cl-acoes button{flex:1 1 140px;min-height:46px;border-radius:12px;background:#33251b;color:#fbf7f0;font-size:15px}.closet .cl-acoes button.leve{background:#e4d8c6;color:#33251b}
.closet .cl-aviso{position:absolute;z-index:90;left:50%;top:calc(64px + env(safe-area-inset-top));transform:translateX(-50%);background:#33251bf0;color:#fbf7f0;padding:10px 18px;border-radius:99px;font-size:14px;white-space:nowrap}
@media(max-width:700px){.closet .cl-provar{top:calc(100cqh - 176px - env(safe-area-inset-bottom))}.closet .cl-look{bottom:calc(76px + env(safe-area-inset-bottom))}.closet .cl-look em{font-size:25px;min-width:190px}}
@media(prefers-reduced-motion:reduce){.closet *{transition:none!important;animation:none!important}}`;

  const provas = new Map();                                                  // prova pronta por combinação (a mesma combinação não gasta de novo)
  let provando = "", host = null, raiz = null, sel = { cima: null, baixo: null, calcado: null }, pag = { cima: 0, baixo: 0 }, perto = false, lookAtual = null, vez = 0, tempoAviso = 0, folhaAberta = null, marca = "", filtro = "tudo", porDentro = false, ocasiaoDoLook = "tudo";
  const chaveAtual = () => chaveDaProva(sel, porDentro);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const q = (s) => raiz.querySelector(s);
  const dados = () => { const d = host.dados(); return { roupas: d.roupas || [], looks: d.looks || [] }; };
  const porCriacao = (a, b) => String(a.criado_em || "").localeCompare(String(b.criado_em || "")) || semAcento(a.nome).localeCompare(semAcento(b.nome));
  const doSlot = (roupas, s) => roupas.filter((r) => slot(r) === s).sort((a, b) => (b.favorito ? 1 : 0) - (a.favorito ? 1 : 0) || porCriacao(a, b));
  const listaLooks = (looks) => looks.slice().sort(porCriacao);
  const nomeDaMarca = (r) => r.marca || "Sem marca";

  // ------------------------------------------------------------------ imagens das peças
  const imagens = new Map(), prontas = new Map();
  function carregar(url) {
    if (!imagens.has(url)) imagens.set(url, new Promise((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { imagens.delete(url); falha(new Error(url)); }; i.src = url; }));
    return imagens.get(url);
  }
  const paraUrl = (c) => new Promise((ok, falha) => c.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : falha(new Error("imagem"))), "image/png"));
  const tela = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  async function pintar(tipo, hex) {
    const img = await carregar(`${host.base}${tipo}.webp`), c = tela(img.naturalWidth, img.naturalHeight), k = c.getContext("2d");
    k.drawImage(img, 0, 0); k.globalCompositeOperation = "multiply"; k.fillStyle = hex; k.fillRect(0, 0, c.width, c.height);
    k.globalCompositeOperation = "destination-in"; k.drawImage(img, 0, 0); k.globalCompositeOperation = "source-over";
    if (["tenis", "sapato", "bota"].includes(tipo)) k.drawImage(await carregar(`${host.base}${tipo}-sola.webp`), 0, 0);
    return paraUrl(c);
  }
  // foto recortada → moldura do cabide (as mangas abertas descem ao lado do corpo)
  async function pendurar(url, s) {
    const img = await carregar(url), f = Math.min(1, 700 / Math.max(img.naturalWidth, img.naturalHeight)), a = tela(img.naturalWidth * f, img.naturalHeight * f), ka = a.getContext("2d", { willReadFrequently: true });
    ka.drawImage(img, 0, 0, a.width, a.height);
    const w = a.width, h = a.height, px = ka.getImageData(0, 0, w, h).data, cheio = (x, y) => px[(y * w + x) * 4 + 3] > 40, alt = new Array(w).fill(0);
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (cheio(x, y)) { alt[x]++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) throw new Error("vazia");
    const L = s === "baixo" ? 372 : 520, topo = s === "baixo" ? 86 : 78, cw = x1 - x0 + 1, ch = y1 - y0 + 1;
    const corpo = s === "cima" ? colunasDoCorpo(alt.slice(x0, x1 + 1), cw, ch) : null, bw = corpo ? corpo[1] - corpo[0] + 1 : cw;
    const e = Math.min((corpo ? 330 : s === "baixo" ? 300 : 440) / bw, 760 / ch), c = tela(L, topo + ch * e + 30), k = c.getContext("2d");
    if (!corpo) { k.drawImage(a, x0, y0, cw, ch, (L - cw * e) / 2, topo, cw * e, ch * e); return paraUrl(c); }
    const esq = (L - bw * e) / 2, dir = esq + bw * e;
    for (const lado of [-1, 1]) {                                              // manga: gira em volta do ombro até quase a vertical
      const sx = lado < 0 ? x0 : x0 + corpo[1] - 2, sw = lado < 0 ? corpo[0] + 2 : cw - corpo[1] + 2; if (sw < 8) continue;
      const junta = lado < 0 ? sx + sw : sx; let jy = y1, somaX = 0, somaY = 0, n = 0;
      for (let y = y0; y <= y1; y++) for (let x = sx; x < sx + sw && x < w; x++) if (cheio(x, y)) { somaX += x; somaY += y; n++; if (Math.abs(x - junta) < 4 && y < jy) jy = y; }
      if (!n) continue;
      const oy = jy + ch * 0.09, ang = Math.atan2(somaY / n - oy, Math.abs(somaX / n - junta)), giro = (Math.PI * 0.44 - ang) * (lado < 0 ? -1 : 1);
      k.save(); k.translate(lado < 0 ? esq + 14 : dir - 14, topo + (oy - y0) * e); k.rotate(giro); k.drawImage(a, sx, y0, sw, ch, (sx - junta) * e, (y0 - oy) * e, sw * e, ch * e); k.restore();
    }
    k.shadowColor = "rgba(30,15,5,.4)"; k.shadowBlur = 10; k.drawImage(a, x0 + corpo[0], y0, bw, ch, esq, topo, bw * e, ch * e);
    return paraUrl(c);
  }
  // { url, foto }: foto = veio de uma foto da peça (não do desenho)
  async function prepararPeca(r, s, esquecer) {
    if (r.arquivo) {
      try { const u = await host.foto(r.arquivo); if (u) return { url: s === "cima" || s === "baixo" ? await pendurar(u, s) : u, foto: true }; } catch (e) { /* segue com o desenho */ }
      esquecer();                                                              // a foto ainda não chegou: tenta de novo no próximo desenho da tela
    }
    return s === "gaveta" ? { url: "", foto: false } : { url: await pintar(desenho(r), corHex(r.cor)), foto: false };
  }
  function imagemDaPeca(r) {
    const chave = [r.id, r.arquivo || "", corHex(r.cor), desenho(r)].join("|"), esquecer = () => prontas.delete(chave);
    if (!prontas.has(chave)) prontas.set(chave, prepararPeca(r, slot(r), esquecer).catch(() => { esquecer(); return { url: "", foto: false }; }));
    return prontas.get(chave);
  }
  const por = (img, r) => imagemDaPeca(r).then((i) => { if (i.url) img.src = i.url; else img.remove(); });

  // ------------------------------------------------------------------ cena
  const GAVETAS = [["acessorios", "Acessórios", 0.4], ["looks", "Looks", 15.9], ["sapatos", "Sapatos", 68.9], ["favoritos", "Favoritos", 84.4]];
  function montar(h, alvo, antesDe) {
    host = h; if (raiz) { atualizar(); return; }
    if (!document.getElementById("closet-css")) { const st = document.createElement("style"); st.id = "closet-css"; st.textContent = CSS; document.head.appendChild(st); }
    raiz = document.createElement("div"); raiz.className = "closet";
    raiz.innerHTML = `<div class="cl-janela"><div class="cl-cena" style="background-image:url('${host.base}cena.webp')"><button class="cl-espelho" data-cl="zoom" aria-label="Espelho: aproximar ou afastar" title="Aproximar ou afastar o espelho"></button><div class="cl-pecas"></div>
      ${GAVETAS.map(([k, n, x]) => `<button class="cl-gaveta" data-cl="gaveta" data-k="${k}" style="left:${x}%" aria-label="Abrir a gaveta ${n}" title="Abrir a gaveta ${n}"><span>${n.toUpperCase()}</span></button>`).join("")}
      <button class="cl-etq" data-cl="ver-peca" title="Abrir o cadastro desta peça" hidden></button><div class="cl-provar" hidden><button data-cl="provar" title="A IA veste você com estas peças (cerca de US$ 0,07 por prova)">✦ Vestir em mim</button></div></div></div>
      <div class="cl-topo"><button class="cl-sair" data-cl="sair" title="Voltar">${host.sair ? "‹ " : ""}Closet</button><button data-cl="organizar" title="Lista de peças, looks, provador e malas">Organizar</button></div>
      <button class="cl-pilula cl-todas" data-cl="todas" title="Ver todas as peças">Todas as peças</button><button class="cl-pilula cl-meu" data-cl="meu" title="Peças do look, registrar uso e salvar">Meu look</button>
      <div class="cl-look"><button data-cl="ant" aria-label="Look anterior" title="Look anterior">‹</button><em aria-live="polite"></em><button data-cl="prox" aria-label="Próximo look" title="Próximo look">›</button></div>`;
    (alvo || document.body).insertBefore(raiz, antesDe || null);
    raiz.addEventListener("click", clique);
    raiz.addEventListener("pointerover", (e) => { const p = e.pointerType === "mouse" && e.target.closest(".cl-peca"); if (p) focar(p.dataset.id); });
    window.addEventListener("resize", aoMudarTamanho); document.addEventListener("keydown", tecla);
    const { roupas, looks } = dados(), lista = listaLooks(looks), l = lista.find((i) => i.id === lookAtual) || lista.find((i) => i.arquivo) || lista[0];
    if (l) usarLook(l, roupas); else sel = { cima: (doSlot(roupas, "cima")[0] || {}).id || null, baixo: (doSlot(roupas, "baixo")[0] || {}).id || null, calcado: null };
    pintarTudo(); centro("instant"); requestAnimationFrame(() => raiz && centro("instant"));
  }
  function desmontar() {
    if (!raiz) return;
    window.removeEventListener("resize", aoMudarTamanho); document.removeEventListener("keydown", tecla); raiz.remove(); raiz = null; perto = false; folhaAberta = null;
  }
  const aoMudarTamanho = () => centro("instant");
  function centro(modo) { q(".cl-janela").scrollTo({ left: (q(".cl-cena").offsetWidth - raiz.clientWidth) / 2, behavior: modo || "smooth" }); }
  function atualizar() {                                                       // dados mudaram (edição, sincronização): redesenha só se for preciso
    if (!raiz) return;
    const { roupas, looks } = dados(); if (assinatura(roupas, looks) === marca) return;
    Object.keys(sel).forEach((s) => { if (sel[s] && !roupas.some((r) => r.id === sel[s])) sel[s] = null; });
    pintarTudo(); if (folhaAberta) folhaAberta();
  }
  function usarLook(l, roupas) { lookAtual = l.id; sel = selecaoDoLook(l, roupas); irPara("cima", roupas); irPara("baixo", roupas); }
  function irPara(s, roupas) { const i = doSlot(roupas, s).findIndex((r) => r.id === sel[s]); if (i >= 0) pag[s] = Math.floor(i / POR_LADO[s]); }
  function botao(classe, dadosCl, titulo) { const b = document.createElement("button"); b.className = classe; Object.assign(b.dataset, dadosCl); b.title = titulo; b.setAttribute("aria-label", titulo); return b; }
  function visto(esquerda) { const i = document.createElement("i"); i.className = "cl-ok"; i.textContent = "✓"; if (esquerda) i.style.left = esquerda; return i; }
  function semTexto() { const i = new Image(); i.alt = ""; return i; }

  // carimbo de hora mudando sozinho (sincronização) não é motivo para redesenhar
  const assinatura = (roupas, looks) => JSON.stringify([roupas, looks], (k, v) => (k === "atualizado_em" ? undefined : v));
  function pintarTudo() {
    const { roupas, looks } = dados(); marca = assinatura(roupas, looks);
    const caixa = q(".cl-pecas"); caixa.textContent = ""; q(".cl-etq").hidden = true;
    for (const s of ["cima", "baixo"]) {
      const p = pagina(doSlot(roupas, s), pag[s], POR_LADO[s]), cx = s === "cima" ? 15.8 : 83.2, passo = s === "cima" ? 4 : 5.3; pag[s] = p.pag;
      p.itens.forEach((r, i) => {
        const x = cx + (i - (p.itens.length - 1) / 2) * passo, b = botao("cl-peca" + (r.categoria === "bermuda" ? " bermuda" : ""), { cl: "peca", id: r.id, x }, r.nome), cab = semTexto(), roupa = semTexto();
        b.style.cssText = `left:${x}%;width:${s === "cima" ? 12.7 : 9.6}%;z-index:${i + 1};--g:${s === "cima" ? -50 : 44}deg`;
        roupa.className = "cl-roupa"; cab.className = "cl-cab"; cab.src = `${host.base}${s === "cima" ? "cabide" : "cabide-calca"}.webp`;
        if (s === "cima") b.append(cab, roupa); else b.append(roupa, cab);     // na calça as presilhas ficam na frente
        por(roupa, r); caixa.append(b); if (sel[s] === r.id) caixa.append(visto(x + "%"));
      });
      if (p.total > 1) [-1, 1].forEach((d) => { const b = botao("cl-seta", { cl: "pag", s, k: d }, d < 0 ? "Peças anteriores" : "Mais peças"); b.textContent = d < 0 ? "‹" : "›"; b.style.left = cx + d * 9.6 + "%"; caixa.append(b); });
    }
    const pares = doSlot(roupas, "calcado"), i = pares.findIndex((r) => r.id === sel.calcado); if (i > 3) pares.unshift(pares.splice(i, 1)[0]);
    pares.slice(0, 4).forEach((r, k) => {
      const b = botao("cl-sap", { cl: "peca", id: r.id }, r.nome), a = semTexto(), c = semTexto(); b.style.cssText = `left:${[5, 17, 72, 84][k]}%;width:7.4%;bottom:29.2%`; b.append(a);
      imagemDaPeca(r).then((im) => { if (im.url) a.src = im.url; if (im.url && !im.foto) { c.src = im.url; a.after(c); } });   // o desenho é um pé só: repete para formar o par
      if (sel.calcado === r.id) b.append(visto()); caixa.append(b);
    });
    espelho(roupas, looks);
  }
  async function espelho(roupas, looks) {
    const eu = ++vez, igual = (l) => JSON.stringify(selecaoDoLook(l, roupas)) === JSON.stringify(sel), look = looks.find((l) => l.id === lookAtual && igual(l)) || acharLook(looks, sel);
    lookAtual = look ? look.id : null; q(".cl-look em").textContent = look ? look.nome : sel.cima || sel.baixo ? "Look novo" : "Escolha uma peça";
    let url = null;
    const chave = chaveAtual(), combinacaoNova = !look && !!(sel.cima && sel.baixo), podeProvar = !!(sel.cima && sel.baixo);   // look salvo também pode ser vestido em você (sem o celular da foto original)
    if (podeProvar) await recuperarProva(chave);
    if (eu !== vez || !raiz) return;
    const pronta = podeProvar && provas.get(chave);
    if (look && look.arquivo) { try { url = await host.foto(look.arquivo); if (url) await carregar(url); } catch (x) { url = null; } }
    if (eu !== vez || !raiz) return;
    q(".cl-provar").hidden = !(host.provar && podeProvar && !pronta && !provando);                                           // o usuário já trocou de look enquanto a foto chegava
    const e = q(".cl-espelho"), chao = document.createElement("i"), brilho = document.createElement("i"); chao.className = "cl-chao"; brilho.className = "cl-brilho"; e.textContent = ""; e.append(chao);
    if (pronta) { const im = new Image(); im.src = pronta; im.alt = "Você com esta combinação"; im.className = "cl-eu cheia"; e.append(im); if (combinacaoNova) q(".cl-look em").textContent = "Prova nova"; }
    else if (url) { const im = new Image(); im.src = url; im.alt = "Você com o look " + look.nome; im.className = "cl-eu" + (/\.jpe?g$/i.test(look.arquivo) ? " cheia" : ""); e.append(im); }
    else for (const s of ["calcado", "baixo", "cima"]) {                       // sem foto do look: as próprias peças, na posição do corpo
      const r = roupas.find((i) => i.id === sel[s]); if (!r) continue;
      const d = document.createElement("div"), im = new Image(); im.alt = r.nome; d.className = "cl-veste" + (r.categoria === "bermuda" ? " bermuda" : "");
      d.style.cssText = s === "cima" ? "width:62%;top:9%" : s === "baixo" ? "width:46%;top:35%" : "width:34%;bottom:4%"; d.append(im); por(im, r); e.append(d);
    }
    e.append(brilho);
    if (provando && provando === chave) { const v = document.createElement("div"); v.className = "cl-provando"; v.textContent = "Provando…"; e.append(v); }
    const lista = listaLooks(looks), i = look ? lista.findIndex((l) => l.id === look.id) : -1;                     // deixa os vizinhos prontos: a seta troca na hora
    if (i >= 0) [i + 1, i - 1].forEach((k) => { const v = lista[(k + lista.length) % lista.length]; if (v && v.arquivo) Promise.resolve(host.foto(v.arquivo)).then((u) => u && carregar(u)).catch(() => {}); });
  }
  function focar(id) {
    const et = q(".cl-etq"), r = id && dados().roupas.find((i) => i.id === id), pecas = [...raiz.querySelectorAll(".cl-peca")], el = r && pecas.find((p) => p.dataset.id === id);
    pecas.forEach((p) => p.classList.toggle("frente", p === el)); if (!el) { et.hidden = true; return; }
    et.innerHTML = `<b>${esc(nomeDaMarca(r))}</b><span>${esc(r.nome)}</span>`; et.dataset.id = id; et.style.left = Math.max(5, Math.min(95, Number(el.dataset.x))) + "%";
    et.style.top = r.categoria === "bermuda" ? "43%" : slot(r) === "cima" ? "47%" : "60%"; et.hidden = false;
  }
  function escolher(id) {
    const { roupas } = dados(), r = roupas.find((i) => i.id === id), s = r && slot(r); if (!r) return; if (!(s in sel)) { host.editarPeca(id); return; }
    sel[s] = s === "calcado" && sel[s] === id ? null : id; if (s !== "calcado") irPara(s, roupas); pintarTudo(); if (s !== "calcado") focar(id);
  }
  function andar(d) {
    const { roupas, looks } = dados(), l = listaLooks(looks); if (!l.length) return; const i = l.findIndex((k) => k.id === lookAtual);
    usarLook(l[i < 0 ? (d > 0 ? 0 : l.length - 1) : (i + d + l.length) % l.length], roupas); pintarTudo();
  }
  function zoom(v) { perto = v; const cel = raiz.clientWidth < 700; q(".cl-cena").style.transform = v ? `scale(${cel ? 1.18 : 1.32})` : ""; if (v && cel) centro(); }
  function avisar(t, ms) {
    raiz.querySelectorAll(".cl-aviso").forEach((a) => a.remove()); const a = document.createElement("div"); a.className = "cl-aviso"; a.setAttribute("role", "status"); a.textContent = t; raiz.append(a);
    clearTimeout(tempoAviso); tempoAviso = setTimeout(() => a.remove(), ms || 2600);
  }

  // ------------------------------------------------------------------ folhas (todas as peças, gavetas, meu look)
  const tirarFolha = () => raiz.querySelectorAll(".cl-veu,.cl-folha").forEach((e) => e.remove());
  function fecharFolha() { folhaAberta = null; tirarFolha(); }
  function folha(titulo, cartoes, vazio, acoes, filtros) {
    const antes = raiz.querySelector(".cl-folha"), rolagem = antes && antes.getAttribute("aria-label") === titulo ? antes.scrollTop : null;   // mesma folha redesenhada: não volta ao topo
    tirarFolha(); const veu = document.createElement("div"), f = document.createElement("section");
    veu.className = "cl-veu"; veu.dataset.cl = "fechar"; f.className = "cl-folha"; f.setAttribute("role", "dialog"); f.setAttribute("aria-label", titulo);
    f.innerHTML = `<button class="cl-x" data-cl="fechar" aria-label="Fechar">×</button><h2>${esc(titulo)}</h2>${filtros || ""}${cartoes.length ? "" : `<p>${esc(vazio)}</p>`}<div class="cl-grade"></div>${acoes ? `<div class="cl-acoes">${acoes}</div>` : ""}`;
    const g = f.querySelector(".cl-grade");
    cartoes.forEach((c) => { const b = document.createElement("button"), im = semTexto(); b.dataset.cl = c.acao; b.dataset.id = c.id; if (c.sel) b.className = "s"; b.append(im); b.insertAdjacentHTML("beforeend", `<b>${esc(c.t)}</b>${esc(c.s)}`); g.append(b); c.img(im); });
    if (rolagem !== null) f.style.animation = "none";
    raiz.append(veu, f);
    if (rolagem !== null) f.scrollTop = rolagem;
  }
  const cartao = (acao) => (r) => ({ acao, id: r.id, t: nomeDaMarca(r), s: r.nome, sel: Object.values(sel).includes(r.id), img: (im) => por(im, r) });
  const NOVA = '<button data-cl="nova">+ Peça</button>';
  const OCASIOES = { trabalho: "Trabalho", social: "Social / jantar", casual: "Casual", academia: "Academia", praia: "Praia", festa: "Festa", sair: "Sair", passeio: "Passeio", viagem: "Viagem" };   // igual a guarda_roupa.js
  const FILTROS = [["tudo", "Tudo", "Mostrar todas as peças"], ["cima", "Parte de cima", "Camisas, camisetas, polos, moletons e casacos"], ["baixo", "Parte de baixo", "Calças e bermudas"], ["calcado", "Sapatos", "Calçados"], ["gaveta", "Acessórios", "Bonés e outros acessórios"]];
  function abrirTodas() {
    folhaAberta = abrirTodas; const { roupas } = dados(), lista = (filtro === "tudo" ? ["cima", "baixo", "calcado", "gaveta"] : [filtro]).flatMap((s) => doSlot(roupas, s));
    const chips = `<div class="cl-filtros">${FILTROS.map(([k, n, dica]) => `<button data-cl="filtro" data-k="${k}"${filtro === k ? ' class="s" aria-pressed="true"' : ""} title="${dica}">${n}</button>`).join("")}</div>`;
    folha("Todas as peças", lista.map(cartao("escolher")), filtro === "tudo" ? "Nenhuma peça ainda." : "Nada nesse filtro.", NOVA, chips);
  }
  function abrirMeu() {
    folhaAberta = abrirMeu; const { roupas, looks } = dados(), look = looks.find((l) => l.id === lookAtual), ps = Object.values(sel).map((id) => roupas.find((r) => r.id === id)).filter(Boolean);
    folha(look ? look.nome : "Look novo", ps.map(cartao("ver-peca")), "Toque numa peça do closet para começar.", ps.length ? `<button data-cl="usar">Usei hoje</button>${look ? '<button class="leve" data-cl="editar-look">Editar look e foto</button>' : '<button class="leve" data-cl="salvar">' + (provas.has(chaveAtual()) ? "Salvar look com esta foto" : "Salvar look") + '</button>'}${host.provar && sel.cima && sel.baixo ? '<button class="leve" data-cl="provar" title="Escolher camisa solta ou por dentro e ver em você">Vestir em mim</button>' : ""}` : "");
  }
  // "Vestir em mim": mostra quais peças vão ser vestidas (as marcadas no closet) e só então gasta a prova
  function abrirProva() {
    folhaAberta = abrirProva; const { roupas } = dados(), ps = Object.values(sel).map((id) => roupas.find((r) => r.id === id)).filter(Boolean), chave = chaveAtual();
    const modo = sel.cima && sel.baixo ? `<div class="cl-filtros">${[["0", "Camisa solta", "A parte de cima fica por fora da calça"], ["1", "Por dentro, sem cinto", "A parte de cima vai por dentro da calça, sem cinto"]].map(([k, n, dica]) => `<button data-cl="caimento" data-k="${k}"${porDentro === (k === "1") ? ' class="s" aria-pressed="true"' : ""} title="${dica}">${n}</button>`).join("")}</div>` : "";
    folha("Vestir em mim: estas peças", ps.map((r) => Object.assign(cartao("nada")(r), { sel: false })), "Escolha uma camisa e uma calça no closet.",
      `<button data-cl="provar-ok">${provas.has(chave) ? "Ver a prova pronta (sem custo)" : "Vestir agora (cerca de US$ 0,07)"}</button><button class="leve" data-cl="todas">Trocar peças</button>`, modo);
  }
  function fotoDoLook(l, im) { if (!l.arquivo) { im.remove(); return; } Promise.resolve(host.foto(l.arquivo)).then((u) => { if (u) im.src = u; else im.remove(); }).catch(() => im.remove()); }
  function abrirGaveta(k) {
    folhaAberta = () => abrirGaveta(k); const { roupas, looks } = dados();
    if (k === "looks") {
      const lista = listaLooks(looks).filter((l) => ocasiaoDoLook === "tudo" || (l.ocasioes || []).includes(ocasiaoDoLook));
      const chips = `<div class="cl-filtros">${[["tudo", "Todos"], ...Object.entries(OCASIOES)].map(([o, n]) => `<button data-cl="filtro-look" data-k="${o}"${ocasiaoDoLook === o ? ' class="s" aria-pressed="true"' : ""} title="${o === "tudo" ? "Mostrar todos os looks" : "Looks marcados como " + n}">${n}</button>`).join("")}</div>`;
      folha("Looks", lista.map((l) => ({ acao: "abrir-look", id: l.id, t: l.nome, s: (l.ocasioes || []).map((o) => OCASIOES[o]).filter(Boolean).join(" · "), sel: l.id === lookAtual, img: (im) => fotoDoLook(l, im) })), ocasiaoDoLook === "tudo" ? "Nenhum look salvo ainda." : "Nenhum look marcado assim. Abra um look, toque em Meu look e em Editar.", "", chips); return;
    }
    const lista = k === "sapatos" ? doSlot(roupas, "calcado") : k === "favoritos" ? roupas.filter((r) => r.favorito) : doSlot(roupas, "gaveta");
    folha(GAVETAS.find((g) => g[0] === k)[1], lista.map(cartao("escolher")), k === "favoritos" ? "Marque uma peça como favorita e ela aparece aqui." : "Gaveta vazia.", k === "favoritos" ? "" : NOVA);
  }
  // prova já feita antes (guardada pelo aparelho): volta sem gastar de novo
  async function recuperarProva(chave) {
    const arq = ((host.dados() || {}).provas || {})[chave];
    if (!arq || provas.has(chave)) return;
    try { const u = await host.foto(arq); if (u) provas.set(chave, u); } catch (e) { /* sem a imagem: cobra de novo */ }
  }
  async function provar() {
    if (!host.provar || provando) return;
    const { roupas, looks } = dados(), pedido = montarProva(sel, roupas, looks, porDentro), chave = chaveAtual();
    if (pedido.erro) { avisar(pedido.erro, 9000); return; }
    await recuperarProva(chave);
    if (provas.has(chave)) { espelho(roupas, looks); return; }             // essa versão já foi provada: não paga de novo
    provando = chave; espelho(roupas, looks);
    try { const url = await host.provar(pedido); provas.set(chave, url); if (host.guardarProva) Promise.resolve(host.guardarProva(chave, url)).catch(() => {}); }
    catch (e) { avisar((e && e.message) || "Não consegui provar agora.", 9000); }
    provando = ""; if (raiz) { const d = dados(); espelho(d.roupas, d.looks); }
  }
  const idsDoLook = () => { const { looks } = dados(), l = looks.find((i) => i.id === lookAtual); return l ? l.pecas.slice() : Object.values(sel).filter(Boolean); };
  function clique(ev) {
    ev.stopPropagation(); const b = ev.target.closest("[data-cl]"); if (!b) { focar(null); return; } const d = b.dataset;
    switch (d.cl) {
      case "zoom": zoom(!perto); break;
      case "peca": escolher(d.id); break;
      case "escolher": fecharFolha(); escolher(d.id); break;
      case "ver-peca": fecharFolha(); host.editarPeca(d.id); break;
      case "pag": pag[d.s] += Number(d.k); pintarTudo(); break;
      case "ant": andar(-1); break;
      case "prox": andar(1); break;
      case "todas": abrirTodas(); break;
      case "filtro": filtro = d.k; abrirTodas(); raiz.querySelector(".cl-folha").scrollTop = 0; break;
      case "meu": abrirMeu(); break;
      case "gaveta": abrirGaveta(d.k); break;
      case "abrir-look": { const { roupas, looks } = dados(), l = looks.find((i) => i.id === d.id); fecharFolha(); if (l) { usarLook(l, roupas); pintarTudo(); centro(); } break; }
      case "usar": fecharFolha(); Promise.resolve(host.usar(idsDoLook())).then(() => { atualizar(); avisar("Uso de hoje registrado"); }).catch(() => avisar("Não consegui registrar")); break;
      case "salvar": fecharFolha(); host.salvarLook(idsDoLook(), provas.get(chaveAtual()) || null); break;
      case "provar": abrirProva(); break;
      case "provar-ok": fecharFolha(); provar(); break;
      case "caimento": porDentro = d.k === "1"; recuperarProva(chaveAtual()).then(() => { if (raiz && folhaAberta === abrirProva) abrirProva(); espelho(dados().roupas, dados().looks); }); break;
      case "filtro-look": ocasiaoDoLook = d.k; abrirGaveta("looks"); raiz.querySelector(".cl-folha").scrollTop = 0; break;
      case "nada": break;
      case "editar-look": fecharFolha(); if (lookAtual) host.editarLook(lookAtual); break;
      case "nova": fecharFolha(); host.novaPeca(); break;
      case "fechar": fecharFolha(); break;
      case "organizar": host.organizar(); break;
      case "sair": if (host.sair) host.sair(); break;
    }
  }
  function tecla(e) {
    if (!raiz || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || "")) return;
    if (e.key === "Escape") { if (folhaAberta) fecharFolha(); else zoom(false); } else if (!folhaAberta && e.key === "ArrowLeft") andar(-1); else if (!folhaAberta && e.key === "ArrowRight") andar(1);
  }

  return { OCASIOES, montarProva, chaveDaProva, montar, atualizar, desmontar, aberto: () => !!raiz, corHex, desenho, pagina, acharLook, selecaoDoLook, colunasDoCorpo, slot };
})();
