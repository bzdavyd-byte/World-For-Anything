/**
 * Проверка контента: npm run validate:content
 *  - количество записей в каждом мире и всего (ровно 1000);
 *  - уникальность ID и правильные префиксы;
 *  - обязательные поля и пустые тексты;
 *  - точные и почти-точные повторы текстов;
 *  - незаполненные заготовки (isPlaceholder или маркер [ЗАГОТОВКА]);
 *  - существование файлов optionalImage.
 * Код выхода 1 — если есть ошибки (заготовки ошибкой не считаются, только предупреждение).
 * Флаг --strict делает незаполненные заготовки ошибкой (удобно перед публикацией).
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

type Entry = {
  id: string; world: string; category: string; title: string; text: string;
  optionalImage: string | null; optionalDate: string | null; isPlaceholder: boolean;
};

const root = resolve(import.meta.dirname ?? '.', '..');
const WORLDS: Record<string, { file: string; total: number; prefix: string }> = {
  stars: { file: 'stars.json', total: 300, prefix: 'star-' },
  garden: { file: 'garden.json', total: 200, prefix: 'garden-' },
  museum: { file: 'museum.json', total: 150, prefix: 'museum-' },
  tree: { file: 'tree.json', total: 200, prefix: 'tree-' },
  letters: { file: 'letters.json', total: 150, prefix: 'letter-' },
};
const strict = process.argv.includes('--strict');
const errors: string[] = [];
const warnings: string[] = [];
const ids = new Map<string, string>();
const texts = new Map<string, string>();
const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
let total = 0;
let placeholders = 0;
const perWorld: string[] = [];

for (const [world, cfg] of Object.entries(WORLDS)) {
  const path = resolve(root, 'src/content', cfg.file);
  let list: Entry[];
  try {
    list = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    errors.push(`${cfg.file}: не удалось прочитать JSON (${(e as Error).message})`);
    continue;
  }
  if (list.length !== cfg.total) errors.push(`${cfg.file}: ${list.length} записей, ожидается ${cfg.total}`);
  total += list.length;
  let ph = 0;
  for (const e of list) {
    const where = `${cfg.file} → ${e.id ?? '(без id)'}`;
    for (const k of ['id', 'world', 'category', 'title', 'text', 'isPlaceholder'] as const)
      if (e[k] === undefined || e[k] === null) errors.push(`${where}: нет поля «${k}»`);
    if (!('optionalImage' in e)) errors.push(`${where}: нет поля «optionalImage» (может быть null)`);
    if (!('optionalDate' in e)) errors.push(`${where}: нет поля «optionalDate» (может быть null)`);
    if (e.world !== world) errors.push(`${where}: world = «${e.world}», ожидается «${world}»`);
    if (!e.id?.startsWith(cfg.prefix)) errors.push(`${where}: id должен начинаться с «${cfg.prefix}»`);
    if (ids.has(e.id)) errors.push(`${where}: повтор id (уже есть в ${ids.get(e.id)})`);
    ids.set(e.id, cfg.file);
    if (!e.text || !e.text.trim()) errors.push(`${where}: пустой текст`);
    if (!e.title || !e.title.trim()) errors.push(`${where}: пустой заголовок`);
    const marker = /\[ЗАГОТОВКА/i.test(e.text);
    if (marker && !e.isPlaceholder) errors.push(`${where}: в тексте есть [ЗАГОТОВКА], но isPlaceholder = false`);
    if (e.isPlaceholder || marker) ph++;
    if (!e.isPlaceholder && e.text) {
      const n = norm(e.text);
      if (texts.has(n)) errors.push(`${where}: текст повторяет ${texts.get(n)}`);
      texts.set(n, e.id);
    }
    if (e.optionalImage) {
      const img = resolve(root, 'public', e.optionalImage.replace(/^\//, ''));
      if (!existsSync(img)) errors.push(`${where}: файл изображения не найден (${e.optionalImage})`);
    }
    if (e.optionalDate && isNaN(new Date(e.optionalDate).getTime())) warnings.push(`${where}: дата «${e.optionalDate}» не распознана — будет показана как есть`);
  }
  placeholders += ph;
  perWorld.push(`  ${world.padEnd(8)} ${String(list.length).padStart(4)} записей · заготовок: ${ph}`);
}

if (total !== 1000) errors.push(`Всего записей: ${total}, должно быть ровно 1000`);

// почти-повторы среди готовых текстов (одинаковые первые 6 слов)
const starts = new Map<string, string>();
for (const [n, id] of texts) {
  const head = n.split(' ').slice(0, 6).join(' ');
  if (head.split(' ').length < 6) continue;
  if (starts.has(head)) warnings.push(`Похожее начало: ${starts.get(head)} и ${id} — «${head}…»`);
  else starts.set(head, id);
}

// финальное письмо
try {
  const sp = JSON.parse(readFileSync(resolve(root, 'src/content/special.json'), 'utf8'));
  const phFinal = (sp.finalLetter as string[]).filter((p) => /\[ЗАГОТОВКА/i.test(p)).length;
  if (phFinal) {
    placeholders += 0;
    warnings.push(`special.json: в финальном письме заготовок — ${phFinal}`);
  }
} catch {
  errors.push('special.json: не удалось прочитать');
}

console.log('\n✦ Проверка контента вселенной\n');
console.log(perWorld.join('\n'));
console.log(`\n  Всего: ${total} · уникальных ID: ${ids.size} · незаполненных заготовок: ${placeholders}\n`);
if (warnings.length) {
  console.log(`Предупреждения (${warnings.length}):`);
  warnings.slice(0, 40).forEach((w) => console.log('  ⚠ ' + w));
  if (warnings.length > 40) console.log(`  … и ещё ${warnings.length - 40}`);
}
if (placeholders) {
  const msg = `Осталось заполнить заготовок: ${placeholders}. Найди их по "isPlaceholder": true.`;
  if (strict) errors.push(msg);
  else console.log('\n  ✎ ' + msg);
}
if (errors.length) {
  console.log(`\nОшибки (${errors.length}):`);
  errors.slice(0, 80).forEach((e) => console.log('  ✗ ' + e));
  process.exit(1);
}
console.log('\n  ✓ Структура в порядке\n');
