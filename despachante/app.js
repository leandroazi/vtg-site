// VTG · portal web. Todas as permissões são verificadas no banco (RLS + funções); a tela só reflete o resultado.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { numeroRecibo, desenharRecibo, pdfDeJpeg, carregarLogos, iniciais, fundoEscuro, MAX_ITENS } from "./recibo.js?v=32";
import { desenharRelatorio, pdfDeFolhas, TITULO as TITULO_RELATORIO } from "./relatorio.js?v=32";

// Endereço e chave pública do projeto (não são segredos)
const BASE = "https://qcvjxcxqnqolsmgrbias.supabase.co";
const KEY = "sb_publishable_dUZj4gs7kospzW1nrtmAIQ_Y-Y3tflh";
// Link de senha nova pedido sem PKCE (funciona em qualquer navegador): os dados vêm depois do "#". Saem da barra de
// endereço antes de a biblioteca do portal olhar para ela.
const DADOS_LINK = (() => {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("type") !== "recovery" || !h.get("access_token") || !h.get("refresh_token")) return null;
  history.replaceState(null, "", location.pathname);
  return { access_token: h.get("access_token"), refresh_token: h.get("refresh_token") };
})();
const sb = createClient(BASE, KEY, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

// Retorno de link de e-mail. Com "?code=" a biblioteca só avisa "entrou"; quando o pedido foi de senha nova ela guarda
// essa marca no navegador. Tem de ser lida aqui, antes de a biblioteca trocar o código e apagar a marca.
const URL_INICIAL = new URLSearchParams(location.search);
const ERRO_LINK = URL_INICIAL.get("error_code") || new URLSearchParams(location.hash.slice(1)).get("error_code");
const PEDIU_SENHA_NOVA = URL_INICIAL.has("code") && (() => {
  try { return String(localStorage.getItem(sb.auth.storageKey + "-code-verifier") || "").includes("/PASSWORD_RECOVERY"); } catch { return false; }
})();

const $ = (s, r = document) => r.querySelector(s);
const root = $("#root");
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dt = (iso, o = { dateStyle: "short", timeStyle: "short" }) => { try { return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Bahia", ...o }); } catch { return iso || ""; } };
const dia = (iso) => dt(iso, { dateStyle: "short" });
const brl = (n) => (typeof n === "number" && n > 0) ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "";
const kv = (pairs) => '<dl class="kv">' + pairs.filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "")
  .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("") + "</dl>";

// ---------- ícones (traço simples) ----------
const ICON = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>', box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/><path d="M3 21v-5h5"/>',
  alert: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5"/><path d="M12 18h.01"/>', check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6"/><path d="M17 4.5a3.5 3.5 0 0 1 0 7"/><path d="M19 14c2 .7 3 2.4 3 5"/>',
  file: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/>', chart: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-8"/><path d="M22 20H2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"/>', bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21a2 2 0 0 0 4 0"/>',
};
const ico = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[n] || ""}</svg>`;

// ---------- tema ----------
const getTema = () => { try { return localStorage.getItem("giro_tema") || "escuro"; } catch { return "escuro"; } };
const setTema = (t) => { document.documentElement.dataset.tema = t; try { localStorage.setItem("giro_tema", t); } catch {} };
setTema(getTema());
const alternarTema = () => { setTema(getTema() === "escuro" ? "claro" : "escuro"); rotear(); };
// Logo: no tema claro as letras V e T ficam em chumbo escuro (logo-claro.png); sobre fundo sempre escuro
// (barra lateral e cabeçalho público) vale a prata (logo.png).
const logoSrc = () => (getTema() === "claro" ? "logo-claro.png" : "logo.png");

// Chave de teste: entrar sem login (precisa também da chave no servidor). LIGADA durante os testes; desligar antes de divulgar.
const ACESSO_ABERTO = false;

// ---------- estado ----------
let user = null, papeis = [], escritorio = null, identidade = null, avisoLogin = "";
const STATUS = [["recebido", "Documentos recebidos"], ["conferido", "Documentos conferidos"], ["vistoria", "Vistoria"],
  ["protocolado", "Protocolado"], ["concluido", "Transferência concluída"]];
const stRot = (s) => (STATUS.find((x) => x[0] === s) || [0, "Enviado"])[1];
const stCor = (s) => ({ concluido: "b-ok", protocolado: "b-ok", vistoria: "b-warn", conferido: "b-ok", recebido: "b-gray" }[s] || "b-gray");

async function carregarPerfil() {
  let { data: { session } } = await sb.auth.getSession();
  // com o acesso aberto desligado, sessão anônima antiga (de testes) é encerrada: o portal pede login
  if (!ACESSO_ABERTO && session?.user?.is_anonymous) { await sb.auth.signOut(); session = null; }
  user = session?.user || null; papeis = []; escritorio = null;
  if (!user) return null;
  avisoLogin = ""; // entrou de novo: o aviso de inatividade já cumpriu o papel
  const { data } = await sb.from("papeis").select("papel");
  papeis = (data || []).map((r) => r.papel);
  if (papeis.includes("despachante")) { const { data: e } = await sb.from("escritorios").select("*").maybeSingle(); escritorio = e; }
  return user;
}
const nomeUsuario = () => escritorio?.nome || (user?.email || "").split("@")[0] || "Usuário";

function msg(el, texto, tipo = "err") { el.innerHTML = texto ? `<div class="msg ${tipo === "ok" ? "okm" : "err"}">${esc(texto)}</div>` : ""; }

// Mensagens do login: dizem a causa sem revelar se um e-mail tem conta.
function erroAuth(e, padrao) {
  const cod = e?.code || "", st = e?.status, txt = String(e?.message || "");
  if (e?.name === "AuthRetryableFetchError" || /failed to fetch|network/i.test(txt)) return "Sem conexão com o servidor. Confira a internet e tente de novo.";
  if (cod === "over_email_send_rate_limit") return "Um e-mail foi pedido há pouco. Aguarde um minuto e tente de novo.";
  if (st === 429 || /rate_limit/.test(cod)) return "Muitas tentativas. Aguarde alguns minutos.";
  const fixas = {
    email_address_not_authorized: "O envio de e-mail ainda não está liberado para este endereço. Fale com o suporte do VTG.",
    email_address_invalid: "Este endereço de e-mail não é aceito. Confira e tente de novo.",
    invalid_credentials: "E-mail ou senha incorretos.",
    email_not_confirmed: "Confirme o e-mail antes de entrar. Procure a mensagem também no spam.",
    user_already_exists: "Este e-mail já tem cadastro. Use Entrar.",
    email_exists: "Este e-mail já tem cadastro. Use Entrar.",
    weak_password: "Senha fraca. Use ao menos 8 caracteres, misturando letras e números.",
    same_password: "A nova senha precisa ser diferente da atual.",
    user_banned: "Esta conta está bloqueada. Fale com o suporte do VTG.",
    signup_disabled: "O cadastro está desativado no momento.",
  };
  if (fixas[cod]) return fixas[cod];
  if (/sending .*(e-?mail|mail)/i.test(txt)) return "Não conseguimos enviar o e-mail agora. Tente mais tarde.";
  return padrao + (cod || st ? ` (código ${cod || st})` : "");
}
// trava o "Esqueci minha senha" pelo mesmo minuto que o servidor exige entre dois pedidos
function travar(btn, seg = 60) {
  const rotulo = btn.textContent;
  btn.disabled = true;
  const t = setInterval(() => {
    if (!btn.isConnected || --seg <= 0) { clearInterval(t); btn.disabled = false; btn.textContent = rotulo; return; }
    btn.textContent = `Pedir de novo em ${seg} s`;
  }, 1000);
}
function modal(html) {
  const d = document.createElement("dialog");
  d.style.cssText = "border:1px solid var(--stroke);border-radius:14px;background:var(--card);color:var(--txt);max-width:520px;width:92vw;padding:18px";
  d.innerHTML = html + '<div style="margin-top:14px;text-align:right"><button class="sec sm" id="mx">Fechar</button></div>';
  document.body.appendChild(d); d.showModal(); $("#mx", d).onclick = () => { d.close(); d.remove(); };
  return d;
}

// ====================== páginas públicas (QR e link antigo) ======================
async function api(qs) {
  const r = await fetch(`${BASE}/functions/v1/web-publica?${qs}`, { headers: { apikey: KEY, Authorization: "Bearer " + KEY } });
  let j = null; try { j = await r.json(); } catch {} return j || { estado: "indisponivel" };
}
const pubShell = (sub, corpo, rodape = "") => { root.innerHTML = `<div class="cab-pub"><img src="logo.png" alt="VTG"><span>${esc(sub)}</span></div><div class="pub-main">${corpo}<p class="muted small" style="margin-top:14px">${esc(rodape)}</p></div>`; };
const ESTADOS = {
  autentico: ["b-ok", "Autêntico", "Documento emitido pelo VTG, com registro correspondente localizado."],
  substituido: ["b-warn", "Substituído", "Existe uma versão posterior deste documento. Peça a mais recente ao emissor."],
  cancelado: ["b-bad", "Cancelado", "Esta emissão foi invalidada pelo emissor."],
  nao_localizado: ["b-gray", "Não localizado", "Nenhum documento com este ID foi encontrado. Confira o código ou desconfie do documento."],
  indisponivel: ["b-gray", "Indisponível", "O sistema de validação está temporariamente inacessível. Tente de novo em instantes."],
};
async function pubLaudo(id) {
  // o número diz o que é: laudo (LC) ou relatório de histórico de proprietários (HP)
  const historico = /^VTG-HP-/.test(id);
  const pagina = historico ? "Verificação de documento" : "Verificação de laudo";
  pubShell(pagina, '<div class="cartao muted">Verificando…</div>');
  const j = await api("laudo=" + encodeURIComponent(id));
  const [cls, titulo, texto] = ESTADOS[j.estado] || ESTADOS.indisponivel;
  let h = `<div class="cartao" style="margin-bottom:14px"><span class="badge-st ${cls}">${titulo}</span><h1 style="margin-top:12px">${historico ? "Histórico de proprietários" : "Laudo cautelar veicular"}</h1><p class="muted">${texto}</p></div>`;
  if (j.id) h += `<div class="cartao"><h2>Dados da emissão</h2>${kv([["ID do documento", j.id], ["Placa", j.placa], ["Veículo", j.veiculo], ["Emitido em", dt(j.emitidoEm)], ["Responsável pela emissão", j.emissor], ["Versão", j.versao], ["Substituído por", j.substituidoPor], ["Verificado em", dt(j.verificadoEm)]])}</div>`;
  pubShell(pagina, h, "A validação comprova que o documento foi emitido pelo VTG e confere com o registro de emissão. " + (historico ? "Esta página não mostra proprietários nem outros dados da consulta." : "Ela não atesta a ausência de defeitos ou restrições do veículo.") + " Por privacidade, a placa é exibida parcialmente.");
}
const ESTADOS_RECIBO = {
  autentico: ["b-ok", "Confere", "Este recibo está registrado no VTG. Compare o número, o valor e os nomes abaixo com o documento que você recebeu."],
  cancelado: ["b-bad", "Cancelado", "O emitente desfez um pagamento deste recibo. Peça um recibo atualizado."],
  sem_processo: ["b-warn", "Sem processo", "O recibo foi registrado, mas o processo de origem não está mais disponível para conferir o pagamento."],
  nao_localizado: ["b-gray", "Não localizado", "Nenhum recibo com este código foi encontrado. Confira o código ou desconfie do documento."],
  indisponivel: ["b-gray", "Indisponível", "O sistema de conferência está temporariamente inacessível. Tente de novo em instantes."],
};
async function pubRecibo(codigo) {
  pubShell("Conferência de recibo", '<div class="cartao muted">Verificando…</div>');
  const j = await api("recibo=" + encodeURIComponent(codigo));
  const [cls, titulo, texto] = ESTADOS_RECIBO[j.estado] || ESTADOS_RECIBO.indisponivel;
  let h = `<div class="cartao" style="margin-bottom:14px"><span class="badge-st ${cls}">${titulo}</span><h1 style="margin-top:12px">Recibo de pagamento</h1><p class="muted">${texto}</p>${j.numero ? `<div style="font-size:34px;font-weight:800;margin-top:8px">${reais(j.total)}</div>` : ""}</div>`;
  if (j.numero) h += `<div class="cartao"><h2>Dados do recibo</h2>${kv([["Número", j.numero], ["Valor", reais(j.total)], ["Emitido em", dt(j.emitidoEm)], ["Recebido por", [j.emitente, j.responsavel].filter(Boolean).join(" · ")], ["Pago por", j.pagador], ["CPF de quem pagou", j.pagadorCpf]])}</div>`;
  pubShell("Conferência de recibo", h, "A conferência mostra o que foi registrado na emissão. O CPF aparece em parte, por privacidade. Este recibo não substitui nota fiscal.");
}
const MSG_ENVIO = { expirado: "Este link expirou. Peça um novo link ao vendedor.", revogado: "Este link foi cancelado pelo vendedor.", nao_localizado: "Link não encontrado. Confira o endereço recebido.", indisponivel: "Sistema temporariamente indisponível. Tente novamente." };
const vPairs = (f) => { const v = f.veiculo || {}; return [["Placa", v.placa], ["Marca / modelo", [v.marca, v.modelo].filter(Boolean).join(" ")], ["Versão", v.versao], ["Ano", v.ano], ["Cor", v.cor], ["Combustível", v.combustivel], ["Câmbio", v.cambio], ["Quilometragem", v.km ? Number(v.km).toLocaleString("pt-BR") + " km" : ""], ["Chassi", v.chassi], ["Renavam", v.renavam], ["Motor", v.motor], ["Município / UF", v.municipio]]; };
const oPairs = (f) => { const o = f.proprietario || {}; return [["Nome", o.nome], ["CPF", o.cpf], ["Telefone", o.telefone], ["Cidade / UF", o.cidade]]; };
const cPairs = (f) => { const c = f.comprador || {}; return [["Nome", c.nome], ["CPF", c.cpf], ["Telefone", c.telefone]]; };
const nPairs = (f) => { const n = f.negocio || {}; return [["Valor", brl(n.valor)], ["Data", n.data ? dt(n.data) : ""], ["Forma de pagamento", n.pagamento], ["Despachante", n.despachante]]; };
const fichaCards = (f) => `<div class="grid2"><div class="cartao"><h2>Veículo</h2>${kv(vPairs(f))}</div><div><div class="cartao" style="margin-bottom:14px"><h2>Proprietário atual (vendedor)</h2>${kv(oPairs(f)) || '<p class="muted">Não informado.</p>'}</div><div class="cartao"><h2>Comprador</h2>${kv(cPairs(f)) || '<p class="muted">Ainda não informado.</p>'}</div></div></div><div class="cartao" style="margin-bottom:14px"><h2>Negócio</h2>${kv(nPairs(f)) || '<p class="muted">Ainda não informado.</p>'}</div>`;
const fichaTexto = (f) => { const L = []; const add = (t, p) => { L.push(t.toUpperCase()); p.forEach(([k, v]) => v && L.push(`${k}: ${v}`)); L.push(""); }; add("Veículo", vPairs(f)); add("Proprietário atual (vendedor)", oPairs(f)); add("Comprador", cPairs(f)); add("Negócio", nPairs(f)); return L.join("\n"); };
async function pubFicha(token) {
  pubShell("Ficha de transferência", '<div class="cartao muted">Carregando…</div>');
  const j = await api("envio=" + encodeURIComponent(token));
  if (j.estado !== "ok") { pubShell("Ficha de transferência", `<div class="cartao"><h1>Ficha indisponível</h1><p class="muted">${esc(MSG_ENVIO[j.estado] || MSG_ENVIO.indisponivel)}</p></div>`); return; }
  const f = j.ficha || {}, v = f.veiculo || {};
  const fotos = (j.fotos || []).map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Foto ${i + 1}" loading="lazy"></a>`).join("");
  pubShell("Ficha de transferência", `<div class="cartao" style="margin-bottom:14px"><h1>${esc([v.marca, v.modelo].filter(Boolean).join(" ") || "Veículo")} · ${esc(v.placa || "")}</h1>
    <p class="muted">Enviada por ${esc((f.emissor || {}).nome || "vendedor")}${(f.emissor || {}).telefone ? " · " + esc(f.emissor.telefone) : ""}. Link válido até ${dt(j.expiraEm)}.</p>
    <div class="acoes noprint" style="display:flex;gap:8px;margin-top:10px"><button id="pr">Imprimir / salvar em PDF</button><button class="sec" id="cp">Copiar dados</button><a class="btn sec" id="rcv" href="#/despachante/fila">Sou despachante: receber no meu painel</a></div></div>
    ${fichaCards(f)}${fotos ? `<div class="cartao"><h2>Fotos</h2><div class="fotos">${fotos}</div></div>` : ""}`,
    "Documento de uso restrito ao despachante contratado, para a finalidade de transferência do veículo. Contém dados pessoais (LGPD): não compartilhe nem guarde além do necessário. O link expira e pode ser cancelado pelo vendedor.");
  $("#pr").onclick = () => window.print();
  $("#rcv").onclick = () => { try { sessionStorage.setItem("giro_pacote", token); } catch {} history.replaceState(null, "", location.pathname); };
  ligarCopiar(f);
}

// botão "Copiar dados" (link público e pacote no portal)
const ligarCopiar = (f) => ($("#cp").onclick = async (e) => { try { await navigator.clipboard.writeText(fichaTexto(f)); e.target.textContent = "Copiado!"; } catch { e.target.textContent = "Não foi possível copiar"; } });

// ====================== entrada e login (só despachante) ======================
// Este portal é só do despachante. O acesso do vendedor fica em outra pasta do site (/vendedor), com sessão própria.
// Sessão à parte, sem PKCE e sem ficar guardada: o link do e-mail costuma abrir em outro navegador (ou fora do app VTG),
// e a sessão dele não se mistura com a de quem já está no portal.
let temporario = null;
const clienteTemporario = () => (temporario ||= createClient(BASE, KEY, { auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "vtg-recuperar" } }));
const pedirSenhaNova = (email) => clienteTemporario().auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });

