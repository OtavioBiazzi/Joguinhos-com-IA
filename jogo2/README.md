# Eu, Eu Mesmo & o Titã

Você tem 30 segundos pra derrubar um titã. Sozinho não dá. Quando o tempo acaba, tudo rebobina,
e a sua tentativa anterior volta a lutar do seu lado, repetindo o que você fez.

Visual de xilogravura de cordel em 3D, trilha de baião que ganha um instrumento a cada eu vivo.

## Rodar

Abra `index.html` no navegador (precisa de internet: o Three.js e as fontes vêm de CDN).

## Controles

| Tecla | Ação |
| --- | --- |
| WASD | andar em volta do titã |
| Mouse | mirar, segurar pra atirar |
| Espaço | esquivar (atravessa qualquer ataque) |
| E ou botão direito | especial da arma |
| R | rebobinar agora |
| Esc / M | pausa / som |

No celular: arraste do lado esquerdo pra andar; a mira e o tiro são automáticos.

## Titãs

1. **O Porteiro**: só tem vida demais pra uma pessoa.
2. **O Cadeado**: o escudo abre com um eu em cada uma das 3 travas.
3. **O Carrossel**: os 3 corações têm que quebrar quase juntos.
4. **O Último Eu**: cada eu que volta traz uma sombra pro lado dele.

Se um eu ia morrer e você impede (com o Domo, por exemplo), ele passa a lutar sozinho.

## Código

- `src/sim.js`: regras, 60 passos por segundo, sem aleatoriedade solta. Um "eu do passado" é só a lista de teclas dele tocada de novo. Vida, ataques e armas ficam nas tabelas do topo.
- `src/tela.js`: Three.js, o shader de entalhe, titãs e cenário.
- `src/som.js`: trilha e efeitos sintetizados.
- `src/main.js`: telas, controles e o ciclo luta, rebobina, escolhe.
- `test/sim.test.js`: um robô joga os 4 titãs e confere que o replay dá sempre o mesmo resultado (`node jogo2/test/sim.test.js`).
