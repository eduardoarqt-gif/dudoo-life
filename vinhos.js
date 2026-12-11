// Vinhos (28/11/2026): os vinhos que você gosta, com foto do rótulo, valor e estrelas (mesmas regras de vinhos_service.py).
// Fotos: guardadas neste aparelho (IndexedDB própria) e enviadas pro repositório privado (`dados/vinhos_fotos/`); o computador baixa de lá.
(function () {
  const TELAS = ["vinhos"], CHAVE_PEND = "dudoolife.vinhos.pend", PASTA = "vinhos_fotos", LADO = 1280;
  let x = null, filtro = "tudo", busca = "", foto = null, preparando = null;      // foto: null = não mexeu · "" = tirar · Blob = nova
  const iniciar = (ctx) => { x = ctx; };

  // ------------------------------------------------------------------ fotos
  const FotosDB = (function () {
    let aberto = null;
    const abrir = () => (aberto = aberto || new Promise((ok, falha) => { const r = indexedDB.open("dudoolife-vinhos", 1);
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
          await Nuvem.enviarArquivo(PASTA + "/" + arq, await paraBase64(blob), "vinho " + arq);
          gravarPend(lerPend().filter((n) => n !== arq));
        } catch (e) { break; }                                                 // sem internet/token: tenta de novo depois
      }
    } finally { enviando = false; }
  }
  if (typeof window !== "undefined" && window.addEventListener) window.addEventListener("online", enviarPendentes);

  const urls = new Map();                                                      // arquivo -> endereço local (não recria a cada desenho)
  async function hidratar() {
    if (typeof document === "undefined" || !document.querySelectorAll) return;
    for (const img of document.querySelectorAll("img[data-vinho]")) {
      const arq = img.dataset.vinho; if (!arq) continue;
      if (urls.has(arq)) { if (img.getAttribute("src") !== urls.get(arq)) img.src = urls.get(arq); continue; }
      try {
        let blob = await FotosDB.get(arq);
        if (!blob && window.Nuvem && Nuvem.disponivel()) { blob = await Nuvem.baixarArquivo(PASTA + "/" + arq); if (blob) await FotosDB.put(arq, blob); }
        if (blob) { const u = URL.createObjectURL(blob); urls.set(arq, u); img.src = u; } else img.alt = "foto ainda não chegou";
      } catch (e) { img.alt = "sem foto"; }
    }
  }
  // a foto escolhida, reduzida a 1280 px e em JPEG (fundo branco no lugar de transparência)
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

  // ------------------------------------------------------------------ telas
  const reais = (v) => "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const achar = (id) => Dados.itens("vinhos").find((v) => v.id === id);
  function linha(v) {
    const sub = [v.tipo ? Dados.TIPOS_VINHO[v.tipo] : "", v.marca, v.uva, v.pais, v.onde, String(v.notas || "").split(/\r?\n/)[0]].filter(Boolean).join(" · ");
    const mini = v.foto ? `<button type="button" class="rotulo-vinho" data-acao="ver-vinho" data-id="${v.id}" aria-label="Ampliar a foto" title="Ampliar a foto"><img data-vinho="${x.esc(v.foto)}" alt=""></button>`
      : '<span class="rotulo-vinho" aria-hidden="true">🍷</span>';
    return `<div class="linha-lugar ord" data-id="${v.id}"><span class="alca" aria-label="Arrastar">⠿</span>${mini}<div data-acao="editar-vinho" data-id="${v.id}" style="flex:1;cursor:pointer;min-width:0"><b>${x.esc(v.nome)}</b>
      ${sub ? `<small>${x.esc(sub)}</small>` : ""}${v.nota ? `<small class="notas-vinho" aria-label="${v.nota} estrelas">${"★".repeat(v.nota)}</small>` : ""}</div>${v.preco ? `<span class="selo">${reais(v.preco)}</span>` : ""}</div>`;
  }
  function tela() {
    const r = Dados.resumoVinhos(), itens = Dados.vinhosOrdenados(filtro, busca);
    const filtros = [["tudo", "Todos"]].concat(Object.entries(Dados.TIPOS_VINHO).filter(([k]) => k));
    return `${x.abasListas("vinhos", '<button class="btn p" data-acao="novo-vinho">+ Vinho</button>')}
      <p class="peq">${r.total} vinho(s) · ${r.com_foto} com foto do rótulo · escreva e dê Enter · toque no vinho para os detalhes e na foto para ampliar</p>
      <div class="entrada"><input id="novoVinho" placeholder="Adicionar um vinho…" autocapitalize="words" title="Só o nome; a foto, o valor e as estrelas vêm depois"><button class="btn p" data-acao="add-vinho" aria-label="Adicionar">+</button></div>
      <div class="chips">${x.chipsDe(filtros, filtro, "filtro-vinho")}</div>
      <input id="buscaVinho" class="campo" placeholder="Buscar…" value="${x.esc(busca)}" style="margin:6px 0">
      ${itens.length ? `<div data-ordenavel="vinhos">${itens.map(linha).join("")}</div>` : '<p class="vazio">Nenhum vinho ainda. Anote o primeiro que você gostou.</p>'}`;
  }
  function form(v) {
    foto = null; preparando = null;
    const campo = (id, rotulo, valor, extra = "") => `<label>${rotulo}<input id="${id}" value="${x.esc(valor || "")}" ${extra}></label>`;
    const preco = v && v.preco != null ? (window.MascarasDudoo ? MascarasDudoo.dinheiroBR(String(v.preco).replace(".", ",")) : String(v.preco).replace(".", ",")) : "";
    x.abrirFolha(`<h2>${v ? "Editar vinho" : "Novo vinho"}</h2>
      <img id="vnPrev" class="rotulo-grande" alt="Foto do rótulo" ${v && v.foto ? `data-vinho="${x.esc(v.foto)}"` : "hidden"}>
      <label>Foto do rótulo (opcional)<input id="vnArq" type="file" accept="image/*"><small class="dica-campo">Tire na hora ou escolha uma da galeria.</small></label>
      <button type="button" class="link perigo" id="vnSem" data-acao="vinho-sem-foto" ${v && v.foto ? "" : "hidden"}>Tirar a foto</button>
      ${campo("vnNome", "Nome", v && v.nome, 'autocapitalize="words" placeholder="Ex.: Casillero del Diablo Reserva"')}
      <div class="duas"><label>Tipo<select id="vnTipo">${x.opcoesDe(Dados.TIPOS_VINHO, v ? v.tipo || "" : "")}</select></label>
      ${campo("vnPreco", "Valor (R$)", preco, 'inputmode="decimal" data-mascara="dinheiro" placeholder="0,00"')}</div>
      <div class="campo-estrelas"><span>Sua nota</span>${x.estrelasHtml("vnNota", v && v.nota)}</div>
      <div class="duas">${campo("vnMarca", "Marca / vinícola", v && v.marca, 'autocapitalize="words" placeholder="Concha y Toro"')}<label>Uva${x.comboHtml("vnUva", Dados.uvasVinho(), v && v.uva, "Qual uva?")}</label></div>
      ${campo("vnPais", "País", v && v.pais, 'autocapitalize="words" placeholder="Argentina"')}
      ${campo("vnOnde", "Onde comprei", v && v.onde, 'placeholder="Mercado, adega, site…"')}
      <label>Anotações<textarea id="vnNotas" rows="3" placeholder="O que achou, com o que combinou, safra…">${x.esc(v ? v.notas || "" : "")}</textarea></label>
      <p id="fErro" class="erro"></p>
      <div class="duas"><button class="btn" data-acao="fechar">Cancelar</button><button class="btn p" id="vnSalvar" data-acao="salvar-vinho" data-id="${v ? v.id : ""}">Salvar</button></div>
      ${v ? `<button class="link perigo" data-acao="excluir" data-col="vinhos" data-id="${v.id}">Excluir</button>` : ""}`);
    const entrada = x.$("#vnArq");
    entrada.addEventListener("change", () => {
      const arq = entrada.files && entrada.files[0]; if (!arq) return;
      x.$("#fErro").textContent = "Preparando a foto…";
      preparando = reduzir(arq).then((blob) => {
        foto = blob;
        const prev = x.$("#vnPrev"); if (!prev) return;
        delete prev.dataset.vinho; prev.src = URL.createObjectURL(blob); prev.hidden = false; x.$("#vnSem").hidden = false; x.$("#fErro").textContent = "";
      }).catch(() => { const e = x.$("#fErro"); if (e) e.textContent = "Não consegui ler essa imagem."; });
    });
    hidratar();
  }
  function tirarFoto() {
    foto = ""; preparando = null;
    const prev = x.$("#vnPrev"); delete prev.dataset.vinho; prev.removeAttribute("src"); prev.hidden = true;
    x.$("#vnArq").value = ""; x.$("#vnSem").hidden = true;
  }
  function ampliar(v) {
    x.abrirFolha(`<h2>${x.esc(v.nome)}</h2><img class="rotulo-grande inteiro" data-vinho="${x.esc(v.foto)}" alt="Foto do rótulo">
      <div class="duas"><button class="btn" data-acao="fechar">Fechar</button><button class="btn p" data-acao="editar-vinho" data-id="${v.id}">Editar</button></div>`);
    hidratar();
  }
  async function salvar(id) {
    const err = (m) => { x.$("#fErro").textContent = m; return false; };
    const botao = x.$("#vnSalvar"); if (botao.disabled) return false;
    if (preparando) { botao.disabled = true; await preparando; botao.disabled = false; if (!x.$("#vnNome")) return false; }
    const nome = x.$("#vnNome").value.trim().replace(/\s+/g, " "); if (!nome) return err("Escreva o nome do vinho.");
    const bruto = x.$("#vnPreco").value.trim(), preco = bruto ? Dados.numeroBR(bruto) : null;
    if (bruto && (preco === null || Number.isNaN(preco) || preco < 0)) return err("O valor precisa ser um número, ex.: 89,90.");
    const limpo = (i) => x.$(i).value.trim().replace(/\s+/g, " ");
    const campos = { nome, tipo: x.$("#vnTipo").value, preco: preco ? Math.round(preco * 100) / 100 : null, nota: x.lerNota("#vnNota") || null,
      marca: limpo("#vnMarca"), uva: limpo("#vnUva"), pais: limpo("#vnPais"), onde: limpo("#vnOnde"), notas: x.$("#vnNotas").value.trim() };
    const vinhoId = id || Dados.uid();
    if (foto) {
      const arquivo = `${vinhoId}_${Dados.uid().slice(0, 6)}.jpg`;                // nome novo a cada troca: a foto nova chega ao computador
      botao.disabled = true;
      try { await FotosDB.put(arquivo, foto); } catch (e) { botao.disabled = false; return err("Não consegui guardar a foto neste aparelho."); }
      gravarPend(lerPend().concat(arquivo)); campos.foto = arquivo;
    } else if (foto === "") campos.foto = "";
    if (id) Dados.atualizar("vinhos", id, campos); else Dados.vinhoNovo(Object.assign({ id: vinhoId, foto: "" }, campos));
    foto = null; preparando = null; x.fecharFolha(); x.desenhar(); x.sincronizar("vinhos"); enviarPendentes();
    return true;
  }
  function anotarRapido() {
    const campo = x.$("#novoVinho"), nome = campo.value.trim().replace(/\s+/g, " "); if (!nome) return;
    if (!Dados.anotarVinho(nome)) { alert(`“${nome}” já está na lista.`); campo.focus(); return; }
    campo.value = ""; filtro = "tudo"; busca = "";                               // limpa antes de redesenhar (senão a palavra volta pra caixa)
    x.desenhar(); x.sincronizar("vinhos"); const c = x.$("#novoVinho"); if (c) c.focus();
  }
  function buscar(texto) { busca = texto; x.desenhar(); }
  function acao(a, d) {
    switch (a) {
      case "filtro-vinho": filtro = d.k; x.desenhar(); return true;
      case "novo-vinho": form(null); return true;
      case "editar-vinho": { const v = achar(d.id); if (v) form(v); return true; }
      case "ver-vinho": { const v = achar(d.id); if (v) ampliar(v); return true; }
      case "vinho-sem-foto": tirarFoto(); return true;
      case "salvar-vinho": salvar(d.id); return true;
      case "add-vinho": anotarRapido(); return true;
      default: return false;
    }
  }

  window.Vinhos = { TELAS, iniciar, tela, acao, buscar, anotarRapido, hidratar, enviarPendentes };
})();
