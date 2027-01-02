import {mountManagement} from './management.js';

const panel = document.getElementById('register');
function render() {
  panel._salesCleanup?.();
  const route = location.hash.slice(1);
  mountManagement(panel, /^(sales-management|previous-sales|all-sales|completed-sales)(\/|$)/.test(route) ? route : 'sales-management');
}
window.addEventListener('hashchange', render);
render();

const frame = window.frameElement;
if (frame?.dataset.palettes) {
  const palettes = JSON.parse(frame.dataset.palettes);
  const parentRoot = frame.ownerDocument.documentElement;
  const syncTheme = () => {
    const active = frame.ownerDocument.body.dataset.crmTheme || localStorage.getItem('yeg-sales-crm-colour-theme');
    const palette = palettes.find(option => option.id === active) || palettes[0];
    for (const key of ['primary','deep','bright','canvas']) {
      document.documentElement.style.setProperty('--team-' + key, palette[key]);
    }
  };
  syncTheme();
  const observer = new MutationObserver(syncTheme);
  observer.observe(frame.ownerDocument.body, {attributes:true, attributeFilter:['data-crm-theme']});
  window.addEventListener('storage', syncTheme);
}
