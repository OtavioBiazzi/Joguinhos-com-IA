export const rota = new EventTarget();
export const ir = (tela) => rota.dispatchEvent(new CustomEvent('ir', { detail: tela }));
