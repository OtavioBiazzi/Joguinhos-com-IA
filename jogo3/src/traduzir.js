// Tradução das legendas com o tradutor que já vem no Chrome do PC: roda na máquina de cada um, sem mandar nada pra fora.
import { ajustes } from './ajustes.js';
import { falaDoTexto } from './modos.js';
export const temTradutor = 'Translator' in self && 'LanguageDetector' in self;
const PARA = 'pt', feitas = new WeakMap(), jaVistas = new Map(); // a mesma cena aberta de novo não traduz outra vez
/** O texto que essa fala mostra: o dela, o de outra (Roteiro trocado) ou nenhum (Improviso). */
export const legendaDe = (cena, l, pt = ajustes.traduzir) => { const de = falaDoTexto(cena, l); return de ? (pt && feitas.get(cena)?.get(de.i)) || de.caption : ''; };
/** "[Nome] fala": o nome do personagem não é pra traduzir, e atrapalha descobrir o idioma. */
const separar = (x) => { const [, nome = '', fala] = x.match(/^(\s*\[[^\]]*\]\s*)?([^]*)$/); return fala.trim() ? [nome, fala] : ['', x]; };
/** Traduz a cena toda. A primeira vez de cada idioma precisa de um clique, porque o Chrome baixa o pacote. */
export async function traduzirCena(cena, aviso = () => {}) {
  if (feitas.has(cena)) return feitas.get(cena).size ? 'pronta' : 'ja';
  const ls = cena.lines.filter((l) => l.caption); if (!ls.length) return 'vazia';
  const texto = ls.map((l) => l.i + l.caption).join('\n'); if (jaVistas.has(texto)) { feitas.set(cena, jaVistas.get(texto)); return feitas.get(cena).size ? 'pronta' : 'ja'; }
  let det; try { det = await LanguageDetector.create(); } catch { throw new Error('O Chrome não conseguiu baixar o tradutor. Clique pra tentar de novo'); }
  let r; try { [r] = await det.detect(ls.map((l) => separar(l.caption)[1]).join('. ').slice(0, 1500)); } catch { throw new Error('A tradução do Chrome falhou. Clique pra tentar de novo'); } finally { det.destroy?.(); }
  const de = r?.detectedLanguage; if (!de || de === 'und') throw new Error('Não descobri o idioma dessa legenda');
  if (de.split('-')[0] === PARA) { feitas.set(cena, new Map()); jaVistas.set(texto, feitas.get(cena)); return 'ja'; }
  const par = { sourceLanguage: de, targetLanguage: PARA }, ha = await Translator.availability(par);
  if (ha === 'unavailable') throw new Error('O navegador não sabe traduzir desse idioma');
  if (ha !== 'available') { if (!navigator.userActivation?.isActive) throw new Error('Clique em Traduzir de novo pra baixar o idioma'); aviso('Baixando o idioma, só na primeira vez…'); }
  // O Chrome avisa 100% toda vez que abre o tradutor, mesmo com o idioma já guardado: só mostra quando baixa mesmo.
  const abrir = () => Translator.create({ ...par, monitor: (m) => m.addEventListener('downloadprogress', (e) => ha !== 'available' && e.loaded < 1 && aviso(`Baixando o idioma: ${Math.round(e.loaded * 100)}%`)) });
  let tr; try { tr = await abrir(); } catch { throw new Error('O Chrome não conseguiu baixar o tradutor. Clique pra tentar de novo'); }
  // O tradutor do Chrome às vezes quebra no meio e não volta mais: abre outro e tenta a fala de novo. Se ela não vai mesmo, fica no original e as outras seguem.
  const m = new Map(); let falhas = 0, seguidas = 0;
  for (const l of ls) {
    const [nome, fala] = separar(l.caption); if (!/\p{L}/u.test(fala)) continue; let ok = false;
    for (let vez = 0; vez < 2 && !ok; vez++) try { tr ||= await abrir(); m.set(l.i, nome + await tr.translate(fala)); ok = true; } catch { try { tr?.destroy?.(); } catch { /* já quebrou */ } tr = null; }
    if (ok) seguidas = 0; else { falhas++; if (++seguidas >= 3) break; }
  }
  tr?.destroy?.(); if (falhas && !m.size || seguidas >= 3) throw new Error('A tradução do Chrome falhou. Clique pra tentar de novo');
  feitas.set(cena, m); if (!falhas) jaVistas.set(texto, m); return 'pronta';
}
