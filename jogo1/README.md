# Echo Abyss

Terror em primeira pessoa no navegador. Lá embaixo não existe luz: **só o som ilumina**. Cada estalo, grito, passo ou pedra desenha a caverna em anéis, e o centro dos anéis é de onde o som saiu.

O abismo repete tudo o que você fala, do lugar onde você falou. Quem mora lá é cego e caça pelo ouvido.

## Rodar

```
python -m http.server 5600 --directory jogo1
```

Abra `http://localhost:5600`. Precisa de internet (three.js e a fonte vêm de CDN) e de um navegador com WebGL. Use fone.

## Controles

| Tecla | O que faz |
| --- | --- |
| WASD + mouse | andar e olhar |
| Clique | estalar a língua (luz curta, pouco barulho) |
| Segurar o clique ou Espaço | gritar (luz longa, todo mundo ouve) |
| Botão direito ou Q | jogar um seixo |
| C | agachar, quase mudo |
| Shift | correr |
| Esc / M | pausar / som |

No celular aparecem botões na tela.

## As cinco profundidades

Ache as vozes perdidas (anéis amarelos) e pule no poço.

1. **A Boca**, 40 m: aprenda a enxergar gritando.
2. **O Ouvinte**, 180 m: ele vai atrás do som. Do seu eco também.
3. **As Falsas**, 420 m: voz com anel que treme não é gente.
4. **O Coro**, 900 m: tudo junto.
5. **O Fundo**, 1974 m: o que te segue é o seu próprio eco.

## Código

- `src/mundo.js`: gera as cavernas e os corpos
- `src/regras.js`: regras do jogo, sem tela (dá pra testar no Node)
- `src/cena.js`: three.js e o shader dos anéis
- `src/audio.js`: todo o som, sintetizado na hora
- `src/main.js`: telas, controles e texto

Teste: `node jogo1/test/regras.test.js`. O robô termina os cinco níveis.

A primeira versão (abril de 2026, 2D vista de cima) está no histórico do git, no commit `9830f0c`.
