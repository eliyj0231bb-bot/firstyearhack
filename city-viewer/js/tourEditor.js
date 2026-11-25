import { validRoutePoints } from '../game/sightseeingRoute.js';

const DRAFT_KEY = 'kclCityTour';
const BUILT_KEY = 'kclCityBuiltTour';

function readPoints(key) {
  try {
    const points = JSON.parse(localStorage.getItem(key));
    return validRoutePoints(points) ? points : null;
  } catch { return null; }
}

function storePoints(key, points) {
  try { localStorage.setItem(key, JSON.stringify(points)); return true; }
  catch { return false; }
}

export const readTourPoints = () => readPoints(DRAFT_KEY);
export const storeTourPoints = points => storePoints(DRAFT_KEY, points);
export const readBuiltTour = () => readPoints(BUILT_KEY);
export const storeBuiltTour = points => storePoints(BUILT_KEY, points);

export function renderTourPoints(list, points, { translate, change, move, remove }) {
  const draft = document.createDocumentFragment();
  points.forEach((point, index) => {
    const row = document.createElement('li');
    const label = document.createElement('span');
    const grounded = index === 0 || index === points.length - 1;
    label.textContent = index + 1;
    row.append(label);
    point.forEach((value, axis) => {
      const field = document.createElement('input');
      field.type = 'number';
      field.step = '0.1';
      field.min = '-6000';
      field.max = '6000';
      field.value = value.toFixed(1);
      field.setAttribute('aria-label', `${index + 1} ${'XYZ'[axis]}`);
      field.title = 'XYZ'[axis];
      if (grounded && axis === 1) {
        field.disabled = true;
        field.title = translate('tourGround');
      }
      field.addEventListener('change', () => {
        if (field.value && field.checkValidity()) change(index, axis, field.valueAsNumber);
        else field.value = value.toFixed(1);
      });
      row.append(field);
    });
    for (const [text, label, disabled, action] of [
      ['↑', 'tourEarlier', index === 0, () => move(index, -1)],
      ['↓', 'tourLater', index === points.length - 1, () => move(index, 1)],
      ['×', 'tourRemove', false, () => remove(index)],
    ]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.title = translate(label);
      button.setAttribute('aria-label', `${translate(label)} ${index + 1}`);
      button.disabled = disabled;
      button.addEventListener('click', action);
      row.append(button);
    }
    draft.append(row);
  });
  list.replaceChildren(draft);
}