// "?recuperar": pedido de senha nova aberto pelo painel do administrador (a conta é a mesma).
function telaRecuperar() {
  root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG"><div class="caixa"><h1>Recuperar senha</h1>
    <p class="muted small">Enviamos um link para o e-mail da conta. Se ela usa autenticador, tenha o código em mãos.</p>
    <form id="f"><label>E-mail</label><input name="email" type="email" required autocomplete="email">
      <div style="margin-top:16px;display:grid;gap:8px"><button type="submit" id="ok">Enviar link</button></div>
      <div id="aviso"></div></form></div></div>`;
  $("#f").onsubmit = async (e) => {
    e.preventDefault();
    const aviso = $("#aviso"), b = $("#ok");
    b.disabled = true; msg(aviso, "");
    const { error } = await pedirSenhaNova(e.target.email.value.trim());
    if (error) { msg(aviso, erroAuth(error, "Não foi possível enviar agora. Tente de novo mais tarde.")); if (error.code === "over_email_send_rate_limit") travar(b); else b.disabled = false; return; }
    msg(aviso, "Se houver conta com este e-mail, o link chega em instantes. Confira também o spam.", "ok");
    travar(b);
  };
}

function telaLogin(modo = "entrar") {
  const cad = modo === "cadastrar";
  root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG">
    <div class="caixa"><h1>${cad ? "Cadastrar escritório" : "Acesso do despachante"}</h1>
    <p class="muted small">${cad ? "Informe seus dados para criar o acesso." : "Entre com seu e-mail e senha."}</p>
    <form id="f">
      ${cad ? `<label>Nome do escritório</label><input name="nome" required maxlength="80" autocomplete="organization">` : ""}
      <label>E-mail</label><input name="email" type="email" required autocomplete="email">
      <label>Senha</label><input name="senha" type="password" required minlength="8" autocomplete="${cad ? "new-password" : "current-password"}" placeholder="${cad ? "Mínimo de 8 caracteres" : ""}">
      <div style="margin-top:16px;display:grid;gap:8px"><button type="submit" id="ok">${cad ? "Cadastrar" : "Entrar"}</button></div>
      <div id="aviso"></div>
    </form>
    <div class="linha-links">${cad ? '<button class="linkbtn" id="alt">Já tenho conta</button>' : '<button class="linkbtn" id="esq">Esqueci minha senha</button><button class="linkbtn" id="alt">Cadastrar escritório</button>'}
      <button class="linkbtn" id="tm">Tema claro/escuro</button></div>
    </div></div>`;
  const aviso = $("#aviso");
  if (avisoLogin) msg(aviso, avisoLogin); // ex.: desconectado por inatividade (some quando alguém entra de novo)
  $("#alt").onclick = () => telaLogin(cad ? "entrar" : "cadastrar");
  $("#tm").onclick = alternarTema;
  if ($("#esq")) $("#esq").onclick = async () => {
    const email = $("#f").email.value.trim(); if (!email) return msg(aviso, "Digite seu e-mail acima e toque de novo.");
    const b = $("#esq"); b.disabled = true; msg(aviso, "");
    const { error } = await pedirSenhaNova(email);
    if (error) { msg(aviso, erroAuth(error, "Não foi possível enviar agora. Tente de novo mais tarde.")); if (error.code === "over_email_send_rate_limit") travar(b); else b.disabled = false; return; }
    msg(aviso, "Se houver conta com este e-mail, enviamos um link para criar uma nova senha. Confira também o spam.", "ok");
    travar(b);
  };
  $("#f").onsubmit = async (ev) => {
    ev.preventDefault(); const f = ev.target; const btn = $("#ok"); btn.disabled = true; msg(aviso, "");
    const email = f.email.value.trim(), senha = f.senha.value;
    try {
      if (cad) {
        const { data, error } = await sb.auth.signUp({ email, password: senha, options: { data: { papel: "despachante", escritorio: f.nome.value.trim() }, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        if (!data.session) { msg(aviso, "Se este e-mail ainda não tem cadastro, enviamos um link de confirmação (confira também o spam). Se já tem, toque em “Já tenho conta”.", "ok"); btn.disabled = false; return; }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (error) throw error;
      }
      await entrarNoPortal();
    } catch (e) {
      msg(aviso, erroAuth(e, "Não foi possível concluir. Confira os dados e tente de novo."));
      btn.disabled = false;
    }
  };
}

async function acessoDireto() {
  root.innerHTML = '<div class="centro"><p class="muted">Entrando…</p></div>';
  await carregarPerfil();
  if (!user) {
    const { error } = await sb.auth.signInAnonymously();
    if (error) return telaLogin();
    await carregarPerfil();
  }
  if (!user) return telaLogin();
  if (!papeis.includes("despachante")) {
    const { error } = await sb.from("papeis").insert({ papel: "despachante" });
    if (error) return telaLogin();
    await sb.from("escritorios").upsert({ nome: "Despachante Bahia" });
  }
  if (!escritorio || escritorio.nome === "Meu escritório") {
    await sb.from("escritorios").upsert({ nome: "Despachante Bahia" }); await carregarPerfil();
  }
  await entrarNoPortal();
}

async function entrarNoPortal() {
  await carregarPerfil();
  if (!user) return (location.hash = "#/");
  if (papeis.includes("despachante")) return (location.hash = "#/despachante/painel");
  // Conta sem perfil de despachante: aqui não há o que ativar (o perfil só é criado pela equipe do VTG).
  // O acesso do vendedor pela web está desligado por enquanto: não oferece o atalho para o portal dele.
  root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG"><div class="caixa"><h1>Esta conta não é de despachante</h1>
    <p class="muted">Este portal é só para despachantes.${papeis.includes("vendedor") ? " Quem é vendedor usa o aplicativo VTG." : " Os despachantes são cadastrados pela equipe do VTG."}</p>
    <div style="margin-top:14px;display:grid;gap:8px"><button class="sec" id="sa">Sair</button></div></div></div>`;
  $("#sa").onclick = sair;
}
async function sair() { await sb.auth.signOut(); user = null; papeis = []; escritorio = null; identidade = null; ultimoHistorico = null; location.hash = "#/"; rotear(); }

// ====================== estrutura do portal ======================
function portal({ nav, ativo, titulo, sub, corpo }) {
  const nome = nomeUsuario(), ini = (nome[0] || "U").toUpperCase();
  const link = ([id, rot, ic, , badge]) => `<a href="#/despachante/${id}" class="${ativo === id ? "ativo" : ""}">${ico(ic)}<span>${rot}</span>${badge ? `<span class="badge">${badge}</span>` : ""}</a>`;
  root.innerHTML = `<div class="shell"><aside class="side"><img class="logo" src="logo.png" alt="VTG"><div class="perfil">${ico("user", 18)} Despachante</div>
    <nav class="nav">${nav.map(link).join("")}</nav></aside>
    <div class="main"><div class="topo"><div class="tit"><h1>${esc(titulo)}</h1><p>${esc(sub || "")}</p></div>
      <div class="tools"><button class="icobtn" id="tm" title="Alternar tema">${getTema() === "escuro" ? "☀" : "☾"}</button><span class="usuario"><span class="avatar">${esc(ini)}</span><span class="nome">Olá, ${esc(nome)}</span></span><button class="sec sm" id="sair">Sair</button></div></div>
      <div class="conteudo">${corpo}</div></div></div>
    <nav class="tabbar">${nav.filter((n) => ["painel", "fila", "solicitacoes", "clientes", "perfil"].includes(n[0])).map(([id, rot, ic]) => `<a href="#/despachante/${id}" class="${ativo === id ? "ativo" : ""}"><span class="i">${ico(ic, 20)}</span>${rot.split(" ")[0]}</a>`).join("")}</nav>`;
  $("#tm").onclick = alternarTema; $("#sair").onclick = sair;
  pintarAlertas();
}

// ====================== portal do despachante ======================
const NAV_D = [["painel", "Painel", "home"], ["fila", "Fila de pacotes", "box"], ["andamento", "Em andamento", "refresh"], ["pendencias", "Pendências", "alert"],
  ["concluidas", "Transferências concluídas", "check"], ["solicitacoes", "Solicitações", "bell"], ["clientes", "Clientes", "users"], ["financeiro", "Financeiro", "card"],
  ["documentos", "Documentos", "file"], ["relatorios", "Relatórios", "chart"], ["historico", "Histórico de proprietários", "users"], ["perfil", "Perfil e configurações", "user"]];
let pacotes = [], fotoUrl = {}, vincs = [];
let naoLidas = new Set();   // conversas com mensagem do vendedor ainda não lida

// Vínculos com vendedores (o vendedor pede pelo código; o despachante aprova aqui). Tudo é decidido no banco.
async function carregarVinculos() {
  const { data, error } = await sb.rpc("meus_vinculos");
  vincs = error ? [] : (data || []).filter((v) => v.minha_funcao === "despachante");
  return !error;
}
const pendentesVinc = () => vincs.filter((v) => v.status === "pendente");
const ativosVinc = () => vincs.filter((v) => v.status === "ativo");
const erroVinc = (e) => { const m = (e && e.message) || ""; return /nao_encontrado/.test(m) ? "Este pedido já foi tratado ou cancelado." : /sem_permissao/.test(m) ? "Esta conta não tem perfil de despachante." : "Não foi possível agora. Tente de novo."; };

// Código do despachante (é o que o vendedor digita no app): único e com validade de 24 horas. Vencido, some da tela.
const VALIDADE_CODIGO = 24 * 60 * 60 * 1000;
const fimCodigo = () => (escritorio?.codigo_em ? Date.parse(escritorio.codigo_em) + VALIDADE_CODIGO : 0);
const codigoVigente = () => (fimCodigo() > Date.now() ? escritorio?.codigo || "" : "");
function mioloCodigo() {
  const c = codigoVigente();
  const titulo = '<div class="cab"><h2>Seu código de despachante</h2></div>';
  if (!c) return `${titulo}<p class="muted small" style="margin-top:0">Gere um código quando um vendedor for pedir o vínculo. Ele é único e vale por 24 horas. Vínculos já aprovados continuam.</p><button id="rcod">Gerar código</button><div id="avcod"></div>`;
  return `${titulo}
    <p class="muted small" style="margin-top:0">Passe este código ao vendedor. Ele digita no app do VTG, você aprova o pedido em “Solicitações” e abre um canal exclusivo entre vocês: pacotes direto no seu painel e chat.</p>
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><code id="cod" style="font-size:26px;font-weight:800;letter-spacing:3px;padding:8px 14px;border:1px dashed var(--stroke);border-radius:10px;user-select:all">${esc(c)}</code>
      <button class="sec sm" id="ccod">Copiar</button><button class="sec sm" id="rcod">Gerar outro</button></div>
    <p class="muted small" style="margin-bottom:0">Vale até ${esc(dt(new Date(fimCodigo()).toISOString()))}. Depois disso ele sai da tela. Se vazar antes, gere outro: o anterior deixa de funcionar na hora.</p><div id="avcod"></div>`;
}
const cartaoCodigo = () => `<div class="cartao" id="cartao-cod" style="margin-bottom:16px">${mioloCodigo()}</div>`;
let relogioCodigo;
function ligarCodigo() {
  clearTimeout(relogioCodigo);
  if (!$("#cartao-cod")) return;
  const c = $("#ccod");
  if (c) c.onclick = async () => { try { await navigator.clipboard.writeText(codigoVigente()); c.textContent = "Copiado!"; } catch { c.textContent = "Selecione e copie"; } };
  $("#rcod").onclick = async () => {
    if (codigoVigente() && !confirm("Gerar outro código? O atual deixa de funcionar. Vínculos já aprovados não são afetados.")) return;
    const { data, error } = await sb.rpc("regenerar_meu_codigo");
    if (error || !data) return msg($("#avcod"), "Não foi possível gerar o código agora.");
    await carregarPerfil(); rotear();
  };
  // com o portal aberto, o código sai da tela na hora em que vence (só o cartão é redesenhado)
  if (codigoVigente()) relogioCodigo = setTimeout(() => { const x = $("#cartao-cod"); if (x) { x.innerHTML = mioloCodigo(); ligarCodigo(); } }, fimCodigo() - Date.now() + 500);
}

// ---------- valor do serviço: o vendedor aprova antes de o processo avançar ----------
const SIT_VALOR = { aguardando: ["a", "Aguardando aprovação do vendedor"], aprovado: ["g", "Aprovado pelo vendedor"], recusado: ["r", "Recusado pelo vendedor"] };
const reais = (n) => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const precisaOk = (p) => p.valor_status !== "aprovado" && (p.status === "recebido" || p.valor != null);
function lerReais(texto) {
  let s = String(texto || "").replace(/R\$|\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
}
async function enviarValor(token, texto, descricao, aviso) {
  const v = lerReais(texto);
  if (!(v >= 0.01 && v <= 100000)) { msg(aviso, "Informe o valor, por exemplo 450,00."); return false; }
  if (!(await confirmarCobranca(token, v, descricao))) return false;
  const { error } = await sb.rpc("propor_valor", { p_token: token, p_valor: v, p_descricao: descricao });
  if (error) {
    const m = error.message || "";
    msg(aviso, /valor_invalido/.test(m) ? "A soma dos valores deste processo passa de R$ 100.000,00." : /concluido/.test(m) ? "Este processo já foi concluído." : /identificacao_pendente/.test(m) ? "Complete a identificação antes." : "Não foi possível enviar o valor agora.");
    return false;
  }
  sb.functions.invoke("enviar-push", { body: { envio_token: token, valor: true } }).catch(() => {});   // avisa o celular do vendedor
  return true;
}
// confirmação formal antes de enviar o valor ao vendedor
function confirmarCobranca(token, valor, descricao) {
  const p = pacotes.find((x) => x.token === token) || {};
  return new Promise((decidir) => {
    const d = modal(`<h2>Confirmação de cobrança</h2><p class="muted">Confira os dados antes de enviar o valor para aprovação.</p>
      ${linhaDado("Processo", esc(procRot(p)))}${linhaDado("Vendedor", esc(vendedorNome(p)))}${linhaDado("Descrição", esc(String(descricao || "").trim() || "Serviço de despachante"))}${linhaDado("Valor do serviço", `<b style="font-size:20px">${reais(valor)}</b>`)}
      ${lancamentos(p).length ? `<p class="muted small">Este valor será somado aos já enviados neste processo (${reais(totalDe(p))}).</p>` : ""}
      <p class="muted small">Ao confirmar, o vendedor será notificado para aprovar ou recusar o valor, e o processo só avança após a aprovação. O pagamento é acertado diretamente entre as partes, fora do VTG.</p>
      <button id="cok" style="width:100%">Confirmar e enviar para aprovação</button>`);
    $("#mx", d).textContent = "Cancelar";
    const fim = (sim) => { d.close(); d.remove(); decidir(sim); };
    $("#cok", d).onclick = () => fim(true);
    $("#mx", d).onclick = () => fim(false);
    d.addEventListener("cancel", (e) => { e.preventDefault(); fim(false); });   // tecla Esc
  });
}
const camposValor = (rotulo) => `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><input id="vv" inputmode="decimal" style="width:170px" placeholder="Valor (ex.: 450,00)"><input id="vd" maxlength="120" style="flex:1;min-width:200px" placeholder="Descrição (opcional): taxas e honorários"><button id="ve">${rotulo}</button></div><div id="avval"></div>`;
function novaCobranca() {
  const abertos = pacotes.filter(emAberto);
  if (!abertos.length) return modal('<h2>Nova cobrança</h2><p class="muted">Nenhum processo em aberto. A cobrança é feita sobre um pacote recebido.</p>');
  const d = modal(`<h2>Nova cobrança</h2><label>Processo</label><select id="vp" style="width:100%">${abertos.map((p) => `<option value="${esc(p.token)}">${esc(procRot(p))} · ${esc(p.ficha?.emissor?.nome || "vendedor")}${lancamentos(p).length ? " · " + reais(totalDe(p)) : ""}</option>`).join("")}</select>${camposValor("Enviar para aprovação")}`);
  $("#ve", d).onclick = async () => {
    if (await enviarValor($("#vp", d).value, $("#vv", d).value, $("#vd", d).value, $("#avval", d))) { d.close(); d.remove(); rotear(); }
  };
}
// Os 10 últimos valores enviados, cada um com o retorno do vendedor.
const ultimosValores = () => todosLancamentos().sort((a, b) => new Date(b.em) - new Date(a.em)).slice(0, 10);
function linhaValor(i) {
  const [cor, texto] = SIT_VALOR[i.status] || ["n", i.status], pago = pagamentoDe(i.p, i);
  const quando = pago ? pago.pago_em : i.status !== "aguardando" ? i.resposta_em : null;
  return `<tr><td><a href="#/despachante/pacote/${i.p.token}">${esc(procRot(i.p))}</a></td><td>${esc(vendedorNome(i.p))}</td><td><b>${reais(i.valor)}</b><div class="muted small">${esc(i.descricao || "")}</div></td><td><span class="dot ${pago ? "g" : cor}" style="display:inline-block;margin-right:6px"></span>${pago ? "Pago" : texto}${quando ? `<div class="muted small">em ${dt(quando)}</div>` : ""}</td><td class="muted">${dt(i.em)}</td><td>${pago ? "" : botaoExcluir(i.p, i)}</td></tr>`;
}
// ---------- financeiro: cobranças, pagamentos recebidos e recibos ----------
const pagosDe = (p) => p.pagamentos || [];
// cada valor enviado é um lançamento (antes da coluna nova no servidor, o valor único conta como um)
const itensDe = (p) => (p.valores?.length ? p.valores : p.valor != null ? [{ id: "atual", valor: p.valor, descricao: p.valor_descricao, status: p.valor_status, em: p.valor_em, resposta_em: p.valor_resposta_em }] : []);
const lancamentos = (p) => itensDe(p).filter((i) => !i.excluido_em);
const pagamentoDe = (p, i) => pagosDe(p).find((x) => x.item_id === i.id);
const aReceberDe = (p) => lancamentos(p).filter((i) => i.status === "aprovado" && !pagamentoDe(p, i));
const totalDe = (p) => somaDe(lancamentos(p).filter((i) => i.status !== "recusado"));
const todosLancamentos = (sit) => pacotes.flatMap((p) => lancamentos(p).filter((i) => !sit || i.status === sit).map((i) => ({ ...i, p })));
const todosAReceber = () => pacotes.flatMap((p) => aReceberDe(p).map((i) => ({ ...i, p })));
const botaoExcluir = (p, i) => `<button class="sec sm" data-excluir="${esc(i.id)}" data-proc="${esc(p.token)}">Excluir</button>`;
const botaoPagar = (p, i, rotulo) => `<button class="sm" data-pagar="${esc(p.token)}" data-item="${esc(i.id)}">${rotulo}</button>`;
const todosPagos = () => pacotes.flatMap((p) => pagosDe(p).map((x) => ({ ...x, p }))).sort((a, b) => new Date(b.pago_em) - new Date(a.pago_em));
const somaDe = (l) => l.reduce((t, x) => t + Number(x.valor), 0);
const vendedorNome = (p) => p.ficha?.emissor?.nome || "—";
const procRot = (p) => `${titPacote(p)} · ${p.ficha?.veiculo?.placa || ""}`;
const linhaDado = (rot, v) => `<div class="item"><span class="muted" style="width:130px;flex:none">${rot}</span><span style="flex:1;overflow-wrap:anywhere">${v}</span></div>`;
const marcados = new Set();   // pagamentos marcados para o mesmo recibo

function confirmarPagamento(p, i) {
  if (!p || !i) return;
  const d = modal(`<h2>Confirmar pagamento</h2><p class="muted">Confirme somente depois de o dinheiro estar na sua conta ou em mãos.</p>
    ${linhaDado("Processo", esc(procRot(p)))}${linhaDado("Vendedor", esc(vendedorNome(p)))}${linhaDado("Descrição", esc(i.descricao || "Serviço de despachante"))}${linhaDado("Valor aprovado", `<b style="font-size:20px">${reais(i.valor)}</b>`)}
    <label>Forma de pagamento</label><select id="fp"><option value="">Não informar</option><option>Pix</option><option>Dinheiro</option><option>Transferência</option><option>Cartão</option><option>Boleto</option></select>
    <button id="pok" style="width:100%;margin-top:14px">Confirmar pagamento recebido</button><div id="avpg"></div>`);
  $("#mx", d).textContent = "Cancelar";
  $("#pok", d).onclick = async (ev) => {
    const botao = ev.currentTarget; botao.disabled = true;
    const { data, error } = await sb.rpc("confirmar_pagamento_item", { p_token: p.token, p_id: i.id, p_forma: $("#fp", d).value });
    if (error) {
      botao.disabled = false;
      const m = error.message || "";
      return msg($("#avpg", d), /ja_confirmado/.test(m) ? "Este pagamento já foi confirmado. Atualize a página." : /valor_mudou|valor_nao_aprovado/.test(m) ? "O valor deste processo mudou. Feche e confira." : /identificacao_pendente/.test(m) ? "Complete a identificação antes." : "Não foi possível confirmar agora.");
    }
    d.close(); d.remove();
    await rotear();
    const atual = pacotes.find((x) => x.token === p.token) || Object.assign(p, data), novo = pagosDe(atual).at(-1);
    if (!novo) return;
    const r = modal(`<h2>Pagamento registrado</h2><p class="muted">${reais(novo.valor)} · ${esc(procRot(atual))}</p><button id="er" style="width:100%">Emitir recibo</button>`);
    $("#er", r).onclick = () => { r.close(); r.remove(); emitirRecibo([{ ...novo, p: atual }]); };
  };
}
function desfazerPagamento(p, x) {
  const d = modal(`<h2>Desfazer confirmação</h2><p class="muted">O pagamento de <b>${reais(x.valor)}</b> (${esc(procRot(p))}) deixa de constar como recebido. Use só para corrigir um engano; fica registrado no histórico.</p>
    <p class="muted small">Um recibo já enviado ao vendedor continua nos documentos do processo até você remover.</p><button id="dok" style="width:100%">Desfazer confirmação</button><div id="avd"></div>`);
  $("#mx", d).textContent = "Cancelar";
  $("#dok", d).onclick = async (ev) => {
    const botao = ev.currentTarget; botao.disabled = true;
    const { error } = await sb.rpc("desfazer_pagamento", { p_token: p.token, p_id: x.id });
    if (error) { botao.disabled = false; return msg($("#avd", d), "Não foi possível desfazer agora."); }
    marcados.delete(x.id); d.close(); d.remove(); rotear();
  };
}
// logo do usuário: o mesmo arquivo que o app VTG guarda. O endereço assinado muda a cada vez, então não fica cache velho.
const caminhoLogo = () => `${user.id}/logo.png`;
async function baixarLogo() {
  const { data } = await sb.storage.from("perfil").createSignedUrl(caminhoLogo(), 60);
  if (!data?.signedUrl) return null;
  try { const r = await fetch(data.signedUrl); return r.ok ? await r.blob() : null; } catch { return null; }
}
// itens: pagamentos (com o processo em .p) que entram no mesmo recibo
const CONFERIR = "https://www.vtgmotors.com.br/despachante/?r=";   // vai no QR Code do recibo
async function emitirRecibo(itens, cpfDigitado = null) {
  if (!itens.length) return;
  if (new Set(itens.map((x) => x.p.usuario_id)).size > 1) return modal('<h2>Um recibo por vendedor</h2><p class="muted">Marque apenas pagamentos do mesmo vendedor.</p>');
  if (itens.length > MAX_ITENS) return modal(`<h2>Muitos pagamentos</h2><p class="muted">Cabem até ${MAX_ITENS} pagamentos em cada recibo.</p>`);
  itens = [...itens].sort((a, b) => new Date(a.pago_em) - new Date(b.pago_em));
  const numero = numeroRecibo(itens.map((x) => x.id)), nomeDoc = "Recibo " + numero;
  const [{ data: cpf, error: semCpf }, { data: reg, error: semRegistro }] = await Promise.all([
    sb.rpc("despachante_meu_cpf"),
    sb.rpc("registrar_recibo", { p_pagamentos: itens.map((x) => x.id), p_numero: numero, p_cpf_pagador: cpfDigitado }),
  ]);
  if (semCpf || !cpf) return modal('<h2>Recibo</h2><p class="muted">Não foi possível buscar o seu CPF agora. Tente de novo em instantes.</p>');
  if (semRegistro || !reg) return modal('<h2>Recibo</h2><p class="muted">Não foi possível registrar o recibo agora. Tente de novo em instantes.</p>');
  const emitido = new Date(reg.emitidoEm), naBahia = (o) => emitido.toLocaleDateString("pt-BR", { timeZone: "America/Bahia", ...o });
  const minha = await baixarLogo(), logos = await carregarLogos(minha);
  const folha = desenharRecibo({
    logos, emissao: naBahia(), hoje: naBahia({ day: "numeric", month: "long", year: "numeric" }),
    numero, emissor: escritorio || {}, responsavel: { nome: identidade?.nome, cpf: cpfFmt(cpf) },
    vendedor: reg.pagador, vendedorCpf: reg.pagadorCpf ? cpfFmt(reg.pagadorCpf) : "", total: Number(reg.total),
    conferencia: { endereco: CONFERIR + reg.codigo, codigo: reg.codigo.match(/.{4}/g).join("-") },
    itens: itens.map((x) => ({ data: dia(x.pago_em), placa: x.p.ficha?.veiculo?.placa || "", veiculo: titPacote(x.p), descricao: x.descricao || "Serviço de despachante", forma: x.forma, valor: x.valor })),
  }, document.createElement("canvas"));
  const jpeg = Uint8Array.from(atob(folha.toDataURL("image/jpeg", 0.92).split(",")[1]), (c) => c.charCodeAt(0));
  const arquivo = new File([pdfDeJpeg(jpeg, folha.width, folha.height)], nomeDoc + ".pdf", { type: "application/pdf" });
  const url = URL.createObjectURL(arquivo);
  const destinos = [...new Map(itens.map((x) => [x.p.token, x.p])).values()];
  const faltam = () => destinos.filter((p) => !(p.docs_despachante || []).some((x) => x.nome === nomeDoc));
  const d = modal(`<h2>${esc(nomeDoc)}</h2><img class="recibo-previa" src="${folha.toDataURL("image/jpeg", 0.8)}" alt="Prévia do recibo">
    <div class="acoes-recibo"><a class="btn sec" href="${url}" target="_blank" rel="noopener">Abrir / imprimir</a><a class="btn sec" href="${url}" download="${esc(nomeDoc)}.pdf">Baixar PDF</a><button id="env">Enviar ao vendedor</button></div>
    ${reg.cpfDoApp ? "" : `<form id="fcpf" autocomplete="off" style="margin-top:12px"><label>CPF de quem pagou (o usuário ainda não informou no app)</label><div style="display:flex;gap:8px"><input name="cpf" inputmode="numeric" maxlength="14" placeholder="000.000.000-00" value="${esc(reg.pagadorCpf ? cpfFmt(reg.pagadorCpf) : "")}" style="flex:1"><button type="submit" class="sec">Incluir</button></div></form>`}
    <p class="muted small">Ao enviar, o PDF entra nos documentos do processo, que o vendedor baixa pelo app do VTG. Para assinar pelo gov.br, baixe o PDF, assine e anexe o arquivo assinado no processo.</p>${minha ? "" : '<p class="muted small">Sem logo salva, o recibo sai com as iniciais. Envie a sua em Perfil e configurações.</p>'}<div id="avr"></div>`);
  d.style.maxWidth = "640px";
  const fcpf = $("#fcpf", d);
  if (fcpf) {
    fcpf.cpf.oninput = () => { fcpf.cpf.value = cpfFmt(fcpf.cpf.value); };
    fcpf.onsubmit = (ev) => {
      ev.preventDefault();
      if (!cpfOk(fcpf.cpf.value)) return msg($("#avr", d), ERROS_IDENT.cpf_invalido);
      d.close(); d.remove(); emitirRecibo(itens, cpfDigitos(fcpf.cpf.value));
    };
  }
  d.addEventListener("close", () => setTimeout(() => URL.revokeObjectURL(url), 60000));
  const botao = $("#env", d), jaFoi = () => { botao.textContent = "Enviado ao vendedor"; botao.disabled = true; };
  if (!faltam().length) jaFoi();
  botao.onclick = async () => {
    botao.disabled = true;
    for (const p of faltam()) {
      if (!(await anexarDocumento(p.token, nomeDoc, arquivo, $("#avr", d)))) { botao.disabled = false; return; }
      p.docs_despachante = [...(p.docs_despachante || []), { nome: nomeDoc }];
    }
    jaFoi(); msg($("#avr", d), "Recibo enviado.", "ok"); rotear();
  };
}
// botões de pagamento e recibo, no Financeiro e na tela do pacote
function ligarBotoesPagamento() {
  const achar = (id) => todosPagos().find((x) => x.id === id);
  const lanc = (token, id) => { const p = pacotes.find((x) => x.token === token); return [p, p && lancamentos(p).find((i) => i.id === id)]; };
  document.querySelectorAll(".conteudo [data-pagar]").forEach((b) => (b.onclick = () => confirmarPagamento(...lanc(b.dataset.pagar, b.dataset.item))));
  document.querySelectorAll(".conteudo [data-excluir]").forEach((b) => (b.onclick = () => excluirValor(...lanc(b.dataset.proc, b.dataset.excluir))));
  document.querySelectorAll(".conteudo [data-recibo]").forEach((b) => (b.onclick = () => emitirRecibo([achar(b.dataset.recibo)].filter(Boolean))));
  document.querySelectorAll(".conteudo [data-desfazer]").forEach((b) => (b.onclick = () => { const x = achar(b.dataset.desfazer); if (x) desfazerPagamento(x.p, x); }));
}
// tela do pacote: um lançamento por linha, com o que dá para fazer em cada um
function blocoLancamentos(p) {
  const itens = lancamentos(p), lista = pagosDe(p);
  const pago = (x) => `<span class="muted small">pago em ${dia(x.pago_em)}${x.forma ? " · " + esc(x.forma) : ""}</span><button class="sec sm" data-recibo="${esc(x.id)}">Emitir recibo</button><button class="sec sm" data-desfazer="${esc(x.id)}">Desfazer</button>`;
  const linha = (i) => {
    const x = pagamentoDe(p, i), [cor, texto] = SIT_VALOR[i.status] || ["n", i.status];
    const situacao = x ? pago(x) : `<span class="small">${texto}${i.resposta_em ? " em " + dt(i.resposta_em) : ""}</span>${i.status === "aprovado" ? botaoPagar(p, i, "Confirmar pagamento") : ""}${botaoExcluir(p, i)}`;
    return `<div class="item quebra"><span class="dot ${x ? "g" : cor}"></span><b style="font-size:18px">${reais(i.valor)}</b><span class="muted" style="flex:1;min-width:140px">${esc(i.descricao || "Serviço de despachante")}</span>${situacao}</div>`;
  };
  const soltos = lista.filter((x) => !itens.some((i) => i.id === x.item_id));
  return `${itens.map(linha).join("")}
    ${soltos.map((x) => `<div class="item quebra"><span class="dot g"></span><b style="font-size:18px">${reais(x.valor)}</b><span class="muted" style="flex:1;min-width:140px">${esc(x.descricao || "")}</span>${pago(x)}</div>`).join("")}
    ${itens.length || soltos.length ? "" : '<p class="muted" style="margin:0">Informe o valor para o vendedor aprovar. O processo só avança após a aprovação.</p>'}
    ${lista.length > 1 ? '<div style="margin-top:8px"><button class="sec sm" id="rtodos">Recibo de todos os pagamentos</button></div>' : ""}`;
}
function excluirValor(p, i) {
  if (!p || !i) return;
  const d = modal(`<h2>Excluir valor</h2><p class="muted">O valor de <b>${reais(i.valor)}</b> (${esc(procRot(p))}) deixa de ser cobrado e sai das listas. Fica registrado no histórico.</p>
    ${i.status === "aprovado" ? '<p class="muted small">O vendedor já aprovou este valor. No app dele, o lançamento aparece como excluído.</p>' : ""}<button id="xok" style="width:100%">Excluir valor</button><div id="avx"></div>`);
  $("#mx", d).textContent = "Cancelar";
  $("#xok", d).onclick = async (ev) => {
    const botao = ev.currentTarget; botao.disabled = true;
    const { error } = await sb.rpc("excluir_valor", { p_token: p.token, p_id: i.id });
    if (error) { botao.disabled = false; return msg($("#avx", d), /ja_pago/.test(error.message || "") ? "Este valor já tem pagamento confirmado. Desfaça o pagamento antes." : "Não foi possível excluir agora."); }
    d.close(); d.remove(); rotear();
  };
}
function ligarPagamentos(p) {
  ligarBotoesPagamento();
  if ($("#rtodos")) $("#rtodos").onclick = () => emitirRecibo(pagosDe(p).map((x) => ({ ...x, p })));
}
function paginaFinanceiro(P) {
  const de = todosLancamentos, receber = todosAReceber(), pagos = todosPagos();
  const mes = hojeISO().slice(0, 7), doMes = pagos.filter((x) => diaBahia(x.pago_em).startsWith(mes)), enviados = ultimosValores();
  for (const id of marcados) if (!pagos.some((x) => x.id === id)) marcados.delete(id);
  const kpi = (rot, lista, unidade) => `<div class="kpi"><div class="l">${rot}</div><div class="v">${reais(somaDe(lista))}</div><div class="s">${lista.length} ${unidade}</div></div>`;
  P({ ativo: "financeiro", titulo: "Financeiro", sub: "Cobranças, pagamentos recebidos e recibos. O pagamento é feito fora do VTG.", corpo: `
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-bottom:12px"><a class="btn sec" href="#/despachante/relatorios">Relatório</a></div>
    <div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">${kpi("Recebido neste mês", doMes, "pagamento(s)")}${kpi("A receber", receber, "lançamento(s)")}${kpi("Aguardando aprovação", de("aguardando"), "lançamento(s)")}${kpi("Recusadas", de("recusado"), "lançamento(s)")}</div>
    <div class="cartao" style="margin-top:16px"><div class="cab"><h2>A receber</h2></div>
      ${receber.map((i) => `<div class="item quebra"><span class="dot a"></span><span style="flex:1;min-width:180px"><a href="#/despachante/pacote/${i.p.token}">${esc(procRot(i.p))}</a><div class="muted small">${esc(vendedorNome(i.p))} · ${esc(i.descricao || "Serviço de despachante")} · aprovado em ${dt(i.resposta_em)}</div></span><b>${reais(i.valor)}</b>${botaoPagar(i.p, i, "Confirmar pagamento")}</div>`).join("") || '<p class="muted">Nenhum valor aprovado aguardando pagamento.</p>'}</div>
    <div class="cartao" style="margin-top:16px"><div class="cab"><h2>Pagamentos recebidos</h2>${pagos.length ? '<button id="rm">Emitir recibo</button>' : ""}</div>
      ${pagos.length ? `<p class="muted small" style="margin-top:0">Marque um ou mais pagamentos do mesmo vendedor e toque em Emitir recibo.</p><div style="overflow-x:auto"><table class="tabela"><tr><th></th><th>Recebido em</th><th>Processo</th><th>Vendedor</th><th>Forma</th><th>Valor</th><th></th></tr>${pagos.map((x) => `<tr><td><input type="checkbox" data-marca="${esc(x.id)}" aria-label="Incluir no recibo" style="width:auto"${marcados.has(x.id) ? " checked" : ""}></td><td class="muted">${dia(x.pago_em)}</td><td><a href="#/despachante/pacote/${x.p.token}">${esc(procRot(x.p))}</a></td><td>${esc(vendedorNome(x.p))}</td><td>${esc(x.forma || "—")}</td><td><b>${reais(x.valor)}</b></td><td><button class="sec sm" data-desfazer="${esc(x.id)}">Desfazer</button></td></tr>`).join("")}</table></div>` : '<p class="muted">Nenhum pagamento confirmado ainda.</p>'}</div>
    <div class="cartao" style="margin-top:16px"><div class="cab"><h2>Valores enviados</h2><button id="nc">Nova cobrança</button></div>
      ${enviados.length ? `<div style="overflow-x:auto"><table class="tabela"><tr><th>Processo</th><th>Vendedor</th><th>Valor</th><th>Situação</th><th>Enviado em</th><th></th></tr>${enviados.map(linhaValor).join("")}</table></div>` : '<p class="muted">Nenhum valor enviado ainda.</p>'}</div>` });
  $("#nc").onclick = novaCobranca;
  ligarBotoesPagamento();
  const botao = $("#rm"), rotulo = () => { if (botao) { botao.textContent = marcados.size ? `Emitir recibo (${marcados.size})` : "Emitir recibo"; botao.disabled = !marcados.size; } };
  rotulo();
  document.querySelectorAll("[data-marca]").forEach((c) => (c.onchange = () => { marcados[c.checked ? "add" : "delete"](c.dataset.marca); rotulo(); }));
  if (botao) botao.onclick = () => emitirRecibo(todosPagos().filter((x) => marcados.has(x.id)));
}

// ---------- relatório financeiro ----------
const diaBahia = (iso) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Bahia" }) : "");
const dataBR = (d) => d.split("-").reverse().join("/");
const SIT_REL = { pago: ["g", "Recebido"], receber: ["a", "A receber"], aguardando: ["n", "Aguardando aprovação"], recusado: ["r", "Recusado"] };
const filtroRel = { periodo: "mes", situacao: "", de: "", ate: "" };
function periodoRel() {
  const hoje = hojeISO(), ano = +hoje.slice(0, 4), mes = +hoje.slice(5, 7), dois = (n) => String(n).padStart(2, "0");
  const fimDe = (a, m) => `${a}-${dois(m)}-${dois(new Date(Date.UTC(a, m, 0)).getUTCDate())}`;
  if (filtroRel.periodo === "mes") return [`${hoje.slice(0, 7)}-01`, fimDe(ano, mes)];
  if (filtroRel.periodo === "anterior") { const a = mes === 1 ? ano - 1 : ano, m = mes === 1 ? 12 : mes - 1; return [`${a}-${dois(m)}-01`, fimDe(a, m)]; }
  if (filtroRel.periodo === "ano") return [`${ano}-01-01`, `${ano}-12-31`];
  if (filtroRel.periodo === "datas") return [filtroRel.de, filtroRel.ate];
  return ["", ""];
}
// uma linha por pagamento recebido e uma por valor ainda em aberto ou recusado
function linhasRel(todasSituacoes) {
  const base = (p, x) => ({ p, placa: p.ficha?.veiculo?.placa || "", veiculo: titPacote(p), vendedor: vendedorNome(p), descricao: x.descricao || "Serviço de despachante", valor: Number(x.valor), forma: x.forma || "" });
  const [de, ate] = periodoRel();
  return pacotes.flatMap((p) => {
    const l = pagosDe(p).map((x) => ({ ...base(p, x), data: diaBahia(x.pago_em), sit: "pago" }));
    for (const i of lancamentos(p)) {
      if (pagamentoDe(p, i)) continue;
      const sit = i.status === "aprovado" ? "receber" : i.status;
      l.push({ ...base(p, { valor: i.valor, descricao: i.descricao }), data: diaBahia(i.resposta_em || i.em), sit });
    }
    return l;
  }).filter((x) => (!de || x.data >= de) && (!ate || x.data <= ate) && (todasSituacoes || !filtroRel.situacao || x.sit === filtroRel.situacao))
    .sort((a, b) => a.data.localeCompare(b.data));
}
function baixarPlanilha(linhas) {
  // texto começado por = + - @ viraria fórmula na planilha: ganha um apóstrofo
  const celula = (t) => `"${String(t ?? "").replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const csv = [["Data", "Placa", "Veículo", "Vendedor", "Descrição", "Forma", "Situação", "Valor"].map(celula).join(";"),
    ...linhas.map((x) => [dataBR(x.data), x.placa, x.veiculo, x.vendedor, x.descricao, x.forma, SIT_REL[x.sit][1]].map(celula).join(";") + ";" + x.valor.toFixed(2).replace(".", ","))].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = `relatorio-financeiro-${hojeISO()}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const curto = (n) => (n >= 1000 ? "R$ " + (n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil" : reais(n).replace(",00", ""));
// seis meses até o fim do período (nunca no futuro); os meses do período ficam em destaque
function graficoMeses(de, ate) {
  const hoje = hojeISO(), fim = ate && ate < hoje ? ate : hoje, ano = +fim.slice(0, 4), mes = +fim.slice(5, 7), pagos = todosPagos();
  const meses = [...Array(6)].map((_, i) => {
    const ch = new Date(Date.UTC(ano, mes - 6 + i, 1)).toISOString().slice(0, 7), l = pagos.filter((x) => diaBahia(x.pago_em).startsWith(ch));
    return { ch, total: somaDe(l), n: l.length, dentro: (!de || ch >= de.slice(0, 7)) && (!ate || ch <= ate.slice(0, 7)) };
  });
  const teto = Math.max(1, ...meses.map((x) => x.total)), maior = meses.reduce((a, b) => (b.total > a.total ? b : a));
  return `<div class="colunas" role="group" aria-label="Valor recebido por mês">${meses.map((x, i) => {
    const nome = MESES[+x.ch.slice(5) - 1], dica = `${nome}/${x.ch.slice(0, 4)}: ${reais(x.total)} em ${x.n} pagamento(s)`;
    return `<div class="col${x.dentro ? "" : " fora"}" tabindex="0" data-tip="${dica}" aria-label="${dica}"><div class="area">${x.total ? `<span class="num${x === maior || i === 5 ? "" : " so-print"}">${curto(x.total)}</span><span class="barra" style="height:${Math.max(3, (x.total / teto) * 80)}%"></span>` : ""}</div><span class="mes">${nome}</span></div>`;
  }).join("")}</div>`;
}
// como os valores do período se dividem
function graficoSituacao(linhas) {
  const partes = Object.entries(SIT_REL).map(([k, [cor, rot]]) => { const l = linhas.filter((x) => x.sit === k); return { k, cor, rot, n: l.length, total: somaDe(l) }; });
  const soma = somaDe(linhas);
  if (!soma) return '<p class="muted">Nada neste período.</p>';
  const fraco = (k) => (filtroRel.situacao && filtroRel.situacao !== k ? " fraco" : "");
  return `<div class="pilha">${partes.filter((x) => x.total).map((x) => `<span class="tip ${x.cor}${fraco(x.k)}" style="flex:${x.total}" tabindex="0" data-tip="${x.rot}: ${reais(x.total)}" aria-label="${x.rot}: ${reais(x.total)}"></span>`).join("")}</div>
    ${partes.map((x) => `<div class="leg${fraco(x.k)}"><i class="${x.cor}"></i><span>${x.rot} <span class="muted small">(${x.n})</span></span><b>${reais(x.total)}</b><span class="muted small">${Math.round((x.total / soma) * 100)}%</span></div>`).join("")}`;
}
function graficoVendedores(linhas) {
  const soma = new Map();
  for (const x of linhas) { const k = x.p.usuario_id || x.vendedor, v = soma.get(k) || { nome: x.vendedor, total: 0 }; v.total += x.valor; soma.set(k, v); }
  let lista = [...soma.values()].sort((a, b) => b.total - a.total);
  if (lista.length > 6) lista = [...lista.slice(0, 5), { nome: `Outros ${lista.length - 5} vendedores`, total: lista.slice(5).reduce((t, x) => t + x.total, 0) }];
  const teto = Math.max(1, ...lista.map((x) => x.total));
  return lista.map((x) => `<div class="vend"><span class="nome">${esc(x.nome)}</span><span><span class="barra" style="width:${(x.total / teto) * 100}%"></span></span><b>${reais(x.total)}</b></div>`).join("") || '<p class="muted">Nada neste período.</p>';
}
function paginaRelatorios(P) {
  const linhas = linhasRel(), doPeriodo = linhasRel(true), [de, ate] = periodoRel();
  const periodo = de || ate ? `${de ? dataBR(de) : "início"} a ${ate ? dataBR(ate) : "hoje"}` : "todo o período";
  const opc = (atual, lista) => lista.map(([v, r]) => `<option value="${v}"${v === atual ? " selected" : ""}>${r}</option>`).join("");
  const total = (s) => { const l = doPeriodo.filter((x) => x.sit === s); return `<div class="kpi k-${SIT_REL[s][0]}"><div class="l">${SIT_REL[s][1]}</div><div class="v">${reais(somaDe(l))}</div><div class="s">${l.length} lançamento(s)</div></div>`; };
  const porVendedor = filtroRel.situacao ? linhas : linhas.filter((x) => x.sit === "pago" || x.sit === "receber");
  const somados = filtroRel.situacao ? linhas : linhas.filter((x) => x.sit !== "recusado");
  P({ ativo: "relatorios", titulo: "Relatórios", sub: "Painel e lançamentos dos seus serviços.", corpo: `<div class="rel">
    <div class="cartao noprint" style="margin-bottom:14px"><div class="filtros-rel">
      <div><label>Período</label><select id="rp">${opc(filtroRel.periodo, [["mes", "Este mês"], ["anterior", "Mês passado"], ["ano", "Este ano"], ["tudo", "Todo o período"], ["datas", "Escolher datas"]])}</select></div>
      ${filtroRel.periodo === "datas" ? `<div><label>De</label><input id="rde" type="date" value="${esc(filtroRel.de)}"></div><div><label>Até</label><input id="rate" type="date" value="${esc(filtroRel.ate)}"></div>` : ""}
      <div><label>Situação</label><select id="rs">${opc(filtroRel.situacao, [["", "Todas"], ...Object.entries(SIT_REL).map(([k, v]) => [k, v[1]])])}</select></div>
      <button id="rpdf"${linhas.length ? "" : " disabled"}>Imprimir / PDF</button><button class="sec" id="rcsv"${linhas.length ? "" : " disabled"}>Baixar planilha</button></div></div>
    <div class="rel-capa"><img class="noprint" src="${logoSrc()}" alt="VTG"><img class="so-print" src="logo-claro.png" alt="VTG"><div><h2>Relatório financeiro</h2><p>${esc(escritorio?.nome || "Despachante")} · ${periodo}</p><p>Emitido em ${dt(new Date().toISOString())}</p></div></div>
    <div class="kpis">${Object.keys(SIT_REL).map(total).join("")}</div>
    <div class="rel-graf">
      <div class="cartao"><div class="cab"><h2>Recebido por mês</h2><span class="muted small">últimos 6 meses</span></div>${graficoMeses(de, ate)}</div>
      <div class="cartao"><div class="cab"><h2>Situação no período</h2></div>${graficoSituacao(doPeriodo)}</div></div>
    <div class="cartao" style="margin-bottom:14px"><div class="cab"><h2>Por vendedor</h2><span class="muted small">${filtroRel.situacao ? SIT_REL[filtroRel.situacao][1].toLowerCase() : "recebido e a receber"}</span></div>${graficoVendedores(porVendedor)}</div>
    <div class="cartao"><div class="cab"><h2>Lançamentos</h2><span class="muted small">${periodo}</span></div>
      ${linhas.length ? `<div style="overflow-x:auto"><table class="tabela"><tr><th>Data</th><th>Processo</th><th>Vendedor</th><th>Descrição</th><th>Situação</th><th class="num">Valor</th></tr>${linhas.map((x) => `<tr><td class="muted">${dataBR(x.data)}</td><td><a href="#/despachante/pacote/${x.p.token}">${esc(x.veiculo)} · ${esc(x.placa)}</a></td><td>${esc(x.vendedor)}</td><td>${esc(x.descricao)}${x.forma ? `<div class="muted small">${esc(x.forma)}</div>` : ""}</td><td><span class="dot ${SIT_REL[x.sit][0]}" style="display:inline-block;margin-right:6px"></span>${SIT_REL[x.sit][1]}</td><td class="num"><b>${reais(x.valor)}</b></td></tr>`).join("")}<tr class="total"><td colspan="5">${!filtroRel.situacao && somados.length < linhas.length ? "Total (sem os recusados)" : "Total"}</td><td class="num"><b>${reais(somaDe(somados))}</b></td></tr></table></div>` : '<p class="muted">Nada neste período.</p>'}</div></div>` });
  const mudar = (campo) => (e) => { filtroRel[campo] = e.target.value; rotear(); };
  $("#rp").onchange = mudar("periodo"); $("#rs").onchange = mudar("situacao");
  if ($("#rde")) { $("#rde").onchange = mudar("de"); $("#rate").onchange = mudar("ate"); }
  $("#rpdf").onclick = () => window.print();
  $("#rcsv").onclick = () => baixarPlanilha(linhasRel());
}

// ---------- documentos de todos os processos ----------
const DOCS_VENDA = ["CNH do comprador", "Comprovante de endereço", "ATPV-e / CRV assinado"];
const PEDIDO = "Falta enviar: ";
let buscaDoc = "";
function pedirDocumentos(p, faltam) {
  const lista = faltam.length > 1 ? `${faltam.slice(0, -1).join(", ")} e ${faltam.at(-1)}` : faltam[0];
  const d = modal(`<h2>Pedir ao vendedor</h2><p class="muted">${esc(procRot(p))} · ${esc(vendedorNome(p))}</p>
    <label>Mensagem da pendência</label><textarea id="pm" rows="3" maxlength="300">${esc(PEDIDO + lista + ".")}</textarea>
    <p class="muted small">O vendedor recebe o aviso no app e responde por texto. Se o arquivo chegar por fora (WhatsApp, por exemplo), anexe no processo.</p>
    <button id="pe" style="width:100%">Criar pendência e avisar</button><div id="avpd"></div>`);
  $("#mx", d).textContent = "Cancelar";
  $("#pe", d).onclick = async (ev) => {
    const botao = ev.currentTarget, texto = $("#pm", d).value.trim();
    if (!texto) return msg($("#avpd", d), "Escreva a mensagem.");
    botao.disabled = true;
    const { data, error } = await sb.rpc("adicionar_pendencia", { p_token: p.token, p_texto: texto, p_urgente: false });
    if (error) { botao.disabled = false; return msg($("#avpd", d), "Não foi possível salvar agora."); }
    const nova = (data?.pendencias || []).at(-1);
    if (nova) sb.functions.invoke("enviar-push", { body: { envio_token: p.token, pendencia_id: nova.id } }).catch(() => {});
    d.close(); d.remove(); rotear();
  };
}
async function paginaDocumentos(P) {
  const recebidos = pacotes.flatMap((p) => (p.ficha?.documentos || []).map((x) => ({ ...x, p, em: p.recebido_em })));
  const anexados = pacotes.flatMap((p) => (p.docs_despachante || []).map((x) => ({ ...x, p })));
  const url = await urlsAssinadas([...recebidos, ...anexados].map((x) => x.arquivo).filter(Boolean));
  if (!location.hash.startsWith("#/despachante/documentos")) return;   // mudou de tela enquanto carregava
  const tem = (p, nome) => (p.ficha?.documentos || []).some((x) => x.nome === nome) || (nome.startsWith("ATPV") && (p.docs_despachante || []).some((x) => x.nome === "CRV / ATPV-e"));
  const faltas = pacotes.filter(emAberto).map((p) => ({ p, faltam: DOCS_VENDA.filter((n) => !tem(p, n)) })).filter((x) => x.faltam.length);
  const semCrlv = pacotes.filter((p) => !emAberto(p) && !(p.docs_despachante || []).some((x) => x.nome === "CRLV"));
  const chave = (p, extra = "") => esc(`${procRot(p)} ${vendedorNome(p)} ${p.ficha?.comprador?.nome || ""} ${extra}`.toLowerCase());
  const linha = (x, cor) => `<div class="item quebra" data-busca="${chave(x.p, x.nome)}"><span class="dot ${url[x.arquivo] ? cor : "a"}"></span><span style="flex:1;min-width:180px">${esc(x.nome)}<div class="muted small"><a href="#/despachante/pacote/${x.p.token}">${esc(procRot(x.p))}</a> · ${esc(vendedorNome(x.p))} · ${dia(x.em)}</div></span>${url[x.arquivo] ? `<a class="btn sec sm" href="${esc(url[x.arquivo])}" target="_blank" rel="noopener">Abrir ${esc((x.tipo || "").toUpperCase())}</a>` : '<span class="muted small">arquivo indisponível</span>'}</div>`;
  const falta = (p, texto, botao) => `<div class="item quebra" data-busca="${chave(p)}"><span class="dot a"></span><span style="flex:1;min-width:180px"><a href="#/despachante/pacote/${p.token}">${esc(procRot(p))}</a><div class="muted small">${esc(vendedorNome(p))} · ${texto}</div></span>${botao}</div>`;
  const cartao = (tit, itens, vazio) => `<div class="cartao" style="margin-bottom:14px"><div class="cab"><h2>${tit}</h2><span class="pill">${itens.length}</span></div>${itens.join("") || `<p class="muted">${vazio}</p>`}</div>`;
  P({ ativo: "documentos", titulo: "Documentos", sub: "Documentos de todos os seus processos.", corpo: `
    <input id="bd" type="search" placeholder="Buscar por placa, veículo, vendedor, comprador ou documento" value="${esc(buscaDoc)}" style="margin-bottom:14px" aria-label="Buscar documento">
    ${cartao("O que está faltando", [
      ...faltas.map((x) => falta(x.p, "falta " + esc(x.faltam.join(", ")), abertas(x.p).some((y) => y.texto.startsWith(PEDIDO)) ? '<span class="muted small">pedido já enviado</span>' : `<button class="sec sm" data-pedir="${esc(x.p.token)}">Pedir ao vendedor</button>`)),
      ...semCrlv.map((p) => falta(p, "concluída sem CRL-V anexado", `<button class="sec sm" data-crlv="${esc(p.token)}">Anexar CRL-V</button>`)),
    ], "Nada faltando.")}
    ${cartao("Recebidos dos vendedores", recebidos.sort((a, b) => new Date(b.em) - new Date(a.em)).map((x) => linha(x, "g")), "Nenhum documento recebido ainda.")}
    ${cartao("Anexados por você", anexados.sort((a, b) => new Date(b.em) - new Date(a.em)).map((x) => linha(x, "g")), "Nenhum documento anexado ainda.")}` });
  const filtrar = () => { buscaDoc = $("#bd").value; const q = buscaDoc.trim().toLowerCase(); document.querySelectorAll("[data-busca]").forEach((e) => (e.hidden = !!q && !e.dataset.busca.includes(q))); };
  $("#bd").oninput = filtrar; filtrar();
  document.querySelectorAll("[data-pedir]").forEach((b) => (b.onclick = () => { const x = faltas.find((y) => y.p.token === b.dataset.pedir); pedirDocumentos(x.p, x.faltam); }));
}

// endereços temporários (1 h) dos arquivos privados, em lotes de 100: { caminho: url }
async function urlsAssinadas(caminhos, url = {}) {
  for (let i = 0; i < caminhos.length; i += 100) {
    const { data } = await sb.storage.from("perfil").createSignedUrls(caminhos.slice(i, i + 100), 3600);
    (data || []).forEach((x) => { if (x.signedUrl) url[x.path] = x.signedUrl; });
  }
  return url;
}

async function carregarPacotes() {
  try { await sb.rpc("receber_do_escritorio"); } catch {}
  const { data, error } = await sb.from("envios_despachante")
    .select("token, ficha, fotos, criado_em, expira_em, status, recebido_em, prazo, concluido_em, historico, pendencias, docs_despachante, docs_conferidos, usuario_id, pagamentos, valores, valor, valor_descricao, valor_status, valor_em, valor_resposta_em")
    .eq("despachante_id", user.id).order("recebido_em", { ascending: false });
  pacotes = error ? [] : data || [];
  const paths = pacotes.map((p) => (p.fotos || [])[0]).filter((x) => x && !fotoUrl[x]);
  await urlsAssinadas(paths, fotoUrl);
  return !error;
}
// pacote novo: recebido e ainda não aberto neste navegador (o menu "Fila de pacotes" pisca até abrir)
const chaveVistos = () => `vtg_vistos_${user.id}`;
function vistos() { try { return new Set(JSON.parse(localStorage.getItem(chaveVistos()) || "[]")); } catch { return new Set(); } }
function marcarVisto(token) { const s = vistos(); if (s.has(token)) return; s.add(token); try { localStorage.setItem(chaveVistos(), JSON.stringify([...s].slice(-1000))); } catch {} }
const pacoteNovo = (p, v) => p.status === "recebido" && !v.has(p.token);
// alerta discreto no menu: ponto verde em "Pendências" (resposta do vendedor) e em "Meus clientes" (mensagem na conversa)
async function carregarNaoLidas() {
  const ids = vincs.map((v) => v.conversa_id).filter(Boolean);
  if (!ids.length) { naoLidas = new Set(); return; }
  const { data, error } = await sb.from("chat_mensagens").select("conversa_id").in("conversa_id", ids).neq("de", user.id).is("lida_em", null).limit(500);
  if (!error) naoLidas = new Set((data || []).map((m) => m.conversa_id));
}
function pintarAlertas() {
  const jaVistos = vistos(), novos = pacotes.filter((p) => pacoteNovo(p, jaVistos)).length, chegou = novos > 0;
  for (const a of document.querySelectorAll('.nav a[href="#/despachante/fila"], .tabbar a[href="#/despachante/fila"]')) {
    a.classList.toggle("piscando", chegou); a.title = chegou ? "Pacote novo na fila" : "";
  }
  const fila = document.querySelector('.nav a[href="#/despachante/fila"]');
  if (fila) {   // o número é só dos pacotes novos, ainda não abertos
    let n = fila.querySelector(".badge");
    if (!novos) n?.remove();
    else { if (!n) { n = document.createElement("span"); n.className = "badge"; fila.append(n); } n.textContent = novos; }
  }
  const menuAnd = document.querySelector('.nav a[href="#/despachante/andamento"]');
  if (menuAnd) {   // ponto do prazo: vermelho piscando se há vencido, amarelo se há um a vencer
    const cores = pacotes.map((p) => alertaPrazo(p)?.cor), cor = cores.includes("vermelho") ? "vermelho" : cores.includes("amarelo") ? "amarelo" : "";
    let pz = menuAnd.querySelector(".ponto-prazo");
    if (pz && !pz.classList.contains(cor || "nenhum")) { pz.remove(); pz = null; }
    if (cor && !pz) menuAnd.insertAdjacentHTML("beforeend", `<span class="ponto-prazo ${cor}" title="${cor === "vermelho" ? "Há prazo vencido" : "Há prazo a vencer"}"></span>`);
  }
  const resposta = pacotes.some(temRespostaNova), conversa = naoLidas.size > 0;
  // no celular a barra de baixo não tem "Pendências": o ponto da resposta vai no "Painel", onde está o aviso
  for (const [menu, id, tem] of [[".nav", "pendencias", resposta], [".nav", "clientes", conversa], [".tabbar", "painel", resposta], [".tabbar", "clientes", conversa]]) {
    const a = document.querySelector(`${menu} a[href="#/despachante/${id}"]`);
    if (!a) continue;
    let ponto = a.querySelector(".novo");
    if (!tem) ponto?.remove();
    else if (!ponto) {
      ponto = document.createElement("span"); ponto.className = "novo"; ponto.title = "Mensagem nova"; ponto.setAttribute("aria-label", "mensagem nova");
      a.insertBefore(ponto, a.querySelector(".badge"));   // sem contador, entra no fim
    }
  }
}
// confere a cada 15 s e só redesenha quando há novidade (nunca por cima do que está sendo digitado)
let telaDesatualizada = false;   // o vendedor respondeu a uma cobrança e a tela ainda não mostrou
const TELAS_COM_VALOR = /^#\/despachante(\/(painel|financeiro|cobrancas|relatorios|(fila|andamento|concluidas)(\/\w+)?|pacote\/[^/]+))?$/;
const digitandoOuJanela = () => !!document.querySelector("dialog[open]") || [...document.querySelectorAll(".conteudo input:not([type=checkbox]):not([type=radio]), .conteudo textarea")].some((i) => i.value !== i.defaultValue);
async function conferirMensagens() {
  if (!user || !identidade || document.visibilityState !== "visible" || !location.hash.startsWith("#/despachante")) return;
  const antes = vincs;   // a conversa só aparece no vínculo depois de criada
  if (!(await carregarVinculos())) vincs = antes;
  try { await sb.rpc("receber_do_escritorio"); } catch {}
  const [{ data, error }] = await Promise.all([sb.from("envios_despachante").select("token, pendencias, valores, valor, valor_status, valor_resposta_em").eq("despachante_id", user.id), carregarNaoLidas()]);
  let chegou = false;
  if (!error) for (const n of data || []) {
    const p = pacotes.find((x) => x.token === n.token);
    if (!p) { chegou = true; continue; }
    if (p.valor_status !== n.valor_status || JSON.stringify(p.valores) !== JSON.stringify(n.valores)) telaDesatualizada = true;   // aprovada ou recusada no celular do vendedor
    Object.assign(p, n);
  }
  if (chegou) {
    const lista = pacotes;
    if (!(await carregarPacotes())) pacotes = lista;
    // mostra o pacote na fila ou no painel, sem atrapalhar quem está digitando ou com uma janela aberta
    if (!digitandoOuJanela() && /^#\/despachante(\/(painel|fila(\/hoje)?))?$/.test(location.hash)) return rotear();
  }
  // a cobrança passa a "aprovada" (ou "recusada") na própria tela aberta, sem alerta
  if (telaDesatualizada && !digitandoOuJanela() && TELAS_COM_VALOR.test(location.hash)) { telaDesatualizada = false; return rotear(); }
  pintarAlertas();
}
setInterval(conferirMensagens, 15000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") conferirMensagens(); });
// versão nova no ar: a aba que ficou aberta se atualiza sozinha (só nas telas de consulta, nunca com algo sendo digitado)
const VERSAO = new URL(import.meta.url).search;   // "?v=21"
async function conferirVersao() {
  const podeRecarregar = () => user && document.visibilityState === "visible" && !digitandoOuJanela() && TELAS_COM_VALOR.test(location.hash);
  if (!VERSAO || !podeRecarregar()) return;
  try {
    const html = await (await fetch(location.pathname, { cache: "no-store" })).text();
    const nova = /app\.js(\?v=\d+)"/.exec(html)?.[1];
    if (nova && nova !== VERSAO && podeRecarregar() && sessionStorage.getItem("vtg-versao") !== nova) {
      sessionStorage.setItem("vtg-versao", nova);   // tenta uma vez só, para não ficar recarregando
      location.reload();
    }
  } catch {}
}
setInterval(conferirVersao, 120000);
document.addEventListener("visibilitychange", conferirVersao);
const abertas = (p) => (p.status === "concluido" ? [] : (p.pendencias || []).filter((x) => x.aberta));
// respostas do vendedor às pendências (ficam dentro da própria pendência; "resposta_nova" até o despachante abrir o pacote)
const temRespostaNova = (p) => p.status !== "concluido" && (p.pendencias || []).some((x) => x.resposta_nova);
// documentos que o vendedor mandou no pacote: o despachante abre e marca cada um como conferido
const docsVendedor = (p) => p.ficha?.documentos || [];
const conferidoEm = (p, d) => p.docs_conferidos?.[d.arquivo]?.em || "";
const faltamConferir = (p) => docsVendedor(p).filter((d) => !conferidoEm(p, d)).length;
const seloNova = '<span class="pill" style="background:var(--ok);border-color:transparent;color:#fff;white-space:nowrap">resposta nova</span>';
const titPacote = (p) => [p.ficha?.veiculo?.marca, p.ficha?.veiculo?.modelo].filter(Boolean).join(" ") || "Veículo";
const mesmoDia = (iso) => iso && new Date(iso).toDateString() === new Date().toDateString();

// recortes usados pelas caixas e pelo resumo do painel (ex.: #/despachante/andamento/vencidos)
const hojeISO = (mais = 0) => new Date(Date.now() + mais * 86400000).toLocaleDateString("en-CA", { timeZone: "America/Bahia" });
const emAberto = (p) => p.status !== "concluido";
const prazoDe = (p) => String(p.prazo || "").slice(0, 10);
const diaPrazo = (p) => prazoDe(p).split("-").reverse().join("/");   // data sem hora: não pode passar pelo fuso
// prazo: vermelho e piscando quando vencido; amarelo quando falta 1 dia útil ou menos (sábado e domingo não contam)
function diasUteisAte(iso) {   // dias úteis depois de hoje até a data (para de contar em 2)
  const d = new Date(hojeISO() + "T12:00:00Z"), fim = new Date(iso + "T12:00:00Z");
  let n = 0;
  while (d < fim && n < 2) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6 !== 0) n++; }
  return n;
}
function alertaPrazo(p) {
  const pz = prazoDe(p);
  if (!emAberto(p) || !pz) return null;
  if (pz < hojeISO()) return { cor: "vermelho", texto: "Prazo vencido" };
  if (pz === hojeISO()) return { cor: "amarelo", texto: "Vence hoje" };
  const n = diasUteisAte(pz);
  return n > 1 ? null : { cor: "amarelo", texto: n ? "Vence em 1 dia útil" : "Vence no fim de semana" };
}
const seloPrazo = (p) => { const a = alertaPrazo(p); return a ? `<span class="prazo-al ${a.cor}">${a.texto}</span>` : ""; };
const RECORTES = {
  hoje: ["recebidos hoje", (p) => mesmoDia(p.recebido_em)],
  recebido: ["a conferir", (p) => p.status === "recebido"],
  conferido: ["documentos conferidos", (p) => p.status === "conferido"],
  vistoria: ["em vistoria", (p) => p.status === "vistoria"],
  protocolado: ["protocolados", (p) => p.status === "protocolado"],
  vencidos: ["prazo vencido", (p) => emAberto(p) && prazoDe(p) !== "" && prazoDe(p) < hojeISO()],
  vence1: ["prazo a vencer em 1 dia útil", (p) => alertaPrazo(p)?.cor === "amarelo"],
  vence7: ["prazo nos próximos 7 dias", (p) => emAberto(p) && prazoDe(p) >= hojeISO() && prazoDe(p) <= hojeISO(7)],
  semprazo: ["sem prazo definido", (p) => emAberto(p) && !prazoDe(p)],
  semvalor: ["sem valor enviado", (p) => emAberto(p) && p.valor == null],
  mes: ["concluídas neste mês", (p) => !!p.concluido_em && dt(p.concluido_em, { year: "numeric", month: "2-digit" }) === dt(new Date().toISOString(), { year: "numeric", month: "2-digit" })],
};
// caixa do painel: vira link quando há o que abrir
function caixaPainel(rotulo, numero, detalhe, destino, temAtividade, classe = "") {
  const dentro = `<div class="l">${rotulo}</div><div class="v">${numero}</div><div class="s ${classe}">${detalhe}</div>`;
  return temAtividade ? `<a class="kpi liga" href="#/despachante/${destino}">${dentro}</a>` : `<div class="kpi">${dentro}</div>`;
}
function resumoPainel(conc) {
  const conta = (k) => pacotes.filter(RECORTES[k][1]).length;
  const etapa = STATUS.map(([id, nome]) => ({ id, nome, n: pacotes.filter((p) => p.status === id).length }));
  const maior = Math.max(1, ...etapa.map((e) => e.n));
  const faixas = etapa.map((e) => {
    const dentro = `<span>${e.nome}</span><span class="trilho"><span class="barra" style="width:${(e.n / maior) * 100}%"></span></span><b class="num">${e.n}</b>`;
    return e.n ? `<a class="faixa" href="#/despachante/${e.id === "concluido" ? "concluidas" : "andamento/" + e.id}">${dentro}</a>` : `<div class="faixa">${dentro}</div>`;
  }).join("");

  const linha = (cor, rotulo, n, destino, valor) => {
    const dentro = `<span class="dot ${cor}"></span><span style="flex:1">${rotulo}</span>${valor != null ? `<b>${valor}</b>` : ""}<span class="pill">${n}</span>`;
    return n ? `<a class="item liga" href="#/despachante/${destino}">${dentro}</a>` : `<div class="item apagado">${dentro}</div>`;
  };
  const mesAno = (d) => d.toLocaleDateString("en-CA", { timeZone: "America/Bahia" }).slice(0, 7);
  const mesDe = (iso) => mesAno(new Date(iso));
  const soma = (l) => reais(somaDe(l));
  const pagosMes = todosPagos().filter((x) => mesDe(x.pago_em) === mesAno(new Date())), receber = todosAReceber();
  const aguardando = todosLancamentos("aguardando"), recusados = todosLancamentos("recusado");

  const meses = [...Array(6)].map((_, i) => { const d = new Date(); d.setDate(15); d.setMonth(d.getMonth() - (5 - i)); return d; });
  const porMes = meses.map((d) => ({ rot: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""), ano: d.getFullYear(), n: conc.filter((p) => p.concluido_em && mesDe(p.concluido_em) === mesAno(d)).length }));
  const teto = Math.max(1, ...porMes.map((m) => m.n));
  const dias = conc.filter((p) => p.concluido_em && p.recebido_em).map((p) => (new Date(p.concluido_em) - new Date(p.recebido_em)) / 86400000);
  const media = dias.length ? Math.max(0, dias.reduce((a, b) => a + b, 0) / dias.length) : null;

  return `<div class="resumo">
    <div class="cartao"><div class="cab"><h2>Processos por etapa</h2><span class="muted small">${pacotes.length} no total</span></div>${faixas}</div>
    <div class="cartao"><div class="cab"><h2>Prazos e atenção</h2></div>
      ${linha("r", "Prazo vencido", conta("vencidos"), "andamento/vencidos")}${linha("a", "Vence em 1 dia útil", conta("vence1"), "andamento/vence1")}${linha("n", "Vence em até 7 dias", conta("vence7"), "andamento/vence7")}${linha("n", "Sem prazo definido", conta("semprazo"), "andamento/semprazo")}${linha("n", "Sem valor enviado", conta("semvalor"), "andamento/semvalor")}</div>
    <div class="cartao"><div class="cab"><h2>Financeiro</h2><a href="#/despachante/financeiro">Ver financeiro →</a></div>
      ${linha("g", "Recebido neste mês", pagosMes.length, "financeiro", soma(pagosMes))}${linha("a", "A receber", receber.length, "financeiro", soma(receber))}${linha("n", "Aguardando aprovação", aguardando.length, "financeiro", soma(aguardando))}${linha("r", "Recusado", recusados.length, "financeiro", soma(recusados))}
      <p class="muted small" style="margin:10px 0 0">Valores dos serviços. O pagamento é acertado fora do VTG.</p></div>
    <div class="cartao"><div class="cab"><h2>Concluídas por mês</h2><span class="muted small">Tempo médio: ${media == null ? "—" : media < 1 ? "menos de 1 dia" : Math.round(media) + " dia(s)"}</span></div>
      <div class="colunas" role="group" aria-label="Transferências concluídas nos últimos 6 meses">${porMes.map((m) => `<div class="col" tabindex="0" data-tip="${m.rot}/${m.ano}: ${m.n} concluída(s)" aria-label="${m.rot} ${m.ano}: ${m.n} concluída(s)">
        <div class="area">${m.n ? `<span class="num">${m.n}</span><span class="barra" style="height:${Math.max(4, (m.n / teto) * 80)}%"></span>` : ""}</div><span class="mes">${m.rot}</span></div>`).join("")}</div></div></div>`;
}

function cartaoPacote(p) {
  const v = p.ficha?.veiculo || {}, c = p.ficha?.comprador || {}, f = (p.fotos || [])[0];
  const pend = abertas(p).length;
  return `<div class="pacote"><div class="corpo"><div class="foto">${f && fotoUrl[f] ? `<img src="${esc(fotoUrl[f])}" alt="">` : "Sem foto"}</div>
    <div class="info"><b>${esc(titPacote(p))}</b><div>${esc(v.placa || "")}</div><div class="muted">Vendedor: ${esc(vendedorNome(p))}</div><div class="muted">Comprador: ${esc(c.nome || "—")}</div>
    <div class="selos"><span class="badge-st ${stCor(p.status)}" style="font-size:12px;padding:3px 10px">${stRot(p.status)}</span>${temRespostaNova(p) ? seloNova : ""}${pacoteNovo(p, vistos()) ? seloNova.replace("resposta nova", "pacote novo") : ""}</div>
    <div style="margin-top:4px" class="${emAberto(p) && !prazoDe(p) ? "dica-falta" : "muted"}">Prazo: ${prazoDe(p) ? diaPrazo(p) : emAberto(p) ? "preencha para avançar" : "não definido"} ${seloPrazo(p)}</div><div class="muted">Valor: ${p.valor_status ? `${reais(totalDe(p) || p.valor)}${lancamentos(p).length > 1 ? ` em ${lancamentos(p).length} lançamentos` : ""} · ${SIT_VALOR[p.valor_status][1].toLowerCase()}` : "não informado"}</div></div></div>
    <div class="acoes"><a class="btn sec sm" href="#/despachante/pacote/${p.token}">Abrir pacote</a>${emAberto(p) ? `<a class="btn sec sm" href="#/despachante/pacote/${p.token}">Pendências${pend ? " (" + pend + ")" : ""}</a>` : `<button class="sec sm" data-crlv="${p.token}">Anexar CRL-V</button>`}</div></div>`;
}

// ---------- identificação do responsável (nome completo + CPF + aceite do termo), obrigatória no 1º acesso ----------
// O servidor também bloqueia (servidor/26_identidade_despachante.sql): esta tela só deixa o caminho claro. Depois de enviada, só o VTG corrige.
const cpfDigitos = (v) => String(v || "").replace(/\D/g, "").slice(0, 11);
const cpfFmt = (v) => { const d = cpfDigitos(v); let s = d.slice(0, 3); if (d.length > 3) s += "." + d.slice(3, 6); if (d.length > 6) s += "." + d.slice(6, 9); if (d.length > 9) s += "-" + d.slice(9, 11); return s; };
const cpfOk = (v) => {
  const d = cpfDigitos(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === +d[9] && dv(10) === +d[10];
};
const ERROS_IDENT = {
  cpf_invalido: "CPF inválido. Confira os números.",
  nome_invalido: "Informe o nome completo (nome e sobrenome, só letras).",
  aceite_obrigatorio: "Para continuar é preciso aceitar o termo.",
  cpf_indisponivel: "Não foi possível usar este CPF. Fale com o administrador do VTG.",
  sem_termo: "Termo indisponível no momento. Tente novamente mais tarde.",
};
function telaIdentificacao(info) {
  const t = (info && info.termo) || {};
  const r = { nome: "", cpf: "" };
  const caixa = (corpo) => { root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG"><div class="caixa" style="width:min(560px,100%)">${corpo}</div></div>`; };
  const formulario = () => {
    caixa(`<h1>Identificação do responsável</h1>
      <p class="muted">Para o controle e a responsabilidade pelo uso desta conta, informe o <b>nome completo</b> e o <b>CPF</b> da pessoa responsável. Depois de enviados, só o VTG pode corrigir.</p>
      <form id="f" autocomplete="off"><label>Nome completo</label><input name="nome" required maxlength="120" autocomplete="name" value="${esc(r.nome)}">
      <label>CPF</label><input name="cpf" required inputmode="numeric" maxlength="14" autocomplete="off" placeholder="000.000.000-00" value="${esc(r.cpf)}">
      <label>${esc(t.titulo || "Termo de responsabilidade")}${t.versao ? ` (versão ${esc(t.versao)})` : ""}</label>
      <div style="max-height:220px;overflow:auto;white-space:pre-wrap;font-size:13px;line-height:1.45;border:1px solid var(--stroke);border-radius:10px;padding:10px 12px;background:var(--card2)" tabindex="0">${esc(t.texto || "")}</div>
      <label style="display:flex;gap:8px;align-items:flex-start;color:var(--txt);margin-top:12px"><input type="checkbox" name="ok" style="width:auto;margin-top:3px"><span>Li e aceito o termo acima e declaro que os dados informados são verdadeiros.</span></label>
      <div style="margin-top:14px;display:grid;gap:8px"><button type="submit">Continuar</button><button type="button" class="sec" id="sa">Sair</button></div><div id="aviso"></div></form>`);
    const f = $("#f");
    f.cpf.oninput = () => { f.cpf.value = cpfFmt(f.cpf.value); };
    $("#sa").onclick = sair;
    f.onsubmit = (ev) => {
      ev.preventDefault();
      r.nome = f.nome.value.replace(/\s+/g, " ").trim(); r.cpf = cpfFmt(f.cpf.value);
      if (r.nome.length < 5 || !/\S+\s+\S+/.test(r.nome)) return msg($("#aviso"), ERROS_IDENT.nome_invalido);
      if (!cpfOk(r.cpf)) return msg($("#aviso"), ERROS_IDENT.cpf_invalido);
      if (!f.ok.checked) return msg($("#aviso"), ERROS_IDENT.aceite_obrigatorio);
      revisar();
    };
  };
  const revisar = () => {
    caixa(`<h1>Confira seus dados</h1><p class="muted">Depois de confirmar não será possível alterar por aqui. Só o VTG corrige.</p>
      <p><span class="muted">Nome completo</span><br><b>${esc(r.nome)}</b></p><p><span class="muted">CPF</span><br><b>${esc(r.cpf)}</b></p>
      <div style="margin-top:14px;display:grid;gap:8px"><button id="cf">Confirmar e continuar</button><button class="sec" id="vl">Voltar e corrigir</button></div><div id="aviso"></div>`);
    $("#vl").onclick = formulario;
    $("#cf").onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true; msg($("#aviso"), "");
      const { error } = await sb.rpc("despachante_identificar", { p_nome: r.nome, p_cpf: r.cpf, p_aceite: true });
      if (error) {
        const m = String(error.message || "");
        if (m.includes("ja_identificado")) return rotear();
        b.disabled = false;
        const achou = Object.keys(ERROS_IDENT).find((k) => m.includes(k));
        return msg($("#aviso"), achou ? ERROS_IDENT[achou] : "Não foi possível salvar agora. Tente novamente.");
      }
      identidade = null; rotear();
    };
  };
  formulario();
}

