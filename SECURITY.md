# Segurança / Security

## Como relatar uma falha / How to report a vulnerability

**Não abra issue pública.** Use o relato privado do GitHub: [Security → Report a vulnerability](https://github.com/lucasfbb/sunup/security/advisories/new). Escreva em português ou em inglês.

**Don't open a public issue.** Use GitHub's private reporting: [Security → Report a vulnerability](https://github.com/lucasfbb/sunup/security/advisories/new). Write in Portuguese or English.

Inclua a versão do Sunup, os passos para reproduzir e o impacto. Você recebe uma resposta em até 7 dias, e a correção sai numa versão nova com o crédito para você, se quiser.

Include the Sunup version, steps to reproduce and the impact. You'll get an answer within 7 days, and the fix ships in a new version with credit to you, if you want it.

## O que é sensível no Sunup / What is sensitive in Sunup

- As notas ficam só no computador do usuário; o Sunup não tem servidor, conta nem telemetria.
- Credenciais das integrações (Granola, Jira, Linear, GitHub, Sentry, Datadog, ChatGPT) ficam criptografadas pelo Windows (`safeStorage`) na pasta de dados do app.
- Interessam em especial: vazamento dessas credenciais, execução de código a partir de uma nota ou link (o editor renderiza Markdown e HTML com DOMPurify), escrita fora da pasta de notas, o servidor MCP ou o botão na tela ler ou mudar notas de uma área não liberada, o áudio da voz sair do computador e o mecanismo de atualização.

- Notes stay only on the user's computer; Sunup has no server, account or telemetry.
- Integration credentials (Granola, Jira, Linear, GitHub, Sentry, Datadog, ChatGPT) are encrypted by Windows (`safeStorage`) in the app's data folder.
- Of particular interest: leaking those credentials, running code from a note or link (the editor renders Markdown and HTML with DOMPurify), writing outside the notes folder, the MCP server or the floating button reading or changing notes of an area that isn't shared, the voice recording leaving the computer, and the update mechanism.

## Versões com correção / Supported versions

Só a versão mais nova recebe correções; o app avisa quando sai uma versão nova.
Only the latest version gets fixes; the app tells you when a new version is out.
