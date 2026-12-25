// Les télés anciennes (LG webOS 5 = Chrome 68) ne lisent pas ces écritures : un seul fichier qui en contient
// et l'appli ne démarre pas du tout (écran violet « Ambiance »). Voir « Vieux navigateurs » dans CLAUDE.md.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('../..', import.meta.url));
const fichiers = (d) => readdirSync(join(racine, d), { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? fichiers(join(d, e.name)) : /\.m?js$/.test(e.name) ? [join(d, e.name)] : []));
const interdits = [
  ['?.', /\?\.(?=[A-Za-z_$[(])/],
  ['??', /\?\?/],
  ['||= ou &&=', /(\|\||&&)=/],
  ['champ de classe privé', /^\s+(static\s+)?#[A-Za-z_]\w*\s*[=;(]/],
];
const fautes = [];
for (const f of [...fichiers('js'), 'vendor/peerjs.min.js', 'vendor/qrcode.js', 'sw.js']) {
  readFileSync(join(racine, f), 'utf8').split('\n').forEach((ligne, i) => {
    const code = ligne.replace(/^\s*(\/\/|\*|\/\*).*$/, '').replace(/\s\/\/ .*$/, '');
    for (const [nom, re] of interdits) if (re.test(code)) fautes.push(`${f}:${i + 1} : ${nom}`);
  });
}
if (fautes.length) {
  console.log('  ✗ écritures trop récentes pour les vieilles télés :\n' + fautes.slice(0, 20).join('\n'));
  process.exit(1);
}
console.log('  ✓ aucune écriture trop récente pour Chrome 68 dans js/, sw.js et les bibliothèques des salons');