async function despachante(sub, arg) {
  if (!papeis.includes("despachante")) return entrarNoPortal();
  // sem identificação (nome + CPF + termo) o painel não abre; o servidor também recusa receber pacotes e aceitar vínculos
  const { data: ident, error: eIdent } = await sb.rpc("despachante_identificacao");
  if (eIdent) {
    root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG"><div class="caixa"><h1>Não foi possível continuar</h1><p class="muted">Não conseguimos verificar a identificação da sua conta agora. Tente novamente.</p>
      <div style="margin-top:14px;display:grid;gap:8px"><button id="tn">Tentar novamente</button><button class="sec" id="sa">Sair</button></div></div></div>`;
    $("#tn").onclick = rotear; $("#sa").onclick = sair; return;
  }
  if (!ident?.identificado) return telaIdentificacao(ident);
  identidade = ident;
  await Promise.all([carregarPacotes(), carregarVinculos()]);
  await carregarNaoLidas();
  const emAnd = pacotes.filter(emAberto), conc = pacotes.filter((p) => !emAberto(p));
  const pendAll = emAnd.flatMap((p) => abertas(p).map((x) => ({ ...x, p }))).sort((a, b) => new Date(b.em) - new Date(a.em));
  const nav = NAV_D.map((n) => { const m = [...n]; if (n[0] === "pendencias") m[4] = pendAll.length || ""; if (n[0] === "solicitacoes") m[4] = pendentesVinc().length || ""; if (n[0] === "financeiro") m[4] = pacotes.filter((p) => p.valor_status === "aguardando").length || ""; return m; });
  const P = (o) => portal({ nav, ...o });
  if (sub === "painel") {
    const hoje = pacotes.filter((p) => mesmoDia(p.recebido_em)), hojeOk = hoje.filter((p) => p.status === "concluido").length;
    const mes = conc.filter(RECORTES.mes[1]);
    const urg = pendAll.filter((x) => x.urgente).length, aguard = pacotes.filter((p) => p.status === "recebido").length;
    P({ ativo: "painel", titulo: "Painel do despachante", sub: "Acompanhe transferências, pacotes e pendências.", corpo: `
      ${pendentesVinc().length ? `<div class="banner" style="border-color:var(--warn)"><span class="ico">${ico("bell", 34)}</span><div class="t"><b>${pendentesVinc().length} solicitação(ões) de vínculo</b><span class="muted">Vendedores pedindo para trabalhar com você.</span></div><a class="btn" href="#/despachante/solicitacoes">Analisar</a></div>` : ""}
      ${pacotes.filter(temRespostaNova).map((p) => { const x = (p.pendencias || []).find((y) => y.resposta_nova), r = (x.respostas || []).at(-1); return `<div class="banner" style="border-color:var(--ok)"><span class="ico">${ico("bell", 34)}</span><div class="t"><b>Resposta nova · ${esc(titPacote(p))} ${esc(p.ficha?.veiculo?.placa || "")}</b><span class="muted">“${esc(r?.texto || "")}” · sobre: ${esc(x.texto)}</span></div><a class="btn" href="#/despachante/pacote/${p.token}">Ver resposta</a></div>`; }).join("")}
      ${cartaoCodigo()}
      <div class="banner"><span class="ico">${ico("box", 34)}</span><div class="t"><b>Fila de pacotes</b><span class="muted">Pacotes recebidos e documentação pendente.</span></div><a class="btn" href="#/despachante/fila">Ver fila completa</a></div>
      <div class="kpis">
        ${caixaPainel("Pacotes hoje", hoje.length, `${hojeOk} completos`, "fila/hoje", hoje.some(emAberto), "ok")}
        ${caixaPainel("Em andamento", emAnd.length, `${aguard} aguardando conferência`, "andamento", emAnd.length)}
        ${caixaPainel("Pendências", pendAll.length, `${urg} urgentes`, "pendencias", pendAll.length, urg ? "bad" : "")}
        ${caixaPainel("Concluídas no mês", mes.length, `${conc.length} no total`, mes.length ? "concluidas/mes" : "concluidas", conc.length)}</div>
      ${resumoPainel(conc)}
      <div class="cards3">
        <div class="cartao"><div class="cab"><h2>Pendências recentes</h2><a href="#/despachante/pendencias">Ver todas →</a></div>${pendAll.slice(0, 4).map((x) => `<a class="item" style="color:inherit;text-decoration:none" href="#/despachante/pacote/${x.p.token}"><span class="dot ${x.urgente ? "r" : "a"}"></span><b>${esc(titPacote(x.p))}</b><span class="muted" style="flex:1">${esc(x.texto)}</span>${x.resposta_nova ? seloNova : ""}<span class="muted small">${dt(x.em, { timeStyle: "short" })}</span></a>`).join("") || '<p class="muted">Nenhuma pendência aberta.</p>'}</div>
        <div class="cartao"><div class="cab"><h2>Nova cobrança</h2><a href="#/despachante/financeiro">Ver financeiro →</a></div><p class="muted">Envie o valor do serviço e taxas para aprovação do vendedor. ${todosLancamentos("aguardando").length} aguardando resposta.</p><button class="sec" id="nc">Nova cobrança</button></div>
        <div class="cartao"><div class="cab"><h2>Checklist</h2></div><p class="muted">Conferir documentos e etapas da transferência.</p><button class="sec" id="ck">Abrir checklist</button> <a class="btn sec" href="#/despachante/documentos">Ver documentos</a></div></div>
      <div class="cartao"><div class="cab"><h2>Pacotes em andamento <span class="pill">${emAnd.length} processos</span></h2><a href="#/despachante/andamento">Ver todos →</a></div>
        <div class="pacotes">${emAnd.slice(0, 3).map(cartaoPacote).join("") || '<p class="muted">Nenhum pacote em andamento. Em “Fila de pacotes”, cole o link recebido do vendedor.</p>'}</div></div>` });
    ligarCodigo();
    $("#nc").onclick = novaCobranca;
    $("#ck").onclick = () => modal(`<h2>Checklist da transferência</h2><ul style="line-height:1.9;padding-left:18px"><li>CNH do vendedor e do comprador</li><li>Comprovante de endereço do comprador</li><li>CRV / ATPV-e assinado</li><li>Dados do veículo conferidos (placa, chassi, Renavam)</li><li>Débitos e multas verificados</li><li>Vistoria, quando exigida</li><li>Taxas e comprovantes de pagamento</li><li>Protocolo registrado</li></ul>`);
    return;
  }
  if (sub === "fila" || sub === "andamento" || sub === "concluidas") {
    const recorte = RECORTES[arg];
    const lista = (sub === "fila" ? pacotes.filter(emAberto) : sub === "andamento" ? emAnd : conc).filter(recorte ? recorte[1] : () => true);
    const tit = { fila: "Fila de pacotes", andamento: "Em andamento", concluidas: "Transferências concluídas" }[sub];
    P({ ativo: sub, titulo: tit, sub: `${lista.length} pacote(s)${recorte ? " · " + recorte[0] : ""}`, corpo: `
      ${recorte ? `<p style="margin-top:0"><a href="#/despachante/${sub}">← Ver todos</a></p>` : ""}
      ${sub === "fila" ? `<div class="cartao" style="margin-bottom:16px"><h2>Receber pacote</h2><p class="muted small">Cole o link ou o código enviado pelo vendedor.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><input id="lk" style="flex:1;min-width:220px" placeholder="https://…?d=… ou código"><button id="rc">Receber</button></div><div id="aviso"></div></div>` : ""}
      <div class="pacotes">${lista.map(cartaoPacote).join("") || '<div class="cartao muted">Nada por aqui ainda.</div>'}</div>` });
    if (sub === "fila") { $("#rc").onclick = () => receber($("#lk").value); try { const t = sessionStorage.getItem("giro_pacote"); if (t) { $("#lk").value = t; sessionStorage.removeItem("giro_pacote"); } } catch {} }
    return;
  }
  if (sub === "pendencias") {
    P({ ativo: "pendencias", titulo: "Pendências", sub: `${pendAll.length} em aberto`, corpo: `<div class="cartao">${pendAll.map((x) => `<a class="item" style="color:inherit;text-decoration:none" href="#/despachante/pacote/${x.p.token}"><span class="dot ${x.urgente ? "r" : "a"}"></span><b>${esc(titPacote(x.p))}</b><span class="muted">${esc(x.p.ficha?.veiculo?.placa || "")}</span><span style="flex:1">${esc(x.texto)}${(x.respostas || []).length ? `<br><span class="muted small">Vendedor: ${esc(x.respostas.at(-1).texto)}</span>` : ""}</span>${x.resposta_nova ? seloNova : ""}<span class="muted small">${dt(x.em)}</span></a>`).join("") || '<p class="muted">Nenhuma pendência aberta.</p>'}</div>` });
    return;
  }
  if (sub === "solicitacoes") return paginaSolicitacoes(P);
  if (sub === "financeiro" || sub === "cobrancas") return paginaFinanceiro(P);
  if (sub === "documentos") return paginaDocumentos(P);
  if (sub === "relatorios") return paginaRelatorios(P);
  if (sub === "historico") return paginaHistorico(P);
  if (sub === "clientes") return paginaClientes(P);
  if (sub === "chat") return paginaChat(arg, P);
  if (sub === "pacote") return paginaPacote(arg, P);
  if (sub === "perfil") return paginaPerfil(P);
  const t = (NAV_D.find((n) => n[0] === sub) || [0, "Em breve"])[1];
  P({ ativo: sub, titulo: t, sub: "Em breve", corpo: '<div class="cartao"><h2>Em breve</h2><p class="muted">Esta área entra nas próximas etapas.</p></div>' });
}

async function receber(texto) {
  const aviso = $("#aviso"); const m = String(texto || "").match(/[0-9a-f]{32}/i);
  if (!m) return msg(aviso, "Não encontrei o código do pacote. Cole o link completo recebido.");
  const { error } = await sb.rpc("receber_pacote", { p_token: m[0] });
  if (error) {
    const e = error.message || "";
    return msg(aviso, /expirado/.test(e) ? "O link expirou. Peça um novo ao vendedor." : /revogado/.test(e) ? "O vendedor cancelou este link." : /ja_recebido/.test(e) ? "Este pacote já foi recebido por outro despachante." : /nao_encontrado/.test(e) ? "Pacote não encontrado." : /sem_permissao/.test(e) ? "Esta conta não tem perfil de despachante." : "Não foi possível receber agora.");
  }
  location.hash = "#/despachante/pacote/" + m[0].toLowerCase(); rotear();
}

async function anexarDocumento(token, nome, arq, aviso) {
  if (!arq) return msg(aviso, "Escolha o arquivo.");
  const ext = (arq.name.split(".").pop() || "").toLowerCase();
  if (!["pdf", "jpg", "jpeg", "png"].includes(ext)) return msg(aviso, "Use PDF, JPG ou PNG.");
  if (arq.size > 10 * 1024 * 1024) return msg(aviso, "O arquivo passa de 10 MB.");
  const caminho = `${user.id}/despachante/${token}/${Date.now()}.${ext}`;
  const { error: eu } = await sb.storage.from("perfil").upload(caminho, arq, { contentType: arq.type || (ext === "pdf" ? "application/pdf" : "image/jpeg") });
  if (eu) return msg(aviso, "Não foi possível enviar o arquivo agora.");
  const { error } = await sb.rpc("adicionar_documento_pacote", { p_token: token, p_nome: nome, p_arquivo: caminho, p_tipo: ext });
  if (error) { await sb.storage.from("perfil").remove([caminho]); return msg(aviso, "Não foi possível registrar o documento."); }
  return true;
}
// CRL-V: o VTG não emite o documento; só recebe o arquivo, que o vendedor baixa pelo app.
function anexarCrlv(p) {
  const ja = (p.docs_despachante || []).filter((x) => x.nome === "CRLV").at(-1);
  const d = modal(`<h2>Anexar CRL-V</h2><p class="muted">${esc(titPacote(p))}. O vendedor baixa o arquivo pelo app do VTG.</p>
    ${ja ? `<p class="small" style="color:var(--ok)">CRL-V já anexado em ${dt(ja.em)}.</p>` : ""}
    <label for="cf">Arquivo do CRL-V (PDF, JPG ou PNG, até 10 MB)</label><input id="cf" type="file" accept="application/pdf,image/jpeg,image/png">
    <button id="ca" style="width:100%;margin-top:10px">Anexar CRL-V</button><div id="cav"></div>`);
  $("#ca", d).onclick = async (e) => {
    const botao = e.currentTarget; botao.disabled = true;
    if (await anexarDocumento(p.token, "CRLV", $("#cf", d).files[0], $("#cav", d))) { d.close(); d.remove(); rotear(); } else botao.disabled = false;
  };
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-crlv]"), p = b && pacotes.find((x) => x.token === b.dataset.crlv);
  if (p) anexarCrlv(p);
});
// Uma tela só para o andamento: o que já foi feito e o próximo passo. A vistoria pode ser pulada quando não é exigida.
const PASSOS = {
  recebido: ["Documentos recebidos"],
  conferido: ["Documentos conferidos", "Confirmar conferência", ["recebido"]],
  vistoria: ["Vistoria (quando exigida)", "Vistoria feita", ["conferido"]],
  protocolado: ["Protocolo no Detran", "Protocolado", ["conferido", "vistoria"]],
  concluido: ["Transferência concluída", "Concluir", ["protocolado"]],
};
function etapasDe(p) {
  const idx = STATUS.findIndex((s) => s[0] === p.status), hist = p.historico || [];
  return STATUS.map(([id], k) => {
    const feito = k <= idx && (id !== "vistoria" || p.status === "vistoria" || hist.some((h) => h.status === "vistoria"));
    const em = id === "recebido" ? p.recebido_em : id === "concluido" ? p.concluido_em : hist.find((h) => h.status === id && h.por !== "Vendedor")?.em;
    const notas = hist.filter((h) => h.status === id && h.nota && h.por !== "Vendedor").map((h) => h.nota);
    return { id, nome: PASSOS[id][0], feito, pulado: !feito && k < idx, em: feito ? em : "", notas };
  });
}
function listaPassos(p) {
  return `<ol class="passos">${etapasDe(p).map(({ id, nome, feito, pulado, em }) => {
    const [, acao, depoisDe] = PASSOS[id];
    return `<li class="passo${feito ? " feito" : ""}"><span class="c">${feito ? "✓" : pulado ? "–" : ""}</span><span class="nome">${nome}</span>${feito && em ? `<span class="quando">${dt(em)}</span>` : pulado ? '<span class="quando">não exigida</span>' : ""}${depoisDe?.includes(p.status) ? `<button class="sm" data-passo="${id}">${acao}</button>` : ""}</li>`;
  }).join("")}</ol>`;
}

// Dados do pacote em duas caixas: o veículo e as pessoas (o negócio vira uma linha). Só aparece o que está preenchido.
function resumoFicha(f) {
  const v = f.veiculo || {}, n = f.negocio || {};
  const cheios = (pares) => pares.filter(([, x]) => String(x ?? "").trim() !== "");
  const campos = (pares) => cheios(pares).map(([r, x]) => `<div><span>${r}</span><b>${esc(x)}</b></div>`).join("");
  const linha = (itens) => `<div class="linha">${itens.map((x) => `<span>${esc(x)}</span>`).join("")}</div>`;
  const pessoa = (papel, d, vazio) => {
    const dados = cheios([["CPF ", d.cpf], ["Tel. ", d.telefone], ["", d.cidade]]).map(([r, x]) => r + x);
    return `<div class="pessoa"><span class="papel">${papel}</span>${d.nome ? `<b>${esc(d.nome)}</b>` : ""}${dados.length ? linha(dados) : ""}${d.nome || dados.length ? "" : `<div class="muted">${vazio}</div>`}</div>`;
  };
  const negocio = [brl(n.valor), n.data ? dia(n.data) : "", n.pagamento].filter(Boolean);
  return `<div class="ficha">
    <div class="cartao"><h2>Veículo</h2>
      <div class="veic">${v.placa ? `<span class="placa">${esc(v.placa)}</span>` : ""}<div><b>${esc([v.marca, v.modelo].filter(Boolean).join(" ") || "Veículo")}</b>${v.versao ? `<span class="muted small">${esc(v.versao)}</span>` : ""}</div></div>
      <div class="campos">${campos([["Ano", v.ano], ["Cor", v.cor], ["Combustível", v.combustivel], ["Câmbio", v.cambio], ["Km", v.km ? Number(v.km).toLocaleString("pt-BR") : ""], ["Município / UF", v.municipio]])}</div>
      <div class="campos">${campos([["Chassi", v.chassi], ["Renavam", v.renavam], ["Motor", v.motor]])}</div></div>
    <div class="cartao"><h2>Proprietário e comprador</h2>${pessoa("Proprietário atual (vendedor)", f.proprietario || {}, "Não informado.")}${pessoa("Comprador", f.comprador || {}, "Ainda não informado.")}${negocio.length ? `<div class="pessoa"><span class="papel">Negócio</span>${linha(negocio)}</div>` : ""}</div></div>`;
}

// "Imprimir" no processo: relatório em PDF no padrão do recibo, com etapas, datas, documentos e valores
async function emitirRelatorio(p) {
  const d = modal(`<h2>${esc(TITULO_RELATORIO)}</h2><div id="relc"><p class="muted">Montando o relatório…</p></div>`);
  d.style.maxWidth = "640px";
  try {
    const minha = await baixarLogo(), logos = await carregarLogos(minha);
    const f = p.ficha || {}, v = f.veiculo || {}, concluido = !emAberto(p), dataHora = (x) => (x ? dt(x) : "—");
    const pessoa = (papel, x = {}) => ({ papel, linhas: [x.nome || "Não informado", x.cpf ? "CPF " + x.cpf : "", x.telefone ? "Tel. " + x.telefone : "", x.cidade || ""].filter(Boolean) });
    const tabelas = [{ titulo: "Andamento", colunas: [{ nome: "Etapa", peso: 36 }, { nome: "Data", peso: 22 }, { nome: "Observação", peso: 42 }],
      linhas: etapasDe(p).map((e) => [e.nome, e.feito ? dataHora(e.em) : e.pulado ? "Não exigida" : "Pendente", e.notas.join(" · ") || "—"]) }];
    const enviados = docsVendedor(p);
    if (enviados.length) tabelas.push({ titulo: "Documentos enviados pelo vendedor", colunas: [{ nome: "Documento", peso: 66 }, { nome: "Conferido em", peso: 34 }],
      linhas: enviados.map((x) => [x.nome, conferidoEm(p, x) ? dt(conferidoEm(p, x)) : "Não conferido"]) });
    const entregues = p.docs_despachante || [];
    tabelas.push({ titulo: "Documentos entregues pelo despachante", colunas: [{ nome: "Documento", peso: 54 }, { nome: "Formato", peso: 14 }, { nome: "Entregue em", peso: 32 }],
      linhas: entregues.length ? entregues.map((x) => [x.nome, (x.tipo || "").toUpperCase(), dataHora(x.em)]) : [["Nenhum documento entregue até agora.", "", ""]] });
    // com a transferência concluída, pendência não entra mais
    if (!concluido && (p.pendencias || []).length) tabelas.push({ titulo: "Pendências", colunas: [{ nome: "Descrição", peso: 62 }, { nome: "Aberta em", peso: 22 }, { nome: "Situação", peso: 16 }],
      linhas: p.pendencias.map((x) => [x.texto, dataHora(x.em), x.aberta ? "Em aberto" : "Resolvida"]) });
    if (lancamentos(p).length) tabelas.push({ titulo: "Valores do serviço", total: reais(totalDe(p)), colunas: [{ nome: "Descrição", peso: 46 }, { nome: "Situação", peso: 36 }, { nome: "Valor", peso: 18, direita: true }],
      linhas: lancamentos(p).map((i) => { const pago = pagamentoDe(p, i); return [i.descricao || "Serviço de despachante", pago ? "Pago em " + dia(pago.pago_em) : (SIT_VALOR[i.status] || ["", i.status || ""])[1], reais(i.valor)]; }) });
    const folhas = desenharRelatorio({
      logos, emissor: escritorio || {}, responsavel: { nome: identidade?.nome }, placa: v.placa || "",
      emissao: new Date().toLocaleDateString("pt-BR", { timeZone: "America/Bahia" }),
      situacao: stRot(p.status), situacaoDetalhe: concluido ? (p.concluido_em ? "em " + dia(p.concluido_em) : "") : prazoDe(p) ? "Prazo: " + diaPrazo(p) : "Sem prazo definido",
      veiculo: [["Placa", v.placa], ["Marca e modelo", [v.marca, v.modelo].filter(Boolean).join(" ")], ["Versão", v.versao], ["Ano", v.ano], ["Cor", v.cor], ["Município / UF", v.municipio], ["Renavam", v.renavam], ["Chassi", v.chassi], ["Recebido em", p.recebido_em ? dia(p.recebido_em) : ""]],
      pessoas: [pessoa("Proprietário atual (vendedor)", f.proprietario), pessoa("Comprador", f.comprador)],
      tabelas,
    }, () => document.createElement("canvas"));
    const jpegs = folhas.map((c) => Uint8Array.from(atob(c.toDataURL("image/jpeg", 0.92).split(",")[1]), (x) => x.charCodeAt(0)));
    const nomeDoc = TITULO_RELATORIO + (v.placa ? " - " + v.placa : "");
    const url = URL.createObjectURL(new File([pdfDeFolhas(jpegs, nomeDoc)], nomeDoc + ".pdf", { type: "application/pdf" }));
    d.addEventListener("close", () => setTimeout(() => URL.revokeObjectURL(url), 60000));
    $("#relc", d).innerHTML = `<img class="recibo-previa" src="${folhas[0].toDataURL("image/jpeg", 0.8)}" alt="Prévia do relatório">
      <p class="muted small" style="text-align:center">${folhas.length > 1 ? folhas.length + " páginas" : "1 página"}</p>
      <div class="acoes-recibo"><a class="btn sec" href="${url}" target="_blank" rel="noopener">Abrir / imprimir</a><a class="btn sec" href="${url}" download="${esc(nomeDoc)}.pdf">Baixar PDF</a></div>`;
  } catch (erro) {
    console.error(erro);
    $("#relc", d).innerHTML = '<p class="msg err">Não foi possível montar o relatório agora. Tente de novo.</p>';
  }
}

async function paginaPacote(token, P) {
  const p = pacotes.find((x) => x.token === token);
  if (!p) return P({ ativo: "fila", titulo: "Pacote", sub: "", corpo: '<div class="cartao"><h2>Pacote não encontrado</h2><p class="muted">Ele pode ter sido cancelado pelo vendedor.</p><a class="btn" href="#/despachante/fila">Voltar à fila</a></div>' });
  marcarVisto(token);
  let fotos = [], url = {};
  if ((p.fotos || []).length) {
    url = await urlsAssinadas(p.fotos);
    fotos = p.fotos.filter((c) => !c.includes("/docs/")).map((c) => url[c]).filter(Boolean);
  }
  const docs = docsVendedor(p).map((d) => ({ ...d, url: url[d.arquivo] }));
  const meusDocs = p.docs_despachante || [], urlMeus = await urlsAssinadas(meusDocs.map((d) => d.arquivo));
  const f = p.ficha || {}, pend = p.pendencias || [], concluido = !emAberto(p);
  P({ ativo: concluido ? "concluidas" : "fila", titulo: procRot(p), sub: `Recebido em ${dt(p.recebido_em)} · vendedor ${vendedorNome(p)}`, corpo: `
    <div class="cartao" style="margin-bottom:14px"><div class="cab"><h2>Andamento</h2><div style="display:flex;gap:8px"><button class="sec sm noprint" id="pr">Imprimir</button><button class="sec sm noprint" id="cp">Copiar dados</button></div></div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span class="badge-st ${stCor(p.status)}">${stRot(p.status)}</span>${seloPrazo(p)}</div>
      ${concluido ? "" : `<div class="campo-prazo acoes${prazoDe(p) ? "" : " falta"}"><div><label for="prazo">Prazo${prazoDe(p) ? "" : " · preencha para avançar"}</label><div style="display:flex;gap:8px"><input id="prazo" type="date" value="${prazoDe(p)}"><button class="sec" id="spz">Salvar prazo</button></div></div>
        <div style="flex:1;min-width:220px"><label for="nota">Observação (opcional, vai junto com a próxima etapa)</label><input id="nota" maxlength="200" placeholder="Ex.: documentos conferidos"></div></div>`}
      ${listaPassos(p)}
      ${concluido ? `<button data-crlv="${p.token}" class="noprint">Anexar CRL-V</button>` : '<p class="dica-falta" id="falta" role="status"></p>'}<div id="aviso"></div></div>
    ${docs.length ? `<div class="cartao" style="margin-bottom:14px"><div class="cab"><h2>Documentos enviados pelo vendedor</h2><span class="muted small">${docs.length - faltamConferir(p)} de ${docs.length} conferido(s)</span></div>${docs.map((d, i) => { const em = conferidoEm(p, d); return `<div class="item quebra"><span class="dot ${em ? "g" : "a"}"></span><span style="flex:1;min-width:180px;overflow-wrap:anywhere">${esc(d.nome)}${em ? `<div class="muted small">Conferido em ${dt(em)}</div>` : ""}</span>${d.url ? `<a class="btn sec sm" href="${esc(d.url)}" target="_blank" rel="noopener">Abrir ${esc((d.tipo || "").toUpperCase())}</a>` : '<span class="muted small">arquivo indisponível</span>'}${concluido ? "" : `<button class="${em ? "sec" : "ok"} sm noprint" data-conf="${i}">${em ? "Desfazer" : "Marcar como conferido"}</button>`}</div>`; }).join("")}<div id="avdoc"></div></div>` : ""}
    <div class="cartao noprint" style="margin-bottom:14px"><div class="cab"><h2>Valores do serviço</h2>${lancamentos(p).length ? `<span class="muted">Total: <b>${reais(totalDe(p))}</b></span>` : ""}</div>
      ${blocoLancamentos(p)}
      ${p.status === "concluido" ? "" : camposValor(lancamentos(p).length ? "Adicionar valor" : "Enviar para aprovação")}</div>
    ${concluido ? "" : `<div class="cartao" style="margin-bottom:14px"><div class="cab"><h2>Pendências (${abertas(p).length} em aberto)</h2></div>
      ${pend.map((x) => `<div class="item"><span class="dot ${x.aberta ? (x.urgente ? "r" : "a") : "g"}"></span><span style="flex:1;${x.aberta ? "" : "text-decoration:line-through;opacity:.6"}">${esc(x.texto)}</span>${x.resposta_nova ? seloNova : ""}<span class="muted small">${dt(x.em)}</span>${x.aberta ? `<button class="ok sm" data-res="${esc(x.id)}">Resolver</button>` : ""}</div>${(x.respostas || []).map((r) => `<div style="margin:0 0 8px 19px;padding:8px 12px;background:var(--card2);border-radius:10px;font-size:14px;overflow-wrap:anywhere"><b>Vendedor:</b> ${esc(r.texto)} <span class="muted small">${dt(r.em)}</span></div>`).join("")}`).join("") || '<p class="muted">Nenhuma pendência.</p>'}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><input id="pt" style="flex:1;min-width:200px" maxlength="300" placeholder="Nova pendência (ex.: comprador sem comprovante de endereço)"><label style="display:flex;align-items:center;gap:6px;margin:0"><input type="checkbox" id="pu" style="width:auto"> urgente</label><button id="pa">Adicionar</button></div></div>`}
    <div class="cartao" style="margin-bottom:14px"><div class="cab"><h2>Documentos do despachante</h2></div>
      <p class="muted small" style="margin-top:0">Anexe aqui o que o vendedor precisa receber, como o CRLV novo. Ele baixa pelo app do VTG.</p>
      ${meusDocs.map((d) => `<div class="item"><span class="dot g"></span><span style="flex:1">${esc(d.nome)} <span class="muted small">${esc((d.tipo || "").toUpperCase())} · ${dt(d.em)}</span></span>${urlMeus[d.arquivo] ? `<a class="btn sec sm" href="${esc(urlMeus[d.arquivo])}" target="_blank" rel="noopener">Abrir</a>` : ""}<button class="sec sm" data-rdoc="${esc(d.id)}">Remover</button></div>`).join("") || '<p class="muted">Nenhum documento anexado.</p>'}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;align-items:end">
        <div><label style="margin-top:0">Tipo</label><select id="dt"><option>CRLV</option><option>CRV / ATPV-e</option><option>Comprovante de pagamento</option><option>Vistoria</option><option>Protocolo</option><option>Outro</option></select></div>
        <div style="flex:1;min-width:200px"><label style="margin-top:0">Arquivo (PDF, JPG ou PNG, até 10 MB)</label><input id="df" type="file" accept="application/pdf,image/jpeg,image/png"></div>
        <button id="da">Anexar</button></div></div>
    ${resumoFicha(f)}
    ${fotos.length ? `<div class="cartao" style="margin-bottom:14px"><h2>Fotos</h2><div class="fotos">${fotos.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Foto ${i + 1}" loading="lazy"></a>`).join("")}</div></div>` : ""}
    <div class="cartao"><h2>Histórico</h2>${[...(p.historico || [])].reverse().map((h) => `<div class="item"><span class="dot g"></span><b>${esc(stRot(h.status))}</b><span style="flex:1" class="muted">${esc(h.nota || "")}</span><span class="muted small">${dt(h.em)} · ${esc(h.por || "")}</span></div>`).join("") || '<p class="muted">Sem registros.</p>'}</div>` });
  const rec = async (fn, args) => { const { error } = await sb.rpc(fn, { p_token: token, ...args }); if (error) return msg($("#aviso"), /valor_nao_aprovado/.test(error.message || "") ? "O vendedor ainda não aprovou o valor do serviço." : /documentos_nao_conferidos/.test(error.message || "") ? "Confira todos os documentos do vendedor antes de avançar." : "Não foi possível salvar agora."); rotear(); };
  ligarPagamentos(p);
  if ($("#ve")) $("#ve").onclick = async () => { if (await enviarValor(token, $("#vv").value, $("#vd").value, $("#avval"))) rotear(); };
  if (!concluido) {
    // para avançar: documentos do vendedor conferidos, prazo preenchido (pode ser na hora) e valor aprovado pelo vendedor
    const bloqueio = () => {
      const docsPend = faltamConferir(p);
      const falta = [docsPend ? `conferir ${docsPend} documento(s) do vendedor` : "", prazoDe(p) || $("#prazo").value ? "" : "preencher o prazo", precisaOk(p) ? "o vendedor aprovar o valor do serviço" : ""].filter(Boolean);
      $("#falta").textContent = falta.length ? "Para avançar, falta " + (falta.length > 1 ? falta.slice(0, -1).join(", ") + " e " : "") + falta.at(-1) + "." : "";
      document.querySelectorAll("[data-passo]").forEach((b) => (b.disabled = falta.length > 0));
    };
    $("#prazo").oninput = bloqueio;
    bloqueio();
    document.querySelectorAll("[data-passo]").forEach((b) => (b.onclick = () => rec("atualizar_pacote", { p_status: b.dataset.passo, p_nota: $("#nota").value || null, p_prazo: $("#prazo").value || null })));
    $("#spz").onclick = () => $("#prazo").value ? rec("atualizar_pacote", { p_prazo: $("#prazo").value }) : msg($("#aviso"), "Escolha uma data.");
  }
  if ($("#pa")) $("#pa").onclick = async (ev) => {
    if (!$("#pt").value.trim()) return msg($("#aviso"), "Descreva a pendência.");
    const botao = ev.currentTarget; botao.disabled = true;
    const { data, error } = await sb.rpc("adicionar_pendencia", { p_token: token, p_texto: $("#pt").value, p_urgente: $("#pu").checked });
    if (error) { botao.disabled = false; return msg($("#aviso"), "Não foi possível salvar agora."); }
    const nova = (data?.pendencias || []).at(-1);   // avisa o celular do vendedor; a pendência já está salva
    if (nova) sb.functions.invoke("enviar-push", { body: { envio_token: token, pendencia_id: nova.id } }).catch(() => {});
    rotear();
  };
  document.querySelectorAll("[data-conf]").forEach((b) => (b.onclick = async () => {
    const d = docs[+b.dataset.conf]; b.disabled = true;
    const { data, error } = await sb.rpc("conferir_documento", { p_token: token, p_arquivo: d.arquivo, p_conferido: !conferidoEm(p, d) });
    if (error) { b.disabled = false; return msg($("#avdoc"), "Não foi possível salvar agora."); }
    p.docs_conferidos = data?.docs_conferidos || {};
    rotear();
  }));
  $("#da").onclick = async () => { if (await anexarDocumento(token, $("#dt").value, $("#df").files[0], $("#aviso"))) rotear(); };
  document.querySelectorAll("[data-rdoc]").forEach((b) => (b.onclick = () => rec("remover_documento_pacote", { p_id: b.dataset.rdoc })));
  document.querySelectorAll("[data-res]").forEach((b) => (b.onclick = () => rec("resolver_pendencia", { p_id: b.dataset.res })));
  if (temRespostaNova(p)) sb.rpc("marcar_respostas_vistas", { p_token: token }).then(({ error }) => { if (!error) { (p.pendencias || []).forEach((x) => { x.resposta_nova = false; }); pintarAlertas(); } }, () => {});   // já está na tela: deixa de ser nova
  $("#pr").onclick = () => emitirRelatorio(p);
  ligarCopiar(f);
}

