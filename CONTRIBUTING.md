# Como contribuir com o Sunup

**Português** · [English](CONTRIBUTING.en.md)

Obrigado por querer ajudar! O Sunup é um app pequeno, mantido por uma pessoa, então o combinado abaixo serve para o seu PR entrar rápido e sem retrabalho. Issues e PRs podem ser em português ou em inglês.

## Antes de começar

- **Bug pequeno, texto, tradução, documentação:** pode abrir o PR direto.
- **Funcionalidade nova, mudança de tela, integração nova ou dependência nova:** abra uma [issue](https://github.com/lucasfbb/sunup/issues/new/choose) antes e espere o ok. Assim ninguém perde tempo com algo que não vai entrar.
- **Falha de segurança:** não abra issue pública. Veja [SECURITY.md](SECURITY.md).
- Procure issues com a etiqueta `good first issue` se quiser um lugar para começar.

## Preparar o ambiente

Precisa de Windows, [Node.js 22](https://nodejs.org) e Git.

```powershell
git clone https://github.com/<seu-usuario>/sunup.git
cd sunup
npm ci
npm start        # compila src/ para dist/ e abre o app
```

- `npm run build` só compila; `npm run dist` gera o instalador em `release/` (não precisa para contribuir).
- Fora do instalador o app usa `%APPDATA%\Sunup-dev`, separada do Sunup instalado. Para outra pasta de dados: `$env:NOTAS_USERDATA="C:\temp\sunup-teste"; npm start`. Abra uma pasta de notas de teste, não a sua.
- `$env:SUNUP_LANG="en"` força o app em inglês (só fora do instalador).

## Onde fica cada coisa

| Pasta | O que tem |
| --- | --- |
| `src/main/` | Processo principal: um módulo por assunto (pasta de notas, arquivos, lembretes, integrações, atualização, janela…) |
| `src/main/preload.js` | Ponte entre a janela e o processo principal (`window.notas`) |
| `src/core/` | Lógica pura, sem Electron: lembretes `(@AAAA-MM-DD HH:mm)` e 🔁, idiomas, leitura das integrações |
| `src/core/i18n/locales/en.js` | Traduções para o inglês (a chave é o texto em português) |
| `src/integrations/` | Rede e login das integrações (Jira, Linear, GitHub, Sentry, Datadog, Granola, ChatGPT) |
| `src/renderer/` | A janela, em módulos: `editor/`, `views/`, `dialogs/`, `connections/`, `assistant/`, `lib/`… |
| `src/renderer/styles/` | Design System: `tokens.css` e `app.css` |
| `src/mcp/` | Servidor MCP: o Claude consulta e preenche as notas (áreas desligadas por padrão, nunca apaga) |
| `test/` | Testes do `src/core` e do `src/mcp` (`npm test`) |

O mapa completo, arquivo por arquivo, está em [docs/architecture.md](docs/architecture.md). As regras para quem mexe no código (pessoas e agentes de IA) estão no [AGENTS.md](AGENTS.md); o guia visual, no [DESIGN.md](DESIGN.md).

## Regras do projeto

1. **Dois idiomas.** Todo texto que aparece para o usuário passa por `t('texto em português')` e ganha a tradução em `src/core/i18n/locales/en.js`. Plural com `tn(n, '{n} nota', '{n} notas')`. Datas e números com `locale()`/`fmtDate()`, nunca `'pt-BR'` fixo.
2. **Design System.** Nada de cor ou tamanho literal no CSS ou no HTML gerado: use os tokens de `src/renderer/styles/tokens.css`. Ícones pelo helper `svg()`, sem emoji como ícone e sem biblioteca nova de ícones.
3. **Não mude sem combinar antes** (abra uma issue): `appId`, nome do produto, caminhos de dados (`userData`, `.sunup/`), associação de arquivos `.md`, mecanismo de atualização, formato dos arquivos Markdown do usuário, a sintaxe dos lembretes, os fluxos de login e onde os segredos ficam.
4. **Sem telemetria**, sem conta e sem nuvem. O Sunup não manda nada para lugar nenhum sem o usuário pedir.
5. **Dependência nova** só com motivo forte e combinada na issue. O app é pequeno de propósito.
6. **Integrações são só leitura.** O Sunup nunca muda nada no Jira, Linear, GitHub, Sentry, Datadog ou Granola.

## Antes de abrir o PR

```powershell
npm run build
npm test          # testes do src/core e do src/mcp
npm run check     # traduções completas e nenhum nome sem import
npm run smoke     # abre o app de verdade numa pasta temporária, em português e inglês
```

- Teste a mudança no app, **em português e em inglês** (Tema e idioma, no rodapé da barra lateral).
- Mudou a tela? Teste no Sunup escuro e no claro, com foco pelo teclado, e mande prints no PR.
- O CI roda essas mesmas checagens em todo PR, separadas: **Código**, **Testes** (Windows e Linux), **App e instalador** (abre o app e gera o instalador do PR, que fica em Artifacts para testar) e **Dependências** (dependência nova com falha de segurança grave ou licença GPL). O check `build` só fica verde quando todos passam, e o PR só entra com ele verde.

## Commits e PR

- Faça um fork, crie uma branch a partir da `main` (ex.: `fix/lembrete-sem-hora`, `feat/exportar-pdf`) e abra o PR para a `main`.
- **Um assunto por PR.** PR pequeno é revisado no mesmo dia; PR que mistura várias coisas fica parado.
- Mensagens de commit e comentários novos no código em **inglês**, no imperativo e curtos: `Fix reminder without time on the calendar`.
- Preencha o modelo do PR: o que muda para o usuário (em uma ou duas frases), como testou e os prints.
- **Não mexa** em `package.json` (versão), `CHANGELOG.md`, nas tags nem nos workflows de release: isso é feito na hora de lançar a versão. Basta descrever a mudança no PR, que ela entra no CHANGELOG em inglês e português.
- O PR entra com squash (um commit por PR) e a branch é apagada depois.

## Revisão

Quem mantém o projeto revisa todo PR. Pode haver pedidos de mudança; responda nos comentários do próprio PR. PR sem resposta por 30 dias pode ser fechado (dá para reabrir quando quiser).

## Licença

Ao contribuir, você concorda que o seu código entra sob a [licença MIT](LICENSE) do projeto. O nome e o logo seguem a [política de marca](TRADEMARK.md). Seja gentil: vale o [Código de Conduta](CODE_OF_CONDUCT.md).
