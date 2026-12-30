'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, 'src', name), 'utf8');
let html = read('template.html');
for (const [marker, source] of [
  ['/* GAME_STYLES */', 'style.css'],
  ['/* GAME_ENGINE */', 'engine.js'],
  ['/* GAME_AI */', 'ai.js'],
  ['/* GAME_UI */', 'ui.js'],
]) {
  if (!html.includes(marker)) throw new Error(`Missing build marker: ${marker}`);
  const contents = read(source);
  if (source.endsWith('.js') && /<\/script/i.test(contents)) throw new Error(`Unsafe closing script tag in ${source}`);
  html = html.replace(marker, () => contents);
}
fs.writeFileSync(path.join(root, 'index.html'), html);
console.log('Built index.html');