// ---------- histórico de proprietários (só empresa aprovada pelo VTG; o servidor confere tudo de novo) ----------
const FINALIDADES_HIST = [["compra_venda", "Avaliar a compra ou a venda do veículo"], ["transferencia", "Conferir uma transferência em andamento"],
  ["fraude", "Prevenir fraude"], ["judicial", "Exercer um direito em processo"]];
let ultimoHistorico = null;   // só na memória: o resultado não é guardado em lugar nenhum
let pedidoHistorico = null;   // o mesmo pedido repetido (sem resposta) não cobra de novo
async function chamarHistorico(corpo) {
  const { data, error } = await sb.functions.invoke("historico-proprietarios", { body: corpo });
  if (!error) return data;
  let j = null;
  try { j = await error.context.json(); } catch { /* sem resposta legível */ }
  throw Object.assign(new Error(j?.codigo ? j.message : "Não foi possível consultar agora. Tente mais tarde."), { respondeu: !!j?.codigo });
}
function resultadoHistorico(r) {
  if (!r) return "";
  const linhas = r.registros.map((x) => `<tr><td>${esc(x.data ? x.data.slice(0, 10) : x.ano || "Sem data")}</td><td>${esc([x.municipio, x.uf].filter(Boolean).join(" / "))}</td>
    <td>${esc(x.nome || (x.tipo === "empresa" ? "Empresa" : "Pessoa física"))}</td><td>${esc(x.documento || "")}</td></tr>`).join("");
  return `<div class="cartao" style="margin-top:14px"><h2>Placa ${esc(r.placa)}${r.veiculo ? " · " + esc(r.veiculo) : ""}</h2>
    ${linhas ? `<div style="overflow:auto"><table class="tabela"><tr><th>Data</th><th>Cidade</th><th>Proprietário</th><th>Documento</th></tr>${linhas}</table></div>` : '<p>Nada consta.</p>'}
    <p class="muted small">Consultado em ${esc(dt(r.consultado_em))}. Só nesta tela: não fica salvo e não pode ser repassado. ${esc(r.aviso || "")}</p></div>`;
}
async function paginaHistorico(P) {
  const aqui = () => location.hash.startsWith("#/despachante/historico");
  const pintar = (corpo) => P({ ativo: "historico", titulo: "Histórico de proprietários", sub: "Quem já teve o veículo registrado. Só para empresas aprovadas.", corpo });
  const aviso1 = (t) => pintar(`<div class="cartao" style="max-width:620px">${esc(t)}</div>`);
  aviso1("Carregando…");
  let s;
  try { s = await chamarHistorico({ acao: "situacao" }); }
  catch (e) { if (aqui()) aviso1(e.respondeu ? e.message : "Ainda não disponível."); return; }
  if (aqui()) telaHistorico(s, pintar, aviso1);
}
function telaHistorico(s, pintar, aviso1) {
  const e = s.empresa, motivo = e?.motivo ? " " + e.motivo : "";
  if (!s.disponivel) return aviso1("A consulta de histórico ainda não está disponível.");
  if (e?.situacao === "pendente") return aviso1("O cadastro da sua empresa está em análise. Você será liberado depois da conferência.");
  if (e?.situacao === "suspensa") return aviso1("O acesso desta empresa está suspenso." + motivo + " Fale com o VTG.");

  if (!e || e.situacao === "recusada" || !s.aceitou_vigente) {   // cadastro, correção ou termo novo
    pintar(`<div class="cartao" style="max-width:620px"><h2>Cadastro da empresa</h2>
      ${e?.situacao === "recusada" ? `<div class="msg err">Cadastro recusado.${esc(motivo)}</div>` : ""}
      <form id="hc"><label>CNPJ</label><input name="cnpj" required maxlength="18" autocomplete="off" value="${esc(e?.cnpj || "")}">
      <label>Razão social</label><input name="razao" required minlength="2" maxlength="160" value="${esc(e?.razao_social || "")}">
      <label>${esc(s.termo.titulo)}</label><div class="small" style="white-space:pre-wrap;max-height:260px;overflow:auto;border:1px solid var(--stroke);border-radius:10px;padding:10px 12px">${esc(s.termo.texto)}</div>
      <label style="display:flex;gap:8px;align-items:flex-start;color:var(--txt)"><input type="checkbox" name="aceite" required style="width:auto">Li e aceito o termo em nome da empresa.</label>
      <div style="margin-top:14px"><button type="submit">Enviar cadastro</button></div><div id="ah"></div></form></div>`);
    $("#hc").onsubmit = async (ev) => {
      ev.preventDefault();
      const f = ev.target, bt = f.querySelector("button");
      const cnpj = f.cnpj.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (cnpj.length !== 14) return msg($("#ah"), "O CNPJ tem 14 caracteres.");
      bt.disabled = true; msg($("#ah"), "");
      try {
        const novo = await chamarHistorico({ acao: "cadastrar", cnpj, razao_social: f.razao.value.trim(), aceite: true, termo_versao: s.termo.versao });
        telaHistorico(novo, pintar, aviso1);
      } catch (err) { msg($("#ah"), err.message); bt.disabled = false; }
    };
    return;
  }

  pintar(`<div class="cartao" style="max-width:620px"><h2>Consultar</h2>
    <p class="muted small" style="margin-top:0">${esc(e.razao_social)}. Até ${esc(s.limite_dia)} consultas em 24 horas; cada uma tem custo e fica registrada.</p>
    <form id="hq"><label>Placa</label><input name="placa" required maxlength="8" autocomplete="off" style="text-transform:uppercase">
    <label>Para que você vai usar</label><select name="finalidade" required><option value="">Escolha a finalidade</option>${FINALIDADES_HIST.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join("")}</select>
    <div style="margin-top:14px"><button type="submit">Consultar</button></div><div id="ah"></div></form></div><div id="hr">${resultadoHistorico(ultimoHistorico)}</div>`);
  $("#hq").onsubmit = async (ev) => {
    ev.preventDefault();
    const f = ev.target, bt = f.querySelector("button");
    const placa = f.placa.value.toUpperCase().replace(/[^A-Z0-9]/g, ""), finalidade = f.finalidade.value;
    if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(placa)) return msg($("#ah"), "Placa inválida.");
    if (!confirm(`Consultar o histórico de proprietários da placa ${placa}? A consulta tem custo.`)) return;
    if (pedidoHistorico?.de !== placa + finalidade) pedidoHistorico = { de: placa + finalidade, id: crypto.randomUUID() };
    bt.disabled = true; bt.textContent = "Consultando…"; msg($("#ah"), "");
    try {
      ultimoHistorico = await chamarHistorico({ acao: "consultar", placa, finalidade, pedido: pedidoHistorico.id });
      pedidoHistorico = null;
      if (f.isConnected) $("#hr").innerHTML = resultadoHistorico(ultimoHistorico);
    } catch (err) {
      if (err.respondeu) pedidoHistorico = null;
      if (f.isConnected) msg($("#ah"), err.message);
    }
    bt.disabled = false; bt.textContent = "Consultar";
  };
}

