// VTG · portal de administração (admin.vtgmotors.com.br)
// Este arquivo só desenha telas. Quem decide o que cada pessoa pode fazer é a Edge Function `admin-api`
// (confere sessão, segundo fator, nível e grava a auditoria). Nenhuma chave de serviço existe aqui.
// Regras de segurança do código: nada de innerHTML nem de estilo/handler inline (a CSP da página proíbe);
// todo texto vindo do servidor entra no DOM por textContent (função h abaixo).
(() => {
  "use strict";
  if (self !== top) { document.documentElement.textContent = ""; return; } // nunca dentro de moldura de outro site
  document.documentElement.classList.add("ok");

  const BASE = "https://qcvjxcxqnqolsmgrbias.supabase.co";
  const KEY = "sb_publishable_dUZj4gs7kospzW1nrtmAIQ_Y-Y3tflh"; // chave pública do projeto (não é segredo)
  const sb = window.supabase.createClient(BASE, KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "vtg-admin-auth" },
  });

  // ---------- utilidades ----------
  const $ = (s, r = document) => r.querySelector(s);
  const root = $("#root");
  const SVG = "http://www.w3.org/2000/svg";
  function juntar(el, filhos) {
    for (const k of filhos.flat(Infinity)) {
      if (k == null || k === false) continue;
      el.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
  }
  function h(tag, props, ...filhos) {
    const el = tag.startsWith("svg:") ? document.createElementNS(SVG, tag.slice(4)) : document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === "on") { for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn); continue; }
      if (/^on/i.test(k) || k === "style" || k === "srcdoc") continue;
      if (k === "value" || k === "checked" || k === "disabled") { el[k] = v; continue; }
      el.setAttribute(k, v === true ? "" : String(v));
    }
    juntar(el, filhos);
    return el;
  }
  const dt = (iso) => { try { return iso ? new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Bahia", dateStyle: "short", timeStyle: "short" }) : "—"; } catch { return "—"; } };
  const brl = (n) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const num = (n) => Number(n || 0).toLocaleString("pt-BR");
  const NV = { leitura: 1, admin: 2, dono: 3 };
  const cpfFmt = (v) => { const d = String(v || "").replace(/\D/g, "").slice(0, 11); let s = d.slice(0, 3); if (d.length > 3) s += "." + d.slice(3, 6); if (d.length > 6) s += "." + d.slice(6, 9); if (d.length > 9) s += "-" + d.slice(9, 11); return s; };
  const NIVEL_TXT = { dono: "Dono", admin: "Administrador", leitura: "Somente leitura" };

  const ERROS = {
    nao_autorizado: "Sessão expirada. Entre de novo.",
    mfa_necessario: "Confirme o código do segundo fator.",
    proibido: "Esta conta não é administradora.",
    nivel_insuficiente: "Seu nível de acesso não permite esta ação.",
    muitas_chamadas: "Muitas ações em pouco tempo. Aguarde um minuto.",
    origem_nao_permitida: "Este endereço não está autorizado a usar o painel.",
    nao_em_si_mesmo: "Esta ação não pode ser feita na sua própria conta.",
    proibido_para_este_alvo: "Você não pode agir sobre esta conta (nível igual ou maior que o seu).",
    ultimo_dono: "É preciso manter ao menos um dono ativo.",
    auditoria_falhou: "Não foi possível gravar o registro de auditoria, então nada foi feito.",
    conta_inexistente: "Não existe conta com este e-mail. Crie a conta primeiro no Supabase (Authentication > Users).",
    ja_e_administrador: "Esta conta já é administradora.",
    conta_nao_permitida: "Esta conta não pode virar despachante (é anônima ou administradora).",
    so_para_despachante: "O link de acesso só existe para contas de despachante comuns.",
    conta_sem_email: "A conta não tem e-mail.",
    email_invalido: "E-mail inválido.",
    campo_obrigatorio: "Preencha os campos obrigatórios (nome com ao menos 2 letras).",
    campo_longo: "Algum campo passou do tamanho permitido.",
    uf_invalida: "UF inválida: use 2 letras (ex.: BA).",
    id_invalido: "Identificador inválido.",
    nao_encontrado: "Não encontrado (talvez já tenha mudado).",
    ref_ambigua: "Referência ambígua.",
    nao_identificado: "Este despachante ainda não informou nome e CPF.",
    cpf_invalido: "CPF inválido. Confira os números.",
    cpf_em_uso: "Este CPF já pertence a outro despachante.",
    nome_invalido: "Informe o nome completo (nome e sobrenome, só letras).",
    nivel_invalido: "Nível inválido.",
    chave_invalida: "Chave desconhecida.",
    valor_invalido: "Valor inválido.",
    link_falhou: "Não foi possível gerar o link agora.",
    falha_banco: "Erro no banco de dados.",
    falha_auth: "Erro no serviço de contas.",
    interno: "Erro interno.",
    rede: "Sem conexão com o servidor.",
  };
  class ErroApi extends Error { constructor(codigo, status) { super(codigo); this.codigo = codigo; this.status = status || 0; } }
  const textoErro = (e) => ERROS[e?.codigo] || "Algo deu errado. Tente de novo.";

  async function api(acao, params = {}) {
    const { data } = await sb.auth.getSession();
    if (!data?.session) throw new ErroApi("nao_autorizado", 401);
    let r;
    try {
      r = await fetch(`${BASE}/functions/v1/admin-api`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${data.session.access_token}`, apikey: KEY },
        body: JSON.stringify({ ...params, acao }),
      });
    } catch { throw new ErroApi("rede"); }
    let j = null;
    try { j = await r.json(); } catch { /* sem corpo */ }
    if (!r.ok || !j?.ok) throw new ErroApi(j?.erro || `http_${r.status}`, r.status);
    return j.dados;
  }

  // ---------- peças de interface ----------
  let toastEl = null, toastTimer = 0;
  function aviso(texto, tipo = "okm") {
    toastEl?.remove();
    toastEl = h("div", { class: `toast msg ${tipo}`, role: "status" }, texto);
    document.body.append(toastEl);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl?.remove(), 6000);
  }
  function erro(e) {
    if (e?.codigo === "nao_autorizado") { sb.auth.signOut().finally(() => telaLogin("Sessão expirada. Entre de novo.")); return; }
    if (e?.codigo === "mfa_necessario") { iniciar(); return; }
    aviso(textoErro(e), "err");
  }
  function botao(rotulo, cls, fn) {
    const b = h("button", { class: cls, type: "button" }, rotulo);
    b.addEventListener("click", async () => {
      b.disabled = true;
      try { await fn(); } catch (e) { erro(e); } finally { b.disabled = false; }
    });
    return b;
  }
  const pill = (t, cls) => h("span", { class: `pill ${cls || ""}` }, t);

  const abertas = [];
  function janela(titulo, corpo, { larga = false, botoes = [] } = {}) {
    const antes = document.activeElement;
    const fundo = h("div", { class: "fundo" });
    const fechar = () => { fundo.remove(); abertas.splice(abertas.indexOf(fechar), 1); antes?.focus?.(); };
    const x = h("button", { class: "sec sm", type: "button", "aria-label": "Fechar", on: { click: fechar } }, "Fechar");
    const jan = h("div", { class: `janela ${larga ? "larga" : ""}`, role: "dialog", "aria-modal": "true" },
      h("div", { class: "cab" }, h("h1", {}, titulo), x), corpo, botoes.length ? h("div", { class: "rod" }, botoes) : null);
    fundo.append(jan);
    fundo.addEventListener("mousedown", (ev) => { if (ev.target === fundo) fechar(); });
    document.body.append(fundo);
    abertas.push(fechar);
    x.focus();
    return { fechar, el: jan };
  }
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && abertas.length) abertas.at(-1)(); });

  function confirmar(titulo, texto, rotulo = "Confirmar", perigo = false) {
    return new Promise((resolver) => {
      let decidido = false;
      const fim = (v) => { if (!decidido) { decidido = true; resolver(v); } };
      const j = janela(titulo, h("p", {}, texto), {
        botoes: [
          h("button", { class: "sec", type: "button", on: { click: () => { fim(false); j.fechar(); } } }, "Cancelar"),
          h("button", { class: perigo ? "bad" : "", type: "button", on: { click: () => { fim(true); j.fechar(); } } }, rotulo),
        ],
      });
      new MutationObserver((_, o) => { if (!j.el.isConnected) { fim(false); o.disconnect(); } }).observe(document.body, { childList: true });
    });
  }

  function tabela(colunas, linhas, aoClicar) {
    if (!linhas.length) return h("div", { class: "tabela" }, h("div", { class: "vazio" }, "Nada por aqui."));
    return h("div", { class: "tabela" }, h("table", {},
      h("thead", {}, h("tr", {}, colunas.map((c) => h("th", {}, c[0])))),
      h("tbody", {}, linhas.map((l) => {
        const tr = h("tr", { class: aoClicar ? "clicavel" : null }, colunas.map((c) => h("td", {}, c[1](l))));
        if (aoClicar) tr.addEventListener("click", () => aoClicar(l));
        return tr;
      }))));
  }
  async function com(c, fn) {
    c.replaceChildren(h("p", { class: "muted" }, "Carregando…"));
    try { await fn(); } catch (e) {
      if (!c.isConnected) return;
      if (e?.codigo === "nao_autorizado" || e?.codigo === "mfa_necessario") return erro(e);
      c.replaceChildren(h("div", { class: "msg err" }, textoErro(e)));
    }
  }
  const campo = (rotulo, input) => h("div", {}, h("label", {}, rotulo), input);

  // ---------- entrada: senha + segundo fator ----------
  let eu = null;
  function caixaCentral(...filhos) {
    root.replaceChildren(h("div", { class: "centro" }, h("img", { class: "logo", src: "logo.png", alt: "VTG" }), h("div", { class: "caixa" }, filhos),
      h("p", { class: "rodape-pub" }, "Acesso restrito a administradores. Toda ação fica registrada com data, conta e endereço de rede.")));
  }
  function telaLogin(aviso0) {
    eu = null;
    const aviso1 = h("div", {});
    const email = h("input", { type: "email", name: "email", autocomplete: "username", required: true, maxlength: "254" });
    const senha = h("input", { type: "password", name: "senha", autocomplete: "current-password", required: true, maxlength: "200" });
    const entrar = h("button", { type: "submit" }, "Entrar");
    const f = h("form", {}, h("h1", {}, "Administração VTG"), campo("E-mail", email), campo("Senha", senha), h("p", {}), entrar, aviso1);
    if (aviso0) aviso1.append(h("div", { class: "msg warn" }, aviso0));
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault(); entrar.disabled = true; aviso1.replaceChildren();
      const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: senha.value });
      senha.value = "";
      if (error) { aviso1.append(h("div", { class: "msg err" }, "E-mail ou senha incorretos.")); entrar.disabled = false; return; }
      iniciar();
    });
    caixaCentral(f);
    email.focus();
  }

  function pedirCodigo(titulo, intro, extra, aoConfirmar) {
    const aviso1 = h("div", {});
    const cod = h("input", { class: "codigo", name: "codigo", inputmode: "numeric", autocomplete: "one-time-code", pattern: "[0-9]{6}", maxlength: "6", required: true });
    const ok = h("button", { type: "submit" }, "Confirmar");
    const f = h("form", {}, h("h1", {}, titulo), h("p", { class: "muted small" }, intro), extra, campo("Código de 6 dígitos", cod), h("p", {}), ok, " ",
      h("button", { class: "sec", type: "button", on: { click: async () => { await sb.auth.signOut(); telaLogin(); } } }, "Cancelar"), aviso1);
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault(); ok.disabled = true; aviso1.replaceChildren();
      const certo = await aoConfirmar(cod.value.trim());
      if (!certo) { aviso1.append(h("div", { class: "msg err" }, "Código incorreto ou vencido. Aguarde o próximo e tente de novo.")); cod.value = ""; ok.disabled = false; cod.focus(); return; }
      iniciar();
    });
    caixaCentral(f);
    cod.focus();
  }

  async function telaDesafio(fatorId) {
    pedirCodigo("Segundo fator", "Abra o aplicativo autenticador no celular e digite o código atual do VTG Admin.", null, async (code) => {
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: fatorId, code });
      return !error;
    });
  }
  async function telaCadastrarFator() {
    const { data: lista } = await sb.auth.mfa.listFactors();
    for (const f of lista?.all ?? []) if (f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id }); // cadastro abandonado
    const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `VTG Admin ${Date.now()}` });
    if (error || !data?.totp) { caixaCentral(h("h1", {}, "Segundo fator"), h("div", { class: "msg err" }, "Não foi possível iniciar o cadastro. Tente de novo."),
      h("p", {}), h("button", { type: "button", on: { click: () => iniciar() } }, "Tentar de novo")); return; }
    const segredo = (data.totp.secret || "").replace(/(.{4})/g, "$1 ").trim();
    pedirCodigo("Ative o segundo fator",
      "Este painel exige um código do celular além da senha. Leia o QR code com um aplicativo autenticador (Google Authenticator, 1Password, Authy…) e digite o código que ele mostrar.",
      h("div", {}, h("img", { class: "qr", src: data.totp.qr_code, alt: "QR code do segundo fator" }), h("p", { class: "muted small" }, "Se não conseguir ler o QR code, digite esta chave no aplicativo:"), h("code", { class: "segredo mono" }, segredo)),
      async (code) => { const { error: e2 } = await sb.auth.mfa.challengeAndVerify({ factorId: data.id, code }); return !e2; });
  }
  async function garantirAal2() {
    const { data: a } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (a?.currentLevel === "aal2") return true;
    const { data: f } = await sb.auth.mfa.listFactors();
    const totp = (f?.totp ?? []).find((x) => x.status === "verified");
    if (totp) await telaDesafio(totp.id); else await telaCadastrarFator();
    return false;
  }
  async function iniciar() {
    const { data } = await sb.auth.getSession();
    if (!data?.session) return telaLogin();
    if (!(await garantirAal2())) return;
    try { eu = await api("eu"); } catch (e) {
      if (e.codigo === "proibido") {
        return caixaCentral(h("h1", {}, "Conta sem acesso"), h("p", {}, "Entrar deu certo, mas esta conta não está autorizada como administradora do VTG."),
          h("p", { class: "muted small" }, "Se você deveria ter acesso, peça ao dono para liberar este e-mail. O segundo fator já ficou ativo."), h("p", {}),
          h("button", { type: "button", on: { click: async () => { await sb.auth.signOut(); telaLogin(); } } }, "Sair"));
      }
      if (e.codigo === "nao_autorizado") { await sb.auth.signOut(); return telaLogin("Sessão expirada. Entre de novo."); }
      return caixaCentral(h("h1", {}, "Não foi possível entrar"), h("div", { class: "msg err" }, textoErro(e)), h("p", {}),
        h("button", { type: "button", on: { click: () => iniciar() } }, "Tentar de novo"));
    }
    montar();
  }

  // ---------- estrutura e rotas ----------
  const MENU = [
    ["painel", "Painel", 1], ["usuarios", "Usuários", 1], ["despachantes", "Despachantes", 1], ["vinculos", "Vínculos e pacotes", 1],
    ["wvtg", "W-VTG", 1], ["config", "Configurações", 1], ["admins", "Administradores", 3], ["auditoria", "Auditoria", 3],
  ];
  const TELAS = {};
  function montar() {
    const nav = h("nav", { class: "nav" }, MENU.filter((m) => NV[eu.nivel] >= m[2]).map((m) => h("a", { href: `#/${m[0]}`, "data-r": m[0] }, m[1])));
    const sair = h("button", { class: "sec sm", type: "button", on: { click: async () => { await sb.auth.signOut(); telaLogin(); } } }, "Sair");
    root.replaceChildren(h("div", { class: "shell" },
      h("aside", { class: "side" }, h("img", { class: "logo", src: "logo.png", alt: "VTG" }), h("div", { class: "tag" }, "Administração"), nav,
        h("div", { class: "eu" }, h("b", {}, eu.email), NIVEL_TXT[eu.nivel] || eu.nivel, sair)),
      h("main", { class: "main" }, h("div", { class: "topo" }, h("div", {}, h("h1", { id: "titulo" }), h("p", { id: "sub" })), h("button", { class: "sec sm so-mobile", type: "button", on: { click: async () => { await sb.auth.signOut(); telaLogin(); } } }, "Sair")), h("div", { class: "conteudo", id: "conteudo" }))));
    rotear();
  }
  function rotear() {
    if (!eu) return;
    let r = (location.hash || "#/painel").replace(/^#\/?/, "").split("?")[0];
    const item = MENU.find((m) => m[0] === r && NV[eu.nivel] >= m[2]);
    if (!item) { location.hash = "#/painel"; return; }
    for (const a of document.querySelectorAll(".nav a")) a.classList.toggle("ativo", a.dataset.r === r);
    $("#titulo").textContent = item[1];
    $("#sub").textContent = "";
    const c = $("#conteudo");
    TELAS[r](c);
  }
  window.addEventListener("hashchange", rotear);

  // ---------- painel ----------
  function ultimosDias(n) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      out.push(d.toLocaleDateString("en-CA", { timeZone: "America/Bahia" }));
    }
    return out;
  }
  function graficoConsultas(serie) {
    const dias = ultimosDias(14), mapa = new Map((serie || []).map((x) => [String(x.dia).slice(0, 10), x]));
    const dados = dias.map((d) => ({ d, t: Number(mapa.get(d)?.total || 0), c: Number(mapa.get(d)?.cache || 0) }));
    const max = Math.max(1, ...dados.map((x) => x.t));
    const W = 560, H = 170, base = 140, alt = 110, lar = 28, passo = 40;
    const svg = h("svg:svg", { class: "grafico", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Consultas de placa nos últimos 14 dias" });
    dados.forEach((x, i) => {
      const xx = 10 + i * passo, ht = Math.round((x.t / max) * alt), hc = Math.round((x.c / max) * alt);
      svg.append(h("svg:rect", { class: "b1", x: xx, y: base - ht, width: lar, height: ht, rx: 3 }));
      if (hc) svg.append(h("svg:rect", { class: "b2", x: xx, y: base - hc, width: lar, height: hc, rx: 3 }));
      svg.append(h("svg:text", { x: xx + lar / 2, y: base - ht - 4, "text-anchor": "middle" }, x.t || ""));
      svg.append(h("svg:text", { x: xx + lar / 2, y: base + 14, "text-anchor": "middle" }, x.d.slice(8, 10) + "/" + x.d.slice(5, 7)));
    });
    return svg;
  }
  TELAS.painel = (c) => com(c, async () => {
    const r = await api("resumo");
    if (!c.isConnected) return;
    const u = r.usuarios, v = r.vinculos || {}, p = r.pacotes, w = r.wvtg;
    const kpi = (l, val, s, alerta) => h("div", { class: `kpi ${alerta ? "alerta" : ""}` }, h("div", { class: "l" }, l), h("div", { class: "v" }, num(val)), h("div", { class: "s" }, s || " "));
    const totalMb = (r.armazenamento || []).reduce((a, b) => a + Number(b.mb || 0), 0), maxMb = Math.max(1, ...(r.armazenamento || []).map((b) => Number(b.mb || 0)));
    const totalConsultas = (r.consultas_14d || []).reduce((a, b) => a + Number(b.total || 0), 0);
    c.replaceChildren(
      h("div", { class: "kpis" },
        kpi("Contas", u.total, `${num(u.com_login)} com login · ${num(u.anonimos)} sem login`),
        kpi("Ativas em 7 dias", u.ativos_7d, `${num(u.novos_7d)} novas em 7 dias`),
        kpi("Despachantes", r.despachantes.escritorios, `${num(r.despachantes.verificados)} verificados`),
        kpi("Vínculos ativos", v.ativo || 0, `${num(v.pendente || 0)} aguardando aprovação`),
        kpi("Pacotes", p.total, `${num(p.revogados)} revogados`),
        kpi("Anúncios W-VTG", w.anuncios, `${num(w.publicados)} publicados · ${num(w.lojas)} lojas`),
        kpi("Denúncias", w.denuncias, "no W-VTG", w.denuncias > 0),
        kpi("Conversas", r.chat.conversas, `${num(r.chat.mensagens_7d)} mensagens em 7 dias`),
        kpi("Laudos", r.laudos.total, `${num(r.laudos.ultimos_7d)} em 7 dias`),
        kpi("Contas bloqueadas", u.banidos, "", u.banidos > 0)),
      h("div", { class: "grade2" },
        h("div", { class: "cartao" }, h("h2", {}, `Consultas de placa · 14 dias (${num(totalConsultas)})`), graficoConsultas(r.consultas_14d),
          h("p", { class: "muted small" }, "Azul: total · verde: atendidas pelo cache (sem custo).")),
        h("div", {},
          h("div", { class: "cartao" }, h("h2", {}, "Pacotes por situação"),
            Object.keys(p.por_status || {}).length ? Object.entries(p.por_status).map(([k, n]) => pill(`${k}: ${num(n)}`, "azul")) : h("span", { class: "muted" }, "Nenhum ainda.")),
          h("div", { class: "cartao" }, h("h2", {}, `Armazenamento · ${num(Math.round(totalMb))} MB`),
            (r.armazenamento || []).map((b) => h("div", { class: "barra" }, h("span", {}, b.bucket), h("progress", { max: maxMb, value: Number(b.mb || 0) }), h("span", { class: "muted" }, `${num(b.mb)} MB · ${num(b.arquivos)}`)))))));
  });

  // ---------- usuários ----------
  const nomeConta = (u) => u.escritorio || u.nome_anunciante || u.nome_usuario || "(sem nome)";
  TELAS.usuarios = (c) => {
    const estado = { busca: "", filtro: "todos", pagina: 0 };
    const caixa = h("input", { type: "search", placeholder: "Buscar por nome, e-mail, telefone ou ID", maxlength: "100" });
    const filtro = h("select", {}, [["todos", "Todas as contas"], ["com_login", "Com login"], ["anonimos", "Sem login"], ["despachantes", "Despachantes"], ["masters", "Masters"], ["banidos", "Bloqueadas"]].map(([v, t]) => h("option", { value: v }, t)));
    const lista = h("div", {});
    async function carregar() {
      lista.replaceChildren(h("p", { class: "muted" }, "Carregando…"));
      try {
        const r = await api("usuarios_listar", { busca: estado.busca, filtro: estado.filtro, pagina: estado.pagina });
        if (!lista.isConnected) return;
        const paginas = Math.max(1, Math.ceil(r.total / 50));
        lista.replaceChildren(
          tabela([
            ["Nome", (u) => [nomeConta(u), h("br"), u.banido ? pill("Bloqueada", "bad") : null, u.master ? pill("Master", "warn") : null, (u.papeis || []).map((p) => pill(p, "azul"))]],
            ["E-mail", (u) => u.email || h("span", { class: "muted" }, u.anonimo ? "sem login" : "—")],
            ["Telefone", (u) => u.telefone || "—"], ["Criada", (u) => dt(u.criado_em)], ["Último acesso", (u) => dt(u.ultimo_acesso)],
          ], r.itens, (u) => detalheUsuario(u.id, carregar)),
          h("div", { class: "pag" }, `${num(r.total)} conta(s) · página ${estado.pagina + 1} de ${paginas}`,
            h("button", { class: "sec sm", type: "button", disabled: estado.pagina === 0, on: { click: () => { estado.pagina--; carregar(); } } }, "Anterior"),
            h("button", { class: "sec sm", type: "button", disabled: estado.pagina + 1 >= paginas, on: { click: () => { estado.pagina++; carregar(); } } }, "Próxima")));
      } catch (e) { if (lista.isConnected) { lista.replaceChildren(h("div", { class: "msg err" }, textoErro(e))); erro(e); } }
    }
    const buscar = () => { estado.busca = caixa.value.trim(); estado.filtro = filtro.value; estado.pagina = 0; carregar(); };
    caixa.addEventListener("keydown", (ev) => { if (ev.key === "Enter") buscar(); });
    filtro.addEventListener("change", buscar);
    c.replaceChildren(h("div", { class: "ferramentas" }, caixa, filtro, h("button", { type: "button", on: { click: buscar } }, "Buscar")), h("p", { class: "muted small" }, "As buscas por conta ficam registradas na auditoria."), lista);
    carregar();
  };

  async function detalheUsuario(id, aoMudar) {
    let d;
    try { d = await api("usuario_detalhe", { id }); } catch (e) { return erro(e); }
    const cc = d.conta, p = d.perfil || {}, e = d.escritorio, nivel = NV[eu.nivel];
    const banido = cc.banido_ate && new Date(cc.banido_ate) > new Date();
    const linhas = [
      ["Nome", [p.nome_anunciante, p.nome_usuario].filter(Boolean).join(" · ") || "—"], ["E-mail", cc.email || "sem login"],
      ["Entrada", cc.anonimo ? "sem login (anônima)" : (cc.provedores || []).join(", ") || "—"], ["Criada", dt(cc.criado_em)], ["Último acesso", dt(cc.ultimo_acesso)],
      ["Telefone", p.telefone || "—"], ["Instagram", p.instagram || "—"],
      ["Papéis", (d.papeis || []).length ? d.papeis.map((x) => pill(x, "azul")) : "—"],
      ["Situação", [banido ? pill("Bloqueada", "bad") : pill("Ativa", "ok"), d.master ? pill("Master", "warn") : null, d.admin ? pill(`Administrador: ${NIVEL_TXT[d.admin.nivel]}${d.admin.ativo ? "" : " (inativo)"}`, "warn") : null]],
      ["Escritório", e ? `${e.nome} · ${[e.cidade, e.uf].filter(Boolean).join("/") || "—"} · ${e.verificado ? "verificado" : "não verificado"} · código ${e.codigo}` : "—"],
      ["Loja W-VTG", d.loja_wvtg ? `${d.loja_wvtg.nome} · ${d.loja_wvtg.anuncios} anúncio(s)` : "—"],
      ["Uso", `${d.contagens.veiculos} veículo(s) · ${d.contagens.consultas_salvas} consulta(s) salva(s) · ${d.contagens.laudos} laudo(s) · ${d.contagens.pacotes_enviados} pacote(s) enviado(s) · ${d.contagens.pacotes_recebidos} recebido(s) · ${d.contagens.aparelhos_push} aparelho(s) com push`],
    ];
    const vinc = (d.vinculos || []).map((v) => h("div", { class: "small" }, `${v.funcao === "vendedor" ? "Despachante" : "Cliente"}: ${v.outro} · ${v.status} · ${dt(v.solicitado_em)}`));
    const botoes = [];
    const recarregar = async (j) => { j.fechar(); aoMudar?.(); detalheUsuario(id, aoMudar); };
    let jan;
    if (nivel >= 2 && id !== eu.id) {
      botoes.push(botao(banido ? "Desbloquear conta" : "Bloquear conta", banido ? "ok" : "bad", async () => {
        if (!(await confirmar(banido ? "Desbloquear conta" : "Bloquear conta", banido ? "A pessoa volta a poder entrar no app e no portal." : "A pessoa não consegue mais entrar com esta conta (o app deixa de funcionar para ela).", banido ? "Desbloquear" : "Bloquear", !banido))) return;
        await api("usuario_banir", { id, banir: !banido }); aviso(banido ? "Conta desbloqueada." : "Conta bloqueada."); recarregar(jan);
      }));
      if ((d.papeis || []).includes("despachante") && !d.admin && !d.master && cc.email) {
        botoes.push(botao("Gerar link de acesso", "sec", async () => {
          if (!(await confirmar("Gerar link de acesso", "O link permite definir uma nova senha desta conta de despachante. Vale cerca de 1 hora e funciona uma vez. Quem tiver o link entra na conta: envie só para o próprio despachante.", "Gerar link"))) return;
          mostrarLink(await api("usuario_link_acesso", { id }), cc.email);
        }));
      }
    }
    if (nivel >= 3 && !d.admin) {
      botoes.push(botao(d.master ? "Remover master" : "Tornar master", "sec", async () => {
        if (!(await confirmar(d.master ? "Remover master" : "Tornar master", d.master ? "A conta volta a ter os limites normais de uso." : "Contas master usam o app sem os limites normais de consulta. Use só para contas da equipe.", "Confirmar", true))) return;
        await api("master_definir", { id, master: !d.master }); aviso("Atualizado."); recarregar(jan);
      }));
    }
    jan = janela(`Conta · ${nomeConta({ escritorio: e?.nome, nome_anunciante: p.nome_anunciante, nome_usuario: p.nome_usuario })}`, h("div", {},
      h("dl", { class: "par" }, linhas.flatMap(([t, v]) => [h("dt", {}, t), h("dd", {}, v)])),
      vinc.length ? h("div", {}, h("h3", {}, "Vínculos"), vinc) : null, h("p", { class: "muted small mono" }, id)), { larga: true, botoes });
  }

  function mostrarLink(r, email) {
    const j = janela("Link de primeiro acesso", h("div", {},
      h("p", {}, `Para ${email}. A pessoa abre o link, escolhe a própria senha e já entra no portal do despachante.`),
      h("div", { class: "link mono" }, r.link),
      h("div", { class: "msg warn" }, `Este link aparece só agora e não fica salvo em lugar nenhum. Vale ${r.valido_por}. Envie por mensagem direta, só ao próprio despachante.`)),
    { botoes: [botao("Copiar link", "", async () => { await navigator.clipboard.writeText(r.link); aviso("Link copiado."); }), h("button", { class: "sec", type: "button", on: { click: () => j.fechar() } }, "Fechar")] });
  }

  // ---------- despachantes ----------
  TELAS.despachantes = (c) => com(c, async () => {
    const lista = await api("escritorios_listar");
    if (!c.isConnected) return;
    const pode = NV[eu.nivel] >= 2;
    const recarregar = () => TELAS.despachantes(c);
    c.replaceChildren(
      h("div", { class: "ferramentas" }, pode ? h("button", { type: "button", on: { click: () => formDespachante(null, recarregar) } }, "Novo despachante") : null,
        h("span", { class: "muted small" }, "O cadastro aberto está desligado: despachantes só nascem por aqui, já verificados.")),
      tabela([
        ["Escritório", (l) => [h("b", {}, l.nome), h("br"), h("span", { class: "muted small" }, [l.cidade, l.uf].filter(Boolean).join("/") || "—")]],
        ["Responsável", (l) => l.identificado
          ? [h("b", {}, l.responsavel), h("br"), h("span", { class: "muted small mono" }, l.cpf_mascarado || ""), l.corrigido_em ? h("span", { class: "muted small" }, " · corrigido") : null]
          : pill("Sem identificação", "warn")],
        ["Contato", (l) => [l.email || "—", h("br"), h("span", { class: "muted small" }, l.telefone || "")]],
        ["Situação", (l) => [l.verificado ? pill("Verificado", "ok") : pill("Não verificado", "warn"), l.tem_papel ? null : pill("sem papel", "bad")]],
        ["Código", (l) => h("span", { class: "mono" }, l.codigo || "—")],
        ["Uso", (l) => `${l.clientes} cliente(s) · ${l.pendentes} pedido(s) · ${l.pacotes} pacote(s)`],
        ["", (l) => pode ? h("div", { class: "acoes" },
          botao(l.verificado ? "Remover verificação" : "Verificar", "sec sm", async () => { await api("despachante_verificar", { id: l.usuario_id, verificado: !l.verificado }); aviso("Atualizado."); recarregar(); }),
          h("button", { class: "sec sm", type: "button", on: { click: () => formDespachante(l, recarregar) } }, "Editar"),
          l.identificado ? botao("Identificação", "sec sm", () => verIdentidade(l, recarregar)) : null,
          botao("Novo código", "sec sm", async () => {
            if (!(await confirmar("Gerar novo código", "O código atual deixa de funcionar para novos pedidos. Vínculos já aprovados continuam.", "Gerar novo código"))) return;
            const r = await api("despachante_regenerar_codigo", { id: l.usuario_id }); aviso(`Novo código: ${r.codigo}`); recarregar();
          }),
          l.email ? botao("Link de acesso", "sec sm", async () => {
            if (!(await confirmar("Gerar link de acesso", "O link permite definir uma nova senha desta conta. Vale cerca de 1 hora e funciona uma vez. Envie só ao próprio despachante.", "Gerar link"))) return;
            mostrarLink(await api("usuario_link_acesso", { id: l.usuario_id }), l.email);
          }) : null) : null],
      ], lista));
  });

  // Identificação do despachante (nome completo + CPF + aceite do termo): CPF inteiro só aqui, só admin/dono, e cada consulta vai para a auditoria.
  async function verIdentidade(l, aoSalvar) {
    const d = await api("identidade_ver", { id: l.usuario_id });
    const linha = (t, v) => h("div", { class: "kv" }, h("div", { class: "muted small" }, t), h("div", {}, v));
    const corpo = h("div", {},
      linha("Nome completo", h("b", {}, d.nome_completo)),
      linha("CPF", h("b", { class: "mono" }, cpfFmt(d.cpf))),
      linha("Aceite do termo", `versão ${d.termo_versao} · ${dt(d.aceite_em)}`),
      linha("Endereço de rede do aceite", d.aceite_ip || "—"),
      linha("Navegador do aceite", h("span", { class: "small" }, d.aceite_agente || "—")),
      d.corrigido_em ? linha("Última correção", dt(d.corrigido_em)) : null,
      h("div", { class: "msg warn" }, "Dado pessoal. Esta consulta ficou registrada na auditoria (quem viu, quando e de qual despachante). Não copie nem envie por mensagem."));
    const jd = janela(`Identificação · ${l.nome}`, corpo, {
      botoes: NV[eu.nivel] >= 3 ? [h("button", { class: "sec", type: "button", on: { click: () => formCorrigirIdentidade(l, d, () => { jd.fechar(); aoSalvar(); }) } }, "Corrigir")] : [],
    });
  }
  function formCorrigirIdentidade(l, atual, aoSalvar) {
    const nome = h("input", { maxlength: "120", required: true, value: atual.nome_completo || "", autocomplete: "off" });
    const cpf = h("input", { maxlength: "14", required: true, inputmode: "numeric", value: cpfFmt(atual.cpf), autocomplete: "off" });
    cpf.addEventListener("input", () => { cpf.value = cpfFmt(cpf.value); });
    const av = h("div", {});
    const ok = h("button", { type: "submit" }, "Salvar correção");
    const f = h("form", {}, campo("Nome completo", nome), campo("CPF", cpf),
      h("p", { class: "muted small" }, "A correção fica na auditoria com a sua conta como autora e o nome e o CPF mascarados, antes e depois."), av, h("div", { class: "rod" }, ok));
    const j = janela(`Corrigir identificação · ${l.nome}`, f);
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      if (!(await confirmar("Corrigir identificação", "O despachante não pode alterar estes dados sozinho. Confirma a correção?", "Corrigir", true))) return;
      ok.disabled = true; av.replaceChildren();
      try { await api("identidade_corrigir", { id: l.usuario_id, nome: nome.value, cpf: cpf.value }); j.fechar(); aviso("Identificação corrigida."); aoSalvar(); }
      catch (e) { av.append(h("div", { class: "msg err" }, textoErro(e))); ok.disabled = false; if (e.codigo === "nao_autorizado") erro(e); }
    });
    nome.focus();
  }

  function formDespachante(l, aoSalvar) {
    const novo = !l;
    const email = h("input", { type: "email", maxlength: "254", required: true, autocomplete: "off" });
    const nome = h("input", { maxlength: "80", required: true, value: l?.nome || "" });
    const tel = h("input", { maxlength: "30", value: l?.telefone || "", inputmode: "tel" });
    const cidade = h("input", { maxlength: "60", value: l?.cidade || "" });
    const uf = h("input", { maxlength: "2", value: l?.uf || "", autocapitalize: "characters" });
    const aviso1 = h("div", {});
    const ok = h("button", { type: "submit" }, novo ? "Criar despachante" : "Salvar");
    const f = h("form", {}, novo ? campo("E-mail do despachante (será o login)", email) : null, campo("Nome do escritório", nome), campo("Telefone", tel), h("div", { class: "linha2" }, campo("Cidade", cidade), campo("UF", uf)),
      novo ? h("p", { class: "muted small" }, "A conta é criada já confirmada e o escritório já entra verificado. Você recebe um link para o despachante escolher a senha. No primeiro acesso ele informa o próprio nome completo e CPF e aceita o termo de responsabilidade; sem isso o painel dele não abre.") : null, aviso1, h("div", { class: "rod" }, ok));
    const j = janela(novo ? "Novo despachante" : `Editar · ${l.nome}`, f);
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault(); ok.disabled = true; aviso1.replaceChildren();
      try {
        const base = { nome: nome.value, telefone: tel.value, cidade: cidade.value, uf: uf.value };
        if (!novo) { await api("despachante_editar", { id: l.usuario_id, ...base }); j.fechar(); aviso("Salvo."); aoSalvar(); return; }
        const r = await api("despachante_criar", { email: email.value.trim(), ...base });
        j.fechar(); aoSalvar();
        const corpo = h("div", {}, h("p", {}, "Código de vínculo do escritório (os vendedores digitam no app): ", h("b", { class: "mono" }, r.codigo)));
        if (r.link) { corpo.append(h("div", { class: "link mono" }, r.link), h("div", { class: "msg warn" }, `Este link aparece só agora e não fica salvo em lugar nenhum. Vale ${r.valido_por}. Envie por mensagem direta, só ao próprio despachante; ele escolhe a senha ao abrir.`)); }
        else corpo.append(h("div", { class: "msg okm" }, "Esta conta já existia: a pessoa entra com o login que já usa. O escritório foi criado e verificado."));
        janela("Despachante criado", corpo, { botoes: r.link ? [botao("Copiar link", "", async () => { await navigator.clipboard.writeText(r.link); aviso("Link copiado."); })] : [] });
      } catch (e) { aviso1.append(h("div", { class: "msg err" }, textoErro(e))); ok.disabled = false; if (e.codigo === "nao_autorizado") erro(e); }
    });
    (novo ? email : nome).focus();
  }

  // ---------- vínculos e pacotes ----------
  const STATUS_VINCULO = { pendente: ["Aguardando", "warn"], ativo: ["Ativo", "ok"], recusado: ["Recusado", "bad"], revogado: ["Encerrado", "bad"] };
  TELAS.vinculos = (c) => {
    let aba = "vinculos", filtro = "";
    const corpo = h("div", {});
    const abas = h("div", { class: "abas" });
    const pode = NV[eu.nivel] >= 2;
    function desenharAbas() {
      abas.replaceChildren(...[["vinculos", "Vínculos"], ["pacotes", "Pacotes"]].map(([k, t]) => h("button", { class: k === aba ? "ativo" : "", type: "button", on: { click: () => { aba = k; desenharAbas(); carregar(); } } }, t)));
    }
    function carregar() {
      return com(corpo, async () => {
        if (aba === "vinculos") {
          const sel = h("select", {}, [["", "Todos"], ["pendente", "Aguardando"], ["ativo", "Ativos"], ["recusado", "Recusados"], ["revogado", "Encerrados"]].map(([v, t]) => h("option", { value: v, selected: v === filtro }, t)));
          sel.addEventListener("change", () => { filtro = sel.value; carregar(); });
          const l = await api("vinculos_listar", { status: filtro, limite: 200 });
          if (!corpo.isConnected) return;
          corpo.replaceChildren(h("div", { class: "ferramentas" }, sel), tabela([
            ["Vendedor", (v) => v.vendedor], ["Despachante", (v) => v.despachante],
            ["Situação", (v) => { const s = STATUS_VINCULO[v.status] || [v.status, ""]; return pill(s[0], s[1]); }],
            ["Pedido", (v) => dt(v.solicitado_em)], ["Decisão", (v) => dt(v.decidido_em)],
            ["", (v) => pode && (v.status === "ativo" || v.status === "pendente") ? botao("Encerrar", "bad sm", async () => {
              if (!(await confirmar("Encerrar vínculo", `Encerrar o vínculo entre ${v.vendedor} e ${v.despachante}? O chat vira só leitura e os pacotes ainda não concluídos deixam de ser acessíveis.`, "Encerrar", true))) return;
              await api("vinculo_revogar", { id: v.id }); aviso("Vínculo encerrado."); carregar();
            }) : null],
          ], l));
        } else {
          const l = await api("pacotes_listar", { limite: 200 });
          if (!corpo.isConnected) return;
          corpo.replaceChildren(h("p", { class: "muted small" }, "Só metadados: o painel não mostra CPF, fotos nem documentos dos pacotes."), tabela([
            ["Ref.", (p) => h("span", { class: "mono" }, p.ref)], ["Placa", (p) => p.placa || "—"], ["Vendedor", (p) => p.vendedor], ["Despachante", (p) => p.despachante],
            ["Situação", (p) => p.revogado ? pill("Revogado", "bad") : pill(p.status, p.status === "concluido" ? "ok" : "azul")],
            ["Origem", (p) => p.por_vinculo ? "vínculo" : "link"], ["Criado", (p) => dt(p.criado_em)], ["Expira", (p) => dt(p.expira_em)], ["Vezes visto", (p) => p.vezes_visto ?? 0],
            ["", (p) => pode && !p.revogado && p.status !== "concluido" ? botao("Revogar", "bad sm", async () => {
              if (!(await confirmar("Revogar pacote", `O pacote ${p.ref} deixa de poder ser aberto por qualquer link ou despachante.`, "Revogar", true))) return;
              await api("pacote_revogar", { ref: p.ref }); aviso("Pacote revogado."); carregar();
            }) : null],
          ], l));
        }
      });
    }
    c.replaceChildren(abas, corpo); desenharAbas(); carregar();
  };

  // ---------- W-VTG ----------
  TELAS.wvtg = (c) => {
    let aba = "denuncias", busca = "";
    const corpo = h("div", {}), abas = h("div", { class: "abas" });
    const pode = NV[eu.nivel] >= 2, dono = NV[eu.nivel] >= 3;
    function desenharAbas() { abas.replaceChildren(...[["denuncias", "Denúncias"], ["anuncios", "Anúncios"]].map(([k, t]) => h("button", { class: k === aba ? "ativo" : "", type: "button", on: { click: () => { aba = k; desenharAbas(); carregar(); } } }, t))); }
    const publicar = (id, pub, depois) => botao(pub ? "Publicar" : "Despublicar", pub ? "ok sm" : "sec sm", async () => { await api("anuncio_publicar", { id, publicado: pub }); aviso(pub ? "Anúncio publicado." : "Anúncio despublicado."); depois(); });
    const excluir = (id, nome, depois) => botao("Excluir", "bad sm", async () => {
      if (!(await confirmar("Excluir anúncio", `Excluir de vez o anúncio "${nome}"? Isso não pode ser desfeito. Prefira despublicar.`, "Excluir", true))) return;
      await api("anuncio_excluir", { id }); aviso("Anúncio excluído."); depois();
    });
    function carregar() {
      return com(corpo, async () => {
        if (aba === "denuncias") {
          const l = await api("denuncias_listar", { limite: 200 });
          if (!corpo.isConnected) return;
          corpo.replaceChildren(tabela([
            ["Quando", (d) => dt(d.criado_em)], ["Motivo", (d) => d.motivo], ["Anúncio", (d) => [d.anuncio || h("span", { class: "muted" }, "(já excluído)"), h("br"), h("span", { class: "muted small" }, [d.loja, d.preco ? brl(d.preco) : ""].filter(Boolean).join(" · "))]],
            ["Situação", (d) => d.anuncio ? (d.publicado ? pill("Publicado", "ok") : pill("Oculto", "warn")) : "—"],
            ["", (d) => pode ? h("div", { class: "acoes" },
              botao("Descartar denúncia", "sec sm", async () => { if (!(await confirmar("Descartar denúncia", "A denúncia é removida e o anúncio continua como está.", "Descartar"))) return; await api("denuncia_descartar", { id: d.id }); aviso("Denúncia descartada."); carregar(); }),
              d.anuncio ? publicar(d.anuncio_id, !d.publicado, carregar) : null, d.anuncio && dono ? excluir(d.anuncio_id, d.anuncio, carregar) : null) : null],
          ], l));
        } else {
          const caixa = h("input", { type: "search", placeholder: "Buscar por marca, modelo ou loja", maxlength: "80", value: busca });
          const ir = () => { busca = caixa.value.trim(); carregar(); };
          caixa.addEventListener("keydown", (ev) => { if (ev.key === "Enter") ir(); });
          const l = await api("anuncios_listar", { busca, limite: 200 });
          if (!corpo.isConnected) return;
          corpo.replaceChildren(h("div", { class: "ferramentas" }, caixa, h("button", { type: "button", on: { click: ir } }, "Buscar")), tabela([
            ["Anúncio", (a) => a.anuncio || "—"], ["Loja", (a) => a.loja || "—"], ["Preço", (a) => brl(a.preco)], ["Criado", (a) => dt(a.criado_em)],
            ["Situação", (a) => [a.publicado ? pill("Publicado", "ok") : pill("Oculto", "warn"), a.denuncias ? pill(`${a.denuncias} denúncia(s)`, "bad") : null]],
            ["", (a) => pode ? h("div", { class: "acoes" }, publicar(a.id, !a.publicado, carregar), dono ? excluir(a.id, a.anuncio, carregar) : null) : null],
          ], l));
        }
      });
    }
    c.replaceChildren(abas, corpo); desenharAbas(); carregar();
  };

  // ---------- configurações ----------
  TELAS.config = (c) => com(c, async () => {
    const itens = await api("config_listar");
    if (!c.isConnected) return;
    const dono = NV[eu.nivel] >= 3;
    c.replaceChildren(h("div", { class: "cartao" }, h("h2", {}, "Chaves do aplicativo"),
      !dono ? h("p", { class: "muted small" }, "Somente o dono altera estas chaves.") : h("p", { class: "muted small" }, "Cada mudança é confirmada e registrada na auditoria, com o valor de antes e de depois."),
      itens.map((i) => {
        const cx = h("input", { type: "checkbox", checked: i.valor, disabled: !dono, id: `k-${i.chave}` });
        cx.addEventListener("change", async () => {
          const novo = cx.checked; cx.checked = !novo;
          if (!(await confirmar("Alterar configuração", `${i.descricao}\n\nNovo valor: ${novo ? "LIGADO" : "DESLIGADO"}.`, "Alterar", true))) return;
          try { await api("config_definir", { chave: i.chave, valor: novo }); aviso("Configuração atualizada."); TELAS.config(c); } catch (e) { erro(e); }
        });
        return h("div", { class: "chave" }, cx, h("label", { class: "t", for: `k-${i.chave}` }, h("b", {}, i.chave), h("br"), i.descricao, h("br"), h("span", { class: "muted small" }, `Atualizada em ${dt(i.atualizado_em)}`)));
      })));
  });

  // ---------- administradores ----------
  TELAS.admins = (c) => com(c, async () => {
    const lista = await api("admins_listar");
    if (!c.isConnected) return;
    const recarregar = () => TELAS.admins(c);
    const email = h("input", { type: "email", maxlength: "254", required: true, autocomplete: "off" });
    const nome = h("input", { maxlength: "80", autocomplete: "off" });
    const nivel = h("select", {}, ["leitura", "admin", "dono"].map((n) => h("option", { value: n }, NIVEL_TXT[n])));
    const aviso1 = h("div", {});
    const f = h("form", { class: "cartao" }, h("h2", {}, "Adicionar administrador"),
      h("p", { class: "muted small" }, "A pessoa precisa já ter uma conta (crie em Supabase > Authentication > Users) e, de preferência, já ter entrado aqui uma vez para ativar o segundo fator."),
      h("div", { class: "linha2" }, campo("E-mail da conta", email), campo("Nome", nome)), campo("Nível", nivel), h("p", {}), h("button", { type: "submit" }, "Adicionar"), aviso1);
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault(); aviso1.replaceChildren();
      if (!(await confirmar("Adicionar administrador", `${email.value.trim()} passará a ser ${NIVEL_TXT[nivel.value]}.`, "Adicionar", nivel.value !== "leitura"))) return;
      try { await api("admin_adicionar", { email: email.value.trim(), nome: nome.value, nivel: nivel.value }); aviso("Administrador adicionado."); recarregar(); } catch (e) { aviso1.append(h("div", { class: "msg err" }, textoErro(e))); }
    });
    c.replaceChildren(f, tabela([
      ["E-mail", (a) => [a.email || "—", a.usuario_id === eu.id ? pill("você", "azul") : null]], ["Nome", (a) => a.nome || "—"],
      ["Nível", (a) => { if (a.usuario_id === eu.id) return NIVEL_TXT[a.nivel]; const s = h("select", {}, ["leitura", "admin", "dono"].map((n) => h("option", { value: n, selected: n === a.nivel }, NIVEL_TXT[n])));
        s.addEventListener("change", async () => { const v = s.value; s.value = a.nivel; if (!(await confirmar("Mudar nível", `${a.email}: ${NIVEL_TXT[a.nivel]} → ${NIVEL_TXT[v]}.`, "Mudar", true))) return; try { await api("admin_alterar", { id: a.usuario_id, nivel: v }); aviso("Nível alterado."); recarregar(); } catch (e) { erro(e); } });
        return s; }],
      ["Situação", (a) => a.ativo ? pill("Ativo", "ok") : pill("Inativo", "bad")], ["Último acesso", (a) => dt(a.ultimo_acesso)], ["Desde", (a) => dt(a.criado_em)],
      ["", (a) => a.usuario_id === eu.id ? null : botao(a.ativo ? "Desativar" : "Reativar", a.ativo ? "bad sm" : "ok sm", async () => {
        if (!(await confirmar(a.ativo ? "Desativar administrador" : "Reativar administrador", `${a.email} ${a.ativo ? "perde o acesso ao painel na hora." : "volta a ter acesso ao painel."}`, a.ativo ? "Desativar" : "Reativar", a.ativo))) return;
        await api("admin_alterar", { id: a.usuario_id, ativo: !a.ativo }); aviso("Atualizado."); recarregar();
      })],
    ], lista));
  });

  // ---------- auditoria ----------
  const ACOES_AUD = ["acesso_negado", "usuario_banir", "usuario_link_acesso", "usuarios_listar", "usuario_detalhe", "despachante_criar", "despachante_editar", "despachante_verificar", "despachante_regenerar_codigo", "identidade_ver", "identidade_corrigir", "vinculo_revogar", "pacote_revogar", "anuncio_publicar", "anuncio_excluir", "denuncia_descartar", "config_definir", "admin_adicionar", "admin_alterar", "master_definir"];
  TELAS.auditoria = (c) => {
    let pagina = 0, acao = "";
    const corpo = h("div", {});
    const sel = h("select", {}, [h("option", { value: "" }, "Todas as ações"), ...ACOES_AUD.map((a) => h("option", { value: a }, a))]);
    sel.addEventListener("change", () => { acao = sel.value; pagina = 0; carregar(); });
    function carregar() {
      return com(corpo, async () => {
        const r = await api("auditoria_listar", { pagina, filtro_acao: acao });
        if (!corpo.isConnected) return;
        const paginas = Math.max(1, Math.ceil(r.total / 50));
        corpo.replaceChildren(tabela([
          ["Quando", (a) => dt(a.em)], ["Quem", (a) => a.admin_email || "—"], ["Ação", (a) => h("span", { class: "mono" }, a.acao)],
          ["Alvo", (a) => [a.alvo_tipo || "", a.alvo_id ? h("div", { class: "small muted mono" }, String(a.alvo_id).slice(0, 36)) : null]],
          ["Detalhes", (a) => h("div", { class: "json mono", title: JSON.stringify(a.detalhes ?? {}) }, JSON.stringify(a.detalhes ?? {}))],
          ["IP", (a) => a.ip || "—"], ["Resultado", (a) => pill(a.resultado, a.resultado === "ok" ? "ok" : a.resultado === "negado" ? "warn" : "bad")],
        ], r.itens), h("div", { class: "pag" }, `${num(r.total)} registro(s) · página ${pagina + 1} de ${paginas}`,
          h("button", { class: "sec sm", type: "button", disabled: pagina === 0, on: { click: () => { pagina--; carregar(); } } }, "Anterior"),
          h("button", { class: "sec sm", type: "button", disabled: pagina + 1 >= paginas, on: { click: () => { pagina++; carregar(); } } }, "Próxima")));
      });
    }
    c.replaceChildren(h("div", { class: "ferramentas" }, sel, h("span", { class: "muted small" }, "Registro permanente: nem o banco permite alterar ou apagar linhas.")), corpo);
    carregar();
  };

  // ---------- sessão: inatividade e outras abas ----------
  const OCIOSO_MS = 2 * 60 * 60 * 1000; // 2 horas (era 15 minutos até 16/12/2026)
  let ultimo = Date.now();
  for (const ev of ["pointerdown", "keydown", "scroll"]) addEventListener(ev, () => { ultimo = Date.now(); }, { passive: true });
  setInterval(async () => {
    if (eu && Date.now() - ultimo > OCIOSO_MS) { await sb.auth.signOut(); telaLogin("Você foi desconectado por inatividade (2 horas)."); }
  }, 30000);
  sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT" && eu) { eu = null; telaLogin(); } });

  iniciar();
})();
