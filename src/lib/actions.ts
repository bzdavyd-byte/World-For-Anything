import { store } from './store';
import { ui } from './ui';
import { audio } from './audio';
import { TOTAL_ENTRIES } from '../types';

/** Открыть запись: отметить прочитанной (без повторного начисления), звук, окно чтения. */
export function reveal(id: string, delay = 0) {
  const fresh = store.open(id);
  audio.chime(fresh ? 'open' : 'soft');
  const show = () => {
    ui.read(id, fresh);
    if (fresh && store.get().opened.length === TOTAL_ENTRIES) {
      setTimeout(() => ui.toast('На карте появился шестой остров…', 5000), 900);
    }
  };
  if (delay > 0) setTimeout(show, delay);
  else show();
  return fresh;
}

export function egg(name: string, message: string) {
  const isNew = store.findEgg(name);
  audio.chime('magic');
  ui.toast(isNew ? message : message, 4200);
}