function paginaPerfil(P) {
  const e = escritorio || {};
  const resp = identidade ? `<div class="cartao" style="max-width:520px;margin-bottom:16px"><h2>Responsável pela conta</h2>
    <p><span class="muted">Nome completo</span><br><b>${esc(identidade.nome || "")}</b></p><p><span class="muted">CPF</span><br><b>${esc(identidade.cpf_mascarado || "")}</b></p>
    <p class="muted small">Informado${identidade.aceite_em ? " em " + esc(dt(identidade.aceite_em)) : ""}, com o aceite do termo de responsabilidade. Para corrigir, fale com o VTG.</p></div>` : "";
  const marca = `<div class="cartao" style="max-width:520px;margin-bottom:16px"><h2>Logo</h2>
    <p class="muted small" style="margin-top:0">Sai no alto dos seus recibos e é a mesma do app VTG. Envie só a logomarca, em PNG ou JPG: foto de rosto não. Sem logo, saem as iniciais.</p>
    <div class="logo-previa" id="lv"></div><input type="file" id="lf" accept="image/png,image/jpeg" hidden>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" id="le">Escolher logo</button><button type="button" class="sec" id="lr" hidden>Remover logo</button></div><div id="avl"></div></div>`;
  P({ ativo: "perfil", titulo: "Perfil e configurações", sub: user.email || "", corpo: `<div style="max-width:520px">${cartaoCodigo()}</div>${resp}${marca}<div class="cartao" style="max-width:520px"><h2>Escritório</h2>
    <form id="pf"><label>Nome do escritório</label><input name="nome" required maxlength="80" value="${esc(e.nome || "")}"><label>Telefone</label><input name="tel" maxlength="30" value="${esc(e.telefone || "")}">
    <div style="display:grid;grid-template-columns:1fr 90px;gap:10px"><div><label>Cidade</label><input name="cid" maxlength="60" value="${esc(e.cidade || "")}"></div><div><label>UF</label><input name="uf" maxlength="2" value="${esc(e.uf || "")}"></div></div>
    <div style="margin-top:14px"><button type="submit">Salvar</button></div><div id="aviso"></div></form>
    <h2 style="margin-top:22px">Aparência</h2><button class="sec" id="tm2">Alternar tema claro/escuro</button></div>` });
  $("#tm2").onclick = alternarTema; ligarCodigo(); ligarLogo();
  $("#pf").onsubmit = async (ev) => { ev.preventDefault(); const f = ev.target;
    const { error } = await sb.from("escritorios").upsert({ nome: f.nome.value.trim(), telefone: f.tel.value.trim(), cidade: f.cid.value.trim(), uf: f.uf.value.trim().toUpperCase() });
    if (error) return msg($("#aviso"), "Não foi possível salvar agora.");
    await carregarPerfil(); msg($("#aviso"), "Salvo.", "ok"); };
}

