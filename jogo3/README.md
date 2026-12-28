# Dublaí

Jogo de dublagem em grupo que roda no navegador e usa os mods de *The Choicer Voicer* publicados no GameBanana.

## Jogar
https://otaviobiazzi.github.io/Joguinhos-com-IA/jogo3/

Crie a sala e mande o convite. Não existe servidor do jogo: o PeerJS (gratuito) só apresenta os jogadores, e as vozes vão direto de um para o outro.

Para rodar no seu PC, abra `jogar.bat` (precisa do Node.js) e deixe a janela preta aberta. O jogo abre em http://localhost:5174, e esse endereço só funciona no seu PC.

No celular o jogo tem um visual próprio (`celular.css`): navegação embaixo, botões de gravar fixos e, com a cena tocando, virar o aparelho abre o vídeo na tela toda.

## Como funciona
1. **Sala**: o dono escolhe a cena em Cenas e ela baixa sozinha pra todo mundo. Antes de baixar já dá pra ver as vozes e quantas falas cada uma tem. Na sala, clicar numa cena pergunta antes e põe ela como próxima. Qualquer um pode pedir uma cena ou pedir pra trocar a de agora, e o pedido abre na tela do dono. Dá pra filtrar por número de pessoas, e com 4 ou mais na sala o filtro liga sozinho. O canto da tela mostra quanto falta pra cada pessoa. O download pode ser cancelado, e o código no topo copia o convite em qualquer tela.
2. **Papéis**: cada um clica nos seus, ou o dono usa Distribuir (completa os vazios) e Aleatório (sorteia tudo). Um personagem é de uma pessoa só, e papel vazio fica com a voz original.
3. **Gravar**: Espaço grava e para, O ouve o original, P ouve seu take, setas trocam de fala. A barra começa em "prepara", que não conta. O botão Voz junta efeitos (um de voz, um de estilo e um de lugar) e escolhe se vale pra essa fala, pro personagem ou pra todas as suas. Voz feminina e Voz masculina mudam a sua voz sozinhas, sem ajustar nada. Tem efeitos prontos (Cinema, Eco, Rádio...) e Ajustar voz (volume, grave, agudo, tom e eco).
4. **Assistir**: todos veem juntos, e pausar, voltar ou pular vale pra sala toda (K, J, L ou a barra). Depois cada um baixa o vídeo, com ou sem legenda e nomes. Cada um pode regravar só as próprias falas, ou fazer as de quem caiu. As cenas prontas ficam em Minhas dublagens, e o botão Regravar abre a cena de novo sem baixar. A tecla F abre a tela cheia.
5. **Editar vídeo** (opcional): Pôr música abre um áudio do seu PC numa faixa própria (ela não vai junto em Mandar pra sala, só no vídeo). linha do tempo com a imagem, a voz de cada pessoa, a voz original e o som de fundo separados. Corta, muda a ordem, mexe em volume, entrada e saída suave, efeito e tom. Atalhos no botão Atalhos: K toca, J e L pulam 5 segundos, setas pulam 1, vírgula e ponto andam um quadro, S divide. Mandar pra sala passa os cortes pra galera, e cada um gera o vídeo no próprio PC. Também abre em Minhas dublagens.

