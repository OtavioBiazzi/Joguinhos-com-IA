# Planejamento do Dublaí 1.4

Diagnóstico: a base é boa (salas, troca de dono, editor e download funcionam). O que falta é fechar buracos de corrida e de sala travada, dar um lugar claro pros modos e tirar cliques da gravação. Não precisa refazer do zero.

## 1. Arrumar (bugs)
- [x] Apertar Espaço logo que a fala acaba mata a gravação nova e troca o take bom por um mudo.
- [x] Ctrl+P, Ctrl+O e Ctrl+F são engolidos pelos atalhos do jogo.
- [x] Dono que está de plateia não tem botão pra abrir a dublagem final. *(feito no código, falta testar jogando)*
- [x] Quem terminou por último sai da sala e ninguém consegue abrir a dublagem final. *(feito no código, falta testar jogando)*
- [x] Sair logo que o vídeo acaba perde a dublagem e mostra um falso "sem espaço". *(feito no código, falta testar jogando)*
- [x] Tirar alguém no meio do Papagaio ou da votação deixa a sala esperando por essa pessoa. *(feito no código, falta testar jogando)*
- [x] Clicar em "Sala" no topo acaba com o Papagaio de todo mundo sem perguntar. *(feito no código, falta testar jogando)*
- [x] Se a aba ficou escondida, o vídeo não é guardado e ninguém avisa. *(feito no código, falta testar jogando)*
- [x] Com o limite de takes, o botão continua oferecendo "Regravar (0)". *(feito no código, falta testar jogando)*
- [x] Abrir o jogar.bat duas vezes mostra um erro de programador. *(feito no código, falta testar jogando)*
- [x] Relógio do vídeo zerava ao pausar, com a imagem parada em outro ponto.
- [x] Voz com efeito podia entrar atrasada na mistura. *(feito no código, falta testar jogando)*
- [x] Barra de som de fundo soltava da mão quando alguém da sala gravava. *(feito no código, falta testar jogando)*

## 2. Refazer (código)
- [x] Pedidos de cena: duas linhas gigantes em `sala.js` viram funções separadas.
- [x] A lista de fases repetida em vários arquivos passa a morar em um lugar só.
- [x] Regras dos modos em `src/modos.js`, sem tela, com testes automáticos.

## 3. Melhorar (fluidez e experiência)
- [x] Modos escolhidos na sala, com explicação de uma linha e o motivo quando não dá pra jogar.
- [x] Enter pula pra próxima fala que falta gravar.
- [x] A onda da sua voz é calculada uma vez, e não a cada quadro.
- [x] Trocar de modo no fim da cena sem voltar pra sala.
- [x] Menu de modos com cartões na sala.
- [x] Lista de falas na direita também em janela média (a partir de 1120 px).
- [x] Player refeito: onda com a cor de cada pessoa, dica ao passar o mouse, clicar no nome pula pra próxima fala, botão de mudo.
- [x] Um menu de baixar só, em todos os modos: Normal, Comprimido e Discord.
- [x] Aviso amarelo pra não trocar de aba nem minimizar enquanto o vídeo é feito.

## 4. Modos novos
- [x] **Improviso**: sem fala original e sem legenda. Dá pra ver a cena com o som de fundo, e cada um inventa.
- [x] **Roteiro trocado**: as legendas são embaralhadas entre as falas, iguais pra todo mundo, evitando texto que não cabe no tempo.
- [x] **Telefone sem fio** (3 ou mais): uma corrente por pessoa, todas andando juntas, pra ninguém ficar parado. Cada um só ouve quem veio antes. No fim a sala ouve cada corrente, do original até o último.

## 5. Ideias extras
- [x] "O que era pra ser": depois do Improviso e do Roteiro trocado, compara a fala original com o que caiu pra cada um.
- [x] Vídeo da partida inteira no Telefone sem fio e no Papagaio (`src/filme.js`).
- [x] Faixa de música do PC no editor.
- [x] Passear pelo site com a sala aberta, com botão fixo pra voltar.
- [x] Aba Vídeo das configurações esmagava a barra de abas; cor branca do perfil sem seleção visível; menu de modos aparece antes de escolher a cena.

## 6. Versão 1.6
- [x] Player da sala: pausar, voltar e pular vale pra todo mundo, com os controles também em tela cheia.
- [x] Voltar ou pausar não estraga o vídeo guardado. Pular pra frente sim: aí ele é gerado em Baixar vídeo.
- [x] Legenda da dublagem final na língua da cena, com "Em português" à parte da tradução usada pra gravar.
- [x] Papagaio com até 10 s pra pensar, "Ouvir de novo" e só então o 3, 2, 1.
- [x] Jogar outra cena enquanto uma baixa: a que estava baixando vai pra fila e continua.
- [x] Assumir as falas de quem caiu (inclusive do dono), na gravação e na tela final. Quem volta pega de volta.
- [x] Efeito Telefone quase não se ouvia; tradutor mostrava "100%" toda vez; tentativa de voltar pra uma sala antiga derrubava a sala nova; botão Próxima fixo no lugar.
- [x] Aviso das falas puladas no fim da gravação, com opção de terminar assim (1.6.1).
- [x] Tradução aguenta o tradutor do Chrome quebrar no meio; personagens de cada pessoa na gravação e em quem falta (1.6.2).
- [x] Compressão do vídeo minimiza pro canto; Distribuir encaixa quem chegou depois (1.6.3).
- [x] Voltar pro take anterior; o dono grava no lugar de quem está demorando (1.6.4).
- [x] Ordem das próximas cenas, plateia na lista da gravação e pesquisa da biblioteca por nome (1.6.5).
- [x] 1.6.6: volume por personagem no editor, um personagem por vez, tela de gravar refeita, voz mudada sempre à vista e perfil com banner, moldura e frase
- [x] 1.6.7: volume até +40 dB (100x) no editor e na voz, com trava pra não rasgar; 3D do Papagaio não some mais por uma travadinha e ganhou botão de ligar; "Gravar no lugar" só aparece pra quem está parado há um minuto e meio; a voz sai crua do microfone e começa sempre normal
- [x] 1.7.1: episódio inteiro em .rar (mais de 1 GB) agora abre, com um abridor próprio que lê aos poucos; .rar escolhido na biblioteca já entra na sala e baixa pra todo mundo; Opções abertas por padrão na gravação
- [x] 1.7.2: volume do microfone no Som, salvo pra sempre, com "Ajustar sozinho"
- [x] 1.7.3: trocar o efeito depois de ver a dublagem agora aparece no resultado e no editor; trocar efeito não reenvia mais o áudio; editor escolhe vários sons (Ctrl), põe efeito em qualquer áudio e gera o vídeo com você assistindo
- [ ] Conferir com gente de verdade em PCs diferentes: tela cheia e tradução no Chrome.

## Fica pra depois
- Remake da biblioteca e da tela de download.
- Servidor próprio de conexão, pra redes que bloqueiam conexão direta.
- Dividir `telas/gravar.js` e `telas/assistir.js`: hoje funcionam, e mexer nisso junto com os modos aumentaria o risco.