// reduz a imagem e regrava como PNG (dados de câmera do arquivo original não sobem)
async function prepararLogo(arquivo) {
  try {
    const img = await createImageBitmap(arquivo), k = Math.min(1, 800 / img.width, 800 / img.height), tela = document.createElement("canvas");
    tela.width = Math.max(1, Math.round(img.width * k)); tela.height = Math.max(1, Math.round(img.height * k));
    tela.getContext("2d").drawImage(img, 0, 0, tela.width, tela.height);
    return await new Promise((r) => tela.toBlob(r, "image/png"));
  } catch { return null; }
}
function ligarLogo() {
  const vista = $("#lv"), tirar = $("#lr"), aviso = $("#avl"), campo = $("#lf");
  const mostrar = (blob) => {
    tirar.hidden = !blob;
    vista.classList.remove("escuro");
    if (!blob) { vista.innerHTML = `<span class="logo-ini">${esc(iniciais(escritorio?.nome || identidade?.nome))}</span>`; return; }
    const img = new Image();
    img.alt = "Sua logo";
    img.onload = () => { vista.classList.toggle("escuro", fundoEscuro(img)); URL.revokeObjectURL(img.src); };
    img.src = URL.createObjectURL(blob);
    vista.replaceChildren(img);
  };
  baixarLogo().then(mostrar);
  $("#le").onclick = () => campo.click();
  campo.onchange = async () => {
    const arquivo = campo.files[0]; campo.value = "";
    if (!arquivo) return;
    msg(aviso, "");
    const blob = await prepararLogo(arquivo);
    if (!blob) return msg(aviso, "Não consegui abrir essa imagem. Use um arquivo PNG ou JPG.");
    const url = URL.createObjectURL(blob);
    const d = modal(`<h2>Usar como logo?</h2><div class="logo-previa"><img src="${url}" alt="Imagem escolhida"></div>
      <p class="muted">Confira: é a sua logomarca. Foto de rosto não pode ser usada.</p><button id="lsim" style="width:100%">É a minha logo, salvar</button><div id="avm"></div>`);
    $("#mx", d).textContent = "Cancelar";
    d.addEventListener("close", () => URL.revokeObjectURL(url));
    $("#lsim", d).onclick = async (ev) => {
      const botao = ev.currentTarget; botao.disabled = true;
      const { error } = await sb.storage.from("perfil").upload(caminhoLogo(), blob, { upsert: true, contentType: "image/png", cacheControl: "0" });
      if (error) { botao.disabled = false; return msg($("#avm", d), "Não foi possível salvar agora."); }
      await sb.from("perfis").update({ tem_logo: true }).eq("usuario_id", user.id);   // para o app saber que há logo
      d.close(); d.remove(); mostrar(blob); msg(aviso, "Logo salva.", "ok");
    };
  };
  tirar.onclick = async () => {
    const { error } = await sb.storage.from("perfil").remove([caminhoLogo()]);
    if (error) return msg(aviso, "Não foi possível remover agora.");
    await sb.from("perfis").update({ tem_logo: false }).eq("usuario_id", user.id);
    mostrar(null); msg(aviso, "Logo removida.", "ok");
  };
}

