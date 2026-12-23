// Faux réseau des bots (js/bots/reseau.js) : délais par profil, ordre gardé, copie des messages, fermeture.
import { delai, lienBot, RESEAUX } from '../../js/bots/reseau.js';
import chk from '../lib/check.cjs';

const { check, done } = chk;
const moyenne = (r) => { let s = 0; for (let i = 0; i < 4000; i++) s += delai(r); return s / 4000; };
const m = Object.keys(RESEAUX).map(moyenne);
check(m[0] < 30 && m[1] > 60 && m[1] < 110 && m[2] > 200, 'Wi-Fi < 4G < 4G faible', m.map(Math.round));

// Horloge à la main.
let t = 0; const file = [];
const horloge = { maintenant: () => t, apres: (f, ms) => { const e = { f, at: t + ms }; file.push(e); return e; }, annuler: (e) => { const i = file.indexOf(e); if (i >= 0) file.splice(i, 1); } };
const avancer = () => { while (file.length) { file.sort((a, b) => a.at - b.at); const e = file.shift(); t = e.at; e.f(); } };

const recus = [], chezHote = [];
let profil = 'faible';
const lien = lienBot(() => profil, (x) => recus.push(x), horloge);
lien.coteHote.on('data', (x) => chezHote.push(x));
const vue = { i: 0 };
for (let i = 0; i < 50; i++) { vue.i = i; lien.coteHote.send(vue); lien.envoyer({ i }); }
check(!recus.length && !chezHote.length, 'rien n\'arrive tout de suite');
check(lien.coteHote.relay === true, 'la 4G faible est traitée comme le relais');
profil = 'wifi';
check(lien.coteHote.relay === false, 'le réseau peut changer en route');
avancer();
check(recus.map((x) => x.i).join() === [...Array(50).keys()].join(), 'vers le bot : copiés et dans l\'ordre');
check(chezHote.map((x) => x.i).join() === [...Array(50).keys()].join(), 'vers l\'hôte : dans l\'ordre');
lien.envoyer({ i: 1 });
lien.coteHote.close();
avancer();
check(chezHote.length === 50, 'après la fermeture, plus rien ne passe');
done();
