/* Configuração do agendamento e da área da equipe.
   Enquanto supabaseUrl e supabaseKey estiverem vazios, o site roda em MODO DEMONSTRAÇÃO:
   os pedidos ficam só no navegador de quem testa e NADA chega à clínica.
   Para ativar o sistema real, crie o projeto no Supabase, aplique backend/schema.sql e preencha:
     supabaseUrl: "https://SEU-PROJETO.supabase.co"
     supabaseKey: chave "publishable" (ou "anon") do projeto. Nunca use a chave "service_role" aqui. */
window.ALINE_CONFIG = {
  supabaseUrl: "",
  supabaseKey: ""
};