// ====================== vínculos: solicitações, clientes e chat exclusivo ======================
const quando = (iso) => (iso ? dt(iso) : "");

function paginaSolicitacoes(P) {
  const pend = pendentesVinc();
  const encerradas = vincs.filter((v) => v.status === "recusado").slice(0, 10);
  P({ ativo: "solicitacoes", titulo: "Solicitações de vínculo", sub: `${pend.length} aguardando sua aprovação`, corpo: `
    <div class="cartao" style="margin-bottom:16px"><p class="muted small" style="margin:0">Estes vendedores digitaram o seu código no app. Confira se você conhece a pessoa pelo nome, loja, telefone e mensagem. Ao aprovar, ele passa a enviar pacotes direto para o seu painel e vocês ganham um chat exclusivo. Você pode encerrar o vínculo quando quiser.</p></div>
    <div class="cartao">${pend.map((v) => `<div class="item" style="align-items:flex-start;flex-wrap:wrap"><span class="dot a" style="margin-top:6px"></span>
      <div style="flex:1;min-width:220px"><b>${esc(v.outro_nome)}</b><div class="muted small">${esc(v.outro_telefone || "Sem telefone no perfil")} · pedido em ${esc(quando(v.solicitado_em))}</div>${v.mensagem ? `<div style="margin-top:4px">“${esc(v.mensagem)}”</div>` : ""}</div>
      <button class="ok sm" data-ac="${esc(v.id)}">Aprovar</button><button class="sec sm" data-rc="${esc(v.id)}">Recusar</button></div>`).join("") || '<p class="muted">Nenhuma solicitação no momento.</p>'}<div id="aviso"></div></div>
    ${encerradas.length ? `<div class="cartao" style="margin-top:16px"><h2>Recusadas recentemente</h2>${encerradas.map((v) => `<div class="item"><span class="dot g"></span><span style="flex:1">${esc(v.outro_nome)}</span><span class="muted small">${esc(quando(v.decidido_em))}</span></div>`).join("")}</div>` : ""}` });
  const resp = async (id, aceitar) => {
    const { error } = await sb.rpc("responder_vinculo", { p_id: id, p_aceitar: aceitar });
    if (error) return msg($("#aviso"), erroVinc(error));
    rotear();
  };
  document.querySelectorAll("[data-ac]").forEach((b) => (b.onclick = () => resp(b.dataset.ac, true)));
  document.querySelectorAll("[data-rc]").forEach((b) => (b.onclick = () => { if (confirm("Recusar este pedido? Ele só poderá pedir de novo depois de 24 horas.")) resp(b.dataset.rc, false); }));
}

