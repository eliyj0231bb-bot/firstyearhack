const fs = require('node:fs');
const path = require('node:path');

const game = path.resolve(__dirname, '../city-viewer');
const stage = path.join(__dirname, '.game');
const packages = path.join(__dirname, 'node_modules');
const excluded = new Set(['tools', 'README.md', 'assets/reference']);

if (fs.existsSync(stage) && fs.realpathSync(stage) !== stage) {
  throw new Error('The desktop staging directory must be inside the desktop source folder.');
}
fs.rmSync(stage, { recursive: true, force: true });
fs.cpSync(game, stage, {
  recursive: true,
  filter(source) {
    const relative = path.relative(game, source).split(path.sep).join('/');
    return !excluded.has(relative) && !relative.split('/').some(part => part.startsWith('.'));
  },
});

for (const [dependency, files] of [
  ['three', ['build/three.module.js', 'examples/jsm', 'LICENSE']],
  ['qrcode-generator', ['qrcode.js']],
]) {
  for (const file of files) {
    const destination = path.join(stage, 'vendor', dependency, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.cpSync(path.join(packages, dependency, file), destination, { recursive: true });
  }
}
fs.copyFileSync(path.join(__dirname, 'licenses/qrcode-generator.txt'), path.join(stage, 'vendor/qrcode-generator/LICENSE'));

for (const [file, source, local] of [
  ['index.html', 'https://cdn.jsdelivr.net/npm/three@0.160.0/', './vendor/three/'],
  ['game/phoneController.js', 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', '/vendor/qrcode-generator/qrcode.js'],
]) {
  const target = path.join(stage, file);
  const text = fs.readFileSync(target, 'utf8');
  if (!text.includes(source)) throw new Error(`Update the desktop dependency mapping for ${file}.`);
  fs.writeFileSync(target, text.replaceAll(source, local));
}

// Fail before packaging if a server dependency was omitted from the staged game.
require(path.join(stage, 'serve.js'));
