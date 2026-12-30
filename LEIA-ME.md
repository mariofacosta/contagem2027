# Valpaços | Contagem Decrescente 2027
### Instruções para a informática

Página web estática (HTML, CSS e JavaScript). Não precisa de base de dados, PHP, instalação nem compilação. Não usa cookies e não carrega nada de servidores externos.

**Prazo:** a página tem de estar online e testada durante o dia 31 de dezembro de 2026.

## Publicar

1. Copiar todo o conteúdo desta pasta para o servidor, mantendo a estrutura e os nomes. Sugestão de endereço: `https://valpacos.pt/2027/`
2. Em `index.html`, trocar `https://EDITAR-ENDERECO` pelo endereço final (aparece 2 vezes). Serve só para a imagem de partilha no Facebook e no WhatsApp.
3. Abrir a página com `?teste=15` no fim do endereço. Simula a passagem de ano em 15 segundos.
4. Enviar o endereço final ao gabinete de comunicação.

## Requisitos do servidor

- **HTTPS.** Sem ele, o botão de partilha e o ecrã sempre ligado não funcionam.
- **Tipos de ficheiro (MIME):** `.mp4` video/mp4, `.webp` image/webp, `.woff2` font/woff2, `.json` application/json. Em IIS mais antigo é preciso acrescentar `.webp` e `.woff2`, senão dão erro 404.
- **Content-Security-Policy, se existir:** permitir `media-src 'self' blob:`, `connect-src 'self'` e `style-src 'self' 'unsafe-inline'`.
- **Cache:** pode ser longa para `assets/`. Para `index.html`, `script.js` e `style.css`, usar poucos minutos até ao dia 31, para as correções chegarem às pessoas.

## Tráfego previsto

| | Por visitante |
|---|---|
| Página, fotografia e letras | cerca de 1 MB |
| Vídeo | cerca de 23 MB |

O vídeo é descarregado entre 10 e 3 minutos antes da meia-noite, num momento diferente para cada visitante com a página aberta. Quem abre depois só o descarrega se carregar no botão.

**Mil visitantes em simultâneo são cerca de 23 GB em 7 minutos, ou seja, uma média de 440 Mbps.** Se o servidor não aguentar, há duas saídas:
- Pôr a pasta atrás de uma CDN ou num alojamento estático. Todos os ficheiros têm menos de 25 MB, o limite do Cloudflare Pages.
- Apagar os dois ficheiros `.mp4`. A página funciona na mesma, com a fotografia e o fogo de artifício, e pesa cerca de 1 MB.

## Testar

| No fim do endereço | O que mostra |
|---|---|
| `?teste=15` | Os últimos 15 segundos e a chegada de 2027 |
| `?teste=3600` | Falta 1 hora |
| `?teste=-60` | Já passou 1 minuto da meia-noite |

Aparece um aviso de ensaio no canto. Para desligar esta opção no fim, mudar `permitirEnsaio` para `false` em `script.js`.

Testar em iPhone (Safari), Android (Chrome) e computador.

## Integrar numa página existente (alternativa)

    <iframe src="https://ENDERECO/2027/" title="Contagem decrescente para 2027"
      style="width:100%;height:92vh;min-height:620px;border:0"
      allow="web-share; clipboard-write; screen-wake-lock; autoplay; fullscreen"></iframe>

A página própria é preferível. Se o iframe aparecer vazio, verificar os cabeçalhos `X-Frame-Options` e `Content-Security-Policy`.

## Como funciona

- **Hora:** destino fixo em `2027-01-01T00:00:00+00:00`, meia-noite em Europe/Lisbon. A diferença é recalculada a cada segundo a partir da hora do aparelho do visitante.
- **Meia-noite:** automática, sem intervenção no servidor.
- **Falhas:** se o vídeo não carregar, a celebração acontece com a fotografia.
- **Acessibilidade:** respeita a opção «reduzir movimento», tem botão para parar as animações e avisos para leitores de ecrã.

## Ficheiros

| Ficheiro | Função |
|---|---|
| `index.html` | Página e textos |
| `style.css` | Aspeto. Cores no bloco `:root` |
| `script.js` | Contagem e animações. Opções no bloco `CONFIG` |
| `assets/cidade-av1.mp4` | Vídeo 1080p, para computadores |
| `assets/cidade-720.mp4` | Vídeo 720p, para telemóveis e navegadores mais antigos |
| `assets/cidade-*.webp` | Fotografia de fundo |
| `assets/partilha.jpg` | Imagem que aparece ao partilhar |
| `assets/transmissao.json` | Não usado. Deixar como está |

Fontes Cinzel e Montserrat, com licença SIL Open Font (incluída).
