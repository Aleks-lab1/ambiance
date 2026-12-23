// Configuration du mode en ligne (multijoueur pair-à-pair via WebRTC + PeerJS).
//
// Par défaut, la mise en relation des téléphones passe par le serveur public et
// gratuit de PeerJS (0.peerjs.com). Ensuite les données circulent directement
// entre les appareils. Pour plus de fiabilité, vous pouvez héberger votre propre
// serveur (npx peer --port 9000) et renseigner peerHost / peerPort ci-dessous.
//
// En développement, on peut aussi passer ?peerhost=localhost&peerport=9000 dans l'URL.

export const CONFIG = {
  peerHost: null,          // ex. 'peer.mondomaine.fr' (null = serveur public PeerJS)
  peerPort: 443,
  peerPath: '/',
  peerSecure: true,
  idPrefix: 'ambiance-soiree-v1-',
  maxPlayers: 16,
  // Relais de secours quand la connexion directe échoue (4G/5G, Wi-Fi différents…) :
  // serveurs MQTT publics et gratuits, essayés dans l'ordre. L'hôte écoute sur tous.
  relayBrokers: [
    // Port 443 en premier : passe même sur les réseaux qui bloquent les ports inhabituels.
    { url: 'wss://public.cloud.shiftr.io', user: 'public', pass: 'public' },
    'wss://broker.emqx.io:8084/mqtt',
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://test.mosquitto.org:8081/mqtt',
  ],
  relayPrefix: 'ambiance-soiree-v1',
  directTimeout: 15000,    // ms laissées à la connexion directe, essayée en même temps que le relais (elle le remplace si elle s'ouvre)
  hostWait: 15 * 60 * 1000, // ms pendant lesquelles un joueur attend l'hôte disparu (téléphone verrouillé, partie reprise…)
  rejoinGrace: 45000,      // ms laissées aux joueurs pour revenir quand l'hôte reprend une partie enregistrée
  // Adresse du petit Worker de Cloudflare qui fabrique des identifiants TURN à durée courte (voir docs/turn/LISEZMOI.md).
  // Branché le 21 décembre 2026. Vide = pas de TURN : rien ne change, aucune requête. Avec TURN, les téléphones en 4G / 5G
  // restent en liaison « directe » (acheminée par un serveur de Cloudflare) au lieu de retomber sur le relais public.
  turnUrl: 'https://ambiance-turn.nous-deux-alex.workers.dev',
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
    // Un serveur TURN fixe (identifiants écrits ici, donc visibles de tous) se met ici ; mieux : `turnUrl` ci-dessus.
    // { urls: 'turn:turn.mondomaine.fr:3478', username: 'user', credential: 'motdepasse' },
  ],
};
