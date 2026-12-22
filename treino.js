// Treino de musculação ao vivo no iPhone (16/12/2026). O Life substitui a Hevy: o histórico antigo continua em `saude` (tipo "treino").
// Coleções (nuvem do usuário; nunca vão para a IA): `treinos_exercicios` (biblioteca) e `treinos_sessoes` (treinos feitos).
// 16/12/2026 (fluxo do Eduardo): 1) cria o treino (ficha) com exercícios, séries e pesos; 2) inicia a ficha e o app mostra a ordem dos exercícios; RPE opcional; timer de intervalo (padrão 60 s, configurável).
// Coleções extras: `treinos_fichas` e `treinos_ajustes` (um item: descanso_s, usar_rpe). Mesmo formato do computador: app/services/treinos_service.py. Um treino em andamento fica só neste aparelho (localStorage) até o "Concluir".
const Treino = (function () {
  let sub = "treinos", mesCal = null, exSel = "", metrica = "carga", periodo = "6m", x = null, fechando = -1, ativo = null, vista = "treino", busca = "", grupoSel = "", menuEx = -1, novoEx = false, tic = null;
  const CHAVE = "dudoolife.treino_ativo";
  const GRUPOS = ["Peito", "Costas", "Ombros", "Bíceps", "Tríceps", "Pernas", "Glúteos", "Abdômen", "Cardio", "Outro"];
  const TIPOS = [["peso_reps", "Peso e repetições"], ["reps", "Só repetições"], ["tempo", "Tempo"]];
  const uid = (p) => p + Math.random().toString(36).slice(2, 10);
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const z = (n) => String(n).padStart(2, "0");
  const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
  const ajustes = () => Object.assign({ descanso_s: 60, usar_rpe: true }, Dados.itens("treinos_ajustes")[0] || {});
  const descansoDe = (e) => e.descanso_s || ajustes().descanso_s || 60;
  const vazia = () => ({ kg: null, reps: null, tempo_s: null, rpe: null, feita: false });
  const iniciar = (ctx) => { x = ctx; if (!ativo) ler(); };

  // número no jeito brasileiro (66 · 66,5 · 66.5); vazio = null
  const num = (t) => { const s = String(t == null ? "" : t).trim().replace(",", "."); if (!s) return null; const n = Number(s); return Number.isFinite(n) && n >= 0 ? n : null; };
  const txt = (n) => (n == null ? "" : String(n).replace(".", ","));
  const mmss = (s) => `${z(Math.floor(s / 60))}:${z(Math.floor(s % 60))}`;
  function tempo(t) {                                    // "1:30" ou "90" → segundos
    const s = String(t == null ? "" : t).trim(); if (!s) return null;
    if (s.includes(":")) { const [m, sg] = s.split(":"); const n = Number(m) * 60 + Number(sg || 0); return Number.isFinite(n) ? n : null; }
    const n = Number(s.replace(",", ".")); return Number.isFinite(n) ? n : null;
  }
  const dur = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sg = Math.floor(s % 60); return h ? `${h}h ${z(m)}min` : m ? `${m}min ${z(sg)}s` : `${sg}s`; };

  // ---- persistência do treino em andamento
  function ler() { try { ativo = JSON.parse(localStorage.getItem(CHAVE) || "null"); } catch (e) { ativo = null; } }
  function guardar() { try { if (ativo && ativo.modelo) return; if (ativo) localStorage.setItem(CHAVE, JSON.stringify(ativo)); else localStorage.removeItem(CHAVE); } catch (e) {} }
  const emAndamento = () => { if (!ativo) ler(); return !!ativo; };

  // ---- biblioteca de exercícios (criada na primeira vez; o usuário edita/acrescenta)
  const SEMENTE = [
    ["Supino Reto (Barra)", "Peito"], ["Supino Inclinado (Halteres)", "Peito"], ["Supino Reto (Máquina)", "Peito"], ["Crucifixo (Máquina)", "Peito"], ["Crossover (Cabo)", "Peito"], ["Flexão de Braço", "Peito", "reps"],
    ["Puxada Frontal (Cabo)", "Costas"], ["Remada Sentada (Cabo)", "Costas"], ["Remada Curvada (Barra)", "Costas"], ["Remada Unilateral (Halter)", "Costas"], ["Barra Fixa", "Costas", "reps"], ["Pull-over (Cabo)", "Costas"],
    ["Desenvolvimento de Ombros Sentado (Máquina)", "Ombros"], ["Desenvolvimento (Halteres)", "Ombros"], ["Elevação Lateral (Halteres)", "Ombros"], ["Elevação Lateral Unilateral (Cabo)", "Ombros"], ["Elevação Frontal (Halteres)", "Ombros"], ["Crucifixo Inverso (Máquina)", "Ombros"],
    ["Rosca Direta (Barra)", "Bíceps"], ["Rosca Alternada (Halteres)", "Bíceps"], ["Rosca Martelo (Halteres)", "Bíceps"], ["Rosca Scott (Máquina)", "Bíceps"],
    ["Tríceps Pulley (Cabo)", "Tríceps"], ["Tríceps Corda (Cabo)", "Tríceps"], ["Tríceps Testa (Barra)", "Tríceps"], ["Mergulho (Máquina)", "Tríceps"],
    ["Agachamento (Barra)", "Pernas"], ["Leg Press 45°", "Pernas"], ["Cadeira Extensora (Máquina)", "Pernas"], ["Cadeira Flexora (Máquina)", "Pernas"], ["Mesa Flexora (Máquina)", "Pernas"], ["Afundo (Halteres)", "Pernas"], ["Stiff (Barra)", "Pernas"], ["Panturrilha em Pé (Máquina)", "Pernas"], ["Panturrilha Sentado (Máquina)", "Pernas"], ["Cadeira Adutora (Máquina)", "Pernas"], ["Cadeira Abdutora (Máquina)", "Glúteos"],
    ["Elevação Pélvica (Barra)", "Glúteos"], ["Glúteo no Cabo", "Glúteos"], ["Coice (Máquina)", "Glúteos"],
    ["Abdominal", "Abdômen", "reps"], ["Abdominal Infra", "Abdômen", "reps"], ["Prancha", "Abdômen", "tempo"], ["Abdominal na Polia (Cabo)", "Abdômen"],
    ["Esteira", "Cardio", "tempo"], ["Bicicleta", "Cardio", "tempo"], ["Elíptico", "Cardio", "tempo"],
  ];
  function garantirBiblioteca() {
    if (Dados.itens("treinos_exercicios").length) return;
    SEMENTE.forEach(([nome, grupo, tipo]) => Dados.adicionar("treinos_exercicios", { nome, grupo, tipo: tipo || "peso_reps", descanso_s: null }));
    x.sincronizar("treinos_exercicios");
  }
  const norm = (t) => Dados.normalizar(t || "");
  const exercicios = () => Dados.itens("treinos_exercicios").sort((a, b) => norm(a.nome).localeCompare(norm(b.nome)));
  const sessoes = () => Dados.itens("treinos_sessoes").sort((a, b) => (b.inicio || b.data || "").localeCompare(a.inicio || a.data || ""));

  // "anterior": séries do mesmo exercício no treino mais recente em que ele apareceu
  function anterior(ex) {
    for (const s of sessoes()) {
      const e = (s.exercicios || []).find((q) => (ex.exercicio_id && q.exercicio_id === ex.exercicio_id) || norm(q.nome) === norm(ex.nome));
      const fe = e && (e.series || []).filter((q) => q.feita);
      if (fe && fe.length) return fe;
    }
    return [];
  }
  const rotuloSerie = (ex, s) => !s ? "–" : ex.tipo === "tempo" ? (s.tempo_s != null ? mmss(s.tempo_s) : "–") : ex.tipo === "reps" ? (s.reps != null ? `x ${s.reps}` : "–") : (s.kg != null || s.reps != null ? `${txt(s.kg) || 0}kg x ${s.reps ?? 0}${s.rpe != null ? " @ " + txt(s.rpe) + " rpe" : ""}` : "–");

  // ---- cálculos
  const volume = (exs) => exs.reduce((t, e) => t + (e.series || []).filter((s) => s.feita && s.kg != null && s.reps != null).reduce((a, s) => a + s.kg * s.reps, 0), 0);
  const nSeries = (exs) => exs.reduce((t, e) => t + (e.series || []).filter((s) => s.feita).length, 0);
  const segundos = () => Math.max(0, Math.floor((Date.now() - ativo.inicio) / 1000));
  const kgTxt = (v) => (Math.round(v) === v ? String(v) : v.toFixed(1).replace(".", ",")) + " kg";

  // ---- começar / continuar
  function comecar(modelo, ficha) {
    if (ativo) return abrir();
    ativo = { id: uid("t"), nome: (modelo && modelo.nome) || nomeDoDia(), inicio: Date.now(), exercicios: [], descanso: null, ficha_id: ficha ? modelo.id : "" };
    if (modelo) ativo.exercicios = (modelo.exercicios || []).map((e) => ({ id: uid("e"), exercicio_id: e.exercicio_id || "", nome: e.nome, tipo: e.tipo || "peso_reps", descanso_s: e.descanso_s || null, nota: "",
      series: (e.series && e.series.length ? e.series : [{}]).map((s) => Object.assign(vazia(), { plan: { kg: s.kg ?? null, reps: s.reps ?? null, tempo_s: s.tempo_s ?? null } })) }));
    guardar(); abrir();
  }
  // editor de ficha (treino modelo): mesma tela, sem timer e sem ✓; não é guardado no aparelho até salvar
  function editarFicha(f) {
    if (ativo) { alert("Termine ou cancele o treino em andamento antes de editar uma ficha."); return; }
    ativo = { modelo: true, ficha_id: f ? f.id : "", nome: f ? f.nome : "Novo treino", inicio: Date.now(), descanso: null,
      exercicios: ((f && f.exercicios) || []).map((e) => ({ id: uid("e"), exercicio_id: e.exercicio_id || "", nome: e.nome, tipo: e.tipo, descanso_s: e.descanso_s || null, nota: "", series: (e.series && e.series.length ? e.series : [{}]).map((s) => Object.assign(vazia(), { kg: s.kg ?? null, reps: s.reps ?? null, tempo_s: s.tempo_s ?? null })) })) };
    abrir();
  }
  function salvarFicha() {
    const nome = (ativo.nome || "").trim(); if (!nome) return alert("Dê um nome ao treino.");
    if (!ativo.exercicios.length) return alert("Adicione pelo menos um exercício.");
    const dados = { nome, exercicios: ativo.exercicios.map((e) => ({ exercicio_id: e.exercicio_id, nome: e.nome, tipo: e.tipo, descanso_s: e.descanso_s || null, series: e.series.map((s) => ({ kg: s.kg ?? null, reps: s.reps ?? null, tempo_s: s.tempo_s ?? null })) })) };
    if (ativo.ficha_id) Dados.atualizar("treinos_fichas", ativo.ficha_id, dados); else Dados.adicionar("treinos_fichas", dados);
    x.sincronizar("treinos_fichas"); parar(); ativo = null; x.fecharFolha(); x.desenhar();
  }
  const nomeDoDia = () => { const h = new Date().getHours(); return "Treino " + (h < 12 ? "da manhã" : h < 18 ? "da tarde" : "da noite"); };
  function abrir() { vista = "treino"; menuEx = -1; desenhar(); correr(); }
  function correr() { if (tic) clearInterval(tic); tic = setInterval(batida, 1000); }
  function parar() { if (tic) clearInterval(tic); tic = null; }

  // ---- desenho
  function desenhar() {
    if (!ativo) return;
    const f = document.getElementById("folha"), antes = f && !f.hidden && f.dataset.vista === vista ? f.querySelector(".tr-corpo") : null, rolagem = antes ? antes.scrollTop : 0;
    x.abrirFolha(vista === "escolher" ? htmlEscolher() : htmlTreino());
    if (f) { f.classList.add("cheia", "treino"); f.dataset.vista = vista; const corpo = f.querySelector(".tr-corpo"); if (corpo) corpo.scrollTop = rolagem; }      // redesenhar não volta ao topo
    batida(); mini();
  }
  const indiceAtual = () => { const i = ativo.exercicios.findIndex((e) => e.series.some((s) => !s.feita)); return i < 0 ? ativo.exercicios.length : i; };
  function htmlTreino() {
    const m = !!ativo.modelo, cur = m ? -1 : indiceAtual();
    const blocos = ativo.exercicios.map((e, i) => blocoEx(e, i, cur)).join("");
    const topo = m ? `<div class="tr-topo"><button class="btn" data-acao="tr-ficha-cancelar">Cancelar</button><b>Montar treino</b><button class="btn p" data-acao="tr-ficha-salvar" title="Guarda este treino para iniciar quando quiser">Salvar</button></div>`
      : `<div class="tr-topo"><button class="btn" data-acao="tr-min" title="Fechar sem encerrar: o treino continua rodando">‹ Minimizar</button><button class="btn p" data-acao="tr-concluir" title="Salva o treino no histórico">Concluir</button></div>`;
    const stats = m ? '<p class="peq">Monte os exercícios, as séries e os pesos. Depois é só iniciar o treino na aba Treinos.</p>'
      : `<div class="tr-stats"><div><small>Duração</small><b id="trDur" class="az">0s</b></div><div><small>Volume</small><b id="trVol">0 kg</b></div><div><small>Séries</small><b id="trSer">0</b></div></div>
        <p class="peq tr-prog">${cur >= ativo.exercicios.length && ativo.exercicios.length ? "Todos os exercícios feitos. Toque em Concluir." : ativo.exercicios.length ? `Exercício ${cur + 1} de ${ativo.exercicios.length}: <b>${esc(ativo.exercicios[cur].nome)}</b>` : ""}</p>`;
    return `${topo}<div class="tr-corpo">
        <input id="trNome" class="tr-nome" value="${esc(ativo.nome)}" aria-label="Nome do treino" title="Nome do treino">${stats}
        ${blocos || '<p class="vazio">Treino vazio. Adicione o primeiro exercício.</p>'}
        <button class="btn p tr-add" data-acao="tr-add-ex" title="Escolher exercício da biblioteca">+ Adicionar exercício</button>
        ${m && ativo.ficha_id ? '<button class="link perigo" data-acao="tr-ficha-excluir" title="Apaga este treino modelo">Excluir este treino</button>' : ""}
        ${m ? "" : '<button class="link perigo" data-acao="tr-cancelar" title="Descarta este treino sem salvar">Cancelar treino</button>'}
      </div><div id="trDesc" class="tr-desc" hidden></div>`;
  }
  // "Concluir exercício": marca de uma vez o peso e o número de séries feitos (vem com o que foi montado na ficha)
  function padraoFechar(e) {
    const s0 = e.series.find((s) => s.kg != null) || e.series[0] || {}, pl = (e.series[0] && e.series[0].plan) || {}, ant = anterior(e)[0] || {};
    return { kg: s0.kg ?? pl.kg ?? ant.kg ?? null, n: e.series.length };
  }
  function painelFechar(e, i) {
    if (fechando !== i) return `<button class="btn tr-fim" data-acao="tr-fechar" data-e="${i}" title="Marca o peso e o número de séries feitos e conclui o exercício">Concluir exercício</button>`;
    const p = padraoFechar(e), comPeso = e.tipo === "peso_reps";
    return `<div class="bloco tr-fecha"><div class="duas">${comPeso ? `<label>Peso feito (kg)<input id="fcKg" inputmode="decimal" value="${txt(p.kg)}"></label>` : "<span></span>"}<label>Séries feitas<input id="fcN" inputmode="numeric" value="${p.n}"></label></div>
      <div class="duas"><button class="btn" data-acao="tr-fechar-cancelar">Cancelar</button><button class="btn p" data-acao="tr-fechar-ok" data-e="${i}">Confirmar</button></div></div>`;
  }
  const LIXEIRA = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/></svg>';
  function blocoEx(e, i, cur) {
    const m = !!ativo.modelo, ant = m ? [] : anterior(e), t = e.tipo, rpe = !m && ajustes().usar_rpe && t !== "tempo";
    const cab = t === "tempo" ? '<span>TEMPO</span>' : t === "reps" ? '<span>REPS</span>' : '<span>KG</span><span>REPS</span>';
    const linhas = (e.series || []).map((s, n) => {
      const rm = e.series.length > 1 ? `<button class="tr-rm" data-acao="tr-rm-serie" data-e="${i}" data-s="${n}" aria-label="Excluir a série ${n + 1}" title="Excluir esta série">${LIXEIRA}</button>` : "<span></span>";
      const a = ant[n] || null, pl = s.plan || {};
      const pk = pl.kg != null ? txt(pl.kg) : a && a.kg != null ? txt(a.kg) : "", pr = pl.reps != null ? String(pl.reps) : a && a.reps != null ? String(a.reps) : "", pt = pl.tempo_s != null ? mmss(pl.tempo_s) : a && a.tempo_s != null ? mmss(a.tempo_s) : "";
      const campos = t === "tempo" ? `<input class="tr-in" data-e="${i}" data-s="${n}" data-c="tempo_s" inputmode="numeric" placeholder="${pt || "00:00"}" value="${s.tempo_s != null ? mmss(s.tempo_s) : ""}">`
        : t === "reps" ? `<input class="tr-in" data-e="${i}" data-s="${n}" data-c="reps" inputmode="numeric" placeholder="${pr}" value="${s.reps ?? ""}">`
        : `<input class="tr-in" data-e="${i}" data-s="${n}" data-c="kg" inputmode="decimal" placeholder="${pk}" value="${txt(s.kg)}"><input class="tr-in" data-e="${i}" data-s="${n}" data-c="reps" inputmode="numeric" placeholder="${pr}" value="${s.reps ?? ""}">`;
      const rp = rpe ? `<input class="tr-in tr-rpe" data-e="${i}" data-s="${n}" data-c="rpe" inputmode="decimal" placeholder="rpe" value="${txt(s.rpe)}" title="RPE (esforço de 6 a 10): opcional">` : "";
      return m ? `<div class="tr-serie m"><span class="tr-n">${n + 1}</span><span class="tr-cs">${campos}</span>${rm}</div>`
        : `<div class="tr-serie ${s.feita ? "ok" : ""} ${rpe ? "rp" : ""}"><span class="tr-n">${n + 1}</span><span class="tr-ant">${esc(rotuloSerie(e, a))}</span><span class="tr-cs">${campos}${rp}</span><button class="tr-ok" data-acao="tr-ok" data-e="${i}" data-s="${n}" title="Marca a série como feita e inicia o intervalo">✓</button>${rm}</div>`;
    }).join("");
    const menu = menuEx === i ? `<div class="tr-menu"><button class="btn" data-acao="tr-mover" data-e="${i}" data-d="-1" title="Faz este exercício vir antes"${i ? "" : " disabled"}>↑ Subir</button><button class="btn" data-acao="tr-mover" data-e="${i}" data-d="1" title="Faz este exercício vir depois"${i < ativo.exercicios.length - 1 ? "" : " disabled"}>↓ Descer</button><button class="btn" data-acao="tr-rm-ex" data-e="${i}" title="${m ? "Tira do treino" : "Tira só do treino de hoje; o treino salvo não muda"}">Remover exercício</button></div>` : "";
    const feito = !m && e.series.every((s) => s.feita), eAtual = !m && i === cur;
    const cabLinha = m ? `<div class="tr-serie m tr-cab"><span>SÉRIE</span><span class="tr-cs">${cab}</span><span></span></div>` : `<div class="tr-serie ${rpe ? "rp" : ""} tr-cab"><span>SÉRIE</span><span>ANTERIOR</span><span class="tr-cs">${cab}${rpe ? "<span>RPE</span>" : ""}</span><span>✓</span><span></span></div>`;
    return `<div class="tr-ex ${feito ? "feito" : ""} ${eAtual ? "atual" : ""}"><div class="tr-ex-cab"><span class="tr-ord">${feito ? "✓" : i + 1}</span><b>${esc(e.nome)}</b><button class="tr-mais" data-acao="tr-menu" data-e="${i}" aria-label="Mais opções">⋮</button></div>${menu}
      <div class="tr-chips"><button class="chip" data-acao="tr-descanso" data-e="${i}" title="Intervalo deste exercício (vazio = padrão do app)">⏱ Intervalo: ${dur(descansoDe(e))}</button>${m ? "" : `<button class="chip" data-acao="tr-nota" data-e="${i}" title="Anotação deste exercício">✎ Nota</button>`}</div>
      ${!m && e.mostrarNota ? `<textarea class="tr-nota" data-e="${i}" rows="2" placeholder="Anotação do exercício">${esc(e.nota || "")}</textarea>` : ""}
      ${cabLinha}${linhas}
      <button class="btn tr-add-s" data-acao="tr-add-serie" data-e="${i}">+ Adicionar série</button>${m || feito ? "" : painelFechar(e, i)}</div>`;
  }
  function htmlEscolher() {
    garantirBiblioteca();
    const q = norm(busca);
    const lista = exercicios().filter((e) => (!grupoSel || e.grupo === grupoSel) && (!q || norm(e.nome).includes(q)));
    const chips = ['<button class="chip ' + (grupoSel ? "" : "on") + '" data-acao="tr-grupo" data-g="">Todos</button>'].concat(GRUPOS.map((g) => `<button class="chip ${grupoSel === g ? "on" : ""}" data-acao="tr-grupo" data-g="${g}">${g}</button>`)).join("");
    const itens = lista.map((e) => `<div class="linha-lugar" data-acao="tr-pick" data-id="${e.id}"><div><b>${esc(e.nome)}</b><small>${esc(e.grupo)}${e.tipo !== "peso_reps" ? " · " + TIPOS.find((t) => t[0] === e.tipo)[1] : ""}</small></div><span>+</span></div>`).join("");
    const form = novoEx ? `<div class="bloco"><label>Nome do exercício<input id="neNome" placeholder="Ex.: Rosca Concentrada (Halter)"></label>
        <div class="duas"><label>Grupo<select id="neGrupo">${GRUPOS.map((g) => `<option ${g === grupoSel ? "selected" : ""}>${g}</option>`).join("")}</select></label><label>Tipo<select id="neTipo">${TIPOS.map(([k, t]) => `<option value="${k}">${t}</option>`).join("")}</select></label></div>
        <p id="fErro" class="erro"></p><div class="duas"><button class="btn" data-acao="tr-ne-cancelar">Cancelar</button><button class="btn p" data-acao="tr-ne-salvar">Criar e adicionar</button></div></div>` : "";
    return `<div class="tr-topo"><button class="btn" data-acao="tr-voltar">‹ Treino</button><b>Adicionar exercício</b><button class="btn p" data-acao="tr-ne-abrir" title="Criar um exercício que não está na lista">+ Novo</button></div>
      <div class="tr-corpo"><input id="trBusca" class="campo" placeholder="Buscar exercício…" value="${esc(busca)}"><div class="chips">${chips}</div>${form}${itens || '<p class="vazio">Nenhum exercício. Use “+ Novo”.</p>'}</div>`;
  }

  // ---- relógio: duração, volume e descanso sem refazer a tela (não perde o foco dos campos)
  function batida() {
    if (!ativo || ativo.modelo) return parar();
    const g = (id) => document.getElementById(id);
    if (g("trDur")) { g("trDur").textContent = dur(segundos()); g("trVol").textContent = kgTxt(volume(ativo.exercicios)); g("trSer").textContent = nSeries(ativo.exercicios); }
    const d = ativo.descanso, caixa = g("trDesc");
    if (d) {
      const resta = Math.ceil((d.fim - Date.now()) / 1000);
      if (resta <= 0) { ativo.descanso = null; guardar(); apito(); if (caixa) caixa.hidden = true; return; }
      if (caixa) { caixa.hidden = false; caixa.innerHTML = `<div class="tr-barra"><i style="width:${Math.max(0, Math.min(100, (1 - resta / d.total) * 100))}%"></i></div><div class="tr-rel">${mmss(resta)}</div><div class="tr-bts"><button class="btn" data-acao="tr-menos">-15</button><button class="btn" data-acao="tr-mais15">+15</button><button class="btn p" data-acao="tr-pular">Pular</button></div>`; }
    } else if (caixa) caixa.hidden = true;
  }
  function apito() { try { navigator.vibrate && navigator.vibrate([200, 100, 200]); const C = window.AudioContext || window.webkitAudioContext, c = new C(), o = c.createOscillator(); o.connect(c.destination); o.frequency.value = 880; o.start(); o.stop(c.currentTime + 0.25); } catch (e) {} }

  // ---- aviso flutuante com o treino minimizado: tempo (ou descanso) e o que vem agora
  function proxima() {
    for (const e of ativo.exercicios) {
      const n = e.series.findIndex((s) => !s.feita); if (n < 0) continue;
      const s = e.series[n], pl = s.plan || {}, ant = anterior(e)[n] || {}, kg = s.kg ?? pl.kg ?? ant.kg, reps = s.reps ?? pl.reps ?? ant.reps, tp = s.tempo_s ?? pl.tempo_s ?? ant.tempo_s;
      const alvo = e.tipo === "tempo" ? (tp != null ? mmss(tp) : "") : [e.tipo === "peso_reps" && kg != null ? `${txt(kg)} kg` : "", reps != null ? `${reps} reps` : ""].filter(Boolean).join(" × ");
      return { nome: e.nome, serie: `Série ${n + 1} de ${e.series.length}${alvo ? " · " + alvo : ""}` };
    }
    return { nome: ativo.exercicios.length ? "Todos os exercícios feitos" : "Treino sem exercícios", serie: "Toque para voltar ao treino" };
  }
  function mini() {
    const app = document.getElementById("app"), f = document.getElementById("folha");
    if (!app) return;
    let caixa = document.getElementById("trMini");
    if (!ativo) ler();
    if (!ativo || ativo.modelo || (f && !f.hidden)) { if (caixa) caixa.hidden = true; return; }
    if (ativo.descanso && ativo.descanso.fim <= Date.now()) { ativo.descanso = null; guardar(); apito(); }
    if (!caixa) {
      caixa = document.createElement("div"); caixa.id = "trMini"; caixa.className = "tr-mini";
      caixa.innerHTML = '<div data-acao="tr-continuar" title="Voltar ao treino"><small id="trMiniRot"></small><div class="tr-mini-tempo" id="trMiniTempo"></div><b id="trMiniNome"></b><span id="trMiniSerie"></span></div>'
        + '<div class="tr-mini-bts"><button class="btn" id="trMiniPular" data-acao="tr-pular" title="Encerra o intervalo agora">Pular descanso</button><button class="btn p" data-acao="tr-continuar" title="Abre o treino em andamento">Voltar ao treino</button></div>';
      app.appendChild(caixa);
    }
    const d = ativo.descanso, p = proxima(), poe = (id, t) => { const el = document.getElementById(id); if (el.textContent !== t) el.textContent = t; };
    caixa.hidden = false; caixa.classList.toggle("descanso", !!d);
    poe("trMiniRot", d ? "Descanso · a seguir" : `${ativo.nome || "Treino"} · agora`);
    poe("trMiniTempo", d ? mmss(Math.ceil((d.fim - Date.now()) / 1000)) : dur(segundos()));
    poe("trMiniNome", p.nome); poe("trMiniSerie", p.serie);
    document.getElementById("trMiniPular").hidden = !d;
  }
  setInterval(mini, 1000);

  // ---- ações
  function atual(d) { return ativo.exercicios[Number(d.e)]; }
  function concluirSerie(d) {
    const e = atual(d), s = e.series[Number(d.s)], ant = anterior(e)[Number(d.s)] || {}, pl = s.plan || {}, antes = indiceAtual();
    if (!s.feita) {                                     // vazio = usa o planejado da ficha, senão o "anterior" (como na Hevy)
      if (e.tipo === "tempo") { if (s.tempo_s == null) s.tempo_s = pl.tempo_s ?? ant.tempo_s ?? null; }
      else { if (e.tipo === "peso_reps" && s.kg == null) s.kg = pl.kg ?? ant.kg ?? null; if (s.reps == null) s.reps = pl.reps ?? ant.reps ?? null; }
      s.feita = true; ativo.descanso = { fim: Date.now() + descansoDe(e) * 1000, total: descansoDe(e) };
    } else s.feita = false;
    guardar(); desenhar();
    if (indiceAtual() !== antes) { const el = document.querySelector(".tr-ex.atual"); if (el && el.scrollIntoView) el.scrollIntoView({ block: "start", behavior: "smooth" }); }
  }
  function concluir() {
    const feitos = ativo.exercicios.map((e) => Object.assign({}, e, { series: e.series.filter((s) => s.feita) })).filter((e) => e.series.length);
    if (!feitos.length) { if (!confirm("Nenhuma série foi marcada como feita. Descartar este treino?")) return; return descartar(); }
    if (!confirm("Concluir e salvar o treino?")) return;
    const d = new Date(ativo.inicio), fim = new Date();
    Dados.adicionar("treinos_sessoes", { nome: ativo.nome || "Treino", ficha_id: ativo.ficha_id || "", data: `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, inicio: d.toISOString(), fim: fim.toISOString(), duracao_s: segundos(), notas: "",
      exercicios: feitos.map((e) => ({ id: e.id, exercicio_id: e.exercicio_id, nome: e.nome, tipo: e.tipo, descanso_s: e.descanso_s, nota: e.nota || "", series: e.series.map((s) => ({ kg: s.kg ?? null, reps: s.reps ?? null, tempo_s: s.tempo_s ?? null, rpe: s.rpe ?? null, feita: true })) })) });
    x.sincronizar("treinos_sessoes"); descartar(true);
  }
  function descartar(salvou) { parar(); ativo = null; guardar(); x.fecharFolha(); x.desenhar(); mini(); if (salvou) alert("Treino salvo no histórico."); }
  function adicionarEx(ex) {
    ativo.exercicios.push({ id: uid("e"), exercicio_id: ex.id, nome: ex.nome, tipo: ex.tipo || "peso_reps", descanso_s: ex.descanso_s || null, nota: "", series: [vazia()] });
    guardar(); vista = "treino"; busca = ""; desenhar();
  }

  function acao(a, d) {
    switch (a) {
      case "tr-novo": comecar(); return true;
      case "tr-sub": sub = d.k; x.desenhar(); return true;
      case "tr-mes": { const dt = new Date(mesCal.a, mesCal.m + Number(d.d), 1); mesCal = { a: dt.getFullYear(), m: dt.getMonth() }; x.desenhar(); return true; }
      case "tr-met": metrica = d.k; x.desenhar(); return true;
      case "tr-per": periodo = d.k; x.desenhar(); return true;
      case "tr-ficha-nova": editarFicha(null); return true;
      case "tr-ficha-editar": editarFicha(Dados.itens("treinos_fichas").find((q) => q.id === d.id)); return true;
      case "tr-ficha-iniciar": { const f = Dados.itens("treinos_fichas").find((q) => q.id === d.id); if (f) comecar(f, true); return true; }
      case "tr-ficha-salvar": salvarFicha(); return true;
      case "tr-ficha-cancelar": parar(); ativo = null; x.fecharFolha(); x.desenhar(); return true;
      case "tr-ficha-excluir": if (confirm("Excluir este treino modelo? Os treinos já feitos continuam no histórico.")) { Dados.remover("treinos_fichas", ativo.ficha_id); x.sincronizar("treinos_fichas"); parar(); ativo = null; x.fecharFolha(); x.desenhar(); } return true;
      case "tr-continuar": ler(); if (ativo) abrir(); return true;
      case "tr-repetir": { const s = Dados.itens("treinos_sessoes").find((q) => q.id === d.id); if (!s) return true; if (ativo && !confirm("Já existe um treino em andamento. Substituir por este?")) return true; ativo = null; x.fecharFolha(); comecar(s); return true; }
      case "tr-ver": detalhe(d.id); return true;
      case "tr-excluir": if (confirm("Excluir este treino do histórico? Não dá para desfazer.")) { Dados.remover("treinos_sessoes", d.id); x.sincronizar("treinos_sessoes"); x.fecharFolha(); x.desenhar(); } return true;
      case "tr-min": parar(); x.fecharFolha(); x.desenhar(); mini(); return true;
      case "tr-concluir": concluir(); return true;
      case "tr-cancelar": if (confirm("Cancelar e descartar este treino?")) descartar(); return true;
      case "tr-add-ex": vista = "escolher"; busca = ""; grupoSel = ""; novoEx = false; desenhar(); return true;
      case "tr-voltar": vista = "treino"; desenhar(); return true;
      case "tr-grupo": grupoSel = d.g || ""; desenhar(); return true;
      case "tr-pick": { const ex = Dados.itens("treinos_exercicios").find((q) => q.id === d.id); if (ex) adicionarEx(ex); return true; }
      case "tr-ne-abrir": novoEx = true; desenhar(); return true;
      case "tr-ne-cancelar": novoEx = false; desenhar(); return true;
      case "tr-ne-salvar": {
        const nome = x.$("#neNome").value.trim().replace(/\s+/g, " "); if (!nome) { x.$("#fErro").textContent = "Dê um nome ao exercício."; return true; }
        const ex = Dados.adicionar("treinos_exercicios", { nome, grupo: x.$("#neGrupo").value, tipo: x.$("#neTipo").value, descanso_s: null });
        x.sincronizar("treinos_exercicios"); novoEx = false; adicionarEx(ex || Dados.itens("treinos_exercicios").find((q) => q.nome === nome)); return true;
      }
      case "tr-ok": concluirSerie(d); return true;
      case "tr-fechar": fechando = Number(d.e); desenhar(); return true;
      case "tr-fechar-cancelar": fechando = -1; desenhar(); return true;
      case "tr-fechar-ok": {
        const e = atual(d), kg = e.tipo === "peso_reps" ? num(document.getElementById("fcKg").value) : null, n = Math.max(1, Math.min(20, Math.round(Number(document.getElementById("fcN").value) || e.series.length)));
        while (e.series.length < n) { const u = e.series[e.series.length - 1] || {}; e.series.push(Object.assign(vazia(), { plan: u.plan || null })); }
        e.series = e.series.slice(0, n);
        e.series.forEach((s, k) => {
          const ant = anterior(e)[k] || {}, pl = s.plan || {};
          if (e.tipo === "peso_reps") { if (kg != null) s.kg = kg; else if (s.kg == null) s.kg = pl.kg ?? ant.kg ?? null; }
          if (e.tipo === "tempo") { if (s.tempo_s == null) s.tempo_s = pl.tempo_s ?? ant.tempo_s ?? null; } else if (s.reps == null) s.reps = pl.reps ?? ant.reps ?? null;
          s.feita = true;
        });
        fechando = -1; ativo.descanso = { fim: Date.now() + descansoDe(e) * 1000, total: descansoDe(e) }; guardar(); desenhar();
        const el = document.querySelector(".tr-ex.atual"); if (el && el.scrollIntoView) el.scrollIntoView({ block: "start", behavior: "smooth" }); return true;
      }
      case "tr-add-serie": { const e = atual(d), u = e.series[e.series.length - 1] || {}; e.series.push(Object.assign(vazia(), { kg: u.kg ?? null, reps: u.reps ?? null, tempo_s: u.tempo_s ?? null, plan: u.plan || null })); guardar(); desenhar(); return true; }
      case "tr-mover": {
        const de = Number(d.e), para = de + Number(d.d); if (para < 0 || para >= ativo.exercicios.length) return true;
        ativo.exercicios.splice(para, 0, ativo.exercicios.splice(de, 1)[0]); menuEx = para; fechando = -1; guardar(); desenhar();      // o menu acompanha: dá para tocar de novo
        const el = document.querySelectorAll("#folha .tr-ex")[para]; if (el && el.scrollIntoView) el.scrollIntoView({ block: "center" }); return true;
      }
      case "tr-menu": menuEx = menuEx === Number(d.e) ? -1 : Number(d.e); desenhar(); return true;
      case "tr-rm-serie": { const e = atual(d); if (e.series.length > 1) e.series.splice(Number(d.s), 1); menuEx = -1; guardar(); desenhar(); return true; }
      case "tr-rm-ex": if (confirm(ativo.modelo ? "Remover este exercício do treino?" : "Remover este exercício só do treino de hoje? O treino salvo continua igual.")) { ativo.exercicios.splice(Number(d.e), 1); menuEx = -1; guardar(); desenhar(); } return true;
      case "tr-descanso": { const e = atual(d), v = prompt("Intervalo deste exercício em segundos (vazio = padrão do app):", String(descansoDe(e))); const n = v == null ? null : Math.round(Number(String(v).replace(",", "."))); if (v != null && String(v).trim() === "") { e.descanso_s = null; guardar(); desenhar(); } else if (n && n > 0 && n < 3600) { e.descanso_s = n; guardar(); desenhar(); } return true; }
      case "tr-nota": { const e = atual(d); e.mostrarNota = !e.mostrarNota; guardar(); desenhar(); return true; }
      case "tr-menos": if (ativo && ativo.descanso) { ativo.descanso.fim -= 15000; guardar(); batida(); } return true;
      case "tr-mais15": if (ativo && ativo.descanso) { ativo.descanso.fim += 15000; ativo.descanso.total += 15; guardar(); batida(); } return true;
      case "tr-pular": if (ativo) { ativo.descanso = null; guardar(); batida(); mini(); } return true;
    }
    return false;
  }

  // ---- campos digitados (sem refazer a tela)
  function digitou(ev) {
    const t = ev.target;
    if (!ativo || !t) return;
    if (t.id === "trNome") { ativo.nome = t.value; guardar(); return; }
    if (t.id === "trBusca") { busca = t.value; const pos = t.selectionStart; desenhar(); const n = document.getElementById("trBusca"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } return; }
    if (t.classList.contains("tr-nota")) { atual(t.dataset).nota = t.value; guardar(); return; }
    if (t.classList.contains("tr-in")) {
      const e = ativo.exercicios[Number(t.dataset.e)], s = e && e.series[Number(t.dataset.s)]; if (!s) return;
      const c = t.dataset.c; s[c] = c === "tempo_s" ? tempo(t.value) : num(t.value);
      guardar(); batida();
    }
  }
  document.addEventListener("input", digitou);

  // ---- histórico
  function resumo(s) {
    const exs = s.exercicios || [];
    return { vol: volume(exs), series: nSeries(exs), nEx: exs.length };
  }
  function listaHistorico() {
    const l = sessoes().slice(0, 60).map((s) => { const r = resumo(s);
      return `<div class="linha-lugar" data-acao="tr-ver" data-id="${s.id}"><div><b>${esc(s.nome)}</b><small>${Dados.isoParaBR(s.data)} · ${s.duracao_s ? dur(s.duracao_s) + " · " : ""}${r.nEx} exerc. · ${r.series} séries · ${kgTxt(r.vol)}</small></div><span>›</span></div>`; }).join("");
    return l;
  }
  function detalhe(id) {
    const s = Dados.itens("treinos_sessoes").find((q) => q.id === id); if (!s) return;
    const r = resumo(s);
    const blocos = (s.exercicios || []).map((e) => `<div class="tr-det"><b>${esc(e.nome)}</b>${(e.series || []).map((q, n) => `<div class="tr-det-s"><span>${n + 1}</span><span>${esc(rotuloSerie(e, q).replace(/^x /, ""))}${e.tipo === "reps" ? " reps" : ""}</span></div>`).join("")}${e.nota ? `<small>${esc(e.nota)}</small>` : ""}</div>`).join("");
    x.abrirFolha(`<h2>${esc(s.nome)}</h2><p class="peq">${Dados.isoParaBR(s.data)}${s.duracao_s ? " · " + dur(s.duracao_s) : ""} · ${r.series} séries · ${kgTxt(r.vol)}</p>${blocos}
      <button class="btn p" data-acao="tr-repetir" data-id="${s.id}" title="Começa um treino novo com os mesmos exercícios">Repetir este treino</button>
      <div class="duas"><button class="btn" data-acao="fechar">Fechar</button><button class="btn" data-acao="tr-excluir" data-id="${s.id}">Excluir</button></div>`);
  }
  // topo da aba Treinos: treino em andamento, meus treinos (fichas), ajustes e histórico
  function abaTreinos(hevy) {
    const em = emAndamento() && !ativo.modelo, aj = ajustes();
    const fichas = Dados.itens("treinos_fichas").sort((a, b) => norm(a.nome).localeCompare(norm(b.nome))).map((f) =>
      `<div class="linha-lugar"><div data-acao="tr-ficha-editar" data-id="${f.id}"><b>${esc(f.nome)}</b><small>${(f.exercicios || []).length} exercícios · ${(f.exercicios || []).reduce((t, e) => t + (e.series || []).length, 0)} séries</small></div><button class="btn p" data-acao="tr-ficha-iniciar" data-id="${f.id}" title="Começa este treino, na ordem dos exercícios">Iniciar</button></div>`).join("");
    return `<div class="bloco">${em ? `<p class="peq">Treino em andamento: <b>${esc(ativo.nome)}</b></p><button class="btn p" data-acao="tr-continuar">Continuar treino</button>` : `<button class="btn" data-acao="tr-novo" title="Treino sem ficha: você vai adicionando os exercícios na hora">Treino livre</button>`}</div>
      <div class="linha-titulo"><h2>Meus treinos</h2><button class="btn p" data-acao="tr-ficha-nova" title="Monta um treino com exercícios, séries e pesos">+ Novo treino</button></div>
      ${fichas || '<p class="vazio">Nenhum treino montado. Toque em “+ Novo treino”.</p>'}
      <details class="bloco"><summary>Ajustes do treino</summary>
        <label>Intervalo padrão (segundos)<input id="ajDesc" inputmode="numeric" value="${aj.descanso_s}" title="Descanso entre as séries; cada exercício pode ter o seu"></label>
        <label class="op"><input type="checkbox" id="ajRpe" ${aj.usar_rpe ? "checked" : ""}> Mostrar coluna de RPE (esforço, opcional)</label></details>
      <h2>Histórico</h2>${listaHistorico() || '<p class="vazio">Nenhum treino feito ainda.</p>'}${hevy || ""}`;
  }
  // ---- calendário (dias treinados com bolinha e o nome do treino) e relatórios (evolução das cargas)
  const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  function treinosPorDia() {
    const m = new Map(), add = (d, nome, id) => { if (!d) return; if (!m.has(d)) m.set(d, []); m.get(d).push({ nome, id }); };
    Dados.itens("treinos_sessoes").forEach((s) => add(s.data, s.nome, s.id));
    Dados.itens("saude").filter((r) => r.tipo === "treino").forEach((r) => add(r.data, r.nome, ""));
    return m;
  }
  function htmlCalendario() {
    const hj = new Date(); if (!mesCal) mesCal = { a: hj.getFullYear(), m: hj.getMonth() };
    const { a, m } = mesCal, pd = treinosPorDia(), n = new Date(a, m + 1, 0).getDate(), ini = (new Date(a, m, 1).getDay() + 6) % 7, hojeS = hojeISO();
    let dias = "", feitos = 0;
    for (let i = 0; i < ini; i++) dias += "<div></div>";
    for (let d = 1; d <= n; d++) {
      const iso = `${a}-${z(m + 1)}-${z(d)}`, l = pd.get(iso) || []; feitos += l.length;
      dias += `<div class="cal-d ${l.length ? "on" : ""} ${iso === hojeS ? "hoje" : ""}" ${l.length && l[0].id ? `data-acao="tr-ver" data-id="${l[0].id}"` : ""}><i>${d}</i>${l.length ? `<small>${esc(l[0].nome)}${l.length > 1 ? " +" + (l.length - 1) : ""}</small>` : ""}</div>`;
    }
    return `<div class="cal-topo"><button class="btn" data-acao="tr-mes" data-d="-1" aria-label="Mês anterior">‹</button><b>${MESES[m]} de ${a}</b><button class="btn" data-acao="tr-mes" data-d="1" aria-label="Próximo mês">›</button></div>
      <p class="peq">${feitos} treino(s) em ${MESES[m].toLowerCase()}</p><div class="cal-g cal-sem">${["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((s) => `<span>${s}</span>`).join("")}</div><div class="cal-g">${dias}</div>`;
  }
  // série do exercício: um ponto por treino (carga máxima, volume ou 1RM estimado de Epley)
  function serieEx(nome, met) {
    const pts = [];
    sessoes().slice().reverse().forEach((s) => {
      const e = (s.exercicios || []).find((q) => norm(q.nome) === norm(nome)); if (!e) return;
      const fe = (e.series || []).filter((q) => q.feita && q.kg != null && q.reps != null); if (!fe.length) return;
      const v = met === "volume" ? fe.reduce((t, q) => t + q.kg * q.reps, 0) : met === "rm" ? Math.max(...fe.map((q) => q.kg * (1 + q.reps / 30))) : Math.max(...fe.map((q) => q.kg));
      const melhor = fe.reduce((b, q) => (q.kg > b.kg ? q : b), fe[0]);
      pts.push({ data: s.data, v: Math.round(v * 10) / 10, kg: melhor.kg, reps: melhor.reps });
    });
    return pts;
  }
  function htmlRelatorios() {
    const hj = new Date(), mes = `${hj.getFullYear()}-${z(hj.getMonth() + 1)}`, doMes = sessoes().filter((s) => (s.data || "").startsWith(mes));
    const hev = Dados.itens("saude").filter((q) => q.tipo === "treino" && (q.data || "").startsWith(mes)).length;
    const vol = doMes.reduce((t, s) => t + volume(s.exercicios || []), 0), ser = doMes.reduce((t, s) => t + nSeries(s.exercicios || []), 0);
    const nomes = [...new Map(sessoes().flatMap((s) => (s.exercicios || []).filter((e) => e.tipo === "peso_reps").map((e) => [norm(e.nome), e.nome]))).values()].sort((p, q) => norm(p).localeCompare(norm(q)));
    if (!nomes.length) return `<div class="tr-stats"><div><small>Treinos no mês</small><b>${doMes.length + hev}</b></div><div><small>Volume</small><b>${kgTxt(vol)}</b></div><div><small>Séries</small><b>${ser}</b></div></div><p class="vazio">Os gráficos aparecem depois do primeiro treino concluído.</p>`;
    if (!nomes.some((n) => norm(n) === norm(exSel))) exSel = nomes[0];
    const dias = { "3m": 92, "6m": 183, "1a": 365, tudo: 0 }[periodo], corte = dias ? new Date(Date.now() - dias * 86400000).toISOString().slice(0, 10) : "";
    const pts = serieEx(exSel, metrica).filter((p) => !corte || p.data >= corte);
    const un = metrica === "volume" ? "kg (volume)" : "kg", ch = (lista, atual, ac) => lista.map(([k, tx]) => `<button class="chip ${k === atual ? "on" : ""}" data-acao="${ac}" data-k="${k}">${tx}</button>`).join("");
    const rec = pts.length ? pts.reduce((b, p) => (p.kg > b.kg ? p : b), pts[0]) : null;
    const lista = pts.slice().reverse().map((p) => `<div class="linha-lugar"><div><b>${txt(p.kg)} kg x ${p.reps}</b><small>${Dados.isoParaBR(p.data)}${metrica !== "carga" ? " · " + txt(p.v) + " kg" : ""}</small></div></div>`).join("");
    return `<div class="tr-stats"><div><small>Treinos no mês</small><b>${doMes.length + hev}</b></div><div><small>Volume</small><b>${kgTxt(vol)}</b></div><div><small>Séries</small><b>${ser}</b></div></div>
      <label>Exercício<select id="rlEx">${nomes.map((n) => `<option ${norm(n) === norm(exSel) ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
      <div class="chips">${ch([["carga", "Carga máxima"], ["volume", "Volume"], ["rm", "1RM estimado"]], metrica, "tr-met")}</div>
      <div class="chips">${ch([["3m", "3 meses"], ["6m", "6 meses"], ["1a", "1 ano"], ["tudo", "Tudo"]], periodo, "tr-per")}</div>
      ${typeof Pessoal !== "undefined" && Pessoal.graficoLinha ? Pessoal.graficoLinha(pts.map((p) => [p.data, p.v]), un) : ""}
      ${rec ? `<p class="peq">Recorde de carga no período: <b>${txt(rec.kg)} kg x ${rec.reps}</b> em ${Dados.isoParaBR(rec.data)}</p>` : ""}${lista}`;
  }
  function topoAba(hevy) {
    const chips = [["treinos", "Treinos"], ["calendario", "Calendário"], ["relatorios", "Relatórios"]].map(([k, tx]) => `<button class="chip ${k === sub ? "on" : ""}" data-acao="tr-sub" data-k="${k}">${tx}</button>`).join("");
    return `<div class="chips">${chips}</div>${sub === "calendario" ? htmlCalendario() : sub === "relatorios" ? htmlRelatorios() : abaTreinos(hevy)}`;
  }
  function ajustou() {
    const n = Math.round(Number(String(document.getElementById("ajDesc").value).replace(",", "."))), c = document.getElementById("ajRpe").checked;
    const v = { descanso_s: n > 0 && n < 3600 ? n : 60, usar_rpe: c }, a = Dados.itens("treinos_ajustes")[0];
    if (a) Dados.atualizar("treinos_ajustes", a.id, v); else Dados.adicionar("treinos_ajustes", v);
    x.sincronizar("treinos_ajustes");
  }
  document.addEventListener("change", (ev) => { if (ev.target && ev.target.id === "rlEx") { exSel = ev.target.value; x.desenhar(); return; }
    if (ev.target && (ev.target.id === "ajDesc" || ev.target.id === "ajRpe")) ajustou(); });

  // tela própria "Treino" no Mais (fora da área protegida da Saúde); treinos antigos da Hevy ficam no fim, só para consulta
  function hevyAntigos() {
    const l = Dados.itens("saude").filter((r) => r.tipo === "treino").sort((a, b) => (b.data + b.criado_em).localeCompare(a.data + a.criado_em)).slice(0, 80).map((r) =>
      `<details class="card nota"><summary><span class="t"><b>${esc(r.nome)}</b><span class="p">${Dados.isoParaBR(r.data)}${r.valor ? " · " + Math.round(r.valor) + " min" : ""} · Hevy</span></span></summary><div class="nota-texto">${esc(r.notas || "")}</div></details>`).join("");
    return l ? '<h2>Histórico da Hevy</h2><p class="peq">Treinos antigos importados da Hevy. Toque para ver os exercícios.</p>' + l : "";
  }
  function tela() { return `${x.voltar}<h1>Treino</h1>${topoAba(hevyAntigos())}`; }

  return { iniciar, acao, topoAba, emAndamento, TELAS: ["treino"], tela };
})();
if (typeof module !== "undefined") module.exports = Treino;
