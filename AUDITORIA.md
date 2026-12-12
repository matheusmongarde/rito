# Auditoria de segurança

Tudo o que já foi testado no Rito, como foi testado e o que deu. Vai relatar uma falha? Leia antes: se o ataque já
está aqui, ele foi feito e o resultado está escrito. Relato novo é muito bem-vindo pelo
[SECURITY.md](./SECURITY.md).

## Escopo

- **Quando:** 11/12/2026.
- **Código:** `main` no commit `c95a6326`, mais as correções desta auditoria (seção [O que foi corrigido](#o-que-foi-corrigido)).
- **Onde:** uma cópia do Rito com dados falsos, em três situações:
  1. **Local, sem login:** o que qualquer pessoa vê de fora.
  2. **Local, com login:** como dona de um escritório e como estagiário, com dois escritórios no mesmo banco (um
     tentando ler o outro).
  3. **Atrás do Cloudflare:** o Rito montado como manda o [INSTALAR.md](./INSTALAR.md) (Cloudflare → Caddy → API em
     modo produção, cadastro fechado), atacado pela internet, com o Caddy das duas opções (VPS e computador do
     escritório).
- **Fora do escopo:** servidores de clientes, carga e negação de serviço, e provedores de fora (Meta, DataJud,
  tribunais e IA).

## Ferramentas

| Ferramenta | Onde rodou | Resultado |
| --- | --- | --- |
| [gitleaks](https://github.com/gitleaks/gitleaks) | Histórico inteiro da `main` | 1 alerta: um valor falso de teste (`api/testes/conexoes.test.js`). Nenhum segredo real. |
| [Trivy](https://github.com/aquasecurity/trivy) | Dependências da API e do painel | 0 vulnerabilidades e 0 segredos. |
| `npm audit` | Dependências da API e do painel | 0 vulnerabilidades. |
| [Semgrep](https://github.com/semgrep/semgrep) | Código inteiro | 53 alertas, nenhum explorável (detalhe abaixo). As actions do GitHub fixadas por tag procediam: corrigido. |
| [CodeQL](https://github.com/github/codeql) | Código inteiro (`javascript-security-extended`) | 12 alertas, nenhum explorável em produção (detalhe abaixo). |
| [njsscan](https://github.com/ajinabraham/njsscan) | API | Só falsos positivos. O alerta de ReDoS foi testado na prática: 15 a 28 ms com textos de 4.000 caracteres. |
| [zizmor](https://github.com/zizmorcore/zizmor) | Workflows do GitHub | Actions por tag: corrigido. O `pull_request_target` do `pr-de-fora.yml` é seguro: não baixa nem roda o código do PR. |
| [sqlmap](https://github.com/sqlmapproject/sqlmap) | API com login, nível 3 e risco 2 | Nada injetável nos filtros de processos, na busca de clientes, no número da rota e nos campos JSON. |
| [Nuclei](https://github.com/projectdiscovery/nuclei) | Sem login (local) e com login (pelo Cloudflare) | Sem login: só informativos, e o `package.json` aparecendo no servidor de desenvolvimento do Vite (não existe em produção). Com login pelo Cloudflare (todos os modelos no endereço principal, mais ataque nos parâmetros da API): nada médio, alto ou crítico, e o ataque nos parâmetros deu zero. Alerta baixo: TLS 1.0 e 1.1 aceitos, que é configuração do Cloudflare (dica no README). |
| [OWASP ZAP](https://github.com/zaproxy/zaproxy) | Sem login, com login (55 rotas, spider AJAX e ataque ativo) e com login pelo Cloudflare | CSP e `nosniff` faltando nos arquivos do painel: corrigido. Pelo Cloudflare, o único achado que procede é o acesso por `http://`, que é configuração do Cloudflare (dica no README). O resto é falso positivo ou proposital (detalhe abaixo). |
| Chrome de verdade (protocolo DevTools) | 10 telas do painel e a landing | Nenhum script executado (detalhe em [Ataques manuais](#ataques-manuais)). |

## Ataques manuais

Mais de 130 ataques feitos à mão. Todos barrados, salvo o que está em [O que foi corrigido](#o-que-foi-corrigido).

**Um escritório mexendo no outro (IDOR).** Ler, editar, apagar, exportar e anonimizar cliente do outro escritório;
abrir processo, documento e conversa do WhatsApp dele; vincular cliente, documento ou compromisso dele aos meus.
Resultado: 404 ou 400, sem nenhum dado vazado. Quem segura é a Row Level Security do PostgreSQL.

**Cargo baixo virando dono.** Estagiário tentando criar usuário, ver auditoria, criar webhook, mexer no
site, abrir processo que não é deles e mandar `papel: dono` ou `conta_id` no próprio perfil. Resultado: 403, 400 ou 404.

**Script nas conversas do WhatsApp.** Mensagens e nomes de contato com 7 cargas de XSS (`<script>`, `<img onerror>`,
`<svg onload>`, `javascript:`), chegando pelo simulador. O mesmo no formulário da landing, nos 14 campos do editor do
site e no nome do cliente. Depois um Chrome de verdade abriu Radar, WhatsApp, Atendimento, Contatos, Clientes,
Documentos, Processos, Configurações, landing e política de privacidade. Resultado: nada executou; tudo aparece como
texto. O Rito não baixa mídia recebida pelo WhatsApp (guarda só a legenda), então não há arquivo malicioso por ali.

**Arquivos maliciosos.** HTML com extensão `.pdf`, SVG com script disfarçado de `.png` e executável `.exe` com nome de
PDF, nos documentos, na mídia do WhatsApp, na foto de perfil e nas fotos do site: recusados, porque o Rito confere os
primeiros bytes do arquivo. Arquivo "poliglota" (PDF ou PNG de verdade com HTML no meio) é aceito, mas volta como
download, com `sandbox` e `nosniff`: o navegador não roda. Nome de arquivo malicioso é limpo. Bomba de zip em `.docx`
(60 KB que viram 60 MB): recusada em 15 ms.

**Fora do sistema.**
- **SSRF:** 15 endereços internos disfarçados (`127.1`, `0x7f000001`, IPv6, `169.254…`, `nip.io`, `localtest.me`) no
  webhook. Recusados na criação ou no disparo, porque o IP é conferido de novo na hora de conectar.
- **MNI:** só aceita domínio `.jus.br` com HTTPS.
- **CSRF:** formulário de outro site é recusado (a API só aceita JSON) e o cookie é `SameSite=Lax`.
- **CORS:** outro site não consegue ler resposta com o cookie.

**Sessão e login.** O cookie é `HttpOnly`, morre ao sair, não aceita sessão plantada nem forjada. A força bruta
bloqueia na 9ª tentativa, mesmo trocando o IP falso a cada uma. A mensagem de erro é igual para e-mail que existe e que
não existe. Token de leitura não escreve, não cria outro token e não lê outro escritório.

**Entrada maliciosa.** `/API/` em maiúsculas, `..%2f`, `;`, `//`, prototype pollution (`__proto__`), JSON com
200 mil níveis, corpo de 12 MB, quebra de linha no nome de arquivo e textos feitos para travar as expressões regulares
(ReDoS). Barrados, sem derrubar a API.

## Atrás do Cloudflare

O Rito montado como o cliente monta, atacado pela internet:

| Ataque | Resultado |
| --- | --- |
| Criar escritório por fora | 403: cadastro fechado. |
| Abrir as telas internas da API (`/hud`, `/whatsapp`, `/editor`, também com `../` e `%2e%2e`) | Não aparecem: o Caddy só repassa `/api`. |
| `CF-Connecting-IP` falso | O próprio Cloudflare recusa (erro 1000). |
| Força bruta trocando `X-Forwarded-For`, `True-Client-IP` e `X-Real-IP` | Bloqueou na 9ª tentativa: IP falso ignorado. |
| O mesmo e-mail por outro IP real (IPv4 e IPv6) | IPs separados: o Rito lê o IP real e não junta todo mundo num IP só. |
| Na VPS, o Caddy do INSTALAR sem o ajuste do Cloudflare | **Falha:** o Rito via o IP do Cloudflare no lugar do de quem acessa. Com umas 30 tentativas erradas, uma pessoa travava o login de todo mundo. Corrigido (item 5 abaixo). |
| Log4Shell (`${jndi:…}`) | O Cloudflare barrou (regra gerenciada grátis). |
| User-Agent do sqlmap | O Cloudflare barrou (verificação de integridade do navegador). |
| SQL, XSS e `../` na busca | O Cloudflare grátis deixa passar; a API responde normal, sem efeito nenhum. |
| Corpo de 12 MB e JSON torto | 413 e 400 da API. |
| CORS e formulário de outro site | Sem liberação de origem; formulário recusado (415). |
| Webhooks da Meta e do gateway, site público | Chegam na API normalmente. |
| Cabeçalhos | CSP, HSTS, `nosniff`, `X-Frame-Options` e `Referrer-Policy` no painel e na landing. |
| Acesso por `http://` | O Cloudflare entrega sem redirecionar. Ligue **Sempre usar HTTPS** no Cloudflare (dica no README). O cookie de sessão é `Secure` e não viaja por `http`. |
| TLS antigo (1.0 e 1.1, com cifras fracas) | O Cloudflare aceita por padrão. Ligue TLS mínimo 1.2 no Cloudflare (dica no README). |

## O que foi corrigido

1. **Banco local quebrava depois de 30 s parado.** Com `npm run banco-local`, toda tela passava a dar "Erro interno"
   depois de meio minuto sem uso, ou ao reiniciar só a API. Não era falha de segurança, mas era o problema mais sério
   encontrado. Corrigido em `api/src/db.js`, com teste.
2. **Caractere nulo (`\0`) dava 500.** Agora dá 400 "Texto com caractere inválido". Não vazava nada. Com teste.
3. **Painel sem CSP e sem `nosniff` no Caddy do INSTALAR.** Corrigido nas Opções A e B. Testado num Chrome de verdade
   em 29 telas do painel e na landing, sem nada bloqueado indevidamente. Um teste avisa se o script da landing mudar
   sem atualizar a CSP.
4. **Actions do GitHub fixadas por tag.** Agora pelo hash do commit.
5. **Na VPS atrás do Cloudflare, um atacante travava o login do escritório inteiro.** O INSTALAR ganhou o ajuste:
   o Caddy confia só nos endereços do Cloudflare, `TRUST_PROXY=2`, e a porta 443 fica aberta só para o Cloudflare.
   Testado antes (o advogado em outro IP ficava bloqueado) e depois (só o atacante fica bloqueado).

## Alertas que não são falha

| Alerta | Por que não é falha |
| --- | --- |
| SHA-1 em `db.js` e `cerebro.js` (CodeQL, njsscan) | Usado só para nomear consultas e cache, não para senha nem assinatura. |
| `Math.random` em `secretaria.js` (njsscan) | Só espalha horários de tarefas; não gera token nem senha. |
| XSS pelo DOM em `Pecas.tsx` e `hud/editor.html` (CodeQL) | O editor de peças não usa `innerHTML` (só comandos do editor e texto escapado). O `hud/` só abre no próprio computador, sem proxy na frente. |
| Escape incompleto em `legislacao-consultas.js` (CodeQL) | A expressão é montada com nomes de leis fixos no código, não com o que a pessoa digita. |
| Escape incompleto em `ferramentas.ts` (CodeQL) | O nome do campo `{{...}}` só chega ali se tiver letras minúsculas, `_` e ponto (filtrado antes). |
| Log com o endereço da requisição em `server.js` (CodeQL) | O Node recusa quebra de linha no endereço, então não dá para forjar linha no log. |
| Arquivo pode mudar entre a conferência e a leitura em `backup.js` (CodeQL) | A restauração roda pelo terminal, por quem já administra o servidor. |
| Alertas em `api/testes/` (CodeQL, Semgrep) | Código de teste, que não vai para produção. |
| GCM sem tamanho de tag em `backup.js` (Semgrep) | A tag tem tamanho fixo de 16 bytes, conferido na restauração. |
| Path traversal no telefone (ZAP, local e pelo Cloudflare) | Testado à mão com `../../../../etc/passwd`: o telefone é guardado como texto e nenhum arquivo é lido. |
| XSS guardado em JSON (ZAP) | A API devolve JSON com `nosniff`; o painel mostra como texto. |
| `style-src 'unsafe-inline'` na CSP do painel (ZAP) | Necessário: o editor de peças monta o estilo da página para impressão. Os scripts continuam só do próprio servidor. |
| Sem COOP, COEP, CORP e `Permissions-Policy` nos arquivos do painel (Nuclei) | Informativo. A `Permissions-Policy` padrão bloquearia o microfone, que o painel usa para gravar áudio no WhatsApp. |
| `Access-Control-Allow-Origin: *` em `/api/publico/site` (ZAP) | Proposital: é o texto público do site do escritório, sem cookie. |

## Riscos conhecidos

- **Travar o login de alguém:** quem souber o e-mail consegue travar o login daquela pessoa por 15 minutos (limite de
  60 tentativas por e-mail). É o preço da proteção contra força bruta.
- **CSRF sem conferir a origem:** a proteção é o JSON obrigatório mais o cookie `SameSite=Lax`, que bastam nos
  navegadores atuais. Não há conferência explícita do cabeçalho `Origin`.
- **Secretaria ainda não conferida:** o cargo que vê a lista de processos sem o conteúdo não entrou nos ataques
  (o login dela falhou no script). Fica para a próxima rodada.
- **Não testado com ferramenta:** Bearer, Dalfox e OSV-Scanner não rodaram. O OSV repetiria o Trivy e o `npm audit`.

## Como relatar

1. Confira se o ataque já está aqui.
2. Teste **só na sua própria instalação**. Testar sistema de outra pessoa sem autorização é crime (Lei 12.737/2012).
3. Relate em particular pela aba **Security › Report a vulnerability** do repositório, com o passo a passo para
   reproduzir.
