// Relire les jeux comme un joueur : node outils/relire.cjs joueur|tele uno,pendu… [bots]
// Ouvre la page #/bots, joue chaque jeu avec des bots (« moi » aussi) et garde une capture par étape dans tests/out/relire/ ;
// écrit ce qui défile, dépasse ou se lit mal. ≈ 40 s par jeu. Hors run-all : c'est à regarder à l'œil.
const R=__dirname+'/../lib/';const {open}=require(R+'pw-helper.cjs');const {defauts}=require(R+'lisible.cjs');const fs=require('fs');
const [,,role,ids,NB]=process.argv, D=__dirname+'/../out/relire/', tele=role==='tele', W=(t)=>new Promise(r=>setTimeout(r,t));
fs.mkdirSync(D,{recursive:true});
(async()=>{
 const {browser,page,errors}=await open('',tele?{viewport:{width:1280,height:720},isMobile:false,hasTouch:false,deviceScaleFactor:1}:{viewport:{width:360,height:640},deviceScaleFactor:1});
 await page.evaluate(([nb,role])=>{localStorage.setItem('ambiance:name',JSON.stringify('Alice'));localStorage.setItem('ambiance:bots',JSON.stringify({nb,role}));location.hash='#/bots';},[+NB||(tele?7:5),role]);
 await page.getByRole('button',{name:'Créer le salon de test'}).click();
 const p=page.locator('.modal input'); if(await p.isVisible({timeout:1500}).catch(()=>false)){await p.fill('Alice');await p.press('Enter');}
 await page.locator('.bots-bouton').waitFor({timeout:30000}); await W(4500);
 await page.addStyleTag({content:'.bots-bouton{opacity:0!important}'});
 if(!tele) await page.evaluate(async()=>{ const {CERVEAUX,COMMANDES}=await import('/js/bots/cerveaux.js'); const H=window.__bots.hote, moi=H.self?H.self.pid||H.self:H.room.host; let mem={},gid=null,pro=0;
  setInterval(()=>{const g=H.room.game; if(!g||!H.gs||window.__stop)return; const v=JSON.parse(JSON.stringify(H.mod.view(H.room,H.gs,moi))); const c=g.type+v.gid; if(c!==gid){gid=c;mem={};pro=Date.now()+4500;} const x={moi,chef:true,v,etat:H.gs,salle:H.room,mem,recu:{},t:Date.now()};
   try{ if(COMMANDES[g.type]){for(const a of COMMANDES[g.type](x)) if(a)H.handle(moi,a);return;} if(x.t<pro||!CERVEAUX[g.type])return; const a=CERVEAUX[g.type](x); if(a){H.handle(moi,a);pro=x.t+(a.type==='typing'||a.type==='op'?250:3000);} }catch(e){console.warn('moi',g.type,e.message);} },250);});
 const arcade=/^(diep|slither|conquete|radeaux|foule|course)$/;
 for(const id of ids.split(',')){
  const ok=await page.evaluate((id)=>{const H=window.__bots.hote;H.room.game=null;H.gs=null;H.mod=null;H.broadcast();return new Promise(r=>setTimeout(async()=>{const {ONLINE_GAMES}=await import('/js/online/games.js');const m=ONLINE_GAMES.find(x=>x.id===id);if(!m)return r('absent');H.startGame(id,{...m.defaults});r(!!H.room.game);},250));},id);
  if(ok!==true){console.log(id,'LANCEMENT',ok);continue;}
  const vues=new Set(); let n=0; const t0=Date.now(), fin=arcade.test(id)?16000:38000, max=arcade.test(id)?3:7; errors.length=0;
  while(Date.now()-t0<fin&&n<max){ await W(n?900:1300);
   const k=await page.evaluate(()=>{const s=window.__bots.hote.gs||{};return [s.phase,s.turn,s.step,s.etape,s.sub].map(String).join('/');}); const c=k+(arcade.test(id)?Math.floor((Date.now()-t0)/5000):'');
   if(vues.has(c)&&!(n<max-2&&Date.now()-t0>n*9000))continue; vues.add(c); await W(900);
   const f=D+role[0]+'-'+id+'-'+n+'.png'; await page.screenshot({path:f}); n++;
   const o=await page.evaluate(()=>{const e=document.scrollingElement;return [e.scrollHeight-innerHeight,e.scrollWidth-innerWidth];});
   const d=await page.evaluate(defauts,[tele?'.tv':'.jn',tele?[255,201,51]:[47,212,182]]).catch(e=>['?'+e.message.slice(0,60)]);
   const L=[]; if(o[0]>1||o[1]>1)L.push('défile '+o); const dd=d.filter(x=>!/jn-tete|jn-perso|perso|absent/.test(x)); if(dd.length)L.push(dd.slice(0,5).join(' ; ')); if(L.length)console.log(id,n-1,k,L.join(' | ')); }
  const er=errors.filter((e)=>!/WebSocket|peerjs|PeerJS|ERR_|Failed to load/i.test(e)); if(er.length)console.log(id,'ERREUR',er.slice(0,2)); console.log(id,'ok',n);
 }
 await browser.close();
})().catch(e=>{console.log('CRASH',e.stack.slice(0,500));process.exit(1)});
