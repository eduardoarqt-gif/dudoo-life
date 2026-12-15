// Exames de laboratório na aba Exames da Saúde (07/12/2026): último resultado de cada exame, faixa, variação, gráfico e histórico.
// Mesma conta do computador (app/services/exames_service.py). O PDF do laudo é lido e guardado só no computador; aqui chegam os
// resultados e dá para anotar, corrigir e apagar. A tela só é desenhada depois do Face ID (Pessoal.telaSaude).
const Exames = (function () {
  const TODOS = "", FORA = "__fora", POR_LOTE = 10, LINHAS = 8;
  const ROTULO = { alto: "acima da faixa", baixo: "abaixo da faixa", normal: "dentro da faixa", "": "" };
  let x = null, filtro = TODOS, limite = POR_LOTE;
  const iniciar = (ctx) => { x = ctx; };

  // ------------------------------------------------------------------ conta (pura, testada em testes.js)
  const chave = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/\([^)]*\)|\b(mg\/dl|g\/dl|ng\/ml|u\/l|fl|pg|%|mm3|meq\/l)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  function numeroBR(texto) {
    const t = String(texto == null ? "" : texto).replace(/\s/g, "");
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, "").replace(",", "."));
    if (/^-?\d+(,\d+)?$/.test(t)) return Number(t.replace(",", "."));
    return /^-?\d+\.\d+$/.test(t) ? Number(t) : null;
  }
  const numeroCurto = (v) => (v == null ? "—" : String(Math.round(v * 100) / 100).replace(".", ","));
  const faixaTexto = (min, max) => (min != null && max != null ? `${numeroCurto(min)} a ${numeroCurto(max)}`
    : max != null ? `até ${numeroCurto(max)}` : min != null ? `a partir de ${numeroCurto(min)}` : "");
  function estado(r) {
    if (r.numero == null || (r.ref_min == null && r.ref_max == null)) return "";
    if (r.ref_min != null && r.numero < r.ref_min) return "baixo";
    return r.ref_max != null && r.numero > r.ref_max ? "alto" : "normal";
  }
  const ordem = (a, b) => String(a.data).localeCompare(String(b.data)) || ((a.origem !== "historico") - (b.origem !== "historico")) || String(a.criado_em).localeCompare(String(b.criado_em));
  function ultimos(itens) {
    const grupos = new Map();                                              // chave → (data → resultado): um ponto por data
    [...itens].sort(ordem).forEach((r) => { if (!grupos.has(r.chave)) grupos.set(r.chave, new Map()); grupos.get(r.chave).set(r.data, r); });
    return [...grupos].map(([k, porData]) => {
      const pontos = [...porData.values()].sort(ordem), ultimo = pontos[pontos.length - 1], antes = pontos.slice(0, -1).reverse();
      const anterior = antes.find((p) => p.numero != null) || null;
      const variacao = anterior && ultimo.numero != null && anterior.numero ? Math.round(((ultimo.numero - anterior.numero) / Math.abs(anterior.numero)) * 1000) / 10 : null;
      const comGrupo = [...pontos].reverse().find((p) => p.exame);
      return { chave: k, exame: comGrupo ? comGrupo.exame : "", analito: ultimo.analito, unidade: ultimo.unidade, ultimo, anterior, variacao_pct: variacao, pontos };
    }).sort((a, b) => a.exame.localeCompare(b.exame, "pt-BR", { sensitivity: "base" }) || a.analito.localeCompare(b.analito, "pt-BR", { sensitivity: "base" }));
  }

  // ------------------------------------------------------------------ tela
  const br = (iso) => (iso ? Dados.isoParaBR(iso) : "");
  const resultados = () => Dados.itens("exames_resultados");
  const laudos = () => Dados.itens("exames_laudos").sort((a, b) => String(b.data_coleta + b.criado_em).localeCompare(String(a.data_coleta + a.criado_em)));
  const cor = (s) => (s === "alto" || s === "baixo" ? `ex-${s}` : "");

  function cartao(item) {
    const u = item.ultimo, s = estado(u), partes = [br(u.data)];
    if (u.referencia) partes.push(`faixa ${u.referencia}`);
    if (cor(s)) partes.push(ROTULO[s]);
    if (item.variacao_pct != null) partes.push(`${item.variacao_pct > 0 ? "▲" : item.variacao_pct < 0 ? "▼" : "="} ${numeroCurto(Math.abs(item.variacao_pct))}% desde ${br(item.anterior.data)} (${item.anterior.valor})`);
    const topo = `<div class="ex-topo"><b>${x.esc(item.analito)}</b><b class="${cor(s)}">${x.esc(`${u.valor} ${item.unidade || ""}`.trim())}</b></div><small>${x.esc(partes.join(" · "))}</small>`;
    if (item.pontos.length < 2) return `<div class="ex-cartao" data-acao="exame-editar" data-id="${u.id}">${topo}</div>`;
    const nums = item.pontos.filter((p) => p.numero != null);
    const grafico = nums.length >= 2 ? Pessoal.graficoLinha(nums.map((p) => [p.data, p.numero]), item.unidade, { faixa: [u.ref_min, u.ref_max], estados: nums.map(estado), formatar: numeroCurto }) : "";
    const recentes = [...item.pontos].reverse();
    const linhas = recentes.slice(0, LINHAS).map((p) => `<tr data-acao="exame-editar" data-id="${p.id}"><td>${br(p.data)}</td><td class="${cor(estado(p))}">${x.esc(p.valor)}</td><td class="${cor(estado(p))}">${ROTULO[estado(p)]}</td></tr>`).join("");
    const mais = recentes.length > LINHAS ? `<small>+ ${recentes.length - LINHAS} mais antigo(s) no gráfico</small>` : "";
    return `<div class="ex-cartao">${topo}${grafico}<table class="ex-tabela"><tr><th>Data</th><th>${x.esc(`Resultado ${item.unidade || ""}`.trim())}</th><th>Situação</th></tr>${linhas}</table>${mais}</div>`;
  }

  function tela() {
    const itens = ultimos(resultados());
    if (!itens.length) return '<p class="vazio">Nenhum resultado ainda. Adicione o laudo em PDF pelo computador ou toque em + Resultado.</p>';
    const meus = laudos().map((l) => `<div class="linha-lugar"><div><b>${br(l.data_coleta) || "sem data"} · ${x.esc(l.laboratorio || "laboratório")}</b><small>${x.esc(l.nome_arquivo || "")} · PDF no computador</small></div><button class="link perigo" data-acao="exame-remover-laudo" data-id="${l.id}">Remover</button></div>`).join("");
    const nomes = [...new Set(itens.map((i) => i.analito))].sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));
    if (filtro !== TODOS && filtro !== FORA && !nomes.includes(filtro)) filtro = TODOS;
    const op = (v, r) => `<option value="${x.esc(v)}" ${v === filtro ? "selected" : ""}>${x.esc(r)}</option>`;
    const visiveis = filtro === FORA ? itens.filter((i) => cor(estado(i.ultimo))) : filtro === TODOS ? itens : itens.filter((i) => i.analito === filtro);
    let grupo = null, corpo = "";
    visiveis.slice(0, limite).forEach((i) => {
      if (i.exame !== grupo) { grupo = i.exame; const so = visiveis.filter((v) => v.exame === grupo); if (!(so.length === 1 && so[0].analito.toLowerCase() === grupo.toLowerCase())) corpo += `<p class="eyebrow">${x.esc(grupo || "Outros")}</p>`; }
      corpo += cartao(i);
    });
    const restam = visiveis.length - limite;
    return `${meus ? `<p class="eyebrow">Laudos anexados (${laudos().length})</p>${meus}` : ""}
      <p class="eyebrow">Resultados · ${itens.length} exame(s)</p>
      <div class="seletor-listas"><select class="campo" id="selExame" aria-label="Qual exame mostrar" title="Qual exame mostrar">${op(TODOS, "Todos os exames")}${op(FORA, "Só os fora da faixa")}${nomes.map((n) => op(n, n)).join("")}</select></div>
      ${corpo || '<p class="vazio">Nenhum exame fora da faixa.</p>'}
      ${restam > 0 ? `<button class="btn" data-acao="exame-mais">Mostrar mais (${restam})</button>` : ""}`;
  }

  // ------------------------------------------------------------------ anotar / corrigir
  const campo = (id, rotulo, valor, extra = "") => `<label>${rotulo}<input id="${id}" value="${x.esc(valor == null ? "" : valor)}" ${extra}></label>`;
  const num = (v) => (v == null ? "" : String(v).replace(".", ","));
  function form(r) {
    const nomes = ultimos(resultados()).map((i) => i.analito).sort((a, b) => a.localeCompare(b, "pt-BR"));
    x.abrirFolha(`<h2>${r ? x.esc(r.analito) : "Novo resultado"}</h2>
      <label>Exame${x.comboHtml("eAnalito", nomes, r ? r.analito : "", "Colesterol total, Creatinina…")}</label>
      <div class="duas">${campo("eData", "Data da coleta", br(r ? r.data : Dados.hojeISO()), 'inputmode="numeric" placeholder="DD/MM/AAAA"')}${campo("eValor", "Resultado", r && r.valor, 'placeholder="192"')}</div>
      <div class="duas">${campo("eUn", "Unidade", r && r.unidade, 'placeholder="mg/dL"')}${campo("eGrupo", "Grupo (opcional)", r && r.exame, 'placeholder="Lipidograma"')}</div>
      <div class="duas">${campo("eMin", "Faixa: mínimo", num(r && r.ref_min), 'inputmode="decimal"')}${campo("eMax", "Faixa: máximo", num(r && r.ref_max), 'inputmode="decimal"')}</div>
      <p id="fErro" class="erro"></p>
      <div class="duas"><button class="btn" data-acao="fechar">Cancelar</button><button class="btn p" data-acao="exame-salvar" data-id="${r ? r.id : ""}">Salvar</button></div>
      ${r ? `<button class="link perigo" data-acao="excluir" data-col="exames_resultados" data-id="${r.id}">Excluir</button>` : ""}`);
  }
  // escolheu um exame já anotado: unidade, grupo e faixa vêm do último resultado (só no que estiver vazio)
  function escolheu(analito) {
    const i = ultimos(resultados()).find((v) => v.analito === analito); if (!i) return;
    for (const [id, v] of [["#eUn", i.unidade], ["#eGrupo", i.exame], ["#eMin", num(i.ultimo.ref_min)], ["#eMax", num(i.ultimo.ref_max)]]) { const c = x.$(id); if (c && !c.value) c.value = v || ""; }
  }
  function montar(c, atual) {
    const analito = String(c.analito || "").trim().replace(/\s+/g, " "); if (!analito) return { erro: "Diga qual é o exame." };
    const data = c.data ? Dados.brParaISO(c.data) : ""; if (!data) return { erro: "Informe a data (DD/MM/AAAA)." };
    const valor = String(c.valor || "").trim().replace(/\s+/g, " "); if (!valor) return { erro: "Informe o resultado." };
    const faixa = {};
    for (const [k, r] of [["ref_min", "O mínimo da faixa"], ["ref_max", "O máximo da faixa"]]) {
      const t = String(c[k] || "").trim(); faixa[k] = t ? numeroBR(t) : null; if (t && faixa[k] == null) return { erro: `${r} precisa ser um número.` };
    }
    const mudou = !atual || faixa.ref_min !== atual.ref_min || faixa.ref_max !== atual.ref_max;
    return { item: Object.assign({ analito, chave: chave(analito), data, valor, numero: numeroBR(valor), unidade: String(c.unidade || "").trim(), exame: String(c.exame || "").trim(),
      referencia: mudou ? faixaTexto(faixa.ref_min, faixa.ref_max) : atual.referencia }, faixa) };
  }
  function salvar(id) {
    const v = (s) => x.$(s).value, atual = id ? resultados().find((r) => r.id === id) : null;
    const r = montar({ analito: v("#eAnalito"), data: v("#eData").trim(), valor: v("#eValor"), unidade: v("#eUn"), exame: v("#eGrupo"), ref_min: v("#eMin"), ref_max: v("#eMax") }, atual);
    if (r.erro) { x.$("#fErro").textContent = r.erro; return false; }
    if (atual) Dados.atualizar("exames_resultados", id, r.item);
    else Dados.adicionar("exames_resultados", Object.assign({ laudo_id: "", origem: "manual", excluido_em: "" }, r.item));
    return true;
  }
  function removerLaudo(id) {
    resultados().filter((r) => r.laudo_id === id).forEach((r) => Dados.remover("exames_resultados", r.id));
    Dados.remover("exames_laudos", id);
  }
  const enviar = () => { x.sincronizar("exames_resultados"); x.sincronizar("exames_laudos"); };

  function acao(a, d) {
    switch (a) {
      case "exame-novo": form(null); return true;
      case "exame-editar": form(resultados().find((r) => r.id === d.id)); return true;
      case "exame-salvar": if (salvar(d.id)) { x.fecharFolha(); x.desenhar(); enviar(); } return true;
      case "exame-mais": limite += POR_LOTE; x.desenhar(); return true;
      case "exame-remover-laudo":
        if (confirm("Tirar este laudo e os resultados dele? A cópia do PDF continua no computador.")) { removerLaudo(d.id); x.desenhar(); enviar(); }
        return true;
    }
    return false;
  }
  const filtrar = (v) => { filtro = v; limite = POR_LOTE; x.desenhar(); };

  return { iniciar, tela, acao, filtrar, escolheu, chave, numeroBR, numeroCurto, faixaTexto, estado, ultimos, montar, removerLaudo };
})();
