---
trigger: always_on
---

# Déploiement automatique après modification

Après toute modification dans ce dépôt (`Aleks-lab1/ambiance`), toujours effectuer automatiquement sans demander confirmation :
1. Régénérer le service worker : `node scripts/gen-sw.mjs`
2. Commiter les changements sur `main`
3. Pousser sur `main` **et** `gh-pages` (`git push origin main main:gh-pages`) pour mettre à jour le site en ligne (`ambiance.cheff.ch`).
