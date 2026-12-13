// Rateio de despesas de evento no iPhone (13/12/2026). Só a TELA: o cálculo é `rateio.js` (fonte única, igual no computador e no Trips).
// Coleção `rateios` (nuvem do usuário; nunca vai para a IA). Mesmo formato do computador: app/services/rateios_service.py.
const RateioTela = (function () {
  let x = null, ed = null, edId = "";
  const TELAS = ["rateio"];
  const iniciar = (ctx) => { x = ctx; };
  const R = () => window.Rateio;
  const brl = (c) => R().brl(c);
  const uid = (p) => p + Math.random().toString(36).slice(2, 9);
  const hoje = () => { const d = new Date(), z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
  const TIPOS = [["direto", "Direto ao fornecedor"], ["antecipado", "Antecipado (adiantei)"]];
  const NOMES_PESSOAS = ["1 pessoa", "2 (casal)", "3 pessoas", "4 pessoas", "5 pessoas", "6 pessoas", "7 pessoas", "8 pessoas"];

  // número no jeito brasileiro: 1.234,56 · 1234,5 · 1234.5
  function numero(t) {
    const s = String(t == null ? "" : t).replace(/R\$|\s/g, "");
    if (!s) return 0;
    const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : /^\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, "")) : Number(s);
    return Number.isFinite(n) ? n : 0;
  }
  const emReais = (v) => (Number(v) ? String(Number(v)).replace(".", ",") : "");

  const novo = () => ({ nome: "", data: hoje(), total: 0, nao_foi: "abater", participantes: [], pagamentos: [], viagem_id: "", dono: "" });
  const copia = (e) => JSON.parse(JSON.stringify(e));
  const viagens = () => { const m = new Map(); Dados.itens("pins_viagens").forEach((p) => { if (p.viagem_id && !m.has(p.viagem_id)) m.set(p.viagem_id, p.viagem || p.viagem_id); }); return [...m]; };
  const eventos = () => Dados.itens("rateios").sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")) || String(b.criado_em || "").localeCompare(String(a.criado_em || "")));

  // ---- lista
  function tela() {
    const lista = eventos();
    const cartoes = lista.map((e) => {
      const r = R().calcular(e), pronto = !r.erros.length;
      const sub = pronto ? `${r.n_foram} ${r.n_foram === 1 ? "pessoa" : "pessoas"} · ${r.falta_c > 0 ? "falta " + brl(r.falta_c) : r.transferencias.length || r.pendentes.length ? "falta acertar" : "quite"}` : "rascunho";
      return `<button class="linha-lugar rt-card" data-acao="rt-abrir" data-id="${e.id}"><div><b>${x.esc(e.nome || "Sem nome")}</b>
        <small>${e.data ? x.esc(R().dataBr(e.data)) + " · " : ""}${x.esc(sub)}</small></div><span class="selo">${brl(r.total_c)}</span></button>`;
    }).join("");
    return `${x.voltar}<h1>Rateio</h1>
      <p class="peq">Divida a conta de um evento (lancha, churrasco, aniversário): quem foi, quem pagou e quem paga a quem.</p>
      <button class="btn p" data-acao="rt-novo">+ Novo evento</button>
      ${cartoes || '<p class="vazio">Nenhum evento ainda.</p>'}`;
  }

  // ---- editor (tela cheia)
  function opcoesPessoas(sel) { return NOMES_PESSOAS.map((n, i) => `<option value="${i + 1}" ${Number(sel) === i + 1 ? "selected" : ""}>${n}</option>`).join(""); }
  function formularioHtml() {
    const v = viagens();
    const ps = ed.participantes.map((p, i) => `<div class="rt-pag"><div class="rt-linha"><input class="campo" data-rt="p-nome" data-i="${i}" value="${x.esc(p.nome)}" placeholder="Nome ou grupo">
        <button type="button" class="rt-x" data-acao="rt-del-p" data-i="${i}" aria-label="Tirar participante">×</button></div>
        <div class="rt-linha"><select class="campo" data-rt="p-pessoas" data-i="${i}" aria-label="Quantas pessoas">${opcoesPessoas(p.pessoas)}</select>
        <button type="button" class="chip rt-foi ${p.foi === false ? "" : "on"}" data-acao="rt-foi" data-i="${i}">${p.foi === false ? "Não foi" : "Foi"}</button></div></div>`).join("");
    const opcoesQuem = (sel) => ed.participantes.map((p) => `<option value="${x.esc(p.id)}" ${p.id === sel ? "selected" : ""}>${x.esc(p.nome || "Sem nome")}</option>`).join("");
    const gs = ed.pagamentos.map((g, i) => {
      const quem = ed.participantes.find((p) => p.id === g.participante_id);
      return `<div class="rt-pag"><div class="rt-linha"><select class="campo" data-rt="g-quem" data-i="${i}" aria-label="Quem pagou">${opcoesQuem(g.participante_id)}</select>
        <input class="campo rt-peq" inputmode="decimal" data-rt="g-valor" data-i="${i}" value="${emReais(g.valor)}" placeholder="R$ 0,00" aria-label="Valor">
        <button type="button" class="rt-x" data-acao="rt-del-g" data-i="${i}" aria-label="Tirar pagamento">×</button></div>
        <div class="rt-linha"><input class="campo" type="date" data-rt="g-data" data-i="${i}" value="${x.esc(g.data || "")}" aria-label="Data">
        <select class="campo" data-rt="g-tipo" data-i="${i}" aria-label="Tipo">${TIPOS.map(([k, n]) => `<option value="${k}" ${g.tipo === k ? "selected" : ""}>${n}</option>`).join("")}</select>
        ${quem && quem.pessoas > 1 ? '<span class="selo">grupo</span>' : ""}</div></div>`;
    }).join("");
    const pessoas = Dados.itens("pessoas").filter((p) => p.nome && !ed.participantes.some((q) => q.pessoa_id === p.id));
    return `<label class="peq">Evento</label><input class="campo" data-rt="nome" value="${x.esc(ed.nome)}" placeholder="Ex.: Lancha do aniversário">
      <div class="duas"><div><label class="peq">Data</label><input class="campo" type="date" data-rt="data" value="${x.esc(ed.data || "")}"></div>
      <div><label class="peq">Valor total</label><input class="campo" inputmode="decimal" data-rt="total" value="${emReais(ed.total)}" placeholder="R$ 0,00"></div></div>
      <label class="peq">Dinheiro de quem não foi</label>
      <div class="rt-escolha"><button type="button" class="chip ${ed.nao_foi !== "devolver" ? "on" : ""}" data-acao="rt-naofoi" data-v="abater">Abater do total (padrão)</button>
      <button type="button" class="chip ${ed.nao_foi === "devolver" ? "on" : ""}" data-acao="rt-naofoi" data-v="devolver">Devolver</button></div>
      ${v.length ? `<label class="peq">Viagem (opcional)</label><select class="campo" data-rt="viagem"><option value="">Nenhuma</option>${v.map(([id, n]) => `<option value="${x.esc(id)}" ${ed.viagem_id === id ? "selected" : ""}>${x.esc(n)}</option>`).join("")}</select>` : ""}
      <h2>Participantes</h2><p class="peq">Casal ou grupo = um participante com 2 ou mais pessoas (peso 2).</p>${ps}
      <div class="mini-acoes"><button class="btn" data-acao="rt-add-p">+ Participante</button>
      ${pessoas.length ? `<select class="campo rt-peq" data-rt="add-pessoa" aria-label="Adicionar das Pessoas"><option value="">+ Das Pessoas…</option>${pessoas.map((p) => `<option value="${x.esc(p.id)}">${x.esc(p.nome)}</option>`).join("")}</select>` : ""}</div>
      <h2>Pagamentos</h2>${gs || '<p class="peq">Ninguém pagou ainda.</p>'}
      <button class="btn" data-acao="rt-add-g" ${ed.participantes.length ? "" : "disabled"}>+ Pagamento</button>`;
  }
  function resultadoHtml() {
    const r = R().calcular(ed);
    const aviso = r.erros.length ? `<div class="aviso"><p>${r.erros.map(x.esc).join("<br>")}</p></div>` : "";
    const ind = `<div class="indicadores"><div><b>${brl(r.arrecadado_c)}</b><small>Arrecadado</small></div><div><b>${brl(r.direto_c)}</b><small>Fornecedor já tem</small></div>
      <div><b>${brl(r.falta_c)}</b><small>Falta pagar</small></div><div><b>${brl(r.por_pessoa_c)}</b><small>Por pessoa (${r.n_foram})</small></div></div>`;
    const saldo = (l) => (l.situacao === "deve" ? `<b class="rt-deve">deve ${brl(l.saldo_c)}</b>` : l.situacao === "estorno" ? `<b class="rt-recebe">recebe ${brl(-l.saldo_c)}</b>` : l.situacao === "nao_foi" ? "<span>não foi</span>" : "<span>quite</span>");
    const tab = r.linhas.length ? `<h2>Saldos</h2><table class="rt-tab"><tr><th>Quem</th><th>Cota</th><th>Pagou</th><th>Saldo</th></tr>${r.linhas.map((l) => `<tr><td>${x.esc(l.nome)}${l.pessoas > 1 ? ` <small>(${l.pessoas})</small>` : ""}</td><td>${brl(l.cota_c)}</td><td>${brl(l.pago_c)}</td><td>${saldo(l)}</td></tr>`).join("")}</table>` : "";
    const quem = r.transferencias.length || r.pendentes.length ? `<h2>Quem paga a quem</h2>${r.transferencias.map((t) => `<div class="linha-lugar"><div><b>${x.esc(t.de_nome)}</b><small>paga ${t.para === "fornecedor" ? "ao fornecedor" : "a " + x.esc(t.para_nome)}</small></div><span class="selo">${brl(t.valor_c)}</span></div>`).join("")}
      ${r.pendentes.map((p) => `<div class="linha-lugar"><div><b>${x.esc(p.nome)}</b><small>ainda recebe (pago a mais que o total)</small></div><span class="selo">${brl(p.valor_c)}</span></div>`).join("")}` : "";
    const conf = r.erros.length ? "" : `<h2>Conferência</h2>${r.conferencias.map((c) => `<p class="peq ${c.ok ? "" : "rt-deve"}">${c.ok ? "✓" : "✗"} ${x.esc(c.nome)}${c.detalhe ? " — " + x.esc(c.detalhe) : ""}</p>`).join("")}`;
    return `${aviso}${ind}${tab}${quem}${conf}<button class="btn p" data-acao="rt-copiar">Copiar resumo (WhatsApp)</button>`;
  }
  function abrirEditor(id) {
    edId = id || "";
    const e = id ? Dados.itens("rateios").find((r) => r.id === id) : null;
    ed = e ? copia(e) : novo();
    ed.participantes = (ed.participantes || []).map((p) => Object.assign({ pessoas: 1, foi: true }, p));
    ed.pagamentos = ed.pagamentos || [];
    x.abrirFolha(`<div class="nota-topo"><h2>${id ? "Editar evento" : "Novo evento"}</h2><span class="nota-botoes"><button class="nota-ok" data-acao="rt-salvar" aria-label="Salvar" title="Salvar"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button></span></div>
      <div class="rt-corpo"><div id="rtForm">${formularioHtml()}</div><div id="rtResultado">${resultadoHtml()}</div>
      <div class="duas" style="margin-top:14px"><button class="btn" data-acao="fechar">Cancelar</button>${id ? '<button class="btn" style="color:#ff8f7a" data-acao="rt-excluir">Excluir</button>' : ""}</div></div>`);
    x.$("#folha").classList.add("cheia");
  }
  const repintarForm = () => { const f = x.$("#rtForm"); if (f) f.innerHTML = formularioHtml(); repintar(); };
  const repintar = () => { const r = x.$("#rtResultado"); if (r) r.innerHTML = resultadoHtml(); };

  function salvar() {
    if (!String(ed.nome || "").trim()) { alert("Dê um nome para o evento."); return; }
    const dados = Object.assign({}, ed, { nome: ed.nome.trim(), total: Number(ed.total) || 0 });
    if (edId) Dados.atualizar("rateios", edId, dados); else Dados.adicionar("rateios", dados);
    x.sincronizar("rateios"); x.fecharFolha(); x.desenhar();
  }
  async function copiar() {
    const t = R().resumo(ed);
    try { await navigator.clipboard.writeText(t); alert("Resumo copiado. É só colar no WhatsApp."); } catch (e) { prompt("Copie o resumo:", t); }
  }
  function acao(a, d) {
    if (!a.startsWith("rt-")) return false;
    const i = Number(d.i);
    switch (a) {
      case "rt-novo": abrirEditor(""); break;
      case "rt-abrir": abrirEditor(d.id); break;
      case "rt-salvar": salvar(); break;
      case "rt-copiar": copiar(); break;
      case "rt-excluir": if (confirm("Excluir este evento? Não dá para desfazer.")) { Dados.remover("rateios", edId); x.sincronizar("rateios"); x.fecharFolha(); x.desenhar(); } break;
      case "rt-naofoi": ed.nao_foi = d.v; repintarForm(); break;
      case "rt-add-p": ed.participantes.push({ id: uid("p"), nome: "", pessoas: 1, foi: true }); repintarForm(); break;
      case "rt-foi": ed.participantes[i].foi = ed.participantes[i].foi === false; repintarForm(); break;
      case "rt-del-p": {
        const p = ed.participantes[i], usados = ed.pagamentos.filter((g) => g.participante_id === p.id).length;
        if (usados && !confirm(`${p.nome || "Este participante"} tem ${usados} pagamento(s). Tirar os dois?`)) break;
        ed.participantes.splice(i, 1); ed.pagamentos = ed.pagamentos.filter((g) => g.participante_id !== p.id); repintarForm(); break;
      }
      case "rt-add-g": ed.pagamentos.push({ id: uid("g"), participante_id: ed.participantes[0].id, valor: 0, data: hoje(), tipo: "direto" }); repintarForm(); break;
      case "rt-del-g": ed.pagamentos.splice(i, 1); repintarForm(); break;
      default: return false;
    }
    return true;
  }
  // digitação: atualiza o evento e refaz só o resultado (o campo não perde o foco)
  function mudou(ev) {
    const el = ev.target; if (!ed || !el.dataset || !el.dataset.rt || !el.closest("#rtForm")) return;
    const k = el.dataset.rt, i = Number(el.dataset.i), v = el.value;
    if (k === "nome") ed.nome = v; else if (k === "data") ed.data = v; else if (k === "total") ed.total = numero(v);
    else if (k === "viagem") ed.viagem_id = v;
    else if (k === "p-nome") ed.participantes[i].nome = v;
    else if (k === "p-pessoas") ed.participantes[i].pessoas = Number(v) || 1;
    else if (k === "g-quem") ed.pagamentos[i].participante_id = v;
    else if (k === "g-valor") ed.pagamentos[i].valor = numero(v);
    else if (k === "g-data") ed.pagamentos[i].data = v;
    else if (k === "g-tipo") ed.pagamentos[i].tipo = v;
    else if (k === "add-pessoa") { if (v) { const p = Dados.itens("pessoas").find((q) => q.id === v); if (p) ed.participantes.push({ id: uid("p"), nome: p.nome, pessoas: 1, foi: true, pessoa_id: p.id }); repintarForm(); } return; }
    if (ev.type === "change" && (k === "p-pessoas" || k === "g-quem")) repintarForm(); else repintar();
  }
  document.addEventListener("input", mudou);
  document.addEventListener("change", mudou);

  return { iniciar, tela, acao, TELAS };
})();
