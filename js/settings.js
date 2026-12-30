import { SERVICES } from './model.js';

const NAME = 'summalator-settings';
let memory = null;

const read = store => {
  try {
    return JSON.parse(store.getItem(NAME));
  } catch {
    return null;
  }
};

export function getSettings() {
  const saved = memory || read(sessionStorage) || read(localStorage) || {};
  const service = SERVICES[saved.service] ? saved.service : 'gemini';
  return {
    service,
    key: saved.key || '',
    model: saved.model || SERVICES[service].model,
    base: service === 'gemini' ? SERVICES.gemini.base : saved.base || SERVICES[service].base,
    remember: !!saved.remember,
  };
}

export function saveSettings(settings) {
  memory = settings;
  try {
    localStorage.removeItem(NAME);
    sessionStorage.removeItem(NAME);
    (settings.remember ? localStorage : sessionStorage).setItem(NAME, JSON.stringify(settings));
  } catch { /* private mode: keep it in memory only */ }
}

// A model on this computer does not need a key.
export const isReady = s => !!s.model && (!!s.key || (s.service === 'openai' && /\/\/(localhost|127\.0\.0\.1)/.test(s.base)));
