// Testes do PWA (rodam no navegador: abra testes.html). Resultado em window.__resultado.
(async function () {
  const resultados = [];
  function afirmar(c, msg) { if (!c) throw new Error(msg || "falhou"); }
  function igual(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || "diferente") + `: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); }
  async function teste(nome, fn) {
    try { limpar(); await fn(); resultados.push({ nome, ok: true }); }
    catch (e) { resultados.push({ nome, ok: false, erro: e.message }); }
  }
  function limpar() { Object.keys(localStorage).filter((k) => k.startsWith("dudoolife.")).forEach((k) => localStorage.removeItem(k)); }

  const T = (t) => `2026-01-0${t}T10:00:00`;

  await teste("mesclar: mais recente vence e exclusão não ressuscita", () => {
    const m = Dados.mesclarItens(
      [{ id: "1", titulo: "A", atualizado_em: T(1) }, { id: "2", titulo: "B", atualizado_em: T(1) }],
      [{ id: "1", titulo: "A2", atualizado_em: T(5) }, { id: "2", titulo: "B", atualizado_em: T(6), excluido_em: T(6) }, { id: "3", titulo: "C", atualizado_em: T(2) }]);
    const p = Object.fromEntries(m.map((i) => [i.id, i]));
    igual(p["1"].titulo, "A2"); afirmar(p["2"].excluido_em); afirmar(p["3"]);
  });

  await teste("lugares: cidades sem duplicar (grafia única, país da cidade)", () => {
    Dados.adicionar("lugares", { nome: "Mani", categoria: "restaurante", cidade: "São Paulo", pais: "Brasil", status: "quero_conhecer" });
    Dados.adicionar("lugares", { nome: "Arante", categoria: "bar", cidade: "Florianópolis", pais: "Brasil", status: "favorito" });
    igual(Dados.cidades(), ["Florianópolis", "São Paulo"]);
    igual(Dados.cidadeCanonica("sao paulo"), "São Paulo");
    igual(Dados.cidadeCanonica("Cidade Nova"), "Cidade Nova");
    igual(Dados.paisDaCidade("florianopolis"), "Brasil");
  });

  await teste("aniversário: dia certo, 29/02, idade e leitura da data", () => {
    const p = { nome: "Eduardo", aniversario: "10-22", ano_nascimento: "1988" };
    afirmar(Aniversario.ehAniversario(p, new Date(2026, 9, 22)) && !Aniversario.ehAniversario(p, new Date(2026, 9, 21)));
    igual(Aniversario.idade(p, new Date(2026, 9, 22)), 38); igual(Aniversario.idade(p, new Date(2026, 9, 21)), 37);
    igual(Aniversario.idade({ aniversario: "10-22" }, new Date(2026, 9, 22)), null);
    const b = { aniversario: "02-29", ano_nascimento: "2000" };
    afirmar(Aniversario.ehAniversario(b, new Date(2028, 1, 29)) && Aniversario.ehAniversario(b, new Date(2027, 1, 28)) && !Aniversario.ehAniversario(b, new Date(2027, 2, 1)));
    igual(Aniversario.lerNascimento("22/10/1988"), { aniversario: "10-22", ano_nascimento: "1988" });
    igual(Aniversario.lerNascimento("22/10"), { aniversario: "10-22", ano_nascimento: "" });
    igual(Aniversario.lerNascimento("31/02/1999"), null); igual(Aniversario.lerNascimento("22/10/88"), null);
    igual(Aniversario.formatarNascimento(p), "22/10/1988");
  });

  await teste("exclusão é lógica e some da lista", () => {
    const m = Dados.adicionar("momentos", { titulo: "X", tipo: "viagem", data: "2020-01-01" });
    afirmar(Dados.itens("momentos").length === 1);
    Dados.remover("momentos", m.id);
    igual(Dados.itens("momentos").length, 0);
    igual(Dados.ler("momentos").itens.length, 1);
  });

  await teste("data brasileira", () => {
    igual(Dados.brParaISO("13/10/2026"), "2026-10-13"); igual(Dados.brParaISO("31/02/2026"), null); igual(Dados.isoParaBR("2026-10-13"), "13/10/2026");
  });

  await teste("ferramentas: contrato igual ao do desktop", () => {
    const nomes = Ferramentas.especificacoes().map((f) => f.name).sort();
    igual(nomes, ["adicionar_na_lista", "buscar_lugares", "buscar_memorias", "buscar_momentos", "consultar_lista", "criar_momento", "guardar_memoria", "marcar_item", "proximos_marcos", "resumo_do_ano", "salvar_lugar"]);
    afirmar(Ferramentas.especificacoes().every((f) => f.type === "function" && f.parameters));
    afirmar(!nomes.some((n) => /excluir|remover|apagar|cofre|contatinho/.test(n)), "não pode haver ferramenta de exclusão/cofre");
  });

  await teste("ferramentas: busca não expõe momento privado", () => {
    Dados.adicionar("momentos", { titulo: "Diário íntimo", tipo: "experiencia", data: "2025-04-01", texto: "segredo", privado: true });
    Dados.adicionar("momentos", { titulo: "Tóquio", tipo: "viagem", data: "2025-03-10", texto: "", privado: false });
    igual(Ferramentas.executar("buscar_momentos", { texto: "segredo" }).total, 0);
    igual(Ferramentas.executar("buscar_momentos", { tipo: "viagem" }).total, 1);
  });

  await teste("ferramentas: escrita pede confirmação e só grava confirmada", () => {
    const a = { titulo: "Show", tipo: "experiencia", data: "20/12/2026" };
    const r = Ferramentas.executar("criar_momento", a);
    igual(r.status, "requer_confirmacao"); igual(Dados.itens("momentos").length, 0);
    igual(Ferramentas.executar("criar_momento", a, true).status, "criado"); igual(Dados.itens("momentos").length, 1);
    afirmar(Ferramentas.executar("criar_momento", { titulo: "X", tipo: "viagem", data: "2026-01-01" }, true).erro, "data inválida deve dar erro");
    afirmar(Ferramentas.executar("remover_momento", { id: "x" }).erro);
  });

  await teste("memória: respeita aprendizado desligado e duplicado", () => {
    igual(Ferramentas.executar("guardar_memoria", { texto: "Prefere vinho branco", camada: "preferencia" }, true).status, "criado");
    afirmar(Ferramentas.executar("guardar_memoria", { texto: "PREFERE vinho branco", camada: "preferencia" }, true).erro, "duplicado");
    Dados.definirAprendizado("fato", false);
    afirmar(Ferramentas.executar("guardar_memoria", { texto: "Alérgico a camarão", camada: "fato" }, true).erro, "aprendizado desligado");
  });

  await teste("memória: contexto traz só o relevante e marca inferido", () => {
    Dados.adicionar("memorias", { camada: "preferencia", texto: "Prefere voo de manhã", origem: "usuario", confianca: "confirmada", ativa: true });
    Dados.adicionar("memorias", { camada: "preferencia", texto: "Gosta de restaurante japonês", origem: "inferido", confianca: "inferida", ativa: true });
    Dados.adicionar("memorias", { camada: "fato", texto: "Carro atual é um Audi A4", origem: "usuario", confianca: "confirmada", ativa: true });
    const c = Dados.contextoMemoria("Que restaurante japonês você sugere?");
    afirmar(c.includes("japonês") && c.includes("inferido") && !c.includes("Audi"), c);
  });

  await teste("assistente: laço de ferramenta, contexto e histórico só texto", async () => {
    Dados.adicionar("momentos", { titulo: "Lisboa", tipo: "viagem", data: "2099-11-23" });
    Dados.adicionar("memorias", { camada: "fato", texto: "Mora em São Paulo", origem: "usuario", confianca: "confirmada", ativa: true });
    const corpos = [];
    const respostas = [
      { output: [{ type: "function_call", name: "proximos_marcos", arguments: "{}", call_id: "c1" }] },
      { output: [{ type: "message", content: [{ type: "output_text", text: "Lisboa é o próximo." }] }] },
    ];
    const a = AssistenteDudoo.criar(async (corpo) => { corpos.push(JSON.parse(JSON.stringify(corpo))); return respostas.shift(); });
    const r = await a.enviar("Qual é o próximo marco de São Paulo?");
    igual(r.texto, "Lisboa é o próximo."); igual(r.ferramentas_usadas, ["proximos_marcos"]);
    const saida = corpos[1].entrada.find((i) => i.type === "function_call_output");
    afirmar(JSON.parse(saida.output).momentos[0].titulo === "Lisboa");
    afirmar(corpos[0].instrucoes.includes("Mora em São Paulo"), "memória relevante nas instruções");
    igual(a.historico.map((m) => m.role), ["user", "assistant"]);
  });

  await teste("assistente: ação que grava vira pendência e só executa ao confirmar", async () => {
    const respostas = [
      { output: [{ type: "function_call", name: "salvar_lugar", arguments: JSON.stringify({ nome: "Zena", cidade: "Florianópolis", categoria: "restaurante" }), call_id: "c9" }] },
      { output: [{ type: "message", content: [{ type: "output_text", text: "Posso salvar o Zena. Confirma?" }] }] },
    ];
    const a = AssistenteDudoo.criar(async () => respostas.shift());
    const r = await a.enviar("Salva o Zena de Floripa");
    igual(r.pendencias.length, 1); igual(Dados.itens("lugares").length, 0);
    igual(a.confirmar(r.pendencias[0]).status, "criado"); igual(Dados.itens("lugares").length, 1);
  });

  // ---- sincronização com driver falso (semântica de ETag do Graph)
  function driverFalso(inicial = {}) {
    const arq = {}; Object.keys(inicial).forEach((k) => { arq[k] = { doc: inicial[k], v: 1 }; });
    let falharProximoEnvio = false;
    return {
      arq, enviosRealizados: 0,
      conflitarNoProximo() { falharProximoEnvio = true; },
      disponivel: () => true,
      async baixar(nome) { const a = arq[nome]; return a ? { doc: JSON.parse(JSON.stringify(a.doc)), etag: String(a.v) } : { doc: { versao: 1, itens: [] }, etag: null }; },
      async enviar(nome, doc, etag) {
        const a = arq[nome];
        if (falharProximoEnvio) { falharProximoEnvio = false; // outro aparelho gravou antes
          arq[nome] = { doc: { versao: 1, itens: [{ id: "outro", titulo: "Do outro aparelho", tipo: "viagem", data: "2020-01-01", criado_em: T(3), atualizado_em: T(3) }].concat(a ? a.doc.itens : []) }, v: (a ? a.v : 0) + 1 };
          const e = new Error("412"); e.conflito = true; throw e; }
        if (a && etag && String(a.v) !== etag) { const e = new Error("412"); e.conflito = true; throw e; }
        this.enviosRealizados++; arq[nome] = { doc: JSON.parse(JSON.stringify(doc)), v: (a ? a.v : 0) + 1 }; return String(arq[nome].v);
      },
    };
  }

  await teste("sync: mescla remoto + local e envia o resultado", async () => {
    Dados.adicionar("momentos", { titulo: "Só no iPhone", tipo: "carro", data: "2021-01-01" });
    const d = driverFalso({ momentos: { versao: 1, itens: [{ id: "r1", titulo: "Do computador", tipo: "viagem", data: "2019-01-01", criado_em: T(1), atualizado_em: T(1) }] } });
    const s = SyncDudoo.criar(d);
    afirmar(await s.tudo());
    const titulos = Dados.itens("momentos").map((m) => m.titulo).sort();
    igual(titulos, ["Do computador", "Só no iPhone"]);
    igual(d.arq.momentos.doc.itens.length, 2);
  });

  await teste("sync: conflito 412 é resolvido com nova mesclagem", async () => {
    Dados.adicionar("momentos", { titulo: "Local novo", tipo: "viagem", data: "2022-02-02" });
    const d = driverFalso({ momentos: { versao: 1, itens: [] } });
    d.conflitarNoProximo();
    const s = SyncDudoo.criar(d);
    afirmar(await s.colecao("momentos"));
    const t = d.arq.momentos.doc.itens.map((i) => i.titulo).sort();
    igual(t, ["Do outro aparelho", "Local novo"]);
    igual(Dados.itens("momentos").length, 2);
  });

  await teste("sync: exclusão feita no iPhone chega ao remoto e não ressuscita", async () => {
    const item = { id: "k1", titulo: "Apagar", tipo: "viagem", data: "2018-01-01", criado_em: T(1), atualizado_em: T(1) };
    Dados.gravar("momentos", { itens: [item] });
    Dados.remover("momentos", "k1");
    const d = driverFalso({ momentos: { versao: 1, itens: [item] } });
    await SyncDudoo.criar(d).colecao("momentos");
    afirmar(d.arq.momentos.doc.itens[0].excluido_em, "tombstone enviado");
    igual(Dados.itens("momentos").length, 0);
  });

  await teste("sync: sem alteração não reenvia o arquivo", async () => {
    const item = { id: "a1", titulo: "Igual", tipo: "viagem", data: "2018-01-01", criado_em: T(1), atualizado_em: T(1) };
    Dados.gravar("momentos", { itens: [item] });
    const d = driverFalso({ momentos: { versao: 1, itens: [item] } });
    await SyncDudoo.criar(d).colecao("momentos");
    igual(d.enviosRealizados, 0);
  });


  // ---- driver do GitHub com fetch falso (formato da Contents API)
  function fetchFalso(roteiro) {
    const chamadas = [];
    const f = async (url, init = {}) => {
      chamadas.push({ url, init });
      const r = roteiro.shift();
      return { status: r.status, ok: r.status >= 200 && r.status < 300, json: async () => r.corpo };
    };
    f.chamadas = chamadas; return f;
  }
  const b64 = (txt) => { let bin = ""; new TextEncoder().encode(txt).forEach((b) => { bin += String.fromCharCode(b); }); return btoa(bin); };

  await teste("github: arquivo inexistente vira lista vazia; lê JSON com acentos e devolve o sha", async () => {
    Nuvem.definirToken("ghp_teste");
    Nuvem.fetchFn = fetchFalso([{ status: 404 }]);
    const vazio = await Nuvem.baixar("momentos");
    igual(vazio.doc.itens.length, 0); igual(vazio.etag, null);
    Nuvem.fetchFn = fetchFalso([{ status: 200, corpo: { sha: "abc123", content: b64(JSON.stringify({ versao: 1, itens: [{ id: "1", titulo: "São Paulo ✈" }] })) } }]);
    const r = await Nuvem.baixar("momentos");
    igual(r.etag, "abc123"); igual(r.doc.itens[0].titulo, "São Paulo ✈");
    const f = Nuvem.fetchFn; afirmar(f.chamadas[0].url.includes("/repos/eduardoarqt-gif/dudoolife-dados/contents/dados/momentos.json"));
    igual(f.chamadas[0].init.headers.Authorization, "Bearer ghp_teste");
  });

  await teste("github: envia com sha, conteúdo base64 e trata 409 como conflito", async () => {
    Nuvem.definirToken("ghp_teste");
    Nuvem.fetchFn = fetchFalso([{ status: 200, corpo: { content: { sha: "novo456" } } }]);
    const sha = await Nuvem.enviar("lugares", { itens: [{ id: "x", nome: "Maní" }] }, "velho");
    igual(sha, "novo456");
    const corpo = JSON.parse(Nuvem.fetchFn.chamadas[0].init.body);
    igual(corpo.sha, "velho"); afirmar(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(corpo.content), (c) => c.charCodeAt(0)))).itens[0].nome === "Maní");
    Nuvem.fetchFn = fetchFalso([{ status: 409 }]);
    let conflito = false; try { await Nuvem.enviar("lugares", { itens: [] }, "velho"); } catch (e) { conflito = !!e.conflito; }
    afirmar(conflito, "409 deve virar conflito");
  });

  await teste("github: token recusado dá mensagem clara; sem token não sincroniza", async () => {
    Nuvem.definirToken("ruim");
    Nuvem.fetchFn = fetchFalso([{ status: 401 }]);
    let msg = ""; try { await Nuvem.baixar("momentos"); } catch (e) { msg = e.message; }
    afirmar(/token/i.test(msg), msg);
    Nuvem.definirToken("");
    afirmar(!Nuvem.disponivel());
  });

  await teste("uso da IA: custo com cache, modelo com sufixo e resumo por função", () => {
    Dados.registrarUsoIA("assistente", "gpt-4.1-mini-2025-04-14", { input_tokens: 1000, output_tokens: 200, input_tokens_details: { cached_tokens: 400 } }, ["a", "a"]);
    Dados.registrarUsoIA("classificar_peca", "modelo-novo", { input_tokens: 2000, output_tokens: 100 });
    const r = Dados.resumoUsoIA();
    afirmar(Math.abs(Dados.itens("uso_ia").find((i) => i.funcao === "assistente").custo_usd - (600 * 0.4 + 400 * 0.1 + 200 * 1.6) / 1e6) < 1e-9);
    igual(r.chamadas, 2); igual(r.porFuncao.assistente.chamadas, 1);
    igual(Dados.itens("uso_ia").find((i) => i.funcao === "assistente").ferramentas, ["a"]);
    afirmar(Dados.itens("uso_ia").find((i) => i.funcao === "classificar_peca").preco_estimado === true);
    afirmar(Dados.COLECOES.includes("uso_ia"));
  });

  await teste("assistente registra o uso de cada chamada sem guardar o conteúdo", async () => {
    const a = AssistenteDudoo.criar(async () => ({ model: "gpt-4.1-mini", usage: { input_tokens: 500, output_tokens: 50 }, output: [{ type: "message", content: [{ type: "output_text", text: "oi" }] }] }));
    await a.enviar("segredo qualquer");
    const regs = Dados.itens("uso_ia");
    igual(regs.length, 1); igual(regs[0].funcao, "assistente"); igual(regs[0].origem, "iphone");
    afirmar(!JSON.stringify(regs).includes("segredo"));
  });

  await teste("destino: perfil vira memórias (mesmos textos do computador), atualiza e remove sem duplicar", () => {
    const d = Dados.adicionar("destinos", { nome: "Singapura", tipo: "pais", pais: "", nota: 9.5, repetiria: "sim", gostei: "Limpeza e comida.", nao_gostei: "", hotel_favorito: "M Hotel", memorias: {} });
    const r = Dados.sincronizarMemoriaDestino(d.id);
    igual(r.criadas, 4);
    const textos = Dados.itens("memorias").map((m) => m.texto).sort();
    igual(textos, ["Em Singapura, o que gostei: Limpeza e comida.", "Hotel favorito em Singapura: M Hotel.", "Minha nota para Singapura: 9,5 de 10.", "Repetiria viajar para Singapura."].sort());
    igual(Dados.sincronizarMemoriaDestino(d.id), { criadas: 0, atualizadas: 0, removidas: 0 });
    Dados.atualizar("destinos", d.id, { repetiria: "nao", hotel_favorito: "" });
    const r2 = Dados.sincronizarMemoriaDestino(d.id);
    igual([r2.atualizadas, r2.removidas], [1, 1]);
    afirmar(Dados.itens("memorias").some((m) => m.texto === "Não repetiria viajar para Singapura."));
    afirmar(!Dados.itens("memorias").some((m) => /Hotel favorito/.test(m.texto)));
    igual(Dados.SITUACOES_DESTINO, { visitei: "Já visitei", quero: "Quero conhecer" });
    afirmar(Dados.COLECOES.includes("destinos"));
  });

  await teste("tarefas: concluir, reabrir e repetir avançam como no computador", () => {
    const t = Dados.adicionar("tarefas", { titulo: "Ligar", prazo: "", prioridade: "media", recorrencia: "nenhuma", categoria: "", feita: false, concluida_em: "", notas: "" });
    afirmar(Dados.alternarTarefa(t.id).feita);
    afirmar(!Dados.alternarTarefa(t.id).feita);
    const r = Dados.adicionar("tarefas", { titulo: "Condomínio", prazo: "2026-01-10", prioridade: "alta", recorrencia: "mensal", feita: false });
    const depois = Dados.alternarTarefa(r.id);
    afirmar(!depois.feita && depois.prazo > Dados.hojeISO(), "recorrente deve ir para o futuro");
    igual(Dados.proximoPrazo("2026-01-31", "mensal", "2026-01-31"), "2026-02-28");
    igual(Dados.proximoPrazo("2024-02-29", "anual", "2024-02-29"), "2025-02-28");
    igual(Dados.proximoPrazo("2026-03-01", "semanal", "2026-03-01"), "2026-03-08");
    afirmar(Dados.COLECOES.includes("tarefas") && Dados.COLECOES.includes("supermercado"));
  });

  await teste("tarefas: atrasadas e filtro de hoje", () => {
    Dados.adicionar("tarefas", { titulo: "velha", prazo: "2020-01-01", prioridade: "media", recorrencia: "nenhuma", feita: false });
    Dados.adicionar("tarefas", { titulo: "futura", prazo: "2099-01-01", prioridade: "media", recorrencia: "nenhuma", feita: false });
    igual(Dados.resumoTarefas().atrasadas, 1);
    igual(Dados.tarefasOrdenadas("hoje").map((t) => t.titulo), ["velha"]);
  });

  await teste("supermercado: seções, comprado e limpar", () => {
    const a = Dados.adicionar("supermercado", { nome: "Leite", quantidade: "", secao: "laticinios", comprado: false, origem: "" });
    Dados.adicionar("supermercado", { nome: "Maçã", quantidade: "", secao: "hortifruti", comprado: false, origem: "" });
    igual(Dados.mercadoPorSecao(false).map((g) => g[0]), ["hortifruti", "laticinios"]);
    afirmar(Dados.alternarItemMercado(a.id).comprado);
    igual(Dados.mercadoPorSecao(true).length, 1);
    igual(Dados.limparComprados(), 1);
    igual(Dados.itens("supermercado").length, 1);
  });

  await teste("supermercado: lista padrão guarda o que foi adicionado e volta com um toque", () => {
    Dados.registrarHabitual("Café"); Dados.registrarHabitual("café "); Dados.registrarHabitual("Leite");
    igual(Dados.itens("mercado_habituais").length, 2);
    igual(Dados.habituais()[0].nome, "Café");                       // mais usado primeiro
    afirmar(Dados.COLECOES.includes("mercado_habituais"));
    const cafe = Dados.habituais()[0];
    igual(Dados.adicionarHabituais([cafe.id]), 1);
    igual(Dados.adicionarHabituais([cafe.id]), 0);                  // já está por comprar: não duplica
    afirmar(Dados.itens("supermercado").some((i) => i.nome === "Café"));
  });

  await teste("pessoas: aniversário, próximos aniversários e quem reencontrar (mesmas regras do computador)", () => {
    igual(Pessoal.parseAniversario("29/02"), { md: "02-29", ano: "" });
    igual(Pessoal.parseAniversario("05-11-1990"), { md: "11-05", ano: "1990" });
    igual(Pessoal.parseAniversario(""), null);
    igual(Pessoal.parseAniversario("31/04"), undefined);
    igual(Pessoal.parseAniversario("10/10/90"), undefined);
    const ana = { nome: "Ana", aniversario: "10-20", ano_nascimento: "1990", frequencia_dias: 30, ultimo_contato: "2026-08-01" };
    const bia = { nome: "Bia", aniversario: "10-10", frequencia_dias: 0 };
    const cris = { nome: "Cris", aniversario: "02-29", frequencia_dias: 10 };
    igual(Pessoal.formatarAniversario(ana), "20/10/1990");
    igual(Pessoal.proximosAniversarios([ana, bia, cris], "2026-10-17", 30).map(([p, f]) => [p.nome, f]), [["Ana", 3]]);   // Bia já passou; Cris (28/02) está longe
    igual(Pessoal.proximosAniversarios([cris], "2027-02-20", 30).map(([p, f]) => f), [8]);                             // 29/02 vira 28/02
    igual(Pessoal.paraReencontrar([ana, bia, cris], "2026-10-17").map(([p, d]) => [p.nome, d]), [["Cris", null], ["Ana", 77]]);
  });

  await teste("saúde: resumo de medida e número brasileiro", () => {
    igual(Pessoal.numeroBR("1.234,56"), 1234.56); igual(Pessoal.numeroBR("7,5"), 7.5); igual(Pessoal.numeroBR("18.000"), 18000); igual(Pessoal.numeroBR(""), null);
    const m = [{ nome: "Peso", valor: 80, unidade: "kg", data: "2026-01-01", criado_em: "a" }, { nome: "peso", valor: 78.5, unidade: "kg", data: "2026-03-01", criado_em: "b" }, { nome: "Cintura", valor: 90, data: "2026-01-01", criado_em: "c" }];
    igual(Pessoal.resumoMedida(m, "Peso", Dados.normalizar), { nome: "peso", unidade: "kg", ultima: 78.5, data: "2026-03-01", variacao: -1.5, pontos: 2 });
  });

  await teste("pessoas, contatinhos e saúde sincronizam e seguem fora da IA", () => {
    ["pessoas", "contatinhos", "saude"].forEach((c) => afirmar(Dados.COLECOES.includes(c)));
    afirmar(!/contatinh|saude|pessoas/i.test(JSON.stringify((typeof Ferramentas !== "undefined" && Ferramentas.contrato ? Ferramentas.contrato() : []))));
  });

  await teste("contatinhos: categorias editáveis e pessoa em mais de uma (mesma regra do computador)", () => {
    afirmar(Dados.COLECOES.includes("categorias_contatinhos"));
    const cats = Pessoal.categoriasCont();
    igual(cats.map((c) => c.id), ["interesse", "conversando", "saimos", "ficando", "pausa", "encerrado"]);
    const amigos = Dados.adicionar("categorias_contatinhos", { nome: "Amigos", ativa: false, ordem: 7 });
    const a = Dados.adicionar("contatinhos", { apelido: "Ana", status: "ficando", categorias: ["ficando", amigos.id] });
    Dados.adicionar("contatinhos", { apelido: "Bia", status: "pausa" });
    const todas = Pessoal.categoriasCont(), itens = Dados.itens("contatinhos");
    igual(Pessoal.filtrarContatinhos(itens, todas, "ficando").map((c) => c.apelido), ["Ana"]);
    igual(Pessoal.filtrarContatinhos(itens, todas, amigos.id).map((c) => c.apelido), ["Ana"]);
    igual(Pessoal.filtrarContatinhos(itens, todas, "ativos").map((c) => c.apelido), ["Ana"]);
    igual(Pessoal.filtrarContatinhos(itens, todas, "tudo").length, 2);
    igual(Pessoal.apagarCategoriaCont(amigos.id), 1);
    igual(Pessoal.categoriasDe(Dados.itens("contatinhos").find((c) => c.id === a.id)), ["ficando"]);
    afirmar(!Pessoal.categoriasCont().some((c) => c.id === amigos.id));
  });

  await teste("contatinhos: link do perfil colado vira @ (mesma regra do computador)", () => {
    for (const colado of ["@ana.souza", "ana.souza", "https://www.instagram.com/ana.souza", "https://www.instagram.com/ana.souza?igsh=MzRlODBiNWFlZA==",
      "https://instagram.com/ana.souza/", "instagram.com/ana.souza/?hl=pt-br", "www.instagram.com/@ana.souza", "HTTPS://WWW.INSTAGRAM.COM/ana.souza",
      "https://www.instagram.com/_u/ana.souza/", "https://www.instagram.com/stories/ana.souza/3141592653/", "https://instagr.am/ana.souza", "https://ig.me/m/ana.souza",
      "Veja este perfil https://www.instagram.com/ana.souza?utm_source=qr", "https://www.instagram.com/ana.souza/reel/C1a2b3/"]) {
      igual(Pessoal.usuarioInstagram(colado), { usuario: "ana.souza", erro: "" }, colado);
    }
    igual(Pessoal.usuarioInstagram(""), { usuario: "", erro: "" });
    for (const ruim of ["https://www.instagram.com/p/C1a2b3/", "https://www.instagram.com/reel/C1a2b3/?igsh=x", "https://www.instagram.com/share/abc", "https://www.instagram.com/",
      "https://exemplo.com/ana", "ana souza", "a".repeat(31)]) {
      const r = Pessoal.usuarioInstagram(ruim); afirmar(r.erro && !r.usuario, ruim);
    }
  });

  await teste("vinhos: só o nome é obrigatório, entra no fim, recusa repetido e filtra (igual ao computador)", () => {
    afirmar(Dados.COLECOES.includes("vinhos"));
    Dados.anotarVinho("  Casillero   del Diablo "); Dados.anotarVinho("Aurora Brut");
    igual(Dados.anotarVinho("casillero del diablo"), null); igual(Dados.anotarVinho("   "), null);
    Dados.vinhoNovo({ nome: "Alamos", tipo: "tinto", uva: "Malbec", pais: "Argentina", preco: 79.9, nota: 4 });
    igual(Dados.vinhosOrdenados().map((v) => v.nome), ["Casillero del Diablo", "Aurora Brut", "Alamos"]);
    igual(Dados.vinhosOrdenados("tinto").map((v) => v.nome), ["Alamos"]);
    igual(Dados.vinhosOrdenados("tudo", "MALBEC").map((v) => v.nome), ["Alamos"]);
    igual(Dados.resumoVinhos(), { total: 3, com_foto: 0 });
    afirmar(Dados.listasEntradas().some((e) => e[0] === "vinhos" && e[1] === "Vinhos"));
    afirmar(Vinhos.TELAS.includes("vinhos"));
  });

  await teste("contatinhos: nome da miniatura é o mesmo do computador", () => {
    igual(Pessoal.nomeMini("abc123def456.png"), "abc123def456.jpg");
    igual(Pessoal.nomeMini("a.b.jpeg"), "a.b.jpg");
  });

  await teste("abastecimentos: média por tanque cheio, custo por km e comparativos (mesmos números do computador)", () => {
    afirmar(Dados.COLECOES.includes("abastecimentos"));
    const l = (km, litros, valor, cheio, modo, save, pct, uso, data) => ({ km, litros, valor, tanque_cheio: cheio, modo, save_ativo: save, save_pct: pct, uso, data, criado_em: data });
    const a = Abastecimentos.analisar([l(1900, 20, 124, true, "ev", true, 30, "estrada", "2026-11-10"), l(1000, 40, 240, true, "", false, null, "", "2026-10-01"),
      l(1400, 30, 180, true, "hev", false, null, "cidade", "2026-10-15"), l(1500, 10, 62, false, "", false, null, "", "2026-11-01")]);
    igual(a.trechos.map((t) => Math.round(t.media * 1000) / 1000), [13.333, 16.667]);
    igual(a.trechos.map((t) => t.litros), [30, 30]);
    const dif = (v, e) => afirmar(Math.abs(v - e) < 1e-9, `${v} ≠ ${e}`);
    dif(a.resumo.media, 15); dif(a.resumo.custo_km, 366 / 900); dif(a.resumo.preco_litro, 6.06); dif(a.resumo.melhor, 500 / 30);
    igual([a.resumo.abastecimentos, a.resumo.gasto_total], [4, 606]);
    dif(a.por_modo.hev.media, 400 / 30); dif(a.por_modo.ev.media, 500 / 30); dif(a.por_save.com.media, 500 / 30); dif(a.por_save.sem.media, 400 / 30);
    igual(Object.keys(a.por_uso).sort(), ["cidade", "estrada"]); dif(a.por_mes["2026-11"].custo_km, 186 / 500);
    igual(Abastecimentos.analisar([l(500, 30, 180, true, "", false, null, "", "2026-11-01")]).resumo.media, null);
  });

  await teste("exames: último, variação, faixa e remover laudo (mesmos números do computador)", () => {
    afirmar(Dados.COLECOES.includes("exames_resultados") && Dados.COLECOES.includes("exames_laudos"));
    igual([Exames.chave("HEMATÓCRITO (%)"), Exames.numeroBR("9.050"), Exames.numeroBR("4,73"), Exames.numeroBR("< 0,5")], ["hematocrito", 9050, 4.73, null]);
    igual([Exames.numeroCurto(1.999), Exames.faixaTexto(null, 190), Exames.faixaTexto(70, 99)], ["2", "até 190", "70 a 99"]);
    const novo = (data, valor, laudo) => Dados.adicionar("exames_resultados", Object.assign({ laudo_id: laudo, origem: "laudo" }, Exames.montar({ analito: "Colesterol total", data, valor, unidade: "mg/dL", exame: "Lipidograma", ref_max: "190" }).item));
    novo("04/01/2024", "256", ""); novo("06/02/2024", "192", "L1");
    const u = Exames.ultimos(Dados.itens("exames_resultados"))[0];
    igual([u.ultimo.valor, u.anterior.valor, u.variacao_pct, Exames.estado(u.ultimo), u.ultimo.referencia, u.pontos.length], ["192", "256", -25, "alto", "até 190", 2]);
    afirmar(Exames.montar({ analito: "", data: "01/01/2024", valor: "1" }).erro);
    const svg = Pessoal.graficoLinha(u.pontos.map((p) => [p.data, p.numero]), "mg/dL", { faixa: [null, 190], estados: u.pontos.map(Exames.estado), formatar: Exames.numeroCurto });
    afirmar(svg.includes('class="faixa"') && svg.includes("var(--erro)"));
    Exames.removerLaudo("L1");
    igual(Dados.itens("exames_resultados").map((r) => r.valor), ["256"]);
  });

  await teste("fotos dos lugares: várias por lugar, nome, provado e tirar", async () => {
    afirmar(Dados.COLECOES.includes("lugares_fotos"));
    const blob = new Blob(["x"], { type: "image/jpeg" });
    afirmar(await LugaresFotos.salvar("L1", [{ blob, nome: "Bolo  nuvem", provado: false }, { blob, nome: "", provado: true }]));
    const l = LugaresFotos.doLugar("L1");
    igual(l.map((f) => [f.nome, f.provado]), [["Bolo nuvem", false], ["", true]]);
    await LugaresFotos.salvar("L1", [{ id: l[0].id, nome: "Bolo nuvem", provado: true }, { id: l[1].id, tirar: true }]);
    igual(LugaresFotos.doLugar("L1").map((f) => [f.nome, f.provado]), [["Bolo nuvem", true]]);
    igual(LugaresFotos.doLugar("L2"), []);
  });

  await teste("supermercado: item dos dois (casa e escritório) fica salvo (igual ao computador)", () => {
    const coca = Dados.adicionar("supermercado", { nome: "Coca zero dois", comprado: false, destino: "casa" });
    Dados.registrarHabitual("Coca zero dois", "casa");
    igual(Dados.moverItemMercado(coca.id, "ambos").destino, "ambos");
    afirmar(Dados.mesmaLista("ambos", "escritorio") && !Dados.mesmaLista("casa", "escritorio"));
    Dados.remover("supermercado", coca.id); Dados.registrarHabitual("Coca zero dois", "escritorio");
    igual(Dados.destinoDoItem("coca zero dois", "casa"), "ambos");
    const outra = Dados.adicionar("supermercado", { nome: "Coca zero dois", comprado: false, destino: "ambos" });
    Dados.moverItemMercado(outra.id, "casa");
    igual(Dados.destinoDoItem("Coca zero dois", "casa"), "casa");
    Dados.remover("supermercado", outra.id);
  });

  await teste("guia de compras: onde uso e link da loja (igual ao computador)", () => {
    const copo = Dados.adicionar("guia_compras", { titulo: "Copo do teste", tipo: "produto", onde_uso: "ambos", ordem: 0 });
    for (const f of ["casa", "escritorio"]) afirmar(Dados.guiaOrdenado(f).some((i) => i.id === copo.id));
    igual([Dados.linkWeb("loja.com.br/x"), Dados.linkWeb(""), Dados.linkWeb("javascript:alert(1)")], ["https://loja.com.br/x", "", null]);
    Dados.remover("guia_compras", copo.id);
    const perfume = Dados.anotarGuia("Perfume do teste", "testar");
    afirmar(Dados.guiaOrdenado("testar").some((i) => i.id === perfume.id));
    igual(Dados.avaliarGuia(perfume.id, "vale").avaliacao, "vale");
    Dados.remover("guia_compras", perfume.id);
  });

  await teste("vinhos: marca e menu de uvas (igual ao computador)", () => {
    const v = Dados.vinhoNovo({ nome: "Vinho do teste", marca: "Vinícola Z", uva: "Uva Inventada" });
    afirmar(Dados.vinhosOrdenados("tudo", "vinicola z").some((i) => i.id === v.id));
    afirmar(Dados.uvasVinho().includes("Malbec") && Dados.uvasVinho().includes("Uva Inventada"));
    Dados.remover("vinhos", v.id);
  });

  await teste("metas: ordem, concluir/reabrir e resumo (mesma regra do computador)", () => {
    afirmar(Dados.COLECOES.includes("metas"));
    const a = Dados.adicionar("metas", { titulo: "Sem prazo", categoria: "pessoal", status: "andamento", progresso: 0, prazo: "", concluida_em: "", notas: "" });
    Dados.adicionar("metas", { titulo: "Com prazo", categoria: "saude", status: "andamento", progresso: 50, prazo: "2026-11-01", concluida_em: "", notas: "" });
    Dados.adicionar("metas", { titulo: "Parada", categoria: "outro", status: "pausada", progresso: 0, prazo: "", concluida_em: "", notas: "" });
    igual(Dados.metasOrdenadas("andamento").map((m) => m.titulo), ["Com prazo", "Sem prazo"]);
    igual(Dados.metasOrdenadas("pausada").map((m) => m.titulo), ["Parada"]);
    const feita = Dados.alternarMeta(a.id);
    igual([feita.status, feita.progresso], ["concluida", 100]); afirmar(feita.concluida_em);
    igual(Dados.metasOrdenadas("tudo").map((m) => m.titulo), ["Com prazo", "Parada", "Sem prazo"]);      // concluída vai pro fim
    const reaberta = Dados.alternarMeta(a.id);
    igual([reaberta.status, reaberta.progresso, reaberta.concluida_em], ["andamento", 99, ""]);
    igual(Dados.resumoMetas(), { total: 3, concluidas: 0, medio: 50 });                                  // (99 + 50 + 0) / 3
  });

  await teste("compras: ordem de chegada, arrastar regrava a ordem e comprados escondidos não perdem o lugar", () => {
    afirmar(Dados.COLECOES.includes("compras"));
    ["Lâmpada", "Pilha", "Fita"].forEach((n) => Dados.adicionarCompra("casa", n));
    Dados.adicionarCompra("shopping", "Camisa branca", "tam M"); Dados.adicionarCompra("escritorio", "Papel A4");
    igual(Dados.comprasDaLista("casa").map((i) => i.nome), ["Lâmpada", "Pilha", "Fita"]);
    igual(Dados.comprasDaLista("casa").map((i) => i.ordem), [1, 2, 3]);
    afirmar(Dados.adicionarCompra("casa", "   ") === null && Dados.adicionarCompra("garagem", "x") === null);
    const [a1, b1, c1] = Dados.comprasDaLista("casa");
    igual(Dados.reordenarCompras("casa", [c1.id, a1.id, b1.id]), 3);
    igual(Dados.comprasDaLista("casa").map((i) => i.nome), ["Fita", "Lâmpada", "Pilha"]);
    igual(Dados.reordenarCompras("casa", [c1.id, a1.id, b1.id]), 0);
    Dados.adicionarCompra("casa", "Cola");
    igual(Dados.comprasDaLista("casa").map((i) => i.nome), ["Fita", "Lâmpada", "Pilha", "Cola"]);        // item novo vai pro fim
    Dados.alternarCompra(a1.id);                                                                         // Lâmpada comprada (escondida)
    const visiveis = Dados.comprasDaLista("casa", true).map((i) => i.id);
    igual(visiveis.length, 3);
    Dados.reordenarCompras("casa", visiveis.slice().reverse());                                          // inverte só os visíveis
    igual(Dados.comprasDaLista("casa").map((i) => i.nome), ["Cola", "Lâmpada", "Pilha", "Fita"]);         // a comprada segue na 2ª posição
    igual(Dados.limparCompras("casa"), 1);
    igual(Dados.comprasDaLista("shopping").map((i) => i.nome), ["Camisa branca"]);                       // outras listas intactas
  });

  await teste("configuração das listas: semeia as de sempre, renomeia, move, esconde, cria e apaga (igual ao computador)", () => {
    afirmar(Dados.COLECOES.includes("listas_config"));
    igual(Dados.listasEntradas().map((e) => e[0]).slice(0, 6), ["tarefas", "supermercado", "compras:casa", "compras:escritorio", "compras:shopping", "compras:farmacia"]);   // Preços fica no Supermercado
    afirmar(Dados.listasEntradas("precos").some((e) => e[0] === "precos"));                                // aberta, aparece
    Dados.listaOcultar("precos", false); afirmar(Dados.listasEntradas().some((e) => e[0] === "precos"));  // dá pra voltar a mostrar
    Dados.listasConfig(); afirmar(Dados.listasEntradas().some((e) => e[0] === "precos"));                 // e a migração não esconde de novo
    igual(Dados.listasCompras().farmacia, "Farmácia");
    igual(Dados.listaRenomear("tarefas", "A fazer"), ""); igual(Dados.listasConfig()[0].nome, "A fazer");
    afirmar(Dados.listaRenomear("notas", "a fazer") !== "");                                              // nome repetido
    afirmar(Dados.listaMover("metas", -1)); igual(Dados.listasEntradas().map((e) => e[0]).slice(-2), ["metas", "bucket"]);
    igual(Dados.listaOcultar("delivery", true), ""); afirmar(!Dados.listasEntradas().some((e) => e[0] === "delivery"));
    afirmar(Dados.listasEntradas("delivery").some((e) => e[0] === "delivery"));                           // a aberta continua aparecendo
    Dados.listaOcultar("delivery", false);
    igual(Dados.listaNovaCompras("Pet shop"), "");
    const pet = Dados.listasConfig().find((c) => c.nome === "Pet shop");
    afirmar(Dados.adicionarCompra(pet.id, "Ração") !== null && Dados.adicionarCompra("inexistente", "x") === null);
    igual(Dados.listaApagarCompras(pet.id), 1); afirmar(!Dados.listasCompras()[pet.id]);
    igual(Dados.listaApagarCompras("tarefas"), -1);                                                       // lista fixa não apaga
  });

  await teste("vínculo do momento: opções por tipo, nome atual e viagem sem se ligar a si mesma", () => {
    Dados.adicionar("garagem", { marca: "BYD", modelo: "Song Plus", situacao: "atual" });
    const v1 = Dados.adicionar("momentos", { titulo: "Orlando", tipo: "viagem", data: "2022-07-01" });
    Dados.adicionar("momentos", { titulo: "Dia do carro", tipo: "carro", data: "2025-10-01" });
    Dados.adicionar("metas", { titulo: "Correr 10 km", status: "andamento", progresso: 0 });
    const carros = Dados.opcoesVinculo("carro"); igual(carros.map((c) => c[1]), ["BYD Song Plus"]);
    igual(Dados.opcoesVinculo("viagem").map((c) => c[1]), ["Orlando (2022)"]);
    igual(Dados.opcoesVinculo("meta").map((c) => c[1]), ["Correr 10 km"]);
    igual(Dados.opcoesVinculo("inventado"), []);
    igual(Dados.nomeDoVinculo("carro", carros[0][0]), "BYD Song Plus");
    igual(Dados.nomeDoVinculo("carro", "apagado", "Carro vendido"), "Carro vendido");
    igual(Object.keys(Dados.VINCULOS), ["carro", "viagem", "lugar", "destino", "pessoa", "meta", "sonho"]);
    afirmar(v1.id);
  });

  await teste("receitas: ingredientes vão ao mercado sem duplicar", () => {
    Dados.adicionar("supermercado", { nome: "Cebola", quantidade: "", secao: "outros", comprado: false, origem: "" });
    const r = Dados.adicionar("receitas", { nome: "Risoto", categoria: "prato", ingredientes: "- arroz arbóreo\n- cebola\n\n• queijo", favorita: true });
    igual(Dados.ingredientesDaReceita(r), ["arroz arbóreo", "cebola", "queijo"]);
    igual(Dados.enviarReceitaAoMercado(r.id), { novos: 2, repetidos: 1 });
    igual(Dados.enviarReceitaAoMercado(r.id), { novos: 0, repetidos: 3 });
    afirmar(Dados.itens("supermercado").some((i) => i.origem === "Risoto"));
    afirmar(Dados.enviarReceitaAoMercado(Dados.adicionar("receitas", { nome: "Ovo", ingredientes: "" }).id).erro);
  });

  await teste("filmes e bucket: filtros e realizado preenche a data", () => {
    Dados.adicionar("filmes", { titulo: "A", tipo: "filme", status: "quero", favorito: false });
    Dados.adicionar("filmes", { titulo: "B", tipo: "filme", status: "assistido", favorito: true, nota: 5 });
    igual(Dados.filmesOrdenados("quero").map((t) => t.titulo), ["A"]);
    igual(Dados.filmesOrdenados("favoritos").map((t) => t.titulo), ["B"]);
    const x = Dados.adicionar("bucket", { titulo: "Aurora", categoria: "viagem", prioridade: "alta", status: "desejado", prazo: "", realizado_em: "" });
    const y = Dados.alternarBucket(x.id);
    igual([y.status, y.realizado_em], ["realizado", Dados.hojeISO()]);
    igual(Dados.bucketOrdenado("abertos").length, 0);
    igual(Dados.alternarBucket(x.id).status, "desejado");
    afirmar(["receitas", "filmes", "bucket"].every((c) => Dados.COLECOES.includes(c)));
  });

  await teste("garagem: ordem, nome e tempo de posse", () => {
    Dados.adicionar("garagem", { marca: "Peugeot", modelo: "206", ano: "2004", situacao: "teve", data_compra: "2012-03-01", data_venda: "2014-03-01" });
    Dados.adicionar("garagem", { marca: "Audi", modelo: "A4", ano: "2023", situacao: "atual", data_compra: "2023-09-15" });
    Dados.adicionar("garagem", { marca: "Porsche", modelo: "911", situacao: "quero" });
    igual(Dados.carrosOrdenados("tudo").map((c) => c.situacao), ["atual", "teve", "quero"]);
    const c = Dados.carrosOrdenados("teve")[0];
    igual([Dados.nomeCarro(c), Dados.tempoDePosse(c)], ["Peugeot 206", "2 anos"]);
    igual(Dados.nomeCarro({ apelido: "Fusca do vô" }), "Fusca do vô");
    afirmar(Dados.COLECOES.includes("garagem"));
  });

  await teste("caminho da vida: marcos em S e o bonequinho anda por comprimento de arco", () => {
    const g = Dados.geoCaminho(7);
    igual(g.pts.length, 7);
    igual(g.pts[0][1], g.pts[2][1]);                 // 3 marcos por linha
    afirmar(g.pts[3][1] > g.pts[2][1], "a 4ª marca está na linha de baixo");
    afirmar(g.pts[3][0] > g.pts[4][0], "a linha de baixo anda ao contrário (S)");
    afirmar(g.dist.every((d, i) => i === 0 || d > g.dist[i - 1]), "distâncias crescem");
    const p0 = Dados.pontoNoCaminho(g, 0), pf = Dados.pontoNoCaminho(g, g.total + 50);
    igual([p0.x, p0.y], g.pts[0]); igual([pf.x, pf.y], g.pts[6]);
    const meio = Dados.pontoNoCaminho(g, (g.dist[0] + g.dist[1]) / 2);
    afirmar(meio.x > g.pts[0][0] && meio.x < g.pts[1][0] && meio.dx > 0);
    igual(Dados.geoCaminho(1).total, 0);
  });

  await teste("guarda-roupa: custo por uso", () => {
    igual(GuardaRoupa.custoPorUso(200, 4), 50); igual(GuardaRoupa.custoPorUso(90, 0), null); igual(GuardaRoupa.custoPorUso(null, 5), null);
    igual(GuardaRoupa.reais(1234.5), "R$ 1.234,50"); igual(GuardaRoupa.numeroBR("129,90"), 129.9);
    const m = GuardaRoupa.melhorCustoPorUso([{ nome: "A", preco: 100, usos: 2 }, { nome: "B", preco: 100, usos: 10 }, { nome: "C", preco: null, usos: 9 }]);
    igual(m.peca.nome, "B"); igual(m.custo, 10);
  });

  await teste("guarda-roupa: recorte de fundo liso (branco com retângulo vermelho)", () => {
    const w = 40, h = 40, px = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { const X = i % w, Y = (i - X) / w, dentro = X >= 10 && X < 30 && Y >= 10 && Y < 30; px.set(dentro ? [220, 20, 20, 255] : [255, 255, 255, 255], i * 4); }
    igual(Array.from(GuardaRoupa.medianaBorda(px, w, h)), [255, 255, 255]);
    const a = GuardaRoupa.recortarPixels(px, w, h, 38);
    igual(a[0], 0); igual(a[5 * w + 35], 0); igual(a[20 * w + 20], 255); igual(a[10 * w + 10], 255);
    afirmar(GuardaRoupa.recorteValido(GuardaRoupa.fracaoTransparente(a)), "400/1600 de peça é válido");
    const c = GuardaRoupa.caixaDoAlfa(a, w, h); igual([c.x, c.y, c.w, c.h], [10, 10, 20, 20]);
    const s = GuardaRoupa.suavizarAlfa(a, w, h); igual(s[0], 0); igual(s[20 * w + 20], 255); afirmar(s[10 * w + 9] > 0 && s[10 * w + 9] < 255, "borda suavizada");
    // peça igual ao fundo (imagem toda lisa) → quase tudo some → inválido
    const lisa = new Uint8ClampedArray(w * h * 4).fill(255);
    afirmar(!GuardaRoupa.recorteValido(GuardaRoupa.fracaoTransparente(GuardaRoupa.recortarPixels(lisa, w, h, 38))), "imagem lisa não é recorte válido");
  });

  await teste("guarda-roupa: coleções malas e provador sincronizam", () => { afirmar(Dados.COLECOES.includes("malas") && Dados.COLECOES.includes("provador")); });

  await teste("guarda-roupa: encaixe no provador", () => {
    const m = { centro_x: 500, ombros_y: 300, cintura_y: 600, largura_ombro_a_ombro: 200, largura_quadril: 220, pes_y: 1500 };
    const c = GuardaRoupa.encaixe(m, "camiseta", 100, 120);      // largura 290, altura 348
    igual(c.w, 290); igual(Math.round(c.h), 348); igual(c.x, 355); igual(Math.round(c.y), Math.round(300 - 0.06 * 348));
    const b = GuardaRoupa.encaixe(m, "baixo", 100, 200);          // largura 286, altura 572
    igual(b.w, 286); igual(b.h, 572); igual(b.x, 357); igual(Math.round(b.y * 10), Math.round((600 - 0.02 * 572) * 10));
    afirmar(GuardaRoupa.encaixe(m, "calcado", 100, 50) !== null, "calçado com pes_y encaixa");
    igual(GuardaRoupa.encaixe({ centro_x: 5, ombros_y: 1, cintura_y: 2, largura_ombro_a_ombro: 9, largura_quadril: 9 }, "calcado", 10, 10), null);
    igual(GuardaRoupa.encaixe(m, "acessorio", 10, 10), null); igual(GuardaRoupa.encaixe(null, "cima", 10, 10), null);
  });

  await teste("guarda-roupa: sugerir look por ocasião", () => {
    const R = (id, categoria, cor, extra) => Object.assign({ id, nome: id, categoria, cor, usos: 0, ultimo_uso: "" }, extra);
    const roupas = [
      R("c1", "camisa", "Branca", { ocasioes: ["trabalho"], usos: 9, ultimo_uso: "2026-10-17" }), R("c2", "camisa", "Azul", { ocasioes: ["trabalho"], usos: 1, ultimo_uso: "2026-10-06" }),
      R("c3", "camiseta", "Vermelha", { ocasioes: ["trabalho"], usos: 4, ultimo_uso: "2026-10-16" }),
      R("b1", "calca", "Jeans", { ocasioes: ["trabalho"] }), R("b2", "calca", "Verde", { ocasioes: ["trabalho"] }),
      R("p1", "camiseta", "Preta", {}), R("p2", "bermuda", "Bege", { ocasioes: ["praia"] }),
    ];
    const s = GuardaRoupa.sugerirLook(roupas, "trabalho", [], "2026-10-18");
    afirmar(["c1", "c2", "c3"].includes(s.cima.id) && ["b1", "b2"].includes(s.baixo.id), "só peças da ocasião");
    igual(s.cima.id, "c2"); igual(s.baixo.id, "b1");                // menos usada, parada há mais tempo; jeans é neutro
    afirmar(/não é usad|ainda não/.test(s.motivo), "motivo em português: " + s.motivo);
    // duas cores fortes diferentes juntas perdem para neutra + forte
    igual(GuardaRoupa.sugerirLook([R("x", "camiseta", "Vermelha", {}), R("y", "camiseta", "Preta", {}), R("z", "calca", "Verde", {})], "casual", [], "2026-10-18").cima.id, "y");
    // peça sem ocasião conta como casual; ocasião sem peças = null
    igual(GuardaRoupa.sugerirLook(roupas, "casual", [], "2026-10-18").cima.id, "p1"); igual(GuardaRoupa.sugerirLook(roupas, "festa", [], "2026-10-18"), null);
    // evita repetir o último look salvo; "outra sugestão" muda
    const s2 = GuardaRoupa.sugerirLook(roupas, "trabalho", [{ id: "L", criado_em: "2026-10-17", pecas: [s.cima.id, s.baixo.id] }], "2026-10-18");
    afirmar(!(s2.cima.id === s.cima.id && s2.baixo.id === s.baixo.id), "não repete o último look");
    const o1 = GuardaRoupa.sugerirLook(roupas, "trabalho", [], "2026-10-18", 1);
    afirmar(o1.cima.id !== s.cima.id || o1.baixo.id !== s.baixo.id, "outra sugestão difere");
    // mesma cor em cima e embaixo é evitada
    igual(GuardaRoupa.sugerirLook([R("a", "camiseta", "Azul", {}), R("b", "calca", "Azul", {}), R("c", "calca", "Preta", {})], "casual", [], "2026-10-18").baixo.id, "c");
  });

  await teste("closet: cor, desenho, páginas e look das peças escolhidas", () => {
    igual(Closet.corHex("Azul-marinho"), Closet.corHex("marinho")); afirmar(Closet.corHex("Azul") !== Closet.corHex("Azul-marinho"), "marinho não é azul comum");
    afirmar(Closet.corHex("Verde-escuro") !== Closet.corHex("Verde"), "verde-escuro tem cor própria"); afirmar(/^#[0-9a-f]{6}$/.test(Closet.corHex("furta-cor")), "cor desconhecida tem padrão");
    igual([["Jeans preto", "calca"], ["Calça", "calca"], ["Tênis branco", "calcado"], ["Mocassim", "calcado"], ["Bota", "calcado"], ["Suéter", "moletom"], ["Polo", "polo"]].map(([nome, categoria]) => Closet.desenho({ nome, categoria })), ["jeans", "calca", "tenis", "sapato", "bota", "tricot", "camiseta"]);
    const l = [1, 2, 3, 4, 5, 6, 7]; igual(Closet.pagina(l, 0, 6).itens.length, 6); igual(Closet.pagina(l, 1, 6).itens, [2, 3, 4, 5, 6, 7]); igual(Closet.pagina(l, 2, 6).pag, 0); igual(Closet.pagina(l, -1, 6).pag, 1); igual(Closet.pagina([], 0, 6).total, 1);
    const roupas = [{ id: "c", categoria: "camisa" }, { id: "t", categoria: "camiseta" }, { id: "j", categoria: "casaco" }, { id: "b", categoria: "calca" }, { id: "s", categoria: "calcado" }];
    igual(Closet.selecaoDoLook({ pecas: ["t", "j", "b", "s"] }, roupas), { cima: "j", baixo: "b", calcado: "s" });
    const looks = [{ id: "1", pecas: ["c", "b"] }, { id: "2", pecas: ["c", "b", "s"] }];
    igual(Closet.acharLook(looks, { cima: "c", baixo: "b", calcado: "s" }).id, "2"); igual(Closet.acharLook(looks, { cima: "c", baixo: "b", calcado: null }).id, "1"); igual(Closet.acharLook(looks, { cima: "t", baixo: "b" }), null); igual(Closet.acharLook(looks, { cima: "c", baixo: null }), null);
  });

  await teste("closet: prova virtual escolhe a foto de referência de cada peça e monta o pedido", () => {
    const roupas = [{ id: "c1", nome: "Camisa vinho", cor: "Vinho", categoria: "camisa" }, { id: "c2", nome: "Camisa branca", categoria: "camisa", arquivo: "c2.png" },
      { id: "b1", nome: "Calça grafite", cor: "Grafite", categoria: "calca" }, { id: "b2", nome: "Calça bege", categoria: "calca" }, { id: "s1", nome: "Tênis", categoria: "calcado" }];
    const looks = [{ id: "L1", pecas: ["c1", "b2", "s1"], arquivo: "l1.webp" }, { id: "L2", pecas: ["c2", "b1"], arquivo: "l2.webp" }, { id: "L3", pecas: ["b2"], arquivo: "" }];
    let p = Closet.montarProva({ cima: "c1", baixo: "b1", calcado: null }, roupas, looks);      // camisa do look 1 + calça do look 2
    igual(p.refs, ["l1.webp", "l2.webp"]); afirmar(p.instrucao.includes("image 2") && p.instrucao.includes("image 3") && p.instrucao.includes("Camisa vinho (Vinho)"), "cita as imagens e as peças");
    afirmar(p.instrucao.includes("bare"), "sem calçado: pés como na base");
    p = Closet.montarProva({ cima: "c2", baixo: "b2", calcado: "s1" }, roupas, looks);          // foto da própria peça + look + mesmo look para o calçado
    igual(p.refs, ["c2.png", "l1.webp"]); afirmar(p.instrucao.includes("image 2 shows this garment") && !p.instrucao.includes("bare"), "peça com foto própria");
    igual(Closet.montarProva({ cima: null, baixo: null }, roupas, looks).erro, "Escolha uma camisa e uma calça para provar.");
    afirmar(/foto/.test(Closet.montarProva({ cima: "c1", baixo: null }, roupas, []).erro), "sem nenhuma foto não dá para provar");
    igual(Closet.chaveDaProva({ cima: "a", baixo: "b" }), "a|b|-");
    igual(Closet.chaveDaProva({ cima: "a", baixo: "b" }, true), "a|b|-|dentro");
    afirmar(Closet.montarProva({ cima: "c1", baixo: "b1" }, roupas, looks, true).instrucao.includes("NO belt"), "por dentro e sem cinto");
    afirmar(Closet.montarProva({ cima: "c1", baixo: "b1" }, roupas, looks).instrucao.includes("untucked"), "solta por padrão");
    igual(Closet.OCASIOES, GuardaRoupa.OCASIOES);
  });

  await teste("closet: acha o corpo da camisa fotografada com as mangas abertas", () => {
    const alt = Array.from({ length: 100 }, (_, i) => (i >= 30 && i < 70 ? 60 : 20));
    igual(Closet.colunasDoCorpo(alt, 100, 60), [30, 69]); igual(Closet.colunasDoCorpo(alt, 100, 120), null); igual(Closet.colunasDoCorpo(new Array(100).fill(60), 100, 60), null);
  });

  await teste("guarda-roupa: sugerir mala por dias e clima", () => {
    const roupas = [];
    for (let i = 0; i < 10; i++) roupas.push({ id: "t" + i, categoria: "camiseta", usos: i }, { id: "k" + i, categoria: "calca", usos: i }, { id: "s" + i, categoria: "calcado", usos: i });
    roupas.push({ id: "b1", categoria: "bermuda", usos: 0 }, { id: "b2", categoria: "bermuda", usos: 1 }, { id: "j1", categoria: "casaco", usos: 0 }, { id: "j2", categoria: "moletom", usos: 0 }, { id: "j3", categoria: "casaco", usos: 3 }, { id: "ac", categoria: "acessorio", favorito: true }, { id: "ad", categoria: "acessorio", favorito: false });
    const cat = (r, c) => r.pecas.filter((id) => roupas.find((p) => p.id === id).categoria === c).length;
    const q = GuardaRoupa.sugerirMala(roupas, 5, "quente");           // 4 camisetas, 2 calças, 2 bermudas, 0 agasalho, 2 calçados, 1 acessório
    igual([cat(q, "camiseta"), cat(q, "calca"), cat(q, "bermuda"), cat(q, "casaco") + cat(q, "moletom"), cat(q, "calcado"), cat(q, "acessorio")], [4, 2, 2, 0, 2, 1]);
    afirmar(q.pecas.includes("t0") && !q.pecas.includes("t9"), "prefere as menos usadas");
    const f = GuardaRoupa.sugerirMala(roupas, 20, "frio");             // máx 8 camisetas, 7 calças, sem bermuda, 2 agasalhos
    igual([cat(f, "camiseta"), cat(f, "calca"), cat(f, "bermuda"), cat(f, "casaco") + cat(f, "moletom")], [8, 7, 0, 2]);
    const mi = GuardaRoupa.sugerirMala(roupas, 1, "misto");
    igual(cat(mi, "calca"), 1); igual(cat(mi, "casaco") + cat(mi, "moletom"), 1); igual(cat(GuardaRoupa.sugerirMala(roupas, 3, "ameno"), "bermuda"), 1);
  });

  await teste("ordem manual: arrastar regrava a ordem nas listas e o que está escondido não perde o lugar", () => {
    const t = ["A", "B", "C", "D"].map((n) => Dados.adicionar("tarefas", { titulo: n, prazo: "", prioridade: "media", recorrencia: "nenhuma", feita: false }));
    const nomes = () => Dados.comOrdem(Dados.tarefasOrdenadas("tudo")).map((x) => x.titulo);
    const antes = nomes();
    Dados.alternarTarefa(t[1].id);                                                          // B concluída: escondida no filtro "abertas"
    const visiveis = Dados.tarefasOrdenadas("abertas").map((x) => x.id);
    igual(visiveis.length, 3);
    afirmar(Dados.reordenarVisiveis("tarefas", visiveis.slice().reverse()) > 0);
    igual(Dados.comOrdem(Dados.tarefasOrdenadas("abertas")).map((x) => x.id), visiveis.slice().reverse());
    igual(Dados.reordenarVisiveis("tarefas", visiveis.slice().reverse()), 0);              // soltar no mesmo lugar não muda nada
    igual(antes.length, 4);
    // item novo (sem ordem) vai para depois dos que já têm posição
    const nova = Dados.adicionar("tarefas", { titulo: "Nova", prazo: "", prioridade: "media", recorrencia: "nenhuma", feita: false });
    igual(Dados.comOrdem(Dados.tarefasOrdenadas("abertas")).pop().id, nova.id);
    afirmar(Dados.COLECOES.includes("guia_compras") && Dados.COLECOES.includes("mercado_compras"));
  });

  await teste("supermercado: registrar compra guarda o valor, tira o carrinho e soma por mês", () => {
    const a = Dados.adicionar("supermercado", { nome: "Leite", quantidade: "", secao: "outros", comprado: false, origem: "" });
    Dados.adicionar("supermercado", { nome: "Café", quantidade: "", secao: "outros", comprado: false, origem: "" });
    Dados.alternarItemMercado(a.id);
    afirmar(Dados.registrarCompraMercado({ valor: "0" }).erro && Dados.registrarCompraMercado({ valor: "abc" }).erro);
    afirmar(Dados.registrarCompraMercado({ valor: "10", data: "31/02/2026" }).erro, "data inválida");
    igual(Dados.itens("mercado_compras").length, 0);
    const r = Dados.registrarCompraMercado({ valor: "1.152,90", local: "Atacadão", data: "05/10/2026" });
    igual([r.compra.valor, r.compra.data, r.compra.itens, r.compra.nomes], [1152.9, "2026-10-05", 1, "Leite"]);
    igual(Dados.itens("supermercado").map((i) => i.nome), ["Café"]);                          // só o carrinho saiu
    Dados.registrarCompraMercado({ valor: "50,5", data: "20/10/2026", tirar: false });
    Dados.registrarCompraMercado({ valor: "200", data: "15/09/2026" });
    const meses = Dados.gastoMercadoPorMes();
    igual(meses.map((m) => m.mes), ["2026-10", "2026-09"]);
    igual([meses[0].total, meses[0].compras, meses[0].media], [1203.4, 2, 601.7]);
    igual(Dados.gastoMercadoDoMes("2026-01").total, 0);
    igual(Dados.mesPorExtenso("2026-10"), "Outubro de 2026");
    igual(Dados.limiteMercado(), 0);                                                              // sem resumo do Dudoo: sem teto
    Dados.adicionar("financas_resumo", { dados: { meses: [], orcamentos: [{ categoria: "Gasolina", limite_mensal: 700 }, { categoria: "Mercado", limite_mensal: 1300 }] } });
    igual(Dados.limiteMercado(), 1300);
    igual([Dados.numeroBR("18.000"), Dados.numeroBR("7,5"), Dados.numeroBR(""), Number.isNaN(Dados.numeroBR("x"))], [18000, 7.5, null, true]);
  });

  await teste("guia de compras: filtros, busca e resumo", () => {
    Dados.adicionar("guia_compras", { tipo: "produto", titulo: "Airfryer", categoria: "casa", avaliacao: "vale", preco: 399.9, nota: "Faz tudo.\nFácil de lavar." });
    Dados.adicionar("guia_compras", { tipo: "produto", titulo: "Tênis barato", categoria: "calcado", avaliacao: "nao_vale", onde: "Shopping" });
    Dados.adicionar("guia_compras", { tipo: "medida", titulo: "Camisa social", categoria: "roupa", medidas: "M · pescoço 39" });
    igual(Dados.guiaOrdenado("tudo").map((i) => i.titulo), ["Camisa social", "Tênis barato", "Airfryer"]);       // categorias na ordem do guia
    igual(Dados.guiaOrdenado("vale").map((i) => i.titulo), ["Airfryer"]);
    igual(Dados.guiaOrdenado("nao_vale").map((i) => i.titulo), ["Tênis barato"]);
    igual(Dados.guiaOrdenado("medida").map((i) => i.titulo), ["Camisa social"]);
    igual(Dados.guiaOrdenado("tudo", "LAVAR").map((i) => i.titulo), ["Airfryer"]);
    igual(Dados.resumoGuia(), { total: 3, vale: 1, nao_vale: 1, medidas: 1 });
  });

  await teste("guia de compras: anotação rápida entra no fim, recusa repetido e o joinha liga/desliga (igual ao computador)", () => {
    const a = Dados.anotarGuia("  Pão   integral "), b = Dados.anotarGuia("Queijo");
    igual(Dados.guiaOrdenado("tudo").map((i) => i.titulo), ["Pão integral", "Queijo"]);       // fim da lista, na ordem anotada
    afirmar(Dados.anotarGuia("pao INTEGRAL") === null && Dados.guiaRepetido("queijo") && Dados.anotarGuia("   ") === null);
    igual(Dados.itens("guia_compras").length, 2);
    igual(a.avaliacao, "vale");                                                                  // já entra com 👍
    igual(Dados.avaliarGuia(a.id, "nao_vale").avaliacao, "nao_vale");
    igual(Dados.avaliarGuia(a.id, "nao_vale").avaliacao, "");
    igual(Dados.avaliarGuia(a.id, "vale").avaliacao, "vale");                                    // tocar de novo tira a opinião
    igual(Dados.avaliarGuia(b.id, "talvez").avaliacao, "");
  });

  await teste("rateio: os casos compartilhados com o computador e o Trips dão o mesmo resultado (contas e texto do WhatsApp)", async () => {
    const casos = await (await fetch("rateio_casos.json", { cache: "no-store" })).json();
    igual(casos.length >= 10, true);
    casos.forEach((c) => { const r = Rateio.calcular(c.evento); igual(r, c.esperado); igual(Rateio.resumo(c.evento, r), c.texto); });
  });

  await teste("rateio: casal pesa 2, centavos não se perdem e editar pagamento recalcula", () => {
    const ev = { nome: "x", total: 100, participantes: [{ id: "a", nome: "A" }, { id: "b", nome: "B" }, { id: "c", nome: "C" }], pagamentos: [] };
    igual(Rateio.repartir(10000, [1, 1, 1]), [3334, 3333, 3333]);
    igual(Rateio.calcular(Object.assign({}, ev, { participantes: [{ id: "a", nome: "A" }, { id: "c", nome: "C", pessoas: 2 }], total: 400 })).linhas.map((l) => l.cota_c), [13333, 26667]);
    igual(Rateio.calcular(ev).falta_c, 10000);
    ev.pagamentos.push({ id: "1", participante_id: "a", valor: 100, tipo: "direto" }); igual(Rateio.calcular(ev).falta_c, 0);
    ev.pagamentos[0].valor = 40; igual(Rateio.calcular(ev).falta_c, 6000);
    igual([Rateio.brl(123456), Rateio.brl(5), Rateio.dataBr("2026-12-20")], ["R$ 1.234,56", "R$ 0,05", "20/12/2026"]);
  });

  await teste("rateio: o evento é gravado e volta igual na coleção rateios", () => {
    const e = Dados.adicionar("rateios", { nome: "Lancha", data: "2026-12-20", total: 1500, nao_foi: "abater", viagem_id: "", dono: "", participantes: [{ id: "a", nome: "Ana", pessoas: 1, foi: true }], pagamentos: [{ id: "g1", participante_id: "a", valor: 10, data: "2026-12-01", tipo: "direto" }] });
    const lido = Dados.itens("rateios").find((r) => r.id === e.id);
    igual([lido.nome, lido.participantes[0].nome, lido.pagamentos[0].valor], ["Lancha", "Ana", 10]);
    Dados.remover("rateios", e.id); igual(Dados.itens("rateios").some((r) => r.id === e.id), false);
  });

  await teste("notas: ordem (fixadas primeiro), busca, título e etiquetas", () => {
    afirmar(Dados.COLECOES.includes("notas"));
    const a = Dados.adicionar("notas", { texto: "\n Banana\nfruta", tags: ["casa"], fixada: false });
    const b = Dados.adicionar("notas", { texto: "Laranja", tags: [], fixada: true });
    igual(Dados.notasOrdenadas().map((n) => n.id), [b.id, a.id]);
    igual(Dados.notasOrdenadas("fixadas").map((n) => n.id), [b.id]);
    igual(Dados.notasOrdenadas("tudo", "FRUTA").map((n) => n.id), [a.id]);
    igual(Dados.notasOrdenadas("tudo", "casa").map((n) => n.id), [a.id]);
    igual(Dados.tituloDaNota(a.texto), "Banana");
    igual(Dados.tituloDaNota(""), "Nota vazia");
    igual(Dados.etiquetasDeNota("casa, casa, dudoo-life,  ideias "), ["casa", "ideias"]);
    Dados.atualizar("notas", a.id, { texto: "Banana 2" });
    igual(Dados.itens("notas").find((n) => n.id === a.id).texto, "Banana 2");
  });

  await teste("notas: formatação (negrito, riscado, títulos, listas, tabela) vai e volta e some do título/prévia", () => {
    const txt = "# Réveillon\n**P12** - 1.200 e ~~caro~~\n1. um\n2. dois\n• bola\n- traço\n| A | B |\n|---|---|\n| **1** | 2 |\n\nfim 2**3";
    const ls = Dados.notaLinhas(txt);
    igual(ls.map((l) => l.tipo), ["h1", "p", "ol", "ol", "ul", "dash", "tabela", "p", "p"]);
    igual(Dados.notaLinhasParaTexto(ls), txt);
    igual(Dados.notaLinhasParaTexto(Dados.notaLinhas("1. a\n5. b\ntexto\n9. c")), "1. a\n2. b\ntexto\n1. c");
    const n = { texto: "# **Compras** de ~~hoje~~\n| Item | Qtd |\n|---|---|\n| leite | 2 |\n1. pão" };
    igual([Dados.tituloDaNota(n.texto), Dados.notaPrevia(n)], ["Compras de hoje", "Item · Qtd"]);
    igual(Dados.notaTextoPlano("fim 2**3"), ["fim 2**3"]);
  });

  await teste("finanças: decisão (palpite × sua marca), assinaturas, economia e planejamento cortando", () => {
    afirmar(Dados.COLECOES.includes("financas_resumo") && Dados.COLECOES.includes("financas_marcas"));
    const meses = ["2026-10", "2026-11", "2026-12"].map((m, i) => ({ mes: m, entradas: 1000, saidas: 800 + i * 100, saldo: 200 - i * 100, parcelas: 0 }));
    const dados = { mes_atual: "2026-10", meses, recorrentes: [
      { base: "netflix", nome: "Netflix", grupo: "cartoes", origem: "Cartão", meses: 4, media: 50, minimo: 50, maximo: 50, futuros: 2, essencial_padrao: false, assinatura: true, presentes: ["2026-10", "2026-11"] },
      { base: "luz", nome: "Luz", grupo: "despesas", origem: "Luz", meses: 4, media: 200, minimo: 150, maximo: 250, futuros: 2, essencial_padrao: true, assinatura: false, presentes: ["2026-10", "2026-11", "2026-12"] },
      { base: "academia", nome: "Academia", grupo: "cartoes", origem: "Cartão", meses: 5, media: 120, minimo: 120, maximo: 120, futuros: 2, essencial_padrao: false, assinatura: true, presentes: ["2026-11", "2026-12"] }] };
    igual(Financas.recorrentes(dados, {}).map((r) => r.decisao), ["", "essencial", ""]);                      // luz é essencial por palpite
    igual(Financas.assinaturas(dados, {}).map((r) => r.base), ["netflix", "academia"]);
    igual(Financas.economia(dados, {}), { itens: [], por_mes: 0, por_ano: 0 });
    const mk = { netflix: "cortar", luz: "cortar" };                                                       // a sua decisão vale mais que o palpite
    igual(Financas.recorrentes(dados, mk).map((r) => r.decisao), ["cortar", "cortar", ""]);
    igual(Financas.assinaturas(dados, mk).map((r) => r.base), ["netflix", "academia"]);
    const eco = Financas.economia(dados, mk);
    igual([eco.por_mes, eco.por_ano], [250, 3000]);
    const plano = Financas.planejamento(dados, mk, 12);
    igual(plano.map((p) => [p.mes, p.economia_cortando, p.saldo_cortando]), [["2026-10", 250, 450], ["2026-11", 250, 350], ["2026-12", 200, 200]]);   // só soma onde o gasto aparece
    igual(Financas.planejamento(dados, {}, 2).length, 2);
  });

  await teste("delivery: favoritos primeiro, filtros, busca e resumo", () => {
    afirmar(Dados.COLECOES.includes("delivery"));
    const A = (o) => Dados.adicionar("delivery", Object.assign({ tipo: "pizza", canal: "app", telefone: "", pedir: "", nao_pedir: "", notas: "", ordem: 0, nota: null }, o));
    A({ nome: "Zermatt", situacao: "pedi", nota: 7, nao_pedir: "portuguesa (só cebola)" }); A({ nome: "Cheiro Verde", situacao: "favorito", nota: 10, pedir: "calabresa" });
    A({ nome: "Duos Pizza", situacao: "testar" }); A({ nome: "Di Roma", situacao: "evitar", nota: 0 });
    igual(Dados.deliveryOrdenado().map((d) => d.nome), ["Cheiro Verde", "Zermatt", "Duos Pizza", "Di Roma"]);
    igual(Dados.deliveryOrdenado("testar").map((d) => d.nome), ["Duos Pizza"]);
    igual(Dados.deliveryOrdenado("tudo", "CEBOLA").map((d) => d.nome), ["Zermatt"]);
    igual(Dados.resumoDelivery(), { total: 4, testar: 1, favorito: 1, pedi: 1, evitar: 1 });
  });

  await teste("escritório: só as tarefas com prazo de hoje até 3 dias, na ordem do prazo e do horário", () => {
    afirmar(Dados.COLECOES.includes("escritorio_tarefas"));
    const dia = (n) => { const d = new Date(Dados.hojeISO() + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    Dados.adicionar("escritorio_tarefas", { dados: { tarefas: [
      { titulo: "Longe", prazo: dia(10), horario: "", detalhe: "" }, { titulo: "Ontem", prazo: dia(-1), horario: "", detalhe: "" },
      { titulo: "Tarde", prazo: dia(2), horario: "15:00", detalhe: "015-26" }, { titulo: "Cedo", prazo: dia(2), horario: "09:00", detalhe: "" },
      { titulo: "Hoje", prazo: dia(0), horario: "", detalhe: "" }, { titulo: "Limite", prazo: dia(3), horario: "", detalhe: "" }] }, assinatura: "x", gerado_em: "" });
    igual(Dados.escritorioProximas(3).map((t) => t.titulo), ["Hoje", "Cedo", "Tarde", "Limite"]);
    igual(Dados.escritorioProximas(0).map((t) => t.titulo), ["Hoje"]);
    igual([0, 1, 5].map((n) => Dados.fraseDoPrazo(n)), ["hoje", "amanhã", "em 5 dias"]);
  });

  await teste("supermercado: casa e escritório separados, voltam da lista padrão e a compra pode ser só de uma lista", () => {
    afirmar(Dados.moverItemMercado("x", "lua") === null);
    const A = (nome, destino) => Dados.adicionar("supermercado", { nome, quantidade: "", secao: "outros", comprado: false, origem: "", destino });
    const leite = A("Leite", "casa"), papel = A("Papel A4", "escritorio"), cafe = A("Café", "casa"), antigo = Dados.adicionar("supermercado", { nome: "Sem destino", comprado: false });
    Dados.registrarHabitual("Papel A4", "escritorio");
    igual(Dados.mercadoPorDestino(false).map(([d, itens]) => [d, itens.map((i) => i.nome)]), [["casa", ["Café", "Leite", "Sem destino"]], ["escritorio", ["Papel A4"]]]);   // item antigo (sem destino) é de casa
    Dados.alternarItemMercado(cafe.id);
    igual(Dados.mercadoPorDestino(false)[0][1].map((i) => i.nome), ["Leite", "Sem destino", "Café"]);                           // comprado vai por último
    igual(Dados.mercadoPorDestino(true)[0][1].map((i) => i.nome), ["Leite", "Sem destino"]);
    Dados.moverItemMercado(leite.id, "escritorio");
    igual(Dados.mercadoPorDestino(true).map((g) => g[0]), ["casa", "escritorio"]);
    Dados.remover("supermercado", papel.id); Dados.alternarItemMercado(leite.id);                                              // comprados: Café (casa) e Leite (escritório)
    const so = Dados.registrarCompraMercado({ valor: "50", destino: "escritorio" });
    igual([so.compra.destino, so.compra.itens, so.compra.nomes], ["escritorio", 1, "Leite"]);
    igual(Dados.itens("supermercado").filter((i) => i.comprado).map((i) => i.nome), ["Café"]);                                 // o comprado de casa ficou
    Dados.remover("mercado_habituais", Dados.itens("mercado_habituais").find((h) => h.nome === "Papel A4").id);
    Dados.registrarHabitual("Papel A4", "escritorio");
    const h = Dados.habituais().find((x) => x.nome === "Papel A4");
    igual(Dados.adicionarHabituais([h.id]), 1);
    igual(Dados.itens("supermercado").find((i) => i.nome === "Papel A4" && !i.excluido_em).destino, "escritorio");              // volta para o escritório
  });

  await teste("lugares: status 'Quero repetir' existe e conta como já visitado no mapa", () => {
    igual(Dados.STATUS.quero_repetir, "Quero repetir");
    const r = DudooMapa.resumo([{ nome: "A", cidade: "Cidade R", pais: "Brasil", status: "quero_repetir" }, { nome: "B", cidade: "Cidade R", pais: "Brasil", status: "quero_conhecer" }], []);
    igual(r.visitados, 1); igual(r.desejos, 1);
  });

  await teste("presentes: anotação rápida de uma linha recusa repetido da mesma pessoa (igual ao computador)", () => {
    const ana = Dados.adicionar("pessoas", { nome: "Ana", circulo: "amigos" });
    const g = Dados.anotarPresente("  Sapatilha n.38 - dado   Natal 2025 ", ana.id);
    igual([g.ideia, g.pessoa_id, g.situacao], ["Sapatilha n.38 - dado Natal 2025", ana.id, "ideia"]);
    afirmar(Dados.anotarPresente("sapatilha N.38 - dado natal 2025", ana.id) === null && Dados.presenteRepetido("Sapatilha n.38 - dado Natal 2025", ana.id));
    afirmar(Dados.anotarPresente("Sapatilha n.38 - dado Natal 2025", "") !== null);          // geral é outra lista
    afirmar(Dados.anotarPresente("   ") === null);
  });

  await teste("presentes: gerais primeiro, pessoas por nome, ideia antes de já dei; pessoa excluída vira geral", () => {
    afirmar(Dados.COLECOES.includes("presentes"));
    const ana = Dados.adicionar("pessoas", { nome: "Ana" }), bia = Dados.adicionar("pessoas", { nome: "Bia" });
    const G = (o) => Dados.adicionar("presentes", Object.assign({ pessoa_id: "", situacao: "ideia", preco: null, onde: "", ocasiao: "", notas: "" }, o));
    G({ ideia: "Perfume", pessoa_id: bia.id }); G({ ideia: "Kit de vinho" }); G({ ideia: "Bolsa", pessoa_id: ana.id, situacao: "dado" }); G({ ideia: "Echarpe", pessoa_id: ana.id });
    const ver = (f, b) => Dados.presentesAgrupados(f, b).map(([p, l]) => [p ? p.nome : null, l.map((g) => g.ideia)]);
    igual(ver(), [[null, ["Kit de vinho"]], ["Ana", ["Echarpe", "Bolsa"]], ["Bia", ["Perfume"]]]);
    igual(ver("dado"), [["Ana", ["Bolsa"]]]);
    igual(ver("tudo", "BIA"), [["Bia", ["Perfume"]]]);
    igual(Dados.resumoPresentes(), { total: 4, gerais: 1, ideia: 3, comprado: 0, dado: 1 });
    Dados.remover("pessoas", bia.id);
    igual(ver().map((g) => g[0]), [null, "Ana"]);
  });

  await teste("cidades avulsas: entram na lista, não duplicam e deixam de ser vazias quando ganham um lugar", () => {
    afirmar(Dados.COLECOES.includes("cidades_lugares"));
    igual(Dados.adicionarCidade("  gramado ", "Brasil"), "");
    igual(Dados.cidades(), ["gramado"]);
    igual(Dados.paisDaCidade("Gramado"), "Brasil");
    afirmar(Dados.adicionarCidade("GRAMADO").includes("já está"));
    afirmar(Dados.adicionarCidade("  ") !== "");
    igual(Dados.cidadesSemLugar().length, 1);
    Dados.adicionar("lugares", { nome: "Café Colonial", categoria: "cafe", cidade: Dados.cidadeCanonica("gramado"), pais: "", status: "quero_conhecer" });
    igual(Dados.cidadesSemLugar().length, 0);
    igual(Dados.cidades(), ["gramado"]);
    afirmar(Dados.adicionarCidade("Gramado").includes("já está"));
  });

  await teste("cidade anotada some sozinha quando o último lugar sai ou muda de cidade (igual ao computador)", () => {
    Dados.adicionarCidade("Gramado");
    const a = Dados.adicionar("lugares", { nome: "Café", categoria: "cafe", cidade: "Gramado", pais: "", status: "quero_conhecer" });
    const b = Dados.adicionar("lugares", { nome: "Chocolate", categoria: "outro", cidade: "Gramado", pais: "", status: "quero_conhecer" });
    Dados.remover("lugares", a.id); igual(Dados.cidades(), ["Gramado"]);
    Dados.remover("lugares", b.id); igual(Dados.cidades(), []); igual(Dados.itens("cidades_lugares").length, 0);
    Dados.adicionarCidade("Canela"); igual(Dados.cidades(), ["Canela"]);                                       // sem lugar nenhum ainda: continua
    const c = Dados.adicionar("lugares", { nome: "Bar", categoria: "bar", cidade: "Canela", pais: "", status: "quero_conhecer" });
    Dados.atualizar("lugares", c.id, { cidade: "Gramado" }); igual(Dados.cidades(), ["Gramado"]);
  });

  await teste("cidade anotada tem situação (quero conhecer, visitado, favorito, quero repetir) e aparece no filtro dela", () => {
    igual(Dados.adicionarCidade("Gramado"), ""); igual(Dados.adicionarCidade("Canela", "", "favorito"), ""); igual(Dados.adicionarCidade("Bento", "", "inventado"), "");
    const st = (n) => Dados.cidadesSemLugar().find((c) => c.nome === n).status;
    igual([st("Gramado"), st("Canela"), st("Bento")], ["quero_conhecer", "favorito", "quero_conhecer"]);
  });

  await teste("fotos de fundo: semente, rodízio do dia, fixar, mover, enquadrar e remover (igual ao computador)", () => {
    afirmar(Dados.COLECOES.includes("fundos"));
    igual(Dados.fundosTodos().map((f) => f.id), ["fundo_1", "fundo_2", "fundo_3", "fundo_4"]);
    igual(Dados.fundosTodos().length, 4);                                                                  // não semeia duas vezes
    igual(Dados.fundosTodos()[0].atualizado_em, "2026-11-20T00:00:00");                                    // semente com data fixa e antiga (a mescla fica com a edição de verdade)
    igual(Dados.diaNumero(new Date(2026, 10, 20)), 20777);                                                  // igual ao Python: dias desde 01/01/1970
    const dia = new Date(2026, 10, 20), base = Dados.diaNumero(dia);
    igual(Dados.fundoDoDia(dia).id, "fundo_" + (base % 4 + 1));
    Dados.fundoAtivar("fundo_1", false);
    const ativos = Dados.fundosTodos().filter((f) => f.ativa).map((f) => f.id);
    igual(ativos, ["fundo_2", "fundo_3", "fundo_4"]); igual(Dados.fundoDoDia(dia).id, ativos[base % 3]);
    Dados.fundoFixar("fundo_3", true); igual(Dados.fundoDoDia(new Date(2026, 0, 1)).id, "fundo_3");
    Dados.fundoFixar("fundo_2", true); igual(Dados.fundosTodos().filter((f) => f.fixa).map((f) => f.id), ["fundo_2"]);
    Dados.fundoFixar("fundo_2", false); igual(Dados.fundosTodos().filter((f) => f.fixa).length, 0);
    afirmar(Dados.fundoMover("fundo_4", -1)); igual(Dados.fundosTodos().map((f) => f.id), ["fundo_1", "fundo_2", "fundo_4", "fundo_3"]);
    afirmar(!Dados.fundoMover("fundo_1", -1));
    const e = Dados.fundoEnquadrar("fundo_1", 1.7, -3); igual([e.foco_x, e.foco_y], [1, 0]);
    const nova = Dados.fundoAdicionar("  Praia   linda "); igual([nova.nome, nova.arquivo, nova.ordem], ["Praia linda", nova.id + ".jpg", 5]);
    igual(Dados.fundosTodos().slice(-1)[0].id, nova.id);
    Dados.fundoRemover("fundo_2"); igual(Dados.fundosTodos().length, 4); igual(Dados.fundosTodos().length, 4);   // a semente não ressuscita
  });

  await teste("notas em cartões: grupos por período, data, prévia e pasta (igual ao computador)", () => {
    const hoje = new Date(2026, 10, 20), n = (texto, quando, extra) => Object.assign({ id: texto, texto, atualizado_em: quando, fixada: false, tags: [] }, extra);
    igual(Dados.notaGrupo(n("a\nb", "2026-09-09T10:00:00", { fixada: true }), hoje), "Fixadas");
    igual(["2026-11-20T09:15:00", "2026-11-19T22:00:00", "2026-11-18T08:00:00", "2026-11-03T08:00:00", "2026-10-10T08:00:00", "2025-03-01T08:00:00"].map((q) => Dados.notaGrupo(n("a", q), hoje)),
      ["Hoje", "Ontem", "Últimos 7 dias", "Últimos 30 dias", "Outubro", "2025"]);
    igual(["2026-11-20T09:15:00", "2026-11-19T22:00:00", "2026-11-18T08:00:00", "2026-09-09T08:00:00"].map((q) => Dados.notaRotuloData(n("a", q), hoje)), ["09:15", "ontem", "quarta-feira", "09/09/2026"]);
    const x = n("\n  Título aqui  \n\nSegunda linha\nterceira", "2026-11-20T09:15:00", { tags: ["Marketing - Conteudo", "x"] });
    igual([Dados.tituloDaNota(x.texto), Dados.notaPrevia(x), Dados.notaPasta(Object.assign({}, x, { categoria: "k1" }), [{ id: "k1", nome: "Marketing" }])], ["Título aqui", "Segunda linha", "Marketing"]);
    igual(Dados.notaPasta(Object.assign({}, x, { categoria: "apagada" }), []), "Geral");
    igual([Dados.notaCategoriaErro("Geral"), Dados.notaCategoriaErro(" "), Dados.notaCategoriaErro("a,b"), Dados.notaCategoriaErro("Casa")], ["Já existe uma categoria com esse nome.", "Dê um nome para a categoria.", "O nome da categoria não pode ter vírgula.", ""]);
    igual([Dados.notaPrevia(n("só título", "")), Dados.notaPasta(n("a", ""), [])], ["", "Geral"]);
    const c1 = Dados.notaCategoriaNova("Casa"), c2 = Dados.notaCategoriaNova("Trabalho");
    Dados.notaCategoriaMover(c2.id, -1);
    igual(Dados.notaCategorias().map((k) => k.nome), ["Trabalho", "Casa"]);
    igual(Dados.notaCategoriaErro("casa"), "Já existe uma categoria com esse nome.");
    Dados.remover("notas_categorias", c1.id); Dados.remover("notas_categorias", c2.id);
    igual(Dados.notaDataHora(n("a", "")), "");
  });

  await teste("mapa: lugar sem coordenadas e sem país entra pela cidade achada (igual ao computador)", () => {
    const L = (nome, cidade, status) => ({ nome, cidade, pais: "", status, categoria: "outro" });
    const lugares = [L("Mercado Central", "São Luís", "quero_conhecer"), L("Praia", "São Luís", "visitado"), L("Sem cidade", "", "quero_conhecer")];
    igual(DudooMapa.pontosDe(lugares, {}, [], [], []), []);
    const geo = [{ nome: "são luís", pais: "Brasil", lat: -2.53, lon: -44.3 }];
    const pts = DudooMapa.pontosDe(lugares, {}, [], [], geo);
    igual(pts.map((p) => [p.nome, p.status, p.lat, p.aprox]), [["São Luís (2 lugares)", "visitado", -2.53, true]]);
    Dados.adicionar("lugares", { nome: "Mercado Central", categoria: "outro", cidade: "São Luís", pais: "", status: "quero_conhecer" });
    igual(Dados.cidadesSemGeo(), ["São Luís"]);
    Dados.guardarGeoCidade("são luís", { lat: -2.53, lon: -44.3, pais: "Brasil" });
    igual(Dados.cidadesSemGeo(), []); igual(Dados.cidadesGeo().length, 1);
    igual(Dados.cidadesSemLugar().length, 0);                                                              // a cidade com lugares não vira “cidade vazia”
    Dados.guardarGeoCidade("São Luís", { lat: -2.5, lon: -44.2 }); igual(Dados.itens("cidades_lugares").length, 1);
  });

  await teste("uso da IA: modelo Claude tem preço de referência e fica marcado como estimado", () => {
    const h = Dados.precoIA("claude-haiku-5-5"), s = Dados.precoIA("claude-sonnet-5-5");
    igual([h.preco, h.exato, s.preco], [[0.1, 0.01, 0.5], false, [2, 0.1, 10]]);
    igual(Dados.precoIA("gpt-4.1-mini").exato, true);
  });

  await teste("texto do assistente: tira o markdown da tela e, para falar, também emojis e hífens de lista (igual ao computador)", () => {
    const T = AssistenteDudoo.Texto, bruto = "Você visitou **3 países**:\n- 🇺🇸 Estados Unidos\n* Tailândia (2020)\n## Fim\nÉ só falar `agora`.";
    igual(T.exibir(bruto), "Você visitou 3 países:\n- 🇺🇸 Estados Unidos\n- Tailândia (2020)\nFim\nÉ só falar agora.");
    igual(T.falar(bruto), "Você visitou 3 países: Estados Unidos. Tailândia (2020). Fim. É só falar agora.");
    igual(T.partes("Oi. Tudo bem? Sim!"), ["Oi. ", "Tudo bem? ", "Sim!"]);
  });

  await teste("uso da IA medido no servidor: manda origem/versão, lê o uso do mês e traduz os erros", async () => {
    const orig = window.fetch, guarda = localStorage.getItem("dudoolife.tokenIA"); let corpoEnviado = null, urlUso = "", cab = null;
    window.DUDOO_CONFIG = Object.assign({}, window.DUDOO_CONFIG, { proxyIA: "https://exemplo/_functions/dudoo_life_ia", versao: "9.9.9" });
    localStorage.setItem("dudoolife.tokenIA", "seg");
    try {
      window.fetch = async (u, i) => { if (String(u).endsWith("dudoo_life_uso")) { urlUso = u; cab = i.headers; return { ok: true, status: 200, json: async () => ({ ok: true, custo_usd: 1.5, chamadas: 3, limite_usd: 50, por_dia: {} }) }; }
        corpoEnviado = JSON.parse(i.body); return { ok: true, status: 200, json: async () => ({ output: [] }) }; };
      const j = await AssistenteDudoo.usoDoServidor();
      igual([j.custo_usd, j.chamadas, urlUso, cab["X-Dudoo-Token"]], [1.5, 3, "https://exemplo/_functions/dudoo_life_uso", "seg"]);
      await AssistenteDudoo.criar().enviar("oi");
      igual([corpoEnviado.origem, corpoEnviado.versao], ["iphone", "9.9.9"]);
      window.fetch = async () => ({ ok: false, status: 403, json: async () => ({}) });
      let msg = ""; try { await AssistenteDudoo.usoDoServidor(); } catch (e) { msg = e.message; }
      afirmar(/recusado/.test(msg));
      localStorage.removeItem("dudoolife.tokenIA"); msg = ""; try { await AssistenteDudoo.usoDoServidor(); } catch (e) { msg = e.message; }
      afirmar(/token/i.test(msg));
    } finally { window.fetch = orig; if (guarda === null) localStorage.removeItem("dudoolife.tokenIA"); else localStorage.setItem("dudoolife.tokenIA", guarda); }
  });

  await teste("menor preço já achado na lista de mercado: mesmas regras do computador", () => {
    const M = (nome, preco) => ({ nome, preco, mercado: "giassi", mercado_nome: "Giassi", data: "2026-11-20", produto: nome });
    const menores = [M("Leite integral 1 L", 4.38), M("Leite condensado Moça", 5.96), M("Doce de leite Aviação (pote de plástico)", 13.68), M("Creme de leite Piracanjuba", 3),
      M("Peito de peru Soltíssimo", 17.98), M("Molho de tomate Pomarola", 2.49), M("Arroz parboilizado Urbano 1 kg", 3.38), M("Arroz branco 5 kg", 19.9), M("Melancia kg", 1.9), M("Ovos brancos dúzia", 11)];
    const p = (n) => { const r = Precos.menorPara(n, menores); return r ? r.preco : null; };
    igual(["Peito peru", "Molho tomate", "Doce de leite", "Ovo"].map(p), [17.98, 2.49, 13.68, 11]);
    igual(["Mel", "Bala de banana", "   "].map(p), [null, null, null]);
    igual(["Leite", "Arroz", "Arroz branco", "Leite condensado"].map(p), [4.38, 3.38, 19.9, 5.96]);
    const q = Precos.parse([{ id: "atual", atualizado_em: "2026-11-20T00:00:00", quadro: { data: "2026-11-20", mercados: [{ chave: "fort", nome: "Fort Atacadista" }],
      itens: [{ item_id: "a", nome: "Sal refinado 1 kg", precos: { fort: { preco: 2.5, produto: "Sal X", visto_em: "2026-11-19" }, giassi: { preco: 3.1 } } }] } }]);
    const f = Precos.menoresDe(q);                                          // quadro antigo (sem `menores`): usa os preços atuais
    igual([f.length, f[0].preco, f[0].mercado_nome, f[0].data], [1, 2.5, "Fort Atacadista", "2026-11-19"]);
  });

  await teste("sincronização: envios ao mesmo tempo do mesmo arquivo entram na fila e conflitos são repetidos", async () => {
    let remoto = { versao: 1, itens: [] }, marca = 1, conflitos = 0, ativos = 0, maxAtivos = 0, recusarProximos = 2; const estados = [];
    const driver = { disponivel: () => true,
      baixar: async () => { ativos++; maxAtivos = Math.max(maxAtivos, ativos); await new Promise((r) => setTimeout(r, 15)); ativos--; return { doc: JSON.parse(JSON.stringify(remoto)), etag: marca }; },
      enviar: async (c, doc, etag) => { await new Promise((r) => setTimeout(r, 15)); if (recusarProximos > 0 || etag !== marca) { recusarProximos--; conflitos++; const e = new Error("conflito"); e.conflito = true; throw e; } remoto = { versao: 1, itens: doc.itens }; return ++marca; } };
    const s = SyncDudoo.criar(driver, (t, ok) => estados.push([t, ok]));
    Dados.adicionar("supermercado", { nome: "Mel", comprado: false });
    const a = s.colecao("supermercado"); Dados.adicionar("supermercado", { nome: "Arroz", comprado: false });
    const b = s.colecao("supermercado");
    igual(await Promise.all([a, b]), [true, true]);
    igual(maxAtivos, 1);                                                                                     // nunca dois ao mesmo tempo no mesmo arquivo
    igual(remoto.itens.map((i) => i.nome).sort(), ["Arroz", "Mel"]);
    afirmar(conflitos >= 2 && !estados.some((e) => e[0] === "Falha ao enviar"));
    recusarProximos = 99; Dados.adicionar("supermercado", { nome: "Sal", comprado: false });
    igual(await s.colecao("supermercado"), false);                                                          // depois de 4 recusas, aí sim avisa
    afirmar(estados[estados.length - 1][0] === "Falha ao enviar");
  });

  await teste("assistente nas listas: anota, não duplica, consulta, marca e nunca apaga (mesmas regras do computador)", () => {
    const run = (n, a) => Ferramentas.executar(n, a, true);
    igual(Ferramentas.executar("marcar_item", { lista: "supermercado", item: "x" }).status, "requer_confirmacao");        // marcar ainda pergunta
    igual([Ferramentas.gravaDireto("adicionar_na_lista"), Ferramentas.gravaDireto("marcar_item")], [true, false]);         // anotar grava direto
    igual(Ferramentas.descrever("adicionar_na_lista", { lista: "supermercado", itens: ["Pão", "Leite"] }), "Anotar em Supermercado: Pão, Leite");
    const r = run("adicionar_na_lista", { lista: "supermercado", itens: ["Pão", "Leite", "pão"] });
    igual([r.status, r.adicionados, r.repetidos], ["criado", ["Pão", "Leite"], ["pão"]]);
    afirmar(Dados.itens("mercado_habituais").some((h) => h.nome === "Pão"));
    igual(run("adicionar_na_lista", { lista: "supermercado", itens: ["Pão"] }).erro, "Já está na lista: Pão.");
    igual(run("consultar_lista", { lista: "supermercado" }).itens.map((i) => i.nome).sort(), ["Leite", "Pão"]);
    igual(run("marcar_item", { lista: "supermercado", item: "pao" }).mensagem, "Feito! Marquei “Pão” como comprado.");
    igual([run("consultar_lista", { lista: "supermercado" }).total, run("consultar_lista", { lista: "supermercado", incluir_concluidos: true }).total], [1, 2]);
    afirmar(/já está como comprado/.test(run("marcar_item", { lista: "supermercado", item: "Pão" }).erro));
    afirmar(/Casa, Escritório/.test(run("adicionar_na_lista", { lista: "compras", itens: ["Lâmpada"] }).erro));
    igual(run("adicionar_na_lista", { lista: "compras", lista_de_compras: "casa", itens: ["Lâmpada"] }).lista, "Compras · Casa");
    afirmar(/DD\/MM\/AAAA/.test(run("adicionar_na_lista", { lista: "tarefas", itens: ["Ligar"], prazo: "amanhã" }).erro));
    run("adicionar_na_lista", { lista: "tarefas", itens: ["Ligar pro contador"], prazo: "30/11/2026" });
    igual(Dados.itens("tarefas").find((t) => t.titulo === "Ligar pro contador").prazo, "2026-11-30");
    Dados.adicionar("pessoas", { nome: "Marina Alves", circulo: "amigos" });
    afirmar(/para Marina Alves/.test(run("adicionar_na_lista", { lista: "presentes", itens: ["Vela"], pessoa: "marina" }).mensagem));
    afirmar(/Não achei/.test(run("adicionar_na_lista", { lista: "presentes", itens: ["Vela"], pessoa: "Zé" }).erro));
    igual(run("adicionar_na_lista", { lista: "vinhos", itens: ["Alamos"] }).status, "criado");
    afirmar(/Já está na lista/.test(run("adicionar_na_lista", { lista: "vinhos", itens: [" alamos "] }).erro));
    Dados.atualizar("vinhos", Dados.itens("vinhos")[0].id, { tipo: "tinto", uva: "Malbec", pais: "Argentina", nota: 4, preco: 79.9, onde: "Giassi", notas: "ótimo com carne" });
    igual(run("consultar_lista", { lista: "vinhos", texto: "malbec" }).itens.map((i) => [i.nome, i.detalhe]),
      [["Alamos", "Tinto · Malbec · Argentina · 4 estrelas · R$ 79,90 · comprado em Giassi · ótimo com carne"]]);
    afirmar(!!run("marcar_item", { lista: "vinhos", item: "Alamos" }).erro);
    ["filmes", "bucket", "metas", "delivery", "guia_compras"].forEach((l) => { igual(run("adicionar_na_lista", { lista: l, itens: ["Item " + l] }).status, "criado"); igual(run("consultar_lista", { lista: l, texto: "item " + l }).total, 1); });
    igual(run("marcar_item", { lista: "filmes", item: "Item filmes" }).status, "atualizado");
    afirmar(/Não conheço/.test(run("consultar_lista", { lista: "cofre" }).erro));
    afirmar(/Não conheço/.test(run("consultar_lista", { lista: "contatinhos" }).erro));
  });

  await teste("produto do guia no mercado: só os aprovados, com o preço daquele produto (mesmas regras do computador)", () => {
    const G = (titulo, avaliacao = "vale", preco = null, tipo = "produto") => ({ id: titulo, titulo, avaliacao, preco, tipo });
    const guia = [G("Sabão MLL Ype com secante"), G("Pão Pullman Artesano original"), G("Coxa e sobrecoxa empanada Lar 1.5kg", "vale", 29.9),
      G("Pão Santa edwiges Golden bread fermentação natural"), G("Pão de queijo ruim", "nao_vale"), G("Doce de leite Aviação"), G("Camisa M", "vale", null, "medida")];
    const coleta = [{ nome: "Pão Pullman Artesano", produto: "Pão Pullman Artesano Original 500g", preco: 11.99, mercado_nome: "Atacadão", data: "2026-11-13" },
      { nome: "Sabão Omo", produto: "Sabão Omo 1 L", preco: 9, mercado_nome: "Fort", data: "2026-11-13" }];
    const de = (n) => Precos.doGuia(n, guia, coleta).map((g) => [g.titulo, g.preco, g.fonte]);
    igual(de("Pão"), [["Pão Pullman Artesano original", 11.99, "coleta"], ["Pão Santa edwiges Golden bread fermentação natural", null, ""]]);
    igual(de("sobrecoxa"), [["Coxa e sobrecoxa empanada Lar 1.5kg", 29.9, "guia"]]);
    igual(de("Sabão"), [["Sabão MLL Ype com secante", null, ""]]);
    igual([de("Leite"), de("Secante"), de("Camisa"), de("  ")], [[], [], [], []]);
    igual(de("Doce de leite"), [["Doce de leite Aviação", null, ""]]);
  });

  await teste("anotar em lista grava direto e, se a IA falhar depois, diz o que entrou", async () => {
    const passos = [{ output: [{ type: "function_call", name: "adicionar_na_lista", call_id: "c1", arguments: JSON.stringify({ lista: "supermercado", itens: ["Azeitona"] }) }] }];
    const a = AssistenteDudoo.criar(async () => { if (passos.length) return passos.shift(); throw new Error("Sem conexão com o assistente."); });
    const r = await a.enviar("põe azeitona no mercado");
    igual([r.texto, r.pendencias.length, r.gravou], ["Feito! Anotei em Supermercado: Azeitona.", 0, true]);
    afirmar(Dados.itens("supermercado").some((i) => i.nome === "Azeitona"));
  });

  await teste("voz: fecha o microfone antes de falar e escolhe uma voz que toca", () => {
    const V = AssistenteDudoo.Voz, v = (name, lang = "pt-BR") => ({ name, lang });
    igual(V.escolherVoz([v("Eddy"), v("Joana", "pt-PT"), v("Luciana")]).name, "Luciana");
    igual(V.escolherVoz([v("Eddy"), v("Google português do Brasil")]).name, "Google português do Brasil");
    igual([V.escolherVoz([v("Eddy"), v("Flo")]), V.escolherVoz([])], [null, null]);
    const u = (name, voiceURI) => ({ name, voiceURI, lang: "pt-BR" });
    const luciana = [u("Luciana", "com.apple.voice.compact.pt-BR.Luciana"), u("Luciana (Aprimorada)", "com.apple.voice.enhanced.pt-BR.Luciana")];
    igual(V.escolherVoz(luciana).name, "Luciana (Aprimorada)");
    igual(V.escolherVoz(luciana.concat(u("Fernanda", "com.apple.voice.premium.pt-BR.Fernanda"))).name, "Fernanda");
    let fechou = 0; V._ouvindo = { abort() { fechou++; } }; V.soltarMicrofone(); V.soltarMicrofone();
    igual([fechou, V._ouvindo], [1, null]);
    const parar = V.parar; let paradas = 0; V.parar = () => { paradas++; };                                   // o microfone não pode cancelar a liberação
    V._falas = null; V.calar(); igual(paradas, 0); V._falas = [1]; V.calar(); igual(paradas, 1); V._falas = null; V.parar = parar;
  });

  await teste("voz: o bip do teste é um WAV válido e o toque no microfone não toca nada", () => {
    const V = AssistenteDudoo.Voz, bytes = (u) => Uint8Array.from(atob(u.split(",")[1]), (c) => c.charCodeAt(0));
    const som = bytes(V.wav(880, 0.1)), mudo = bytes(V.wav(0, 0.1));
    igual([String.fromCharCode(...som.slice(0, 4)), String.fromCharCode(...som.slice(8, 12)), som.length, mudo.length], ["RIFF", "WAVE", 844, 844]);
    afirmar(som.slice(44).some((b) => b !== 128) && mudo.slice(44).every((b) => b === 128));
    const midia = V._midia; let tocou = 0; V._midia = () => { tocou++; return Promise.resolve(); };
    V.liberar(true); igual(tocou, 0); V.liberar(); igual(tocou, 1); V._midia = midia; V.parar();
  });

  await teste("tokens: um texto só leva os dois para um ícone novo", () => {
    const antes = [localStorage.getItem("dudoolife.githubToken"), localStorage.getItem("dudoolife.tokenIA")];
    localStorage.removeItem("dudoolife.githubToken"); localStorage.removeItem("dudoolife.tokenIA");
    igual(Tokens.pacote(), "");
    Nuvem.definirToken("gh-teste"); localStorage.setItem("dudoolife.tokenIA", "ia-teste ção");
    const p = Tokens.pacote(); afirmar(p.startsWith("dudoolife-tokens:") && !p.includes("gh-teste"));
    localStorage.removeItem("dudoolife.githubToken"); localStorage.removeItem("dudoolife.tokenIA");
    igual(Tokens.aplicar("  D" + p.slice(1, 30) + "\n" + p.slice(30) + " "), { github: true, ia: true });          // maiúscula e quebra de linha de quem colou em Notas
    igual([Nuvem.token(), localStorage.getItem("dudoolife.tokenIA")], ["gh-teste", "ia-teste ção"]);
    igual([Tokens.aplicar("um token qualquer"), Tokens.aplicar("dudoolife-tokens:%%%")], [null, null]);
    ["dudoolife.githubToken", "dudoolife.tokenIA"].forEach((k, n) => (antes[n] === null ? localStorage.removeItem(k) : localStorage.setItem(k, antes[n])));
  });

  await teste("mercado por setor: organiza pelo nome, lembra a escolha e separa casa do escritório (igual ao computador)", () => {
    const casos = { "Água com gás": "bebidas", Monster: "bebidas", Coca: "bebidas", "Bala de banana": "mercearia", "Leite condensado": "mercearia", "Molho tomate": "mercearia",
      "Creme leite": "mercearia", Nescau: "mercearia", "Café preto": "mercearia", "Limão": "hortifruti", "Limões": "hortifruti", Ovo: "hortifruti", Banana: "hortifruti", "Pão": "padaria",
      "Pães": "padaria", Leite: "laticinios", "Peito peru": "laticinios", "Peito de frango": "acougue", "Água sanitária": "limpeza", "Papel toalha": "limpeza",
      "Papel higiênico": "higiene", "Creme dental": "higiene", "Parafuso": "outros" };
    igual(Object.entries(casos).filter(([n, s]) => Dados.secaoPeloNome(n) !== s).map(([n]) => n + "=" + Dados.secaoPeloNome(n)), []);
    Dados.itens("supermercado").forEach((i) => Dados.remover("supermercado", i.id)); Dados.itens("mercado_habituais").forEach((i) => Dados.remover("mercado_habituais", i.id));
    const A = (nome, destino = "casa") => Dados.adicionar("supermercado", { nome, quantidade: "", secao: "outros", comprado: false, origem: "", destino });
    A("Coca"); A("Banana"); const mel = A("Mel"); A("Monster"); A("Banana", "escritorio");
    const vista = () => Dados.mercadoPorSetor(true).map(([d, s, l]) => d + "/" + s + ":" + l.map((i) => i.nome).join(","));
    igual(vista(), ["casa/hortifruti:Banana", "casa/mercearia:Mel", "casa/bebidas:Coca,Monster", "escritorio/hortifruti:Banana"]);
    Dados.definirSecao(mel.id, "higiene"); afirmar(vista().includes("casa/higiene:Mel"));
    Dados.remover("supermercado", mel.id); A("mel"); afirmar(vista().includes("casa/higiene:mel"));                    // lembrou pelo nome
    Dados.definirSecao(Dados.itens("supermercado").find((i) => i.nome === "mel").id, "outros"); afirmar(vista().includes("casa/mercearia:mel"));
  });

  await teste("país das cidades: lista as que faltam e define só os lugares sem país", () => {
    Dados.adicionar("lugares", { nome: "A", categoria: "outro", cidade: "Urubici", pais: "", status: "quero_conhecer" });
    Dados.adicionar("lugares", { nome: "B", categoria: "outro", cidade: "urubici", pais: "", status: "quero_conhecer" });
    Dados.adicionar("lugares", { nome: "C", categoria: "outro", cidade: "Lisboa", pais: "Portugal", status: "visitado" });
    igual(Dados.cidadesSemPais(), ["Urubici"]);
    igual(Dados.definirPaisDaCidade("URUBICI", " Brasil "), 2);
    igual(Dados.cidadesSemPais(), []);
    igual(Dados.definirPaisDaCidade("Lisboa", "Espanha"), 0);
  });

  await teste("cidade avulsa com coordenadas vira ponto no mapa; com lugar, deixa de ser ponto", () => {
    Dados.adicionarCidade("Bento", "Brasil");
    const c = Dados.cidadesSemLugar()[0];
    Dados.atualizar("cidades_lugares", c.id, { lat: -29.17, lon: -51.5 });
    const pts = DudooMapa.pontosDe([], {}, [], Dados.cidadesSemLugar());
    igual(pts.map((p) => [p.nome, p.lat, p.aprox]), [["Bento", -29.17, false]]);
    Dados.adicionar("lugares", { nome: "Vinícola", categoria: "outro", cidade: "Bento", pais: "", status: "quero_conhecer" });
    igual(DudooMapa.pontosDe([], {}, [], Dados.cidadesSemLugar()).length, 0);
  });

  const _P = (preco, extra) => Object.assign({ preco, produto: "Prod", preco_unitario: preco, unidade_base: "kg", visto_em: "2026-11-13", comparavel: true, historico: null }, extra || {});
  const _quadro = () => ({ id: "atual", atualizado_em: T(5), quadro: {
    data: "2026-11-13", mercados: [{ chave: "giassi", nome: "Giassi" }, { chave: "bistek", nome: "Bistek" }, { chave: "fort", nome: "Fort Atacadista" }],
    itens: [
      { item_id: "b", nome: "Arroz", categoria: "Mercearia", precos: { giassi: _P(30), bistek: _P(25), fort: _P(28) }, mais_barato: "bistek" },
      { item_id: "a", nome: "Sabão", categoria: "Limpeza", precos: { giassi: _P(26.47, { comparavel: false }), fort: _P(20) } },
      { item_id: "c", nome: "Sem preço", categoria: "", precos: {} }],
    totais: { giassi: { total: 56.47, itens: 2 }, bistek: { total: 25, itens: 1 }, fort: { total: 48, itens: 2 } },
    total_comum: { giassi: 56.47, fort: 48 }, itens_comuns: 2, mercado_mais_barato: "fort", abaixo_da_media: [] } });

  await teste("preços: quadro vazio ou sem itens vira estado vazio (null)", () => {
    igual(Precos.parse([]), null); igual(Precos.parse(undefined), null);
    igual(Precos.parse([{ id: "atual", atualizado_em: T(1) }]), null);
    igual(Precos.parse([Object.assign(_quadro(), { excluido_em: T(6) })]), null);
  });
  await teste("preços: parse do quadro tolera campos faltando", () => {
    const q = Precos.parse([{ id: "atual", atualizado_em: T(2), quadro: { itens: [{ nome: "X" }, null, {}] } }]);
    igual(q.itens.length, 1); igual(q.itens[0].precos, {}); igual(q.mercados, []); igual(q.abaixo_da_media, []); igual(q.data, "2026-01-02");
    const c = Precos.parse([_quadro()]); igual(c.data, "2026-11-13"); igual(c.itens.length, 3); igual(Precos.dataBR(c.data), "13/11/2026");
  });
  await teste("preços: mais barato do item (marcado pelo PC ou calculado) e ranking dos totais", () => {
    const q = Precos.parse([_quadro()]);
    igual(Precos.maisBarato(q.itens[0]), "bistek"); igual(Precos.maisBarato(q.itens[1]), "fort"); igual(Precos.maisBarato(q.itens[2]), "");
    igual(Precos.ranking(q).map((r) => [r.chave, r.menor]), [["fort", true], ["giassi", false], ["bistek", false]]);
    igual(Precos.vencedor(q), { chave: "fort", nome: "Fort Atacadista", total: 48 });
    q.mercado_mais_barato = ""; igual(Precos.vencedor(q).chave, "fort");
    igual(Precos.linhasDoItem(q, q.itens[1]).map((p) => [p.chave, p.menor, p.comparavel]), [["fort", true, true], ["giassi", false, false]]);
  });
  await teste("preços: itens por categoria (alfabética, sem categoria no fim) e módulo na lista de sincronização", () => {
    igual(Precos.porCategoria(Precos.parse([_quadro()])).map(([c, l]) => [c, l.map((i) => i.nome)]), [["Limpeza", ["Sabão"]], ["Mercearia", ["Arroz"]], ["Outros", ["Sem preço"]]]);
    afirmar(Dados.COLECOES.includes("precos_quadro"));
  });

  await teste("preços: pesquisa livre acha por nome do item ou produto, sem acento, e ordena pelo mais barato", () => {
    const q = Precos.parse([{ id: "atual", atualizado_em: T(5), quadro: { data: "2026-11-13", mercados: [{ chave: "giassi", nome: "Giassi" }, { chave: "fort", nome: "Fort Atacadista" }],
      itens: [{ item_id: "a", nome: "Água mineral 1,5 L", categoria: "Bebidas", precos: { giassi: _P(3, { produto: "Água Crystal 1,5L", preco_unitario: 2, unidade_base: "l" }), fort: _P(2.7, { produto: "Água Bonafont 1,5 litros", preco_unitario: 1.8, unidade_base: "l" }) } },
        { item_id: "b", nome: "Arroz", categoria: "", precos: { giassi: _P(30) } }] } }]);
    const r = Precos.pesquisar(q, "AGUA mineral");
    igual(r.map((l) => [l.mercado, l.mais_barato]), [["fort", true], ["giassi", false]]);
    igual(Precos.pesquisar(q, "bonafont").length, 1); igual(Precos.pesquisar(q, "água").length, 2);
    igual(Precos.pesquisar(q, "xyz"), []); igual(Precos.pesquisar(q, "  "), []); igual(Precos.pesquisar(null, "agua"), []);
    igual(Precos.canon("Água 1,5 Litros"), "agua 1.5l");
  });

  limpar();
  const ok = resultados.filter((r) => r.ok).length;
  window.__resultado = { total: resultados.length, ok, falhas: resultados.filter((r) => !r.ok) };
  document.getElementById("saida").innerHTML = resultados.map((r) => `<div class="${r.ok ? "ok" : "f"}">${r.ok ? "✓" : "✗"} ${r.nome}${r.ok ? "" : "<pre>" + r.erro + "</pre>"}</div>`).join("") +
    `<h2>${ok}/${resultados.length} passaram</h2>`;
})();