## Outros modos e opções
O dono escolhe o modo na sala, ou em Outro modo no fim da cena.
- **Improviso**: some a fala original e a legenda, e cada um inventa a sua.
- **Roteiro trocado**: as legendas vêm embaralhadas entre as falas. No fim, "O que era pra ser" mostra a troca.
- **Telefone sem fio** (3 ou mais): cada um ouve só quem veio antes e imita. No fim a sala ouve cada corrente, do original até o último. Quanto mais gente, mais rodadas.
- **Papagaio**: em vez de dublar, todo mundo imita a mesma fala e ganha nota de ritmo e tom. A onda da fala aparece com uma linha correndo, tem contagem de 3 segundos e a sua voz é desenhada por cima. O dono escolhe quantas falas jogar e pode parar no meio.
- **Criar cena**: corte um vídeo seu ou do Internet Archive (até 3 min 30 s), segure F enquanto alguém fala e salve. Aceita legenda .srt, .vtt e .ass.
- **Perfil**: ponha uma foto do PC, enquadre com zoom e, se quiser, arraste a boca pra cima dela. Clique em alguém pra ver o cartão dele.
- **Regras da sala**: votação, limite de takes, abertura com o elenco, fila livre e chat de voz. Tudo vem desligado, e o chat muta todo mundo na gravação.
- **Vídeo**: legenda e nome de quem dubla, na sua tela e no arquivo, em 720p ou 1080p.
- **Traduzir legenda**: na gravação, em português, feito no seu PC. Só funciona no Chrome de computador. Ligou uma vez, vale pras próximas cenas.

## Onde ficam os arquivos
Tudo fica guardado dentro do navegador de cada um. Para limpar: Cenas > Baixadas > Liberar espaço.

Use fone. O microfone liga sozinho na gravação, e em Configurações > Som dá pra trocar e ouvir a própria voz. Se sua voz sair atrasada, mexa em Configurações > Som.

## Se algo der errado
- **Download lento**: o jogo puxa de até 4 servidores do GameBanana ao mesmo tempo e larga os lentos ou travados. Se ficar parado, tem o botão Trocar servidor, e a cena também pode vir direto do dono da sala. Depois de 12 segundos sem andar ele tenta isso sozinho.
- **O dono saiu**: outra pessoa assume a sala sozinha, com o mesmo código. O dono também pode passar a sala pra alguém em Tornar dono.
- **Travando**: em Configurações, Vídeo, dá pra ligar o modo leve. Sem aceleração de hardware no navegador ele liga sozinho.
- **Mandar no Discord**: em Baixar vídeo, a opção Discord tenta caber em 20 MB, ou em 10 MB pra quem não tem Nitro. Cena muito longa pode não caber.
- **Vídeo saiu falhado ou parou**: fique na aba até acabar. Trocar de aba ou minimizar a janela atrapalha a gravação do vídeo.
- **Mod não baixa**: baixe na página do mod e arraste o .zip, .rar ou .7z para Cenas.
- **Amigo não conecta**: algumas redes (faculdade, 4G) bloqueiam conexão direta. Dá para usar outro servidor em `src/config.js`.
- **O anfitrião não pode fechar a aba**: a sala vive no navegador dele.

## Organização
| Arquivo | O que faz |
|---|---|
| `src/telas/` | Uma tela por arquivo |
| `src/sala.js` | Sala online e regras da partida |
| `src/modos.js` | Regras dos modos, sem tela. Teste: `node --test test/modos.test.js` |
| `src/filme.js` | Vídeo do Telefone sem fio e do Papagaio |
| `src/player.js` | Player de vídeo |
| `src/gamebanana.js` | Busca e download |
| `src/bandeja.js` | Downloads e pedidos no canto da tela |
| `src/edicao.js`, `src/telas/editor.js` | Editor de vídeo |
| `src/vozes.js`, `src/vozes.json` | Quantas vozes cada mod tem |
| `src/traduzir.js` | Tradução da legenda |
| `src/mods.js` | Leitura dos mods |
| `src/estudio3d.js` | Palco 3D do Papagaio |
| `src/leve.js` | Modo leve e ritmo de desenho |
| `src/comprimir.js` | Menu de baixar e vídeo menor |
| `src/conversa.js` | Chat de voz |
| `src/arquivo.js` | Internet Archive |
| `src/audio.js`, `src/palco.js` | Gravação, mistura e vídeo |
| `src/config.js` | Servidor de conexão |
| `estilo.css` | Visual |
| `vendor/` | Bibliotecas livres: PeerJS, zip.js, libarchive.js, ogv.js, three.js, fonte Anybody |

As cenas pertencem aos seus donos e os mods aos seus autores. Cuidado ao publicar os vídeos.