const seloMensagem = seloNova.replace("resposta nova", "mensagem nova");
function paginaClientes(P) {
  const at = ativosVinc(), enc = vincs.filter((v) => v.status === "revogado").slice(0, 20);
  P({ ativo: "clientes", titulo: "Meus clientes", sub: `${at.length} vendedor(es) vinculado(s)`, corpo: `
    <div class="cartao">${at.map((v) => `<div class="item" style="flex-wrap:wrap"><span class="dot g"></span>
      <div style="flex:1;min-width:220px"><b>${esc(v.outro_nome)}</b> ${naoLidas.has(v.conversa_id) ? seloMensagem : ""}<div class="muted small">${esc(v.outro_telefone || "Sem telefone")} · vínculo desde ${esc(quando(v.decidido_em || v.solicitado_em))}</div></div>
      <a class="btn sm" href="#/despachante/chat/${esc(v.id)}">Conversar</a><button class="sec sm" data-rv="${esc(v.id)}">Encerrar vínculo</button></div>`).join("") || '<p class="muted">Nenhum vendedor vinculado ainda. Passe o seu código para ele pedir o vínculo no app.</p>'}<div id="aviso"></div></div>
    ${enc.length ? `<div class="cartao" style="margin-top:16px"><h2>Vínculos encerrados</h2>${enc.map((v) => `<div class="item"><span class="dot g"></span><span style="flex:1">${esc(v.outro_nome)} ${naoLidas.has(v.conversa_id) ? seloMensagem : ""}</span>${v.conversa_id ? `<a class="btn sec sm" href="#/despachante/chat/${esc(v.id)}">Ver conversa</a>` : ""}<span class="muted small">${esc(quando(v.decidido_em))}</span></div>`).join("")}</div>` : ""}` });
  document.querySelectorAll("[data-rv]").forEach((b) => (b.onclick = async () => {
    if (!confirm("Encerrar este vínculo? O vendedor deixa de enviar pacotes para você, os pacotes em andamento enviados por ele são revogados e o chat fica só para leitura.")) return;
    const { error } = await sb.rpc("revogar_vinculo", { p_id: b.dataset.rv });
    if (error) return msg($("#aviso"), erroVinc(error));
    rotear();
  }));
}

let chatTimer = null;
window.addEventListener("hashchange", () => { clearInterval(chatTimer); chatTimer = null; });

async function paginaChat(vid, P) {
  const v = vincs.find((x) => x.id === vid);
  if (!v) return P({ ativo: "clientes", titulo: "Conversa", sub: "", corpo: '<div class="cartao"><h2>Conversa não encontrada</h2><a class="btn" href="#/despachante/clientes">Voltar</a></div>' });
  let conv = v.conversa_id;
  if (!conv && v.status === "ativo") { const { data } = await sb.rpc("chat_iniciar_despachante", { p_vinculo: vid }); conv = data; }
  const leitura = v.status !== "ativo";
  P({ ativo: "clientes", titulo: v.outro_nome, sub: leitura ? "Vínculo encerrado: conversa somente para leitura" : "Canal exclusivo com o vendedor (só texto)", corpo: `
    <div class="cartao"><div id="msgs" style="height:52vh;overflow:auto;display:flex;flex-direction:column;gap:8px;padding:4px"><p class="muted">${conv ? "Carregando…" : "Nenhuma mensagem."}</p></div>
      ${leitura ? "" : `<form id="env" style="display:flex;gap:8px;margin-top:12px"><input name="t" maxlength="1000" autocomplete="off" placeholder="Escreva uma mensagem" style="flex:1" required><button type="submit">Enviar</button></form>`}<div id="aviso"></div></div>
    <p><a href="#/despachante/clientes">← Meus clientes</a></p>` });
  if (!conv) return;
  const lista = $("#msgs");
  const desenhar = async () => {
    const { data, error } = await sb.from("chat_mensagens").select("id, de, texto, criado_em, lida_em").eq("conversa_id", conv).order("id", { ascending: false }).limit(200);
    if (error || !lista.isConnected) return;
    const ms = (data || []).reverse(), fim = lista.scrollTop + lista.clientHeight >= lista.scrollHeight - 40;
    lista.innerHTML = ms.map((m) => { const minha = m.de === user.id, t = String(m.texto || "").split("\n§")[0];
      return `<div style="align-self:${minha ? "flex-end" : "flex-start"};max-width:78%;background:${minha ? "var(--azul)" : "var(--card2)"};color:${minha ? "#fff" : "inherit"};padding:8px 12px;border-radius:12px;white-space:pre-wrap;word-break:break-word">${esc(t)}<div style="font-size:11px;opacity:.7;margin-top:2px;text-align:right">${esc(dt(m.criado_em, { timeStyle: "short" }))}</div></div>`; }).join("") || '<p class="muted">Nenhuma mensagem ainda.</p>';
    if (fim || ms.length) lista.scrollTop = lista.scrollHeight;
    if (ms.some((m) => m.de !== user.id && !m.lida_em)) await sb.rpc("chat_marcar_lida", { p_conversa: conv });
    if (naoLidas.delete(conv)) pintarAlertas();
  };
  await desenhar();
  clearInterval(chatTimer); chatTimer = setInterval(() => { if (document.visibilityState === "visible") desenhar(); }, 5000);
  if (!leitura) $("#env").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, t = f.t.value.trim(); if (!t) return;
    const { data, error } = await sb.from("chat_mensagens").insert({ conversa_id: conv, texto: t }).select("id").single();
    if (error) return msg($("#aviso"), /limite_mensagens/.test(error.message || "") ? "Muitas mensagens seguidas. Aguarde um instante." : "Não foi possível enviar (o vínculo pode ter sido encerrado).");
    f.t.value = ""; msg($("#aviso"), "");
    if (data?.id) sb.functions.invoke("enviar-push", { body: { mensagem_id: data.id } }).catch(() => {});
    desenhar();
  };
}

// ====================== roteador ======================
async function rotear() {
  const q = new URLSearchParams(location.search);
  if (q.get("l")) return pubLaudo(q.get("l").trim().toUpperCase());
  if (q.get("d")) return pubFicha(q.get("d").trim());
  if (q.get("r")) return pubRecibo(q.get("r").trim());
  const h = (location.hash || "#/").replace(/^#\/?/, "").split("?")[0].split("/");
  await carregarPerfil();
  // Acesso aberto (sessão anônima, sem e-mail/senha): DESLIGADO. O servidor também recusa despachante anônimo
  // (servidor/11_fechar_despachante_anonimo.sql). Para reabrir em testes: ACESSO_ABERTO = true aqui E a chave
  // permitir_anonimo_despachante = true em app_config.
  if (h[0] === "despachante") return user ? despachante(h[1] || "painel", h[2]) : (location.hash = "#/entrar");
  if (h[0] === "entrar" && ACESSO_ABERTO) return acessoDireto();
  // qualquer outro endereço (inclusive os antigos #/vendedor e #/entrar/vendedor): sem login pede o login do despachante;
  // com login confere o perfil (conta de vendedor não entra aqui)
  return user ? entrarNoPortal() : telaLogin();
}
window.addEventListener("hashchange", rotear);

// ---------- sessão: desconecta após 2 horas sem uso ----------
// Qualquer toque, tecla ou rolagem renova o prazo. O navegador do celular pausa os temporizadores com a aba em segundo
// plano, por isso a checagem também roda quando a aba volta a ficar visível.
const OCIOSO_MS = 2 * 60 * 60 * 1000;
let ultimoUso = Date.now();
for (const ev of ["pointerdown", "touchstart", "keydown", "scroll"]) addEventListener(ev, () => { ultimoUso = Date.now(); }, { passive: true, capture: true });
async function conferirOcioso() {
  if (!user || Date.now() - ultimoUso <= OCIOSO_MS) return;
  avisoLogin = "Você foi desconectado por inatividade (2 horas). Entre de novo.";
  await sair();
}
setInterval(conferirOcioso, 30000);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") conferirOcioso(); });

// Link com código de uso único (painel de administração ou modelo de e-mail com token_hash): vale em qualquer aparelho.
// O código sai da barra de endereço antes de qualquer outra coisa.
async function abrirLinkDeSenha(codigo) {
  history.replaceState(null, "", location.pathname + "#/");
  const { error } = await sb.auth.verifyOtp({ token_hash: codigo, type: "recovery" });
  if (error) return avisoLink("Link inválido", "Este link já foi usado ou venceu. Peça um novo em “Esqueci minha senha”.");
  novaSenha();
}
sb.auth.onAuthStateChange((ev) => { if (ev === "PASSWORD_RECOVERY") setTimeout(novaSenha, 0); }); // fora da trava da biblioteca
async function conferirCodigo(cliente, codigo) {
  const { data } = await cliente.auth.mfa.listFactors();
  for (const fator of data?.totp || []) {
    const { error } = await cliente.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo });
    if (!error) return true;
  }
  return false;
}
// `cliente` é a sessão do link: a do próprio portal ou a temporária. Conta com autenticador precisa do código para
// trocar a senha (o servidor recusa sem ele).
async function novaSenha(cliente = sb) {
  const [{ data: sessao }, { data: nivel }] = await Promise.all([cliente.auth.getSession(), cliente.auth.mfa.getAuthenticatorAssuranceLevel()]);
  const comCodigo = nivel?.nextLevel === "aal2" && nivel?.currentLevel !== "aal2";
  const conta = sessao?.session?.user?.email || "";
  root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG"><div class="caixa"><h1>Nova senha</h1>${conta ? `<p class="muted small">Conta: ${esc(conta)}</p>` : ""}<form id="f">
    <label>Nova senha</label><input name="s" type="password" minlength="8" required autocomplete="new-password" placeholder="Mínimo de 8 caracteres">
    ${comCodigo ? '<label>Código de 6 dígitos do autenticador</label><input name="c" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>' : ""}
    <div style="margin-top:14px"><button type="submit">Salvar senha</button></div><div id="aviso"></div></form></div></div>`;
  let conferido = !comCodigo;
  $("#f").onsubmit = async (e) => {
    e.preventDefault();
    const aviso = $("#aviso"), botao = $("#f button");
    const falha = (texto) => { msg(aviso, texto); botao.disabled = false; };
    botao.disabled = true; msg(aviso, "");
    if (!conferido) {
      conferido = await conferirCodigo(cliente, e.target.c.value.trim());
      if (!conferido) return falha("Código incorreto ou vencido. Aguarde o próximo e tente de novo.");
      e.target.c.disabled = true;
    }
    const { error } = await cliente.auth.updateUser({ password: e.target.s.value });
    if (error) return falha(erroAuth(error, "Não foi possível alterar a senha."));
    if (cliente !== sb) {
      await cliente.auth.signOut({ scope: "local" });
      return avisoLink("Senha alterada", "Use a nova senha no painel e no portal.");
    }
    history.replaceState(null, "", location.pathname + "#/"); rotear();
  };
}
// ---------- arranque: trata primeiro o que veio de um link de e-mail ----------
function avisoLink(titulo, texto) {
  root.innerHTML = `<div class="centro"><img class="logo" src="${logoSrc()}" alt="VTG"><div class="caixa"><h1>${esc(titulo)}</h1><p class="muted">${esc(texto)}</p><div style="margin-top:14px"><button id="ir">Continuar</button></div></div></div>`;
  $("#ir").onclick = () => { history.replaceState(null, "", location.pathname + "#/"); rotear(); };
}
async function iniciar() {
  if (DADOS_LINK) {
    const temporaria = clienteTemporario();
    // link cortado ou adulterado faz a biblioteca lançar em vez de devolver o erro
    const { error } = await temporaria.auth.setSession(DADOS_LINK).catch((e) => ({ error: e }));
    if (error?.name === "AuthRetryableFetchError") return avisoLink("Sem conexão", "Não falamos com o servidor. Confira a internet e abra o link do e-mail de novo.");
    if (error) return avisoLink("Link inválido", "Este link venceu ou já foi usado. Peça um novo em “Esqueci minha senha”.");
    return novaSenha(temporaria);
  }
  if (URL_INICIAL.get("token_hash") && URL_INICIAL.get("type") === "recovery") return abrirLinkDeSenha(URL_INICIAL.get("token_hash"));
  if (ERRO_LINK) {
    history.replaceState(null, "", location.pathname);
    return avisoLink("Link inválido", "Este link venceu ou já foi usado. Peça um novo em “Esqueci minha senha”.");
  }
  if (URL_INICIAL.has("code")) {
    root.innerHTML = '<div class="centro"><p class="muted">Entrando…</p></div>';
    const { data } = await sb.auth.getSession(); // espera a biblioteca trocar o código
    const falhou = new URLSearchParams(location.search).has("code"); // quando a troca dá certo, ela tira o código do endereço
    history.replaceState(null, "", location.pathname + (location.hash || "#/"));
    if (falhou) return avisoLink("Não foi possível usar este link aqui", "Se você estava confirmando o e-mail, o cadastro já deve estar confirmado: é só entrar. Se estava trocando a senha, peça um novo link em “Esqueci minha senha” e abra-o neste mesmo navegador.");
    if (PEDIU_SENHA_NOVA && data.session) return novaSenha();
  }
  if (URL_INICIAL.has("recuperar")) return telaRecuperar();
  return rotear();
}
iniciar();
