// Fotos e pratos dos lugares (07/12/2026): várias por lugar, cada uma com um nome e se já provou (mesmas regras de
// lugares_fotos_service.py). Fotos reduzidas, guardadas neste aparelho (IndexedDB) e enviadas pro repositório privado
// (`dados/lugares_fotos/`); o computador baixa de lá, e vice-versa.
const LugaresFotos = (function () {
  const CHAVE_PEND = "dudoolife.lugaresfotos.pend", PASTA = "lugares_fotos", LADO = 1280;
  let x = null, lista = [], simples = false, preparando = Promise.resolve();   // simples: só as fotos (Guia de compras)               // lista: o que está no formulário aberto
  const iniciar = (ctx) => { x = ctx; };

  const FotosDB = (function () {
    let aberto = null;
    const abrir = () => (aberto = aberto || new Promise((ok, falha) => { const r = indexedDB.open("dudoolife-lugares", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("fotos"); r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error); }));
    const op = (modo, fn) => abrir().then((db) => new Promise((ok, falha) => { const t = db.transaction("fotos", modo), q = fn(t.objectStore("fotos")); t.oncomplete = () => ok(q && q.result); t.onerror = () => falha(t.error); }));
    return { get: (k) => op("readonly", (st) => st.get(k)), put: (k, blob) => op("readwrite", (st) => st.put(blob, k)) };
  })();
  const lerPend = () => { try { return JSON.parse(localStorage.getItem(CHAVE_PEND) || "[]"); } catch (e) { return []; } };
  const gravarPend = (l) => { try { localStorage.setItem(CHAVE_PEND, JSON.stringify(l)); } catch (e) {} };
  const paraBase64 = (blob) => new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = falha; r.readAsDataURL(blob); });

  let enviando = false;
  async function enviarPendentes() {
    if (enviando || !window.Nuvem || !Nuvem.disponivel() || !lerPend().length) return;
    enviando = true;
    try {
      for (const arq of lerPend()) {
        try {
          const blob = await FotosDB.get(arq); if (!blob) { gravarPend(lerPend().filter((n) => n !== arq)); continue; }
          await Nuvem.enviarArquivo(PASTA + "/" + arq, await paraBase64(blob), "lugar " + arq);
          gravarPend(lerPend().filter((n) => n !== arq));
        } catch (e) { break; }                                                 // sem internet/token: tenta de novo depois
      }
    } finally { enviando = false; }
  }
  window.addEventListener("online", enviarPendentes);

  const urls = new Map();
  async function hidratar() {
    for (const img of document.querySelectorAll("img[data-lfoto]")) {
      const arq = img.dataset.lfoto; if (!arq) continue;
      if (urls.has(arq)) { img.src = urls.get(arq); continue; }
      try {
        let blob = await FotosDB.get(arq);
        if (!blob && window.Nuvem && Nuvem.disponivel()) { blob = await Nuvem.baixarArquivo(PASTA + "/" + arq); if (blob) await FotosDB.put(arq, blob); }
        if (blob) { const u = URL.createObjectURL(blob); urls.set(arq, u); img.src = u; } else img.alt = "foto ainda não chegou";
      } catch (e) { img.alt = "sem foto"; }
    }
  }
  function reduzir(arquivo) {
    return new Promise((ok, falha) => {
      const url = URL.createObjectURL(arquivo), img = new Image();
      img.onload = () => {
        const f = Math.min(1, LADO / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * f)); c.height = Math.max(1, Math.round(img.height * f));
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); c.toBlob((b) => (b ? ok(b) : falha(new Error("imagem"))), "image/jpeg", 0.82);
      };
      img.onerror = () => { URL.revokeObjectURL(url); falha(new Error("imagem")); };
      img.src = url;
    });
  }

  // ------------------------------------------------------------------ dados
  const doLugar = (lugarId) => Dados.itens("lugares_fotos").filter((f) => f.lugar_id === lugarId)
    .sort((a, b) => String(a.criado_em + a.foto).localeCompare(String(b.criado_em + b.foto)));
  const limpo = (t) => String(t || "").trim().replace(/\s+/g, " ");
  // o que veio do formulário: {id, blob (foto nova), nome, provado, tirar}
  async function salvar(lugarId, linhas) {
    let tudo = true, mudou = false, ordem = 0;
    for (const l of linhas) {
      if (l.tirar) { if (l.id) mudou = Dados.remover("lugares_fotos", l.id) || mudou; continue; }
      if (l.id) {
        const atual = Dados.itens("lugares_fotos").find((f) => f.id === l.id);
        if (atual && (atual.nome !== limpo(l.nome) || atual.provado !== !!l.provado)) { Dados.atualizar("lugares_fotos", l.id, { nome: limpo(l.nome), provado: !!l.provado }); mudou = true; }
      } else if (l.blob) {
        const arquivo = `${lugarId}_${String(++ordem).padStart(2, "0")}${Dados.uid().slice(0, 8)}.jpg`;
        try { await FotosDB.put(arquivo, l.blob); } catch (e) { tudo = false; continue; }
        gravarPend(lerPend().concat(arquivo));
        Dados.adicionar("lugares_fotos", { lugar_id: lugarId, nome: limpo(l.nome), provado: !!l.provado, foto: arquivo, excluido_em: "" });
        mudou = true;
      }
    }
    if (mudou && x) { x.sincronizar("lugares_fotos"); enviarPendentes(); }
    return tudo;
  }

  // ------------------------------------------------------------------ telas
  const legenda = (f) => (f.provado ? "✓ " : "") + (f.nome || (f.provado ? "provei" : "quero provar"));
  function fichaHtml(lugarId) {
    const fotos = doLugar(lugarId); if (!fotos.length) return "";
    return `<div class="kv-ficha"><small>Fotos e pratos</small></div><div class="lf-grade">${fotos.map((f) =>
      `<button type="button" data-acao="lfoto-ver" data-id="${f.id}"><img data-lfoto="${f.foto}" alt="">${String(legenda(f)).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))}</button>`).join("")}</div>`;
  }
  // foto grande: passa o dedo para o lado e vê as outras fotos do lugar; o nome do prato fica embaixo
  const rotuloProvado = (f) => (f.provado ? "Quero provar" : "✓ Já provei");
  function ampliar(f) {
    const doGuia = Dados.itens("guia_compras").some((g) => g.id === f.lugar_id);      // foto do guia: sem "já provei"
    const fotos = doLugar(f.lugar_id), inicio = Math.max(0, fotos.findIndex((p) => p.id === f.id));
    x.abrirFolha(`<div class="lf-carrossel" id="lfCarro">${fotos.map((p, i) => `<figure><img class="rotulo-grande inteiro" data-lfoto="${x.esc(p.foto)}" alt="Foto do lugar">
        <figcaption><b>${x.esc(p.nome || "")}</b>${fotos.length > 1 ? `<small>${i + 1} de ${fotos.length}</small>` : ""}</figcaption></figure>`).join("")}</div>
      ${doGuia ? '<button class="btn p" data-acao="fechar">Fechar</button>' : `<button class="btn" id="lfMarca" data-acao="lfoto-provado" data-id="${fotos[inicio].id}">${rotuloProvado(fotos[inicio])}</button>
      <div class="duas"><button class="btn" data-acao="ver-lugar" data-id="${f.lugar_id}">Voltar</button><button class="btn p" data-acao="fechar">Fechar</button></div>`}`);
    const carro = x.$("#lfCarro"), marca = x.$("#lfMarca");
    carro.scrollLeft = inicio * carro.clientWidth;
    carro.addEventListener("scroll", () => {                               // o botão vale para a foto que está na tela
      const p = fotos[Math.round(carro.scrollLeft / (carro.clientWidth || 1))];
      if (marca && p && marca.dataset.id !== p.id) { const atual = Dados.itens("lugares_fotos").find((i) => i.id === p.id) || p; marca.dataset.id = p.id; marca.textContent = rotuloProvado(atual); }
    }, { passive: true });
    hidratar();
  }
  const guardarDigitado = () => lista.forEach((l, i) => { const n = x.$(`#lfNome${i}`), p = x.$(`#lfProvado${i}`); if (n) l.nome = n.value; if (p) l.provado = p.checked; });
  function desenharLista() {
    const alvo = x.$("#lfLista"); if (!alvo) return;
    alvo.innerHTML = lista.map((l, i) => (l.tirar ? "" : `<div class="lf-linha"><img ${l.foto ? `data-lfoto="${x.esc(l.foto)}"` : `src="${l.url}"`} alt="">
      <div ${simples ? "hidden" : ""}><input id="lfNome${i}" placeholder="Nome do prato (opcional)" value="${x.esc(l.nome || "")}" autocapitalize="sentences">
      <label class="op"><input type="checkbox" id="lfProvado${i}" ${l.provado ? "checked" : ""}> Já provei</label></div>
      <button type="button" class="link perigo" data-acao="lfoto-tirar" data-i="${i}" aria-label="Tirar esta foto" title="Tirar esta foto (vale quando salvar)">✕</button></div>`)).join("");
    hidratar();
  }
  function form(lugarId, soFotos) {
    const alvo = x.$("#lFotos"); if (!alvo) return;
    lista = lugarId ? doLugar(lugarId).map((f) => ({ id: f.id, foto: f.foto, nome: f.nome, provado: f.provado })) : [];
    preparando = Promise.resolve(); simples = !!soFotos;
    alvo.innerHTML = `<label>${simples ? "Fotos" : "Fotos e pratos"}<input id="lfArq" type="file" accept="image/*" multiple><small class="dica-campo">Uma ou várias; vale print do Instagram.</small></label><div id="lfLista"></div>`;
    const entrada = x.$("#lfArq"), minha = lista;
    entrada.addEventListener("change", () => {
      const arquivos = [...(entrada.files || [])]; entrada.value = ""; if (!arquivos.length) return;
      preparando = preparando.then(async () => {
        for (const arq of arquivos) {
          try { const blob = await reduzir(arq); guardarDigitado(); minha.push({ blob, url: URL.createObjectURL(blob), nome: "", provado: false }); }
          catch (e) { const el = x.$("#fErro"); if (el) el.textContent = "Não consegui ler uma das imagens."; }
        }
        if (minha === lista) desenharLista();
      });
    });
    desenharLista();
  }
  // espera as fotos terminarem de reduzir e devolve as linhas do formulário (null se a folha foi fechada no meio)
  async function preparadas() {
    await preparando;
    if (!x.$("#lfLista")) return null;
    guardarDigitado();
    return lista;
  }
  function acao(a, d) {
    const achar = () => Dados.itens("lugares_fotos").find((f) => f.id === d.id);
    switch (a) {
      case "lfoto-ver": { const f = achar(); if (f) ampliar(f); return true; }
      case "lfoto-provado": { const f = achar(); if (f) { const n = Dados.atualizar("lugares_fotos", f.id, { provado: !f.provado }); x.sincronizar("lugares_fotos"); ampliar(n); } return true; }
      case "lfoto-tirar": guardarDigitado(); lista[Number(d.i)].tirar = true; desenharLista(); return true;
      default: return false;
    }
  }

  return { iniciar, acao, form, preparadas, salvar, doLugar, fichaHtml, hidratar, enviarPendentes };
})();
