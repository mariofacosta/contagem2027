/* ==========================================================================
   VALPAÇOS — CONTAGEM DECRESCENTE 2027
   Sem bibliotecas externas. Três partes:
     1. RELÓGIO   que horas são e quanto falta
     2. PÁGINA    contador, últimos 10 segundos, chegada, partilha, direto
     3. CENÁRIO   partículas e fogo de artifício sobre a fotografia (canvas)
   ========================================================================== */
(() => {
  'use strict';

  /* ------------------------------------------------------- CONFIGURAÇÃO */
  const CONFIG = {
    // 1 de janeiro de 2027, 00h00 em Europe/Lisbon.
    // No inverno, Portugal continental está em UTC+0, por isso o desvio é +00:00.
    alvo: '2027-01-01T00:00:00+00:00',

    // true: corrige aparelhos com a hora errada, comparando-os com o relógio do servidor.
    // Ligar só depois de confirmar com ?relogio que o servidor está certo:
    // um servidor atrasado atrasaria a contagem de toda a gente.
    acertarPeloServidor: false,

    // Permite ensaiar com ?teste=15 no fim do endereço (faz de conta que faltam 15 s).
    // A página mostra sempre um aviso quando está em ensaio.
    permitirEnsaio: true,

    // Vídeo da cidade (assets/cidade.mp4): segundos depois da meia-noite em que
    // o «Feliz Ano Novo 2027» encolhe e deixa o vídeo em destaque.
    segundosAteEncolher: 7,

    // Segundo em que o vídeo começa à meia-noite. Em 4 salta o logótipo de abertura,
    // que ficava por trás do «2027». No botão para rever, começa sempre do princípio.
    inicioDoVideo: 4,

    // Ficheiro com o endereço do YouTube. É relido de 2 em 2 minutos.
    ficheiroDireto: 'assets/transmissao.json',

    textoPartilha: 'Acompanhe connosco a chegada de 2027. O Município de Valpaços deseja-lhe um Feliz Ano Novo!'
  };

  const $ = id => document.getElementById(id);
  const corpo = document.body;
  const esperar = ms => new Promise(r => setTimeout(r, ms));
  const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
  let pausado = false;
  const parado = () => pausado || semMovimento.matches;

  /* =====================================================================
     1. RELÓGIO
     Nunca se somam segundos: em cada atualização calcula-se de novo
     a diferença entre a hora atual e a hora de destino.
     ===================================================================== */
  const ALVO = Date.parse(CONFIG.alvo);
  let desvio = 0;      // correção face ao servidor (ms)
  let ensaio = null;   // avanço artificial no modo de ensaio (ms)

  const agora = () => Date.now() + (ensaio !== null ? ensaio : desvio);
  const falta = () => ALVO - agora();

  const parametros = new URLSearchParams(location.search);
  const pedido = parametros.get('teste');
  const emissao = parametros.has('emissao'); // imagem limpa para o OBS
  corpo.classList.toggle('emissao', emissao);
  if (CONFIG.permitirEnsaio && pedido !== null && isFinite(pedido) && pedido !== '') {
    ensaio = ALVO - Number(pedido) * 1000 - Date.now();
    avisar('Ensaio: a hora desta página é simulada');
  }
  function avisar(texto) {
    if (emissao) return;
    const aviso = document.createElement('p');
    aviso.textContent = texto;
    aviso.style.cssText = 'position:fixed;left:8px;bottom:8px;margin:0;padding:4px 10px;background:#fff;color:#050F26;font-size:14px;z-index:9';
    corpo.append(aviso);
  }

  /* O cabeçalho "Date" do servidor só tem segundos inteiros. Cada resposta diz-nos
     que o desvio real está dentro de um intervalo; cruzando várias, o intervalo aperta.
     Se a hora do aparelho couber nesse intervalo está certa e não se mexe nela. */
  async function acertarRelogio() {
    if (!(CONFIG.acertarPeloServidor || parametros.has('relogio')) || ensaio !== null || !location.protocol.startsWith('http')) return;
    let min = -Infinity, max = Infinity;
    for (let i = 0; i < 5; i++) {
      try {
        const t0 = Date.now();
        const r = await fetch(`${CONFIG.ficheiroDireto}?h=${t0}`, { method: 'HEAD', cache: 'no-store' });
        const t1 = Date.now();
        const servidor = Date.parse(r.headers.get('Date'));
        if (!servidor || Number(r.headers.get('Age')) > 0) return; // resposta de cache: não serve
        min = Math.max(min, servidor - t1);
        max = Math.min(max, servidor + 1000 - t0);
      } catch { return; } // sem rede: fica a hora do aparelho
      await esperar(1170); // apanha pontos diferentes do segundo
    }
    if (parametros.has('relogio')) { // ?relogio no endereço: mostra a comparação
      const d = min <= 0 && max >= 0 ? 0 : (min + max) / 2000;
      avisar(d ? `Servidor ${Math.abs(d).toFixed(1)} s ${d > 0 ? 'adiantado' : 'atrasado'} em relação a este aparelho` : 'Servidor e aparelho com a mesma hora');
      parametros.delete('relogio');
    }
    if (!CONFIG.acertarPeloServidor || min > max || falta() < 20000) return; // medição incoerente, ou já é tarde para mexer
    desvio = (min <= 0 && max >= 0) ? 0 : Math.round((min + max) / 2);
    tique();
  }

  /* =====================================================================
     2. PÁGINA
     ===================================================================== */
  let modo = null;          // 'contagem' | 'final' | 'chegada'
  let relogio = 0;          // temporizador da próxima atualização
  let ultimoNumero = null;
  let ultimoMinuto = null;

  function mudarModo(novo) {
    modo = novo;
    corpo.classList.remove('modo-contagem', 'modo-final', 'modo-chegada');
    corpo.classList.add('modo-' + novo);
  }

  function criarMetal(texto, cor) {
    const el = document.createElement('span');
    el.className = 'metal ' + cor;
    el.dataset.t = el.textContent = texto;
    return el;
  }

  /* Atualiza o ecrã e marca a próxima atualização para a mudança exata de segundo. */
  function tique() {
    clearTimeout(relogio);
    const ms = falta();
    const s = Math.ceil(ms / 1000); // o zero aparece exatamente à meia-noite

    if (s <= 0) {
      if (modo === 'chegada') return;
      // Se a página está escondida, espera: a pessoa vê a chegada quando voltar.
      if (document.hidden && modo) return;
      chegar(modo !== null || ms > -4000);
      return;
    }
    if (modo === 'chegada') fecharVideo();
    if (modo === 'chegada') $('seis').getAnimations().concat($('sete').getAnimations()).forEach(a => a.cancel());

    if (s <= 10) {
      if (modo !== 'final') { mudarModo('final'); ultimoNumero = null; }
      mostrarFinal(s);
    } else {
      if (modo !== 'contagem') mudarModo('contagem');
      mostrarContagem(s);
    }
    if (s <= inicioCarga) carregarVideo();
    manterEcraLigado(s);
    relogio = setTimeout(tique, ms - (s - 1) * 1000 + 4);
  }

  /* ---------------------------------------------------------- Contagem */
  const unidades = {};
  document.querySelectorAll('.unidade').forEach(el => {
    const caixa = el.querySelector('.algarismos');
    const casas = [0, 1].map(() => {
      const c = document.createElement('span');
      c.className = 'casa';
      caixa.append(c);
      return c;
    });
    unidades[el.dataset.unidade] = { el, casas };
  });

  function escreverCasa(casa, algarismo) {
    if (casa.dataset.v === algarismo) return;
    const antigo = casa.lastElementChild;
    const novo = criarMetal(algarismo, 'metal26');
    const animar = antigo && !parado() && !document.hidden;
    casa.dataset.v = algarismo;
    if (!animar) { casa.replaceChildren(novo); return; }
    casa.replaceChildren(antigo, novo);
    antigo.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(.2em) scale(.94)' }],
      { duration: 280, easing: 'ease-in', fill: 'forwards' }).onfinish = () => antigo.remove();
    novo.animate([{ opacity: 0, transform: 'translateY(-.22em)' }, { opacity: 1, transform: 'none' }],
      { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  function mostrarContagem(s) {
    const valores = {
      dias: Math.floor(s / 86400),
      horas: Math.floor(s / 3600) % 24,
      minutos: Math.floor(s / 60) % 60,
      segundos: s % 60
    };
    let soZeros = true;
    for (const nome in valores) {
      const { el, casas } = unidades[nome];
      const texto = String(valores[nome]).padStart(2, '0');
      if (valores[nome]) soZeros = false;
      el.classList.toggle('zerada', soZeros && nome !== 'segundos');
      escreverCasa(casas[0], texto[0]);
      escreverCasa(casas[1], texto[1]);
    }

    // Leitores de ecrã: texto atualizado por minuto e avisos só nos momentos-chave.
    const minuto = Math.floor(s / 60);
    if (minuto !== ultimoMinuto) {
      ultimoMinuto = minuto;
      ceu.refrescar();
      const p = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
      $('leitura').textContent = `Faltam ${p(valores.dias, 'dia', 'dias')}, ${p(valores.horas, 'hora', 'horas')} e ${p(valores.minutos, 'minuto', 'minutos')} para 2027.`;
    }
    if (s === 600 || s === 300) anunciar(`Faltam ${s / 60} minutos para 2027.`);
    if (s === 60) anunciar('Falta 1 minuto para 2027.');
  }

  function anunciar(texto) { $('anuncio').textContent = texto; }

  /* Visitantes noutro fuso horário (emigrantes, por exemplo) */
  if (new Date(ALVO).getTimezoneOffset() !== 0) {
    const hora = new Date(ALVO).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
    $('fuso').textContent = `No seu fuso horário, a meia-noite de Valpaços chega às ${hora}.`;
    $('fuso').hidden = false;
  }

  /* ----------------------------------------------- Últimos 10 segundos */
  const luzes = Array.from({ length: 10 }, (_, i) => {
    const l = document.createElement('i');
    l.style.setProperty('--i', i);
    $('roda').append(l);
    return l;
  });

  function mostrarFinal(n) {
    if (n === ultimoNumero) return;
    if (ultimoNumero === null) { anunciar('Faltam 10 segundos.'); $('numero').replaceChildren(); }
    ultimoNumero = n;
    luzes.forEach((l, i) => l.classList.toggle('acesa', i <= 10 - n)); // ao 1, as dez estão acesas

    const caixa = $('numero');
    const antigo = caixa.lastElementChild;
    const novo = criarMetal(String(n), 'metal27');
    if (parado()) { caixa.replaceChildren(novo); return; }
    caixa.replaceChildren(...(antigo ? [antigo, novo] : [novo]));
    if (antigo) {
      antigo.getAnimations().forEach(a => a.cancel());
      antigo.animate([{ opacity: 1, transform: 'scale(.94)' }, { opacity: 0, transform: 'scale(.35)' }],
        { duration: 240, easing: 'ease-in', fill: 'forwards' }).onfinish = () => antigo.remove();
    }
    const forca = 1.5 + (10 - n) * 0.09; // cada segundo entra de mais longe
    novo.animate([
      { opacity: 0, transform: `scale(${forca})`, easing: 'cubic-bezier(.2,.9,.25,1)' },
      { opacity: 1, transform: 'scale(1)', offset: .32, easing: 'linear' },
      { opacity: 1, transform: 'scale(.94)' }
    ], { duration: 1000, fill: 'forwards' });
    ceu.pulsar(centro(caixa), 10 - n);
  }

  /* Centro de um elemento em coordenadas do cenário */
  function centro(el, vertical = .5) {
    const r = el.getBoundingClientRect(), c = $('ceu').getBoundingClientRect();
    return { x: r.left + r.width / 2 - c.left, y: r.top + r.height * vertical - c.top };
  }

  /* ----------------------------------------------------------- Chegada */
  async function chegar(aoVivo) {
    const seis = $('seis'), sete = $('sete');
    const aindaChegada = () => modo === 'chegada';
    anunciar('Feliz Ano Novo! O Município de Valpaços deseja a todos um excelente 2027.');

    // Quem abre a página já em 2027, ou não quer movimento, vê logo o resultado final.
    if (!aoVivo || parado()) {
      mudarModo('chegada');
      ceu.festejar(false);
      carregarVideo();
      mostrarBotaoVideo();
      return;
    }

    // 0,0 s  o zero, com a roda completa e o primeiro fogo de artifício
    if (modo !== 'final') mudarModo('final');
    mostrarFinal(0);
    modo = 'chegada';
    ceu.festejar(true);
    const comVideo = iniciarVideo(false); // o vídeo arranca exatamente às 00:00
    await esperar(1100);
    if (!aindaChegada()) return;

    // 1,1 s  aparece 2026, com o 7 ainda fora do ecrã
    const feliz = document.querySelector('.feliz'), mensagem = document.querySelector('.mensagem');
    feliz.style.opacity = mensagem.style.opacity = 0;
    seis.style.visibility = 'visible';
    sete.style.visibility = 'hidden';
    corpo.classList.add('a-revelar');
    mudarModo('chegada');
    await esperar(900);

    // 2,0 s  o 7 cai e esmaga o 6 (o mesmo gesto do vídeo de Passagem de Ano)
    sete.style.visibility = 'visible';
    await sete.animate([{ transform: 'translateY(-110vh) rotate(-7deg)' }, { transform: 'translateY(-.55em) rotate(0)' }],
      { duration: 340, easing: 'cubic-bezier(.6,0,1,.8)', fill: 'forwards' }).finished.catch(() => {});
    seis.animate([{ transform: 'none' }, { transform: 'scale(1.35,.04)', opacity: 1, offset: .75 }, { transform: 'scale(1.5,0)', opacity: 0 }],
      { duration: 130, fill: 'forwards' });
    sete.animate([
      { transform: 'translateY(-.55em)', easing: 'ease-in' },
      { transform: 'scale(1.1,.82)', offset: .16, easing: 'ease-out' },
      { transform: 'translateY(-.13em) scale(.97,1.04)', offset: .42, easing: 'ease-in' },
      { transform: 'scale(1.03,.96)', offset: .66 },
      { transform: 'none' }
    ], { duration: 720, fill: 'forwards' });
    await esperar(115);
    $('ano').animate([0, 9, -6, 3, 0].map(y => ({ transform: `translateY(${y}px)` })), { duration: 320 });
    ceu.impacto(centro(sete, .8));
    await esperar(480);

    // 2,9 s  «Feliz Ano Novo» e, a seguir, a mensagem do Município
    const surgir = { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' };
    feliz.style.opacity = 1;
    feliz.animate([{ opacity: 0, letterSpacing: '.3em' }, { opacity: 1, letterSpacing: '.07em' }], surgir);
    await esperar(900);
    mensagem.style.opacity = 1;
    mensagem.animate([{ opacity: 0 }, { opacity: 1 }], surgir);
    await esperar(700);
    feliz.style.opacity = mensagem.style.opacity = '';
    corpo.classList.remove('a-revelar');
    seis.style.visibility = '';
    if (await comVideo) {
      await esperar(Math.max(0, CONFIG.segundosAteEncolher * 1000 - 5180));
      if (aindaChegada() && corpo.classList.contains('com-video')) { mostrarBotaoVideo(); encolher(); }
    }
    mostrarBotaoVideo();
  }

  /* --------------------------------------------------- Vídeo da cidade */
  const video = $('video'), botaoVideo = $('botao-video');
  let videoFalhou = false, videoPedido = false;
  // Cada visitante começa a carregar o vídeo num momento diferente (entre 10 e 3 minutos antes)
  const inicioCarga = emissao ? 600 : 180 + Math.random() * 420;
  let videoPronto = null; // promessa: o ficheiro já está todo no aparelho

  // Escolhe a melhor versão que o aparelho consegue mostrar
  const versoes = [
    { url: 'assets/cidade-av1.mp4', tipo: 'video/mp4; codecs="av01.0.08M.08"', soGrande: true },
    { url: 'assets/cidade-720.mp4', tipo: 'video/mp4' }
  ];
  const versao = versoes.find(v => (!v.soGrande || innerWidth > 900) && video.canPlayType(v.tipo)) || versoes[1];
  const apple = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent) || /iPhone|iPad|iPod/.test(navigator.userAgent);

  /* O vídeo é descarregado inteiro antes da meia-noite. Assim não pára a meio e toca
     no iPhone mesmo em servidores que não aceitam pedidos parciais (Range). */
  function carregarVideo() {
    if (videoPedido) return;
    videoPedido = true;
    videoPronto = fetch(versao.url)
      .then(r => { if (!r.ok) throw r; return r.blob(); })
      .then(b => { if (!video.src) video.src = URL.createObjectURL(new Blob([b], { type: 'video/mp4' })); })
      .catch(() => { if (!video.src) video.src = versao.url; }); // página aberta sem servidor, por exemplo
  }
  video.addEventListener('error', () => { if (!video.src) return; videoFalhou = true; fecharVideo(); mostrarBotaoVideo(); });

  /* Os navegadores só deixam arrancar sozinho um vídeo sem som */
  async function iniciarVideo(comSom) {
    if (videoFalhou || !$('direto').hidden) return false;
    carregarVideo();
    // Ainda não chegou todo: mostra-o à medida que chega (o Safari tem de esperar)
    if (!video.src && !apple) video.src = versao.url;
    if (!video.src) await videoPronto;
    if (modo !== 'chegada') return false;
    try {
      video.currentTime = comSom ? 0 : CONFIG.inicioDoVideo;
      video.muted = !(comSom || emissao);
      try { await video.play(); }
      catch (e) { if (video.muted) throw e; video.muted = true; await video.play(); }
    } catch { return false; } // poupança de energia, por exemplo: fica o fogo de artifício
    corpo.classList.add('com-video');
    return true;
  }

  /* Reduz o «Feliz Ano Novo 2027» e arruma-o fora do centro do vídeo */
  function encolher() {
    corpo.classList.remove('compacto');
    const f = $('fecho'); f.style.transition = 'none';
    const n = $('noite').getBoundingClientRect(), r = f.getBoundingClientRect();
    const topo = document.querySelector('.estandarte').getBoundingClientRect().bottom - n.top;
    const ano = $('ano').querySelector('.metal').getBoundingClientRect().left;
    let k, y, x = n.width / 2;
    if (matchMedia('(orientation: portrait)').matches) {
      const faixa = n.height / 2 - n.width * 9 / 32;             // topo do vídeo
      k = Math.min(.85, (faixa - topo - 20) / r.height);
      y = (topo + faixa) / 2;
    } else {
      // ecrã deitado: canto inferior esquerdo, para deixar livre o centro do vídeo
      k = .42;
      y = n.height - 22 - r.height * k / 2;
      x = n.width * .045 + (n.left + n.width / 2 - ano) * k;
    }
    corpo.style.setProperty('--ck', Math.max(.25, k).toFixed(3));
    corpo.style.setProperty('--cx', `${(n.left + x - r.left - r.width / 2).toFixed(1)}px`);
    corpo.style.setProperty('--cy', `${(y - (r.top - n.top + r.height / 2)).toFixed(1)}px`);
    void f.offsetWidth; f.style.transition = '';
    corpo.classList.add('compacto');
  }
  let aAjustar = 0;
  addEventListener('resize', () => {
    clearTimeout(aAjustar);
    aAjustar = setTimeout(() => { if (corpo.classList.contains('compacto')) encolher(); }, 200);
  });

  function fecharVideo() {
    video.pause();
    corpo.classList.remove('com-video', 'compacto');
  }
  video.addEventListener('ended', () => { fecharVideo(); ceu.animar(); mostrarBotaoVideo(); });

  function mostrarBotaoVideo() {
    const aPassar = corpo.classList.contains('com-video');
    botaoVideo.hidden = modo !== 'chegada' || videoFalhou || !$('direto').hidden;
    botaoVideo.textContent = !aPassar ? 'Ver o vídeo da cidade' : video.muted ? 'Ligar o som' : 'Desligar o som';
  }
  botaoVideo.addEventListener('click', async () => {
    if (corpo.classList.contains('com-video')) video.muted = !video.muted;
    else {
      if (!video.src) botaoVideo.textContent = 'A carregar o vídeo…';
      if (await iniciarVideo(true)) { mostrarBotaoVideo(); encolher(); }
    }
    mostrarBotaoVideo();
  });

  /* ---------------------- Impede que o telemóvel se apague perto da hora */
  let bloqueio = null;
  async function manterEcraLigado(s) {
    if (s > 900 || bloqueio || !navigator.wakeLock || document.hidden) return;
    bloqueio = true;
    try {
      bloqueio = await navigator.wakeLock.request('screen');
      bloqueio.addEventListener('release', () => { bloqueio = null; });
      const b = bloqueio;
      setTimeout(() => b.release().catch(() => {}), s * 1000 + 180000);
    } catch { /* bateria fraca ou sem autorização: segue sem isto */ }
  }

  /* ---------------------------------------------------------- Partilha */
  const endereco = location.origin === 'null' ? location.href.split(/[?#]/)[0] : location.origin + location.pathname;
  $('partilhar').addEventListener('click', async () => {
    const botao = $('partilhar');
    if (navigator.share) {
      try { await navigator.share({ title: document.title, text: CONFIG.textoPartilha, url: endereco }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(endereco);
      botao.textContent = 'Ligação copiada';
      anunciar('Ligação copiada.');
      setTimeout(() => { botao.textContent = 'Partilhar'; }, 2500);
    } catch { prompt('Copie esta ligação para partilhar:', endereco); }
  });

  /* --------------------------------------------- Transmissão em direto */
  let videoAtual = '';

  /* Aceita os vários formatos de endereço do YouTube e devolve o de incorporação */
  function lerYouTube(texto) {
    let u;
    try { u = new URL(String(texto || '').trim()); } catch { return ''; }
    const site = u.hostname.replace(/^(www|m)\./, '');
    if (!['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(site)) return '';
    const base = 'https://www.youtube-nocookie.com/embed/';
    const canal = u.searchParams.get('channel') || (u.pathname.match(/^\/channel\/(UC[\w-]{22})/) || [])[1];
    if (canal && /^UC[\w-]{22}$/.test(canal)) return `${base}live_stream?channel=${canal}&autoplay=1&playsinline=1`;
    const id = site === 'youtu.be' ? u.pathname.slice(1)
      : u.searchParams.get('v') || (u.pathname.match(/^\/(?:live|embed|shorts)\/([\w-]+)/) || [])[1];
    return /^[\w-]{11}$/.test(id || '') ? `${base}${id}?autoplay=1&playsinline=1&rel=0` : '';
  }

  const botaoDireto = $('ver-direto');
  async function procurarDireto() {
    if (!location.protocol.startsWith('http') || document.hidden) return;
    try {
      const r = await fetch(`${CONFIG.ficheiroDireto}?v=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) return;
      const video = lerYouTube((await r.json()).url);
      if (video === videoAtual) return;
      videoAtual = video;
      $('ecra').replaceChildren(botaoDireto);
      $('direto').hidden = !video;
      corpo.classList.toggle('com-direto', !!video);
    } catch { /* sem transmissão, o contador continua igual */ }
  }
  botaoDireto.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = videoAtual;
    f.title = 'Transmissão em direto do Município de Valpaços';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin'; // exigido pelo YouTube
    $('ecra').replaceChildren(f);
    f.focus();
  });

  /* =====================================================================
     3. CENÁRIO
     Uma tela transparente por cima da fotografia (e, depois da meia-noite, do vídeo)
     onde se desenham só as partículas e o fogo de artifício.
     ===================================================================== */
  const ceu = (() => {
    const tela = $('ceu'), c = tela.getContext('2d');
    const QUENTE = '255,200,120', LUZ = '240,255,255', PRATA = '214,236,238', AQUA = '132,204,208', ROMA = '236,62,72';
    let L = 0, A = 0, dpr = 1, qualidade = 1;
    let po = [], foguetes = [], faiscas = [], ondas = [], clarao = [];
    let festa = 0, proximo = 0, anterior = 0, pedidoQuadro = 0, somaLenta = 0;

    const entre = (a, b) => a + Math.random() * (b - a);

    /* Manchas de luz pré-desenhadas (muito mais leves do que shadowBlur) */
    const manchas = {};
    for (const cor of [QUENTE, LUZ, PRATA, AQUA, ROMA]) {
      const m = manchas[cor] = document.createElement('canvas');
      m.width = m.height = 64;
      const x = m.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, `rgba(${cor},1)`); g.addColorStop(.18, `rgba(${cor},.55)`);
      g.addColorStop(.5, `rgba(${cor},.12)`); g.addColorStop(1, `rgba(${cor},0)`);
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    }
    function mancha(cor, x, y, raio, alfa) {
      c.globalAlpha = Math.min(1, alfa);
      c.drawImage(manchas[cor], x - raio, y - raio, raio * 2, raio * 2);
    }

    /* -------------------------------------------------------- Tamanho */
    function construir() {
      const r = tela.getBoundingClientRect();
      if (!r.width || (Math.abs(r.width - L) < 1 && Math.abs(r.height - A) < 1)) return;
      L = r.width; A = r.height;
      dpr = Math.min(devicePixelRatio || 1, L < 700 ? 2 : 1.5) * (qualidade < .5 ? .5 : qualidade < .9 ? .7 : 1);
      tela.width = Math.round(L * dpr); tela.height = Math.round(A * dpr);
      po = Array.from({ length: Math.round(Math.min(70, 24 + L / 30)) }, novoPo);
    }

    const novoPo = () => ({ x: entre(0, L), y: entre(0, A), v: entre(5, 16), d: entre(-5, 5), r: entre(1.6, 4.6), f: entre(0, 6.3) });

    /* ----------------------------------------------- Fogo de artifício */
    /* As explosões ao acaso evitam o texto, para «Feliz Ano Novo 2027» se ler sempre */
    function sitioLivre() {
      const t = tela.getBoundingClientRect(), f = document.querySelector('.feliz').getBoundingClientRect(), n = $('ano').getBoundingClientRect();
      const margem = Math.min(L * .06, 70);
      const meia = Math.min(L, n.width || L) * .5 + margem, cx = n.left + n.width / 2 - t.left;
      let p;
      for (let i = 0; i < 12; i++) {
        p = { x: entre(L * .06, L * .94), y: entre(A * .07, A * .5) };
        if (Math.abs(p.x - cx) > meia || p.y < f.top - t.top - margem) return p;
      }
      return { x: Math.random() < .5 ? L * .1 : L * .9, y: Math.max(A * .1, f.top - t.top - margem * 1.5) };
    }

    function lancar(x, alvoY, tipo) {
      if (x === undefined) ({ x, y: alvoY } = sitioLivre());
      alvoY = alvoY || sitioLivre().y;
      const y0 = A - Math.min(A * .13, 120), t = entre(.75, 1.05);
      foguetes.push({ x, y: y0, vx: entre(-14, 14), vy: -2 * (y0 - alvoY) / t, g: 2 * (y0 - alvoY) / (t * t), t, tipo });
    }

    function faisca(x, y, vx, vy, vida, cor, extra) {
      if (faiscas.length < 1700 * qualidade) faiscas.push({ x, y, vx, vy, vida, t: vida, cor, g: 42, a: 1.5, l: 2, ...extra });
    }

    function rebentar(x, y, tipo) {
      const escala = Math.min(1.15, Math.max(.62, Math.min(L, A) / 800));
      const n = Math.round(entre(105, 145) * qualidade);
      tipo = tipo || ['peonia', 'peonia', 'salgueiro', 'roma'][Math.random() * 4 | 0];
      const cor = Math.random() < .55 ? AQUA : Math.random() < .5 ? PRATA : QUENTE;
      const vel = entre(210, 300) * escala;
      clarao.push({ x, y, t: .5, cor: tipo === 'salgueiro' ? QUENTE : cor });
      for (let i = 0; i < n; i++) {
        const ang = i / n * 6.283 + entre(-.05, .05), z = Math.sqrt(1 - Math.random() ** 2 * .9);
        const vx = Math.cos(ang) * vel * z, vy = Math.sin(ang) * vel * z;
        if (tipo === 'salgueiro') faisca(x, y, vx * .8, vy * .8, entre(1.9, 2.8), i % 3 ? AQUA : LUZ, { g: 62, a: 1.25, l: 1.6, cauda: .3 });
        else if (tipo === 'roma') {
          // Romã: as do brasão de Valpaços. Casca aqua e bagos vermelhos.
          if (i % 2) faisca(x, y, Math.cos(ang) * vel * .95, Math.sin(ang) * vel * .95, entre(1.3, 1.6), AQUA, {});
          else faisca(x, y, vx * Math.random() * .62, vy * Math.random() * .62, entre(1.5, 2), ROMA, { l: 2.6, cauda: .03 });
        }
        else faisca(x, y, vx, vy, entre(1.1, 1.7), i % 5 ? cor : LUZ, {});
      }
    }

    /* ------------------------------------------------------- Desenho */
    function desenhar(dt, tempo) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
      c.clearRect(0, 0, tela.width, tela.height);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.globalCompositeOperation = 'lighter';

      // Clarão que cada explosão projeta no céu
      clarao = clarao.filter(k => (k.t -= dt) > 0);
      for (const k of clarao) mancha(k.cor, k.x, k.y, Math.min(L, A) * .55, k.t * .8);

      // Partículas: brancas na espera, aqua na festa
      for (const p of po) {
        p.y += p.v * dt * (festa ? 1.9 : 1); p.x += (p.d + Math.sin(tempo * .5 + p.f) * 7) * dt;
        if (p.y > A + 5) { p.y = -5; p.x = entre(0, L); }
        const v = .34 + .3 * Math.sin(tempo * 1.1 + p.f);
        mancha(festa ? AQUA : PRATA, p.x, p.y, p.r * (festa ? 1.7 : 1.2), v * (festa ? 1.4 : 1));
      }

      // Ondas de luz dos últimos segundos
      ondas = ondas.filter(o => (o.t += dt) < o.dur);
      for (const o of ondas) {
        const p = o.t / o.dur;
        c.globalAlpha = (1 - p) ** 2 * .6; c.strokeStyle = `rgb(${o.cor})`; c.lineWidth = 1 + 5 * (1 - p);
        c.beginPath(); c.ellipse(o.x, o.y, o.r * (1 - (1 - p) ** 3), o.r * o.ach * (1 - (1 - p) ** 3), 0, 0, 6.3); c.stroke();
      }

      // Foguetes a subir
      for (const f of foguetes) {
        f.t -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += f.g * dt;
        mancha(LUZ, f.x, f.y, 6, .9);
        if (Math.random() < .7) faisca(f.x, f.y, entre(-9, 9), entre(10, 40), entre(.25, .5), QUENTE, { l: 1.1, cauda: .02 });
        if (f.t <= 0) rebentar(f.x, f.y, f.tipo);
      }
      foguetes = foguetes.filter(f => f.t > 0);

      // Faíscas: um traço curto na direção do movimento
      c.lineCap = 'round';
      faiscas = faiscas.filter(f => (f.t -= dt) > 0);
      for (const f of faiscas) {
        const trav = Math.exp(-f.a * dt);
        f.vx *= trav; f.vy = f.vy * trav + f.g * dt;
        f.x += f.vx * dt; f.y += f.vy * dt;
        const p = f.t / f.vida, k = f.cauda || .12;
        c.globalAlpha = Math.min(1, p * 1.8) * (p < .3 ? entre(.45, 1) : 1);
        c.strokeStyle = `rgb(${f.cor})`; c.lineWidth = f.l;
        c.beginPath(); c.moveTo(f.x, f.y); c.lineTo(f.x - f.vx * k, f.y - f.vy * k); c.stroke();
        if (f.l > 1.2 && qualidade > .5) mancha(f.cor, f.x, f.y, 7, p * .9);
      }
    }

    function quadro(t) {
      pedidoQuadro = requestAnimationFrame(quadro);
      const ativo = festa || foguetes.length || faiscas.length || ondas.length || modo === 'final';
      const passou = t - anterior;
      if (!ativo && passou < 31) return;       // em espera bastam 30 imagens por segundo
      anterior = t;
      const dt = Math.max(0, Math.min(.05, passou / 1000));

      // Telemóvel lento: menos faíscas e menos resolução, para continuar fluido
      if (ativo) {
        somaLenta = passou > 60 ? somaLenta + 4 : passou > 26 ? somaLenta + 1 : Math.max(0, somaLenta - .5);
        if (somaLenta > 24 && qualidade > .4) {
          qualidade -= .2; somaLenta = 0;
          L = 0; construir(); // volta a preparar o cenário com menos pontos por ecrã
        }
      }

      if (festa) {
        festa += dt;
        proximo -= dt;
        // com o vídeo em destaque não se lançam mais foguetes desenhados
        if (proximo <= 0 && !corpo.classList.contains('compacto')) {
          lancar();
          if (festa < 26 && Math.random() < .45) lancar();
          proximo = festa < 26 ? entre(.25, .6) : festa < 120 ? entre(.8, 1.7) : entre(2.2, 4.5);
        }
      }
      desenhar(dt, t / 1000);
    }

    /* Imagem fixa, para quem parou as animações */
    function imagemFixa() {
      foguetes = []; faiscas = []; ondas = []; clarao = [];
      if (modo === 'chegada') {
        [[.08, .2, 'roma'], [.92, .17, 'peonia'], [.91, .52, 'salgueiro'], [.1, .55, 'peonia']].forEach(([x, y, t]) => rebentar(L * x, A * y, t));
        for (let i = 0; i < 14; i++) desenhar(.04, 0);
      }
      desenhar(0, 0);
    }

    function andar() {
      cancelAnimationFrame(pedidoQuadro); pedidoQuadro = 0;
      if (document.hidden) return;
      if (parado()) { imagemFixa(); return; }
      anterior = performance.now();
      pedidoQuadro = requestAnimationFrame(quadro);
    }

    new ResizeObserver(() => { construir(); if (parado()) imagemFixa(); }).observe(tela);
    construir();

    return {
      andar,
      animar() { festa = 30; proximo = .3; if (parado()) imagemFixa(); },
      refrescar() { if (parado()) imagemFixa(); },
      /* Um segundo da contagem final: onda de luz, faíscas e um clarão sobre a cidade */
      pulsar({ x, y }, passo) {
        clarao.push({ x, y, t: .32 + passo * .03, cor: AQUA });
        ondas.push({ x, y, t: 0, dur: .95, r: Math.max(L, A) * (.35 + passo * .035), ach: 1, cor: AQUA });
        const n = (18 + passo * 6) * qualidade;
        for (let i = 0; i < n; i++) {
          const a = entre(0, 6.283), v = entre(180, 380 + passo * 30);
          faisca(x + Math.cos(a) * 60, y + Math.sin(a) * 60, Math.cos(a) * v, Math.sin(a) * v, entre(.5, 1), i % 3 ? AQUA : LUZ, { a: 2.2 });
        }
      },
      /* O 7 a bater no chão */
      impacto({ x, y }) {
        clarao.push({ x, y, t: .6, cor: AQUA });
        ondas.push({ x, y, t: 0, dur: .9, r: L * .6, ach: .16, cor: LUZ });
        for (let i = 0; i < 150 * qualidade * Math.min(1, .35 + L / 1400); i++) {
          const a = entre(-Math.PI, 0), v = entre(120, 560);
          faisca(x + entre(-40, 40), y, Math.cos(a) * v * 1.25, Math.sin(a) * v * .8, entre(.7, 1.7), i % 4 ? AQUA : LUZ, { g: 420, a: 1 });
        }
        for (let i = 0; i < 5; i++) lancar(undefined, 0, i % 2 ? 'roma' : undefined);
      },
      festejar(aoVivo) {
        festa = aoVivo ? .01 : 30;   // quem chega mais tarde vê um ritmo mais calmo
        proximo = .9;
        if (parado()) { imagemFixa(); return; }
        if (aoVivo) for (const x of [.12, .3, .7, .88]) lancar(L * x, entre(A * .1, A * .3), 'peonia');
        else { lancar(L * .2); lancar(L * .8); }
      }
    };
  })();

  /* ----------------------------------------------------------- Arranque */
  $('pausa').addEventListener('click', () => {
    pausado = !pausado;
    $('pausa').setAttribute('aria-pressed', pausado);
    $('pausa').textContent = pausado ? 'Retomar animações' : 'Parar animações';
    ceu.andar();
  });
  semMovimento.addEventListener('change', () => ceu.andar());
  document.addEventListener('visibilitychange', () => {
    ceu.andar();
    if (!document.hidden) { tique(); procurarDireto(); }
  });
  addEventListener('pageshow', e => { if (e.persisted) { tique(); ceu.andar(); } });

  tique();
  ceu.andar();
  procurarDireto();
  acertarRelogio();
  setInterval(procurarDireto, 120000);
  // Novo acerto de vez em quando, em momentos diferentes para cada visitante
  setInterval(() => { if (!document.hidden && falta() > 60000) acertarRelogio(); }, 540000 + Math.random() * 240000);
})();
