// Rateio de despesas de evento — FONTE ÚNICA do cálculo (dono: Dudoo Life). 13/12/2026.
// Sem tela, sem gravação, sem dependências: só contas, liquidação e o resumo para WhatsApp.
// O Dudoo Trips usa uma CÓPIA deste arquivo (`tools/sincronizar_rateio.py` copia; teste dos dois apps falha se divergirem).
// O computador usa `app/services/rateio.py`, que faz a mesma conta; os dois rodam `rateio_casos.json` (mesmas entradas, mesmos resultados).
// Dinheiro em CENTAVOS inteiros (nunca float); os centavos que não dividem certo vão para quem tem o maior resto (ordem fixa).
//
// Evento: { nome, data:"AAAA-MM-DD", total:reais, nao_foi:"abater"|"devolver",
//           participantes:[{id, nome, pessoas:1+, foi:true|false}],
//           pagamentos:[{id, participante_id, valor:reais, data, tipo:"antecipado"|"direto"}] }
// Pessoa = participante com pessoas 1; casal = participante com pessoas 2 (peso 2). Quem paga por um grupo é o próprio participante.
// tipo "direto" = pago direto ao fornecedor; "antecipado" = adiantado ao organizador (o fornecedor ainda não tem; ele repassa).
(function (raiz) {
  "use strict";

  const centavos = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n * 100 + 0.5 + 1e-7) : 0; };
  const reaisDe = (c) => c / 100;
  function brl(c) {                                    // 123456 → "R$ 1.234,56" (igual no Python)
    const neg = c < 0, a = Math.abs(c), inteiro = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, "."), cent = String(a % 100).padStart(2, "0");
    return `${neg ? "-" : ""}R$ ${inteiro},${cent}`;
  }
  function dataBr(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; }
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  function participantes(ev) {
    return (ev.participantes || []).map((p, i) => ({
      id: String(p.id != null && p.id !== "" ? p.id : `p${i}`),
      nome: String(p.nome || "").trim() || `Participante ${i + 1}`,
      pessoas: Math.max(1, Math.floor(Number(p.pessoas) || 1)),
      foi: p.foi !== false && p.foi !== "false" && p.foi !== 0,
    }));
  }

  function validar(ev) {
    const erros = [], ps = participantes(ev), ids = new Set(ps.map((p) => p.id));
    if (!String((ev && ev.nome) || "").trim()) erros.push("Dê um nome para o evento.");
    if (!(Number(ev && ev.total) > 0)) erros.push("Informe o valor total do evento.");
    if (!ps.length) erros.push("Adicione os participantes.");
    else if (!ps.some((p) => p.foi)) erros.push("Marque quem foi ao evento.");
    if (ids.size !== ps.length) erros.push("Há participantes repetidos.");
    (ev.pagamentos || []).forEach((g, i) => {
      if (!ids.has(String(g.participante_id))) erros.push(`O pagamento ${i + 1} é de alguém que não está na lista de participantes.`);
      if (!(Number(g.valor) > 0)) erros.push(`O pagamento ${i + 1} está sem valor.`);
    });
    return erros;
  }

  // partilha `total` em partes proporcionais a `pesos` (maior resto; empate pela ordem) — a soma das partes é sempre `total`
  function repartir(total, pesos) {
    const soma = pesos.reduce((t, w) => t + w, 0);
    if (!soma || total <= 0) return pesos.map(() => 0);
    const base = pesos.map((w) => Math.floor((total * w) / soma)), resto = pesos.map((w) => (total * w) % soma);
    let sobra = total - base.reduce((t, b) => t + b, 0);
    const ordem = pesos.map((_w, i) => i).sort((a, b) => (resto[b] - resto[a]) || (a - b));
    for (let k = 0; sobra > 0; k = (k + 1) % ordem.length, sobra--) base[ordem[k]] += 1;
    return base;
  }

  // quem deve paga a quem: acertos exatos primeiro (menos transferências); o resto, fornecedor primeiro e depois quem pagou a mais
  function liquidar(devedores, credores, falta) {
    const dev = devedores.map((d) => ({ id: d.id, nome: d.nome, resta: d.valor })).sort((a, b) => b.resta - a.resta);
    const rec = [];
    if (falta > 0) rec.push({ id: "fornecedor", nome: "Fornecedor", resta: falta });
    credores.slice().sort((a, b) => b.valor - a.valor).forEach((c) => rec.push({ id: c.id, nome: c.nome, resta: c.valor }));
    const saidas = [];
    const mover = (d, r, v) => { saidas.push({ de: d.id, de_nome: d.nome, para: r.id, para_nome: r.nome, valor_c: v }); d.resta -= v; r.resta -= v; };
    dev.forEach((d) => { const r = rec.find((x) => x.resta > 0 && x.resta === d.resta); if (d.resta > 0 && r) mover(d, r, d.resta); });
    dev.forEach((d) => { for (const r of rec) { if (d.resta <= 0) break; if (r.resta > 0) mover(d, r, Math.min(d.resta, r.resta)); } });
    const ordemPara = (t) => (t.para === "fornecedor" ? 0 : 1);
    saidas.sort((a, b) => ordemPara(a) - ordemPara(b));                          // estável: dentro de cada grupo, a ordem de cima
    return { transferencias: saidas, pendentes: rec.filter((r) => r.id !== "fornecedor" && r.resta > 0).map((r) => ({ id: r.id, nome: r.nome, valor_c: r.resta })) };
  }

  function calcular(ev) {
    ev = ev || {};
    const ps = participantes(ev), erros = validar(ev), idsOk = new Set(ps.map((p) => p.id));
    const devolver = ev.nao_foi === "devolver";
    const pagamentos = (ev.pagamentos || []).filter((g) => idsOk.has(String(g.participante_id)) && centavos(g.valor) > 0);
    const total = centavos(ev.total);
    const pago = {}; ps.forEach((p) => { pago[p.id] = 0; });
    let direto = 0, antecipado = 0;
    pagamentos.forEach((g) => { const v = centavos(g.valor); pago[String(g.participante_id)] += v; if (g.tipo === "antecipado") antecipado += v; else direto += v; });
    const arrecadado = direto + antecipado;
    const pagoNaoFoi = ps.filter((p) => !p.foi).reduce((t, p) => t + pago[p.id], 0);
    const custo = devolver ? total : Math.max(0, total - pagoNaoFoi);
    const foram = ps.filter((p) => p.foi), nForam = foram.reduce((t, p) => t + p.pessoas, 0);
    const partes = repartir(custo, foram.map((p) => p.pessoas)), cota = {}; foram.forEach((p, i) => { cota[p.id] = partes[i]; });
    const porPessoa = nForam ? Math.floor((2 * custo + nForam) / (2 * nForam)) : 0;

    const linhas = ps.map((p) => {
      const c = p.foi ? cota[p.id] : 0, pg = pago[p.id];
      const saldo = p.foi ? c - pg : (devolver ? -pg : 0);
      const situacao = !p.foi ? (saldo < 0 ? "estorno" : "nao_foi") : saldo > 0 ? "deve" : saldo < 0 ? "estorno" : "quite";
      return { id: p.id, nome: p.nome, pessoas: p.pessoas, foi: p.foi, pago_c: pg, cota_c: c, saldo_c: saldo, situacao };
    });
    const devedores = linhas.filter((l) => l.saldo_c > 0).map((l) => ({ id: l.id, nome: l.nome, valor: l.saldo_c }));
    const credores = linhas.filter((l) => l.saldo_c < 0).map((l) => ({ id: l.id, nome: l.nome, valor: -l.saldo_c }));
    const D = devedores.reduce((t, d) => t + d.valor, 0), C = credores.reduce((t, c) => t + c.valor, 0);
    const falta = Math.max(0, total - arrecadado), excesso = Math.max(0, arrecadado - total);
    const liq = liquidar(devedores, credores, Math.max(0, D - C));
    const aCredores = liq.transferencias.filter((t) => t.para !== "fornecedor").reduce((s, t) => s + t.valor_c, 0);
    const aFornecedor = liq.transferencias.filter((t) => t.para === "fornecedor").reduce((s, t) => s + t.valor_c, 0);
    const pendente = liq.pendentes.reduce((t, p) => t + p.valor_c, 0);
    const conferencias = [
      { nome: "Arrecadado + falta = valor total", ok: arrecadado + falta === total, detalhe: excesso ? `foi pago ${brl(excesso)} a mais que o total` : "" },
      { nome: "Soma dos estornos = soma das sobras", ok: aCredores + pendente === C, detalhe: "" },
      { nome: "Quem deve paga tudo o que deve", ok: aCredores + aFornecedor === D, detalhe: "" },
      { nome: "Soma das cotas = custo de quem foi", ok: foram.reduce((t, p) => t + cota[p.id], 0) === custo, detalhe: "" },
    ];
    if (!devolver && pagoNaoFoi > total) conferencias.push({ nome: "Quem não foi pagou mais que o total", ok: false, detalhe: "escolha “devolver” para esse evento" });
    return {
      erros, total_c: total, devolver, custo_c: custo, n_foram: nForam, por_pessoa_c: porPessoa, linhas,
      arrecadado_c: arrecadado, direto_c: direto, antecipado_c: antecipado, falta_c: falta, excesso_c: excesso,
      devedores_c: D, estornos_c: C, transferencias: liq.transferencias, pendentes: liq.pendentes, conferencias,
      ok: !erros.length && conferencias.every((c) => c.ok),
    };
  }

  function resumo(ev, r) {                                  // texto para colar no WhatsApp (negrito = *…*)
    r = r || calcular(ev);
    const L = [], data = dataBr(ev.data);
    L.push(`*${String(ev.nome || "Rateio").trim()}*${data ? ` — ${data}` : ""}`);
    L.push(`Total: ${brl(r.total_c)}`);
    L.push(`Foram ${plural(r.n_foram, "pessoa", "pessoas")} · ${brl(r.por_pessoa_c)} por pessoa`);
    if (r.linhas.some((l) => !l.foi)) L.push(r.devolver ? "Quem não foi: o dinheiro é devolvido." : "Quem não foi: o dinheiro foi abatido do total.");
    L.push(`Arrecadado: ${brl(r.arrecadado_c)} · Fornecedor já tem: ${brl(r.direto_c)} · Falta: ${brl(r.falta_c)}`);
    L.push("", "*Saldos*");
    r.linhas.forEach((l) => {
      const quem = l.pessoas > 1 ? `${l.nome} (${l.pessoas} pessoas)` : l.nome;
      const quanto = l.situacao === "deve" ? `deve ${brl(l.saldo_c)}` : l.situacao === "estorno" ? `${l.pessoas > 1 ? "recebem" : "recebe"} ${brl(-l.saldo_c)}` : l.situacao === "nao_foi" ? (l.pessoas > 1 ? "não foram" : "não foi") : "quite";
      L.push(`• ${quem}: ${quanto}`);
    });
    if (r.transferencias.length || r.pendentes.length) {
      L.push("", "*Quem paga a quem*");
      const grupo = (id) => (r.linhas.find((l) => l.id === id) || {}).pessoas > 1;
      r.transferencias.forEach((t) => L.push(`• ${t.de_nome} ${grupo(t.de) ? "pagam" : "paga"} ${brl(t.valor_c)} ${t.para === "fornecedor" ? "ao fornecedor" : `a ${t.para_nome}`}`));
      r.pendentes.forEach((p) => L.push(`• ${p.nome} ainda ${grupo(p.id) ? "recebem" : "recebe"} ${brl(p.valor_c)} (pago a mais que o total)`));
    } else if (!r.erros.length) L.push("", "Tudo certo: ninguém deve nada.");
    return L.join("\n");
  }

  // participantes a partir de uma lista de nomes (atalho do Trips: os viajantes da viagem)
  const participantesDeNomes = (nomes) => (nomes || []).map((n) => String(n || "").trim()).filter(Boolean)
    .map((nome, i) => ({ id: `p${i + 1}`, nome, pessoas: 1, foi: true }));

  const api = { centavos, reaisDe, brl, dataBr, validar, repartir, liquidar, calcular, resumo, participantesDeNomes };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.Rateio = api;
})(typeof window !== "undefined" ? window : globalThis);
