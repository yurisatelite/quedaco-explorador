import {ID, readConfig} from './core.mjs';

/** Controle deslizante com prévia no mapa. Grava na cena somente ao soltar. */
export function createOpacityApp({getApi, report}) {
  const {ApplicationV2} = foundry.applications.api;
  return class OpacityApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {id: `${ID}-opacity`, classes: ['qe-app', 'qe-opacity-app'], window: {title: 'Opacidade da cobertura'}, position: {width: 300, height: 'auto'}};
    async _renderHTML() {
      const value = Math.round(readConfig(canvas.scene).gmOpacity * 100);
      const root = document.createElement('div'); root.className = 'qe-small';
      root.innerHTML = `<label><span>Só para você: <output>${value}%</output></span><input type="range" min="0" max="100" step="5" value="${value}" aria-label="Opacidade da cobertura"></label><p class="qe-hint">Para os jogadores, o que está bloqueado continua totalmente coberto.</p>`;
      const input = root.querySelector('input'), layer = canvas[ID], sceneId = canvas.scene.id;
      input.addEventListener('input', () => {root.querySelector('output').textContent = `${input.value}%`; layer.previewOpacity = Number(input.value) / 100; layer.refresh();});
      input.addEventListener('change', () => report(async () => {
        try {await getApi().configureScene(sceneId, {gmOpacity: Number(input.value) / 100});}
        finally {layer.previewOpacity = null; layer.refresh();}
      }));
      return root;
    }
    _replaceHTML(result, content) {content.replaceChildren(result);}
  };
}
