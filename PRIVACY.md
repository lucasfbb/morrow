# Privacidade / Privacy

[Português](#português) · [English](#english)

## Português

O Sunup não tem servidor, conta, anúncio nem telemetria. Quem faz o app não recebe nada do que você escreve nem sabe que você o usa.

### O que fica no seu computador

- **Suas notas, tarefas, lembretes e imagens**, em arquivos comuns na pasta que você escolheu.
- **O que vem das integrações**: atas, issues, PRs e alertas são guardados dentro dessa pasta. Se ela vai para alguma nuvem, isso vai junto.
- **Configurações e logins**, na pasta de dados do app. Os logins ficam criptografados pelo Windows.
- **Sua voz.** O áudio vira texto no seu computador, não é gravado em disco nem enviado.

### O que sai do seu computador, e quando

Quase tudo aqui só acontece se você ligar. As exceções são as atualizações e o dicionário do corretor.

| Quando | O que é enviado | Para quem |
| :- | :- | :- |
| Você conecta o ChatGPT e pede algo ao Assistente, ao botão na tela ou à fábrica de skills | O seu pedido e o que for preciso das notas e pendências das áreas que você liberou | OpenAI |
| Você liga "Deixar como tarefa só o que é meu" | O resumo e a transcrição das reuniões das áreas liberadas | OpenAI |
| Você conecta o Claude | O que ele ler das áreas que você liberou | Anthropic, pelo Claude no seu computador |
| Você conecta Granola, Jira, Linear, GitHub, Sentry ou Datadog | O seu login e os pedidos para buscar as suas reuniões, issues, PRs e alertas. As suas notas não são enviadas | O serviço que você conectou |
| Você liga os avisos no celular | A chave e o novo status da issue. O cliente, o título e o link só vão se você ligar os detalhes ou usar um endereço seu | ntfy.sh ou o endereço que você informou |
| Você acompanha um canal do YouTube | O pedido da lista de vídeos do canal | YouTube |
| Você baixa o arquivo de voz | O pedido do arquivo | Hugging Face |
| Uma nota tem uma imagem da internet | O pedido da imagem | O site onde ela está |
| O app procura uma versão nova | O pedido da lista de versões. Na versão da Microsoft Store, quem faz isso é a Store | GitHub ou Microsoft |
| O corretor ortográfico precisa do dicionário | O pedido do arquivo. O texto que você escreve não é enviado | Google |

Todo pedido pela internet mostra o seu endereço IP a quem o recebe. Cada serviço cuida desses dados pela própria política de privacidade.

### O que você pode fazer

- **Desconectar** qualquer serviço na tela dele, dentro do Sunup.
- **Escolher as áreas** que o ChatGPT e o Claude podem ver. Todas começam fechadas.
- **Apagar tudo:** apague a pasta das notas e a pasta de dados do app (`%APPDATA%\Sunup`). Na versão da Microsoft Store, desinstalar já apaga os dados que ela criou, menos as notas.

### Respostas da IA

As respostas do Assistente são geradas por inteligência artificial e podem conter erros. Se alguma for imprópria, use **Denunciar uma resposta**, no Assistente.

### Contato

Dúvidas: [abra uma issue](https://github.com/lucasfbb/sunup/issues). Ela é pública, então não inclua dados pessoais. Falhas de segurança: veja o [SECURITY.md](SECURITY.md).

Última mudança: 26/12/2026.

## English

Sunup has no server, account, ads or telemetry. The people who make it receive nothing you write and don't know you use it.

### What stays on your computer

- **Your notes, tasks, reminders and images**, in ordinary files in the folder you chose.
- **What comes from the integrations**: meeting notes, issues, PRs and alerts are kept inside that folder. If it syncs to a cloud, they go along.
- **Settings and sign-ins**, in the app's data folder. Sign-ins are encrypted by Windows.
- **Your voice.** Speech becomes text on your computer; the sound is never written to disk or sent.

### What leaves your computer, and when

Almost all of this only happens if you turn it on. The exceptions are updates and the spell checker's dictionary.

| When | What is sent | To whom |
| :- | :- | :- |
| You connect ChatGPT and ask the Assistant, the button on the screen or the skill factory for something | Your request and what is needed from the notes and to-dos of the areas you allowed | OpenAI |
| You turn on "Keep as tasks only what is mine" | The summary and transcript of meetings in the allowed areas | OpenAI |
| You connect Claude | What it reads from the areas you allowed | Anthropic, through Claude on your computer |
| You connect Granola, Jira, Linear, GitHub, Sentry or Datadog | Your sign-in and the requests that fetch your meetings, issues, PRs and alerts. Your notes are not sent | The service you connected |
| You turn on phone notices | The issue's key and new status. Client, title and link only go if you turn on details or use an address of your own | ntfy.sh or the address you entered |
| You follow a YouTube channel | The request for the channel's list of videos | YouTube |
| You download the voice file | The request for the file | Hugging Face |
| A note has an image from the internet | The request for the image | The site that hosts it |
| The app looks for a new version | The request for the list of versions. In the Microsoft Store version, the Store does this | GitHub or Microsoft |
| The spell checker needs its dictionary | The request for the file. The text you write is not sent | Google |

Every request over the internet shows your IP address to whoever receives it. Each service handles that data under its own privacy policy.

### What you can do

- **Disconnect** any service on its own screen in Sunup.
- **Choose the areas** ChatGPT and Claude can see. They all start closed.
- **Erase everything:** delete the notes folder and the app's data folder (`%APPDATA%\Sunup`). With the Microsoft Store version, uninstalling already deletes the data it created, except the notes.

### AI answers

The Assistant's answers are generated by artificial intelligence and may contain mistakes. If one is inappropriate, use **Report an answer**, in the Assistant.

### Contact

Questions: [open an issue](https://github.com/lucasfbb/sunup/issues). It is public, so leave personal data out. Security issues: see [SECURITY.md](SECURITY.md).

Last change: 2026-12-26.
