export const VERSAO = '1.6.6', DATA = '28/12/2026'; // aparece no rodapé das configurações
// Regras que o dono da sala controla; as outras opções são de cada um.
export const REGRAS = { abertura: false, votar: false, takes: 0, conversa: false, filaLivre: false };
const PADRAO = {
  nome: '', bordao: '', bio: '', capa: '', capaA: '', capaB: '', moldura: '', color: '#ff4326', face: 0, foto: '', bocaFoto: true, bx: 50, by: 70, bs: .5, numeros: { cenas: 0, falas: 0, trofeus: 0 },
  v: 2, regras: REGRAS, verNome: false, verLegenda: true, nomeNoVideo: false, traduzir: false, traduzirFinal: false, manter: null, vozes: {}, vozEm: 'papel', ouvirMic: false, micNome: '', tamanhoLegenda: 1, qualidade: 1, desempenho: 'auto', volume: 1, falasPapagaio: 5, ladoMin: false, turma: [], mic: '', fone: true, sincronia: 0, fundo: .6, vozGuia: false, legendaNoVideo: false,
};
let salvo = {};
try { salvo = JSON.parse(localStorage.getItem('dublai') || '{}'); } catch { /* começa do zero */ }
// Versão 2: abertura, votação e etiqueta de quem dubla e legenda no arquivo passam a vir desligadas.
if (salvo.nome && !(salvo.v >= 2)) { salvo.v = 2; salvo.nomeNoVideo = salvo.legendaNoVideo = false; if (salvo.regras) salvo.regras.abertura = salvo.regras.votar = false; }
export const ajustes = { ...PADRAO, ...salvo };
/** Voz escolhida pra um personagem de uma cena: { fx, aj }. */
export const vozDe = (cena, papel) => ajustes.vozes[cena + '|' + papel];
export function guardarVozDe(cena, papel, voz) { const v = { ...ajustes.vozes }; delete v[cena + '|' + papel]; if (voz) v[cena + '|' + papel] = voz; salvar({ vozes: Object.fromEntries(Object.entries(v).slice(-60)) }); }
ajustes.regras = { ...REGRAS, ...ajustes.regras }; ajustes.numeros = { ...PADRAO.numeros, ...ajustes.numeros };
export function salvar(novo) { Object.assign(ajustes, novo); try { localStorage.setItem('dublai', JSON.stringify(ajustes)); } catch { /* armazenamento cheio: vale só nesta sessão */ } }
export function contar(o, n = 1) { ajustes.numeros[o] += n; salvar({}); }
