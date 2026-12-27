# Dublaí

Jogo de dublagem em grupo que roda no navegador e usa os mods de *The Choicer Voicer* publicados no GameBanana.

## Jogar
https://otaviobiazzi.github.io/Joguinhos-com-IA/jogo3/

Crie a sala e mande o convite. Não existe servidor do jogo: o PeerJS (gratuito) só apresenta os jogadores, e as vozes vão direto de um para o outro.

Para rodar no seu PC, abra `jogar.bat` (precisa do Node.js) e deixe a janela preta aberta. O jogo abre em http://localhost:5174, e esse endereço só funciona no seu PC.

## Como funciona
1. **Sala**: o dono escolhe a cena em Cenas e ela baixa sozinha pra todo mundo. Qualquer um pode pedir a próxima cena, que já vai baixando durante a gravação.
2. **Papéis**: cada um pega um ou mais. Duas pessoas no mesmo papel geram duas versões. Papel vazio fica com a voz original.
3. **Gravar**: Espaço grava e para, O ouve o original, P ouve seu take, setas trocam de fala.
4. **Assistir**: todos veem juntos e baixam o vídeo. As cenas prontas ficam em Minhas dublagens. A tecla F abre a tela cheia.

## Outros modos e opções
- **Papagaio**: em vez de dublar, todo mundo imita a mesma fala e ganha nota de ritmo e tom. O dono escolhe quantas falas jogar.
- **Criar cena**: corte um vídeo seu ou do Internet Archive (até 3 min 30 s), segure F enquanto alguém fala e salve. Aceita legenda .srt, .vtt e .ass.
- **Perfil**: ponha uma foto do PC e arraste a boca pra cima dela.
- **Regras da sala**: votação, limite de takes, abertura e chat de voz (desligado de fábrica; muta todo mundo na gravação).
- **Vídeo**: com ou sem o nome de quem dubla, com ou sem legenda, 720p ou 1080p.

## Onde ficam os arquivos
Tudo fica guardado dentro do navegador de cada um. Para limpar: Cenas > Baixadas > Liberar espaço.

Use fone. Se sua voz sair atrasada, mexa em Configurações > Som.

## Se algo der errado
- **Mod não baixa**: baixe na página do mod e arraste o .zip, .rar ou .7z para Cenas.
- **Amigo não conecta**: algumas redes (faculdade, 4G) bloqueiam conexão direta. Dá para usar outro servidor em `src/config.js`.
- **O anfitrião não pode fechar a aba**: a sala vive no navegador dele.

## Organização
| Arquivo | O que faz |
|---|---|
| `src/telas/` | Uma tela por arquivo |
| `src/sala.js` | Sala online e regras da partida |
| `src/gamebanana.js` | Busca e download |
| `src/mods.js` | Leitura dos mods |
| `src/estudio3d.js` | Palco 3D do Papagaio |
| `src/conversa.js` | Chat de voz |
| `src/arquivo.js` | Internet Archive |
| `src/audio.js`, `src/palco.js` | Gravação, mistura e vídeo |
| `src/config.js` | Servidor de conexão |
| `estilo.css` | Visual |
| `vendor/` | Bibliotecas livres: PeerJS, zip.js, libarchive.js, ogv.js, three.js, fonte Anybody |

As cenas pertencem aos seus donos e os mods aos seus autores. Cuidado ao publicar os vídeos.
