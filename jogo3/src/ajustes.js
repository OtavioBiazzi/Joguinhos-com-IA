// Regras que o dono da sala controla; as outras opções são de cada um.
export const REGRAS = { abertura: true, votar: false, takes: 0, conversa: false };
const PADRAO = {
  nome: '', bordao: '', color: '#ff4326', face: 0, foto: '', bocaFoto: true, bx: 50, by: 70, bs: .5, numeros: { cenas: 0, falas: 0, trofeus: 0 },
  regras: REGRAS, nomeNoVideo: true, tamanhoLegenda: 1, qualidade: 1, volume: 1, falasPapagaio: 5, ladoMin: false, turma: [], mic: '', fone: true, sincronia: 0, fundo: .6, vozGuia: false, legendaNoVideo: true,
};
let salvo = {};
try { salvo = JSON.parse(localStorage.getItem('dublai') || '{}'); } catch { /* começa do zero */ }
export const ajustes = { ...PADRAO, ...salvo };
ajustes.regras = { ...REGRAS, ...ajustes.regras }; ajustes.numeros = { ...PADRAO.numeros, ...ajustes.numeros };
export function salvar(novo) { Object.assign(ajustes, novo); try { localStorage.setItem('dublai', JSON.stringify(ajustes)); } catch { /* armazenamento cheio: vale só nesta sessão */ } }
export function contar(o, n = 1) { ajustes.numeros[o] += n; salvar({}); }
