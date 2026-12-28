// Tradução das legendas com o tradutor que já vem no Chrome do PC: roda na máquina de cada um, sem mandar nada pra fora.
import { ajustes } from './ajustes.js';
import { falaDoTexto } from './modos.js';
export const temTradutor = 'Translator' in self && 'LanguageDetector' in self;
const PARA = 'pt', feitas = new WeakMap(), jaVistas = new Map(); // a mesma cena aberta de novo não traduz outra vez
/** O texto que essa fala mostra: o dela, o de outra (Roteiro trocado) ou nenhum (Improviso). */
export const legendaDe = (cena, l, pt = ajustes.traduzir) => { const de = falaDoTexto(cena, l); return de ? (pt && feitas.get(cena)?.get(de.i)) || de.caption : ''; };
/** Traduz a cena toda. A primeira vez de cada idioma precisa de um clique, porque o Chrome baixa o pacote. */
export async function traduzirCena(cena, aviso = () => {}) {
  if (feitas.has(cena)) return feitas.get(cena).size ? 'pronta' : 'ja';
  const ls = cena.lines.filter((l) => l.caption); if (!ls.length) return 'vazia';
  const texto = ls.map((l) => l.i + l.caption).join('\n'); if (jaVistas.has(texto)) { feitas.set(cena, jaVistas.get(texto)); return feitas.get(cena).size ? 'pronta' : 'ja'; }
  let det; try { det = await LanguageDetector.create(); } catch { throw new Error('O Chrome não conseguiu baixar o tradutor. Clique pra tentar de novo'); }
  const [r] = await det.detect(ls.map((l) => l.caption).join('. ').slice(0, 1500)); det.destroy?.();
  const de = r?.detectedLanguage; if (!de || de === 'und') throw new Error('Não descobri o idioma dessa legenda');
  if (de.split('-')[0] === PARA) { feitas.set(cena, new Map()); jaVistas.set(texto, feitas.get(cena)); return 'ja'; }
  const par = { sourceLanguage: de, targetLanguage: PARA }, ha = await Translator.availability(par);
  if (ha === 'unavailable') throw new Error('O navegador não sabe traduzir desse idioma');
  if (ha !== 'available') { if (!navigator.userActivation?.isActive) throw new Error('Clique em Traduzir de novo pra baixar o idioma'); aviso('Baixando o idioma, só na primeira vez…'); }
  // O Chrome avisa 100% toda vez que abre o tradutor, mesmo com o idioma já guardado: só mostra quando baixa mesmo.
  let tr; try { tr = await Translator.create({ ...par, monitor: (m) => m.addEventListener('downloadprogress', (e) => ha !== 'available' && e.loaded < 1 && aviso(`Baixando o idioma: ${Math.round(e.loaded * 100)}%`)) }); } catch { throw new Error('O Chrome não conseguiu baixar o tradutor. Clique pra tentar de novo'); }
  const m = new Map();
  for (const l of ls) m.set(l.i, await tr.translate(l.caption)); tr.destroy?.(); feitas.set(cena, m); jaVistas.set(texto, m); return 'pronta';
}
