import { formatNumber, subscribe } from './client.js';
import { mountMotionArt } from './motion-art.js';

const overlay = document.querySelector('#overlay');
const fixture = document.querySelector('#fixture');
const currentRow = document.querySelector('.current-row');
const currentNumber = document.querySelector('#current-number');
const currentName = document.querySelector('#current-name');
const currentLabel = document.querySelector('#current-label');
const waitList = document.querySelector('#waiting-list');
const waitCount = document.querySelector('#waiting-count');
const waitMore = document.querySelector('#waiting-more');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const proof = new URLSearchParams(location.search).get('art') === '1';
const motion = mountMotionArt(overlay, document.querySelector('#master'), document.querySelector('#motion-art'));

let settings = { scale: 90, speed: 100 };
let revision = -1;
let currentKey;
let waitingKey;
let transition;
const maxVisible = 4;

function resize() {
  const padding = Math.min(24, fixture.clientWidth * .027, fixture.clientHeight * .027);
  const fit = Math.min((fixture.clientWidth - 2 * padding) / 1131, (fixture.clientHeight - 2 * padding) / 1391);
  overlay.style.setProperty('--scale', Math.max(0, fit * settings.scale / 100));
  overlay.style.setProperty('--pad', padding + 'px');
}

function waitingRow(entry) {
  const item = document.createElement('li');
  item.className = 'queue-row';
  const number = document.createElement('span');
  number.className = 'number';
  number.textContent = formatNumber(entry.number);
  const name = document.createElement('span');
  name.className = 'name';
  name.dir = 'auto';
  name.textContent = entry.name;
  item.append(number, name);
  return item;
}

function reduced() {
  return proof || Boolean(settings.reducedMotion || preference.matches);
}

function updateMotion() {
  const still = reduced();
  if (still) transition?.cancel();
  motion.configure({ active: !still, speed: settings.speed / 100 });
}

function render(state) {
  if (state.revision <= revision) return;
  const initial = revision === -1;
  revision = state.revision;
  settings = state.settings;
  overlay.dataset.anchor = settings.anchor;
  updateMotion();
  resize();

  const entry = state.current;
  const nextKey = entry?.number ?? null;
  if (currentKey !== nextKey) {
    currentKey = nextKey;
    currentRow.classList.toggle('empty', !entry);
    currentNumber.hidden = !entry;
    currentLabel.hidden = !entry;
    currentNumber.textContent = entry ? formatNumber(entry.number) : '';
    currentName.textContent = entry?.name ?? 'ยังไม่มีคิว';
    currentName.classList.toggle('long', Boolean(entry && [...entry.name].length > 25));
    transition?.cancel();
    if (!initial && !reduced()) {
      transition = currentRow.animate(
        [{ opacity: .15, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 430 * 100 / settings.speed, easing: 'cubic-bezier(.2,.7,.2,1)' },
      );
    }
  }
  const waitKey = state.waiting.map((item) => item.number).join(',');
  if (waitingKey !== waitKey) {
    waitingKey = waitKey;
    waitCount.textContent = 'คิวที่รอ ' + state.waiting.length + ' คิว';
    waitList.replaceChildren(...state.waiting.slice(0, maxVisible).map(waitingRow));
    const extra = state.waiting.length - maxVisible;
    waitMore.hidden = extra <= 0;
    waitMore.textContent = extra > 0 ? 'อีก ' + extra + ' คิว' : '';
  }
}

currentRow.classList.add('empty');
if (proof) overlay.classList.add('art-proof');
else {
  new ResizeObserver(resize).observe(fixture);
  preference.addEventListener('change', updateMotion);
  resize();
  subscribe(render);
}

