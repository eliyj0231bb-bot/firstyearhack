/** Per-source play settings in localStorage (`kclCityPlay`). */

const KEY = 'kclCityPlay';
export const DEFAULT_CAM_DISTANCE = 3;
const DEFAULT = {
  lookSens: 1,
  invertY: false,
  camDistance: DEFAULT_CAM_DISTANCE,
  showShortcutHints: true,
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT };
    return Object.assign({}, DEFAULT, JSON.parse(raw));
  } catch (_) {
    return { ...DEFAULT };
  }
}

export function saveSettings(partial) {
  const next = Object.assign(loadSettings(), partial);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch (_) {}
  return next;
}

export function applyToSource(source, settings) {
  if (!source) return;
  source.lookSens = settings.lookSens ?? 1;
  source.invertY = !!settings.invertY;
  source.defaultCamDistance = settings.camDistance ?? DEFAULT_CAM_DISTANCE;
}
