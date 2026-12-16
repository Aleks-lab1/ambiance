// Écran Local : « On est combien ? », recherche, idées de jeux (js/finder.js), sans navigateur.
import { createRequire } from 'node:module';
import { GAMES, FILTERS } from '../../js/games/index.js';
import { playersRange, fitsCount, matchSearch, freshFirst, COUNTS } from '../../js/finder.js';
const { check, done } = createRequire(import.meta.url)('../lib/check.cjs');

check(JSON.stringify(playersRange('2-16')) === '[2,16]' && playersRange('3+')[1] === Infinity && JSON.stringify(playersRange('2')) === '[2,2]', 'nombre de joueurs : « 2-16 », « 3+ », « 2 »');
const bad = GAMES.filter((g) => { const [a, b] = playersRange(g.players); return !(a >= 1 && b >= a && /^\d+(-\d+|\+)?$/.test(g.players)); });
check(!bad.length, `les ${GAMES.length} jeux ont un nombre de joueurs lisible`, bad.map((g) => g.id + ' ' + g.players));
const g = (players) => ({ players });
check(fitsCount(g('3-16'), 3) && !fitsCount(g('3-16'), 2) && fitsCount(g('4+'), 10) && !fitsCount(g('1-2'), 4) && fitsCount(g('1-2'), 0), 'filtre : bornes respectées, 0 = peu importe');
const two = GAMES.filter((x) => fitsCount(x, 2)).length;
check(two > 10 && two < GAMES.length, `à 2 joueurs : ${two} jeux sur ${GAMES.length}`);
for (const n of COUNTS) check(GAMES.some((x) => fitsCount(x, n)), `au moins un jeu à ${n >= 10 ? '10+' : n} joueurs`);

const tw = (x) => x.tags.map((t) => FILTERS.find((f) => f.id === t)?.label || '').join(' ');
const find = (q) => GAMES.filter((x) => matchSearch(x, q, tw(x))).map((x) => x.id);
check(JSON.stringify(find('loup')) === '["loup"]', 'recherche « loup » → Loup-garou', find('loup'));
check(find('LOUP-garou').includes('loup') && find('Garou').includes('loup'), 'majuscules et tirets ignorés');
check(find('equipe').includes('motsinterdits') && find('équipe').includes('motsinterdits'), '« equipe » et « équipe » → jeux en équipes (catégorie)');
const des = find('dés');
check(des.includes('yams') && des.includes('menteur') && !des.includes('dessin'), '« dés » → jeux de dés, pas « Je dessine »', des);
check(find('puissance 4').includes('morpion'), '« puissance 4 » → Morpion & Puissance 4');
check(find('zzzz').length === 0 && find('').length === GAMES.length, 'mot inconnu → rien ; vide → tout');

const list = GAMES.slice(0, 6);
const ff = freshFirst(list, [list[4].id, list[1].id, list[5].id, list[0].id]);
check(JSON.stringify(ff.map((x) => x.id)) === JSON.stringify([list[0], list[2], list[3], list[1], list[4], list[5]].map((x) => x.id)), 'idées de jeux : les 3 derniers jeux joués passent à la fin, le reste garde son ordre', ff.map((x) => x.id));
check(freshFirst([], []).length === 0 && freshFirst(list, []).length === list.length, 'idées de jeux : liste vide ou rien de joué');
done();
