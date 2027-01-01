// Image du jeu envoyée en vidéo à la télé (js/online/diffusion.js), sans navigateur : taille de l'image et descriptions WebRTC lisibles
// par un vieux navigateur. Et noms des jeux montrés par une télé qui n'a pas encore chargé les jeux (js/online/catalogue.js).
import { createRequire } from 'node:module';
import { tailleVideo, nettoyerSdp, debitDepart, couper, recoller, VIDEO } from '../../js/online/diffusion.js';
import { jeuLeger, localIdOf } from '../../js/online/catalogue.js';
import { GAMES } from '../../js/games/index.js';
const { check, done } = createRequire(import.meta.url)('../lib/check.cjs');

for (const [w, h] of [[1228, 580], [960, 540], [1920, 1080], [900, 900], [400, 1200]]) {
  const t = tailleVideo(w, h), p = tailleVideo(w, h, true);
  check(t.w === w && t.h === h && t.w * t.dpr <= VIDEO.largeur + 1 && t.h * t.dpr <= VIDEO.hauteur + 1 && t.dpr <= 2, `${w} × ${h} : mise en page gardée, au plus 1280 × 720 points`, t);
  check(p.h * p.dpr <= VIDEO.petite + 1 && p.w * p.dpr <= 961 && p.dpr <= t.dpr, `${w} × ${h} : petite image, au plus 960 × 540`, p);
}
const fou = tailleVideo('x', 1e9);
check(fou.w >= 160 && fou.h <= 4096 && fou.dpr > 0, 'tailles abîmées : bornées', fou);

const sdp = ['v=0', 'a=group:BUNDLE 0', 'a=extmap-allow-mixed', 'm=video 9 UDP/TLS/RTP/SAVPF 96 98 97', 'a=extmap-allow-mixed', 'a=extmap:1 urn:x', 'a=rtpmap:96 VP8/90000', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96', 'a=rtpmap:98 H264/90000', 'a=fmtp:98 level-asymmetry-allowed=1;packetization-mode=1', ''].join('\r\n');
const net = nettoyerSdp(sdp);
check(!/extmap-allow-mixed/.test(net) && /a=extmap:1 urn:x/.test(net) && net.endsWith('\r\n'), 'description : la ligne que Chrome 68 refuse est retirée, rien d\'autre');
const d = debitDepart(net);
check(d.includes('a=fmtp:96 x-google-start-bitrate=' + VIDEO.depart) && /a=fmtp:98 .*packetization-mode=1;x-google-start-bitrate=/.test(d) && d.includes('a=fmtp:97 apt=96\r\n'), 'débit de départ : écrit pour VP8 et H264, pas pour rtx', d);

const alias = ['race-quiz', 'vote-tp', 'eq-mi', 'reflexes', 'race-estim'];
check(alias.every((id) => jeuLeger(id) && jeuLeger(id).name && jeuLeger(id).id === id), 'télé sans les jeux chargés : elle connaît quand même leur nom');
check(GAMES.filter((g) => g.onlineOnly || g.tags).every((g) => jeuLeger(g.id)) && jeuLeger('inconnu') === undefined && jeuLeger(null) === undefined && localIdOf('uno') === 'uno', 'jeu inconnu : rien');
// Images coupées en morceaux : remises ensemble même dans le désordre, perdues ou en double.
const img = (n, c) => Uint8Array.from({ length: n }, (_, i) => (i * 7 + c) & 255), colle = (e) => Buffer.concat(e.parts.map((x) => Buffer.from(x)));
{
  const a = img(52000, 1), m = couper(1, a.buffer), R = recoller();
  check(m.length === 4 && m.every((x) => x.byteLength <= VIDEO.morceau + 8), 'image : morceaux assez petits', m.length);
  const r = [m[2], m[0], m[0], m[3], m[1]].map(R);
  check(r.slice(0, 4).every((x) => x === null) && r[4].n === 1 && Buffer.compare(colle(r[4]), Buffer.from(a)) === 0, 'désordre et doublon : la même image');
  const b = couper(2, img(20000, 2).buffer), c = couper(3, img(20000, 3).buffer);
  check(R(b[0]) === null && R(c[0]) === null && R(c[1]).n === 3 && R(b[1]) === null, 'morceau perdu : on passe à la suivante, jamais en arrière');
  check([null, 'x', new ArrayBuffer(3), new ArrayBuffer(8), new ArrayBuffer(40)].every((x) => R(x) === null), 'morceaux abîmés : rien');
  for (let n = 4; n < 40; n++) R(couper(n, img(20000, n).buffer)[0]);
  check(R(couper(41, img(10, 1).buffer)[0]).n === 41, 'beaucoup d\'images incomplètes : ça repart');
}
done();
