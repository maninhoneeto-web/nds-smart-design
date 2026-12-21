# Domínios Autorizados — Firebase Authentication (Google Login)

Para que o login **"Entrar com Google"** funcione sem bloqueio em produção na Vercel e nos previews:

1. Acesse o **Firebase Console** → projeto `gen-lang-client-0265542143`.
2. Vá em **Authentication** → **Settings** → **Authorized domains**.
3. Clique em **Add domain** e garanta que os seguintes domínios estejam cadastrados:
   - `nds-smart-design.vercel.app`
   - `localhost` (já incluso por padrão)
   - O domínio `run.app` do AI Studio (se usar o preview diretamente)
4. Salve. Em poucos segundos o login Google funciona sem erros de domínio não autorizado.

> **Nota de fallback no app:** quando o navegador bloqueia o popup (`popup-blocked`), fora de iframe o **NDS Smart Design** faz fallback automático para `signInWithRedirect`. Dentro de iframe ou se houver cancelamento, o aplicativo exibe uma mensagem amigável e mantém o modo local totalmente funcional (nada é travado ou perdido).
