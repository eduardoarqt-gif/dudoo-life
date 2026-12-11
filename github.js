// Armazenamento remoto pelo GitHub (mesmo esquema do Planejador de Viagens):
// cada coleção é um arquivo `dados/<nome>.json` num repositório PRIVADO, lido e gravado pela API de
// conteúdo, com um token restrito a esse repositório guardado só neste aparelho.
// O "sha" do arquivo faz o papel de ETag: gravar com sha antigo dá 409/422 → o Sync mescla e tenta de novo.
(function () {
  const CFG = window.DUDOO_CONFIG || {};
  const CHAVE_TOKEN = "dudoolife.githubToken";

  const b64decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(String(b64).replace(/\s/g, "")), (c) => c.charCodeAt(0)));
  const b64encode = (txt) => { let bin = ""; new TextEncoder().encode(txt).forEach((b) => { bin += String.fromCharCode(b); }); return btoa(bin); };

  const Nuvem = {
    token() { try { return localStorage.getItem(CHAVE_TOKEN) || ""; } catch (e) { return ""; } },
    definirToken(t) { localStorage.setItem(CHAVE_TOKEN, String(t || "").trim()); },
    repo() { return CFG.repo || "eduardoarqt-gif/dudoolife-dados"; },
    pasta() { return CFG.pastaRepo || "dados"; },
    // `fetchFn` é injetável (testes)
    fetchFn: (...a) => fetch(...a),

    disponivel() { return !!this.token(); },
    _url(nome) { return `https://api.github.com/repos/${this.repo()}/contents/${this.pasta()}/${nome}.json`; },
    _cab(extra) { return Object.assign({ Authorization: `Bearer ${this.token()}`, Accept: "application/vnd.github+json" }, extra || {}); },

    async baixar(nome) {
      const r = await this.fetchFn(`${this._url(nome)}?t=${Date.now()}`, { cache: "no-store", headers: this._cab() });
      if (r.status === 404) return { doc: { versao: 1, itens: [] }, etag: null };
      if (r.status === 401 || r.status === 403) throw new Error("O token do GitHub foi recusado. Confira em Mais → Dados.");
      if (!r.ok) throw new Error("GitHub respondeu " + r.status);
      const j = await r.json();
      let doc = { versao: 1, itens: [] };
      let texto = j.content ? b64decode(j.content) : "";
      if (!j.content && j.size > 0) {                       // acima de 1 MB o GitHub não manda o conteúdo: busca o arquivo cru
        const cru = await this.fetchFn(`${this._url(nome)}?t=${Date.now()}`, { cache: "no-store", headers: this._cab({ Accept: "application/vnd.github.raw+json" }) });
        if (!cru.ok) throw new Error("GitHub respondeu " + cru.status);
        texto = await cru.text();
      }
      try { doc = JSON.parse(texto); } catch (e) { /* arquivo vazio */ }
      if (!doc || !Array.isArray(doc.itens)) doc = { versao: 1, itens: [] };
      return { doc, etag: j.sha };
    },

    // Fotos de evolução (18/10/2026): `dados/saude_fotos/<arquivo>` no mesmo repositório privado
    _urlArquivo(caminho) { return `https://api.github.com/repos/${this.repo()}/contents/${this.pasta()}/${caminho}`; },
    async enviarArquivo(caminho, base64, mensagem) {
      const r = await this.fetchFn(this._urlArquivo(caminho), { method: "PUT", headers: this._cab({ "Content-Type": "application/json" }),
        body: JSON.stringify({ message: mensagem || "foto", content: base64 }) });
      if (r.status === 422) return true;                                           // já existe (mesmo nome = mesma foto)
      if (r.status === 401 || r.status === 403 || r.status === 404) throw new Error("O token do GitHub foi recusado (ou sem permissão de escrita).");
      if (!r.ok) throw new Error("GitHub respondeu " + r.status);
      return true;
    },
    async baixarArquivo(caminho) {                                                  // devolve um Blob (ou null se ainda não está lá)
      const r = await this.fetchFn(`${this._urlArquivo(caminho)}?t=${Date.now()}`, { cache: "no-store", headers: this._cab({ Accept: "application/vnd.github.raw+json" }) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("GitHub respondeu " + r.status);
      return await r.blob();
    },

    async enviar(nome, doc, sha) {
      const corpo = { message: `sync ${nome}`, content: b64encode(JSON.stringify({ versao: 1, itens: doc.itens }, null, 2)) };
      if (sha) corpo.sha = sha;
      const r = await this.fetchFn(this._url(nome), { method: "PUT", headers: this._cab({ "Content-Type": "application/json" }), body: JSON.stringify(corpo) });
      if (r.status === 409 || r.status === 422) { const e = new Error("conflito"); e.conflito = true; throw e; }
      if (r.status === 401 || r.status === 403) throw new Error("O token do GitHub foi recusado (ou sem permissão de escrita).");
      if (!r.ok) throw new Error("GitHub respondeu " + r.status);
      return (await r.json()).content.sha;
    },
  };
  window.Nuvem = Nuvem;

  // Levar os tokens para um ícone novo (26/11/2026): o ícone novo começa vazio e o Eduardo não tem os tokens guardados fora do app.
  // Um texto só, que qualquer um dos dois campos de token reconhece. Nunca sai do aparelho sozinho: só quando ele toca em "Copiar".
  const PREFIXO = "dudoolife-tokens:", CHAVE_IA = "dudoolife.tokenIA";
  window.Tokens = {
    pacote() {                                                                     // "" = não há token neste aparelho
      let ia = ""; try { ia = localStorage.getItem(CHAVE_IA) || ""; } catch (e) {}
      const t = { github: Nuvem.token(), ia };
      return t.github || t.ia ? PREFIXO + b64encode(JSON.stringify(t)) : "";
    },
    // devolve null se o texto não é um pacote; senão o que foi gravado: { github: true/false, ia: true/false }
    aplicar(texto) {
      const s = String(texto || "").replace(/\s+/g, ""), i = s.toLowerCase().indexOf(PREFIXO);
      if (i < 0) return null;
      try {
        const t = JSON.parse(b64decode(s.slice(i + PREFIXO.length)));
        if (t.github) Nuvem.definirToken(t.github);
        if (t.ia) localStorage.setItem(CHAVE_IA, String(t.ia).trim());
        return t.github || t.ia ? { github: !!t.github, ia: !!t.ia } : null;
      } catch (e) { return null; }
    },
  };
})();
