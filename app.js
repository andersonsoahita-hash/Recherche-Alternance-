const SEED=JSON.parse(document.getElementById('seed').textContent);
const KEYS=['id','entreprise','poste','lieu','source','lien','echeance','statut','pieces','annonce','cv','action','notes','ref','maj','kit'];
const STAT=['À traiter','CV prêt','À déposer','Envoyée','Relancée','Entretien','Offre','Refus','Expirée','Écartée'];
const SOURCES=['Mail école',"Match'Up",'Site carrière','Indeed','LinkedIn','Mail direct','Appel'];
const OPEN=['À traiter','CV prêt','À déposer'];
const toO=r=>Object.fromEntries(KEYS.map((k,i)=>[k,String(r[i]??'')]));
const S={tab:'jour',offers:SEED.offres.map(toO),cvs:structuredClone(SEED.cvs),sel:null,cv:null,filter:'ouvertes',live:false,adding:false,mob:'form',prep:{},busy:false,send:null,redo:new Set(),replies:[],mcache:{}};
let mcp=null,sample=null,downloads=null;
if(Serveur.ok())document.getElementById('forget').addEventListener('click',Serveur.forget);else document.getElementById('forget').hidden=true;

/* ---------- utilitaires ---------- */
function h(tag,attrs,...kids){const e=document.createElement(tag);for(const[k,v]of Object.entries(attrs||{})){if(v==null||v===false)continue;if(k.startsWith('on'))e.addEventListener(k.slice(2),v);else if(k==='value')e.value=v;else e.setAttribute(k,v===true?'':v)}
for(const c of kids.flat()){if(c==null||c===false)continue;e.append(c.nodeType?c:String(c))}if(tag==='select'&&attrs&&attrs.value!=null)e.value=attrs.value;return e}
const btn=(txt,fn,cls='')=>h('button',{type:'button',class:'b '+cls,onclick:fn},txt);
let tt;function toast(m){const t=document.getElementById('toast');t.textContent=m;clearTimeout(tt);tt=setTimeout(()=>t.textContent='',5000)}
const today=()=>new Date().toLocaleDateString('sv-SE');
const safeUrl=u=>/^https:\/\//.test(u)?u:null;
function due(o){if(!o.echeance)return null;const d=new Date(o.echeance.length<11?o.echeance+'T23:59':o.echeance);return isNaN(d)?null:d}
function when(o){const d=due(o);if(!d)return{t:'Sans date',c:''};const ms=d-Date.now(),day=d.toLocaleDateString('fr-FR',{day:'numeric',month:'short'}),hm=d.toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'});
if(!OPEN.includes(o.statut))return{t:day,c:['Envoyée','Relancée','Entretien','Offre'].includes(o.statut)?'done':''};
if(ms<0)return{t:'Fermée '+day,c:''};if(d.toDateString()===new Date().toDateString())return{t:'Auj. '+hm,c:'urg'};if(ms<3*864e5)return{t:day+' '+hm,c:'soon'};return{t:day,c:''}}
const nextId=()=>'O-'+String(Math.max(0,...S.offers.map(o=>+o.id.slice(2)||0))+1).padStart(3,'0');

/* ---------- Google Sheet ---------- */
const sync=m=>document.getElementById('sync').textContent=m;
const clean=v=>{v=String(v??'');return /^[=+\-@]/.test(v)?"'"+v:v};
async function gs(tool,input){const r=await mcp.callTool('Google Sheets',tool,input,{cache:false});let p=r.payload;if(typeof p==='string'){try{p=JSON.parse(p)}catch(e){}}return p&&p.content&&p.content.spreadsheetId?p.content:p}
const why=e=>({cle:'Clé refusée : déconnecte cet appareil puis recolle la bonne clé.',reseau:'Le serveur ne répond pas : vérifie l’adresse, le déploiement et ta connexion.',vide:'Ce Google Sheet n’a aucun CV : installe le script dans le Sheet « Alternance » déjà rempli, puis reconnecte cet appareil.',onglet:'Un onglet manque dans le Sheet : relance « installer » dans Apps Script.'}[e&&e.code]||('Le Sheet n’a pas répondu ('+((e&&e.code)||'erreur')+').'))
let loadError=null;
async function load(){if(!mcp){loadError='Cette vue ne peut pas joindre Google Sheets. Rien ne sera enregistré.';sync('Aperçu, non enregistré');render();return}
 sync('Lecture du Sheet…');
 try{const a=await gs('get_values',{range:'Offres!A2:P600'});const b=await gs('get_values',{range:'CV!A2:D100'});
  if(!a||typeof a!=='object')throw{code:'réponse illisible'};
  S.offers=(a.values||[]).filter(r=>r[0]).map(toO);
  const cv=[];for(const r of (b.values||[])){if(!r[0])continue;try{const d=JSON.parse(r[2]);cv.push({id:r[0],nom:r[1]||d.titre||r[0],data:d})}catch(e){}}
  const pr=await gs('get_values',{range:'Prepa!A2:C50'});S.prep=Object.fromEntries((pr.values||[]).filter(r=>r[0]).map(r=>[r[0],r[1]||'']));
  S.live=true;loadError=null;
  if(cv.length)S.cvs=cv;else if(!(b.values||[]).length){if(!S.cvs.length)throw{code:'vide'};await gs('update_values',{range:'CV!A2:D'+(S.cvs.length+1),values:S.cvs.map(cvRow)})}else S.cvs=[];
  sync('Synchronisé avec le Sheet')}
 catch(e){S.live=false;loadError=why(e);sync('Non synchronisé')}
 SEED.photo=S.prep.photo||'';
 render()}
const cvRow=c=>[c.id,clean(c.nom),JSON.stringify(c.data),today()];
let queue=Promise.resolve();
function write(sheet,last,id,row){if(!S.live){toast('Non enregistré : le Sheet n’est pas connecté.');return Promise.resolve(false)}
 const job=queue.then(async()=>{sync('Enregistrement…');
  const col=await gs('get_values',{range:sheet+'!A1:A'+({CV:100,Prepa:50}[sheet]||600)});const ids=(col.values||[]).map(r=>r[0]||'');let i=ids.indexOf(id);
  if(i<0){const free=ids.findIndex((v,n)=>n>0&&!v);i=free<0?ids.length:free;i=Math.max(i,1)}
  await gs('update_values',{range:sheet+'!A'+(i+1)+':'+last+(i+1),values:[row]});sync('Enregistré dans le Sheet');return true})
 .catch(e=>{sync('Échec d’enregistrement');toast(why(e));return false});queue=job;return job}
function saveOffer(o){o.maj=today();return write('Offres','P',o.id,KEYS.map(k=>clean(o[k])))}
const saveCV=c=>write('CV','D',c.id,cvRow(c));

/* ---------- import du mail école ---------- */
const MOIS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
function parseMail(m,tid){const t=(m.plaintextBody||'').replace(/\*/g,'');const s=(m.subject||'');if(!/^Alternance/i.test(s))return null;
 let body=s.replace(/^Alternance\s*:?\s*/i,''),i=body.lastIndexOf(' - ');let poste=i>0?body.slice(0,i):body,ent=i>0?body.slice(i+3):'À préciser';
 const lines=t.split('\n').map(x=>x.trim()).filter(Boolean),li=lines.findIndex(x=>/^Alternance\s*:/i.test(x));if(li>=0){poste=lines[li];if(i<0&&lines[li+1]&&!/^Bonjour/i.test(lines[li+1]))ent=lines[li+1]}poste=cleanTitle(poste)||poste;
 const chez=s.match(/\schez\s+(.+)$/i);if(i<0&&chez)ent=chez[1].trim();
 const sent=new Date(m.date);let ech='';const d=t.match(/Candidature jusqu.au (\d{1,2})(?:er)? ([a-zéû]+)(?: (\d{4}))?(?:,? (\d{1,2})h)?/i),a=t.match(/jusqu.à aujourd.hui (\d{1,2})h/i),p=n=>String(n).padStart(2,'0');
 if(a)ech=sent.toLocaleDateString('sv-SE')+'T'+p(a[1])+':00';else if(d&&MOIS.includes(d[2].toLowerCase()))ech=(d[3]||sent.getFullYear())+'-'+p(MOIS.indexOf(d[2].toLowerCase())+1)+'-'+p(d[1])+'T'+p(d[4]||23)+(d[4]?':00':':59');
 const link=t.match(/Déposer[^(<\n]*[(<]\s*(https:\/\/[^\s)>]+)/),lieu=t.match(/Lieu\s*:\s*([^\n]+)/),pc=t.match(/Déposer mon ([^(\n]+?)\s*\(/);
 const ann=t.slice(Math.max(0,t.indexOf('Infos importantes')),t.indexOf('A vos CV')>0?t.indexOf('A vos CV'):undefined).trim().slice(0,2500);
 const o=toO([nextId(),ent,poste,lieu?lieu[1].replace(/\.$/,''):'','Mail école',link?link[1]:'',ech,'À traiter',pc?pc[1]:'CV',ann,'','','',tid,today(),'']);
 if(due(o)&&due(o)<Date.now())o.statut='Expirée';return o}
async function importMail(manual){
 const call=async(tool,input)=>{let p=(await mcp.callTool('Gmail',tool,input,{cache:false})).payload;if(typeof p==='string')p=JSON.parse(p);return p};
 let n=0;try{jobMsg('Lecture du mail école…');const r=await call('search_threads',{query:'from:noreplyomnes@srea.omneseducation.com subject:Alternance newer_than:8d',pageSize:30});
  const known=new Set(S.offers.map(o=>o.ref)),todo=(r.threads||[]).filter(t=>!known.has(t.id));
  for(const t of todo){jobMsg('Mail école : lecture '+(n+1)+' / '+todo.length);const th=await call('get_thread',{threadId:t.id,messageFormat:'PLAIN_TEXT'});const o=parseMail(th.messages[0],t.id);if(!o)continue;
   if(S.offers.some(x=>x.entreprise.toLowerCase()===o.entreprise.toLowerCase()&&x.poste.toLowerCase()===o.poste.toLowerCase()))continue;
   S.offers.push(o);if(!await saveOffer(o)){S.offers.pop();break}n++}
  S.mail='Mail école vérifié à '+new Date().toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})+' · '+(n?n+' nouvelle(s) offre(s)':'rien de nouveau');if(n||manual)toast(n?n+' offre(s) ajoutée(s).':'Aucune nouvelle offre dans le mail école.')}
 catch(e){S.mail='Mail école non lu : '+(e&&e.code?why(e).replace('Google Sheets','Gmail').replace('Le Sheet','Gmail'):'lecture impossible.');if(manual)toast(S.mail)}jobMsg('')}
async function refresh(manual){if(S.busy||S.refreshing){if(manual)toast('Une mise à jour est déjà en cours.');return}
 if(S.adding||S.sel||S.cvs.some(c=>c.dirty)){if(manual)toast('Enregistre ou ferme ce qui est ouvert, puis actualise.');return}
 S.refreshing=true;try{await load();if(S.live){await importMail(manual);render();await checkReplies(manual);S.last=Date.now();render()}}finally{S.refreshing=false}
 if(S.live&&sample)await prepareAll(S.offers.filter(needs))}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&S.live&&Date.now()-(S.last||0)>9e5&&S.tab!=='cv'&&!/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName))refresh(false)});

/* ---------- réponses des recruteurs ---------- */
const REPONSES='newer_than:45d -from:me -from:indeed.com -from:linkedin.com -from:glassdoor.com -from:inseec.com -from:hellowork.com -from:welcometothejungle.com -from:formsubmit.co -from:allovoisins.com -from:noreplyomnes@srea.omneseducation.com -category:promotions ("candidature" OR "your application" OR "entretien")';
const flat=t=>norm(t).replace(/[’‘]/g,"'").replace(/\s+/g,' ');
const SIGNES=[['refus','Refus probable',/pas en mesure de (poursuivre|donner suite|retenir)|ne (pouvons|pourrons|souhaitons|donnerons) pas (donner (de )?suite|poursuivre|retenir)|pas (pu |souhaite )?donner (de |une )?suite|ne donnerons pas (de |une )?suite|pas de suite favorable|suite (defavorable|negative)|(n'a|n'avons) pas (ete )?retenu|pas ete retenue?|pas retenir (votre|ta)|poste (a ete |est )?pourvu|not (be )?(moving|proceeding) (forward)?|not (to )?(move|proceed) forward|not (been )?(selected|shortlisted)/],
 ['cv','CV demandé',/besoin de recevoir (votre|ton) cv|transmettez-nous votre cv|envoyez-nous votre cv/],
 ['entretien','Entretien possible',/(vous|te) (proposer|convier|inviter)[^.]{0,80}(entretien|echange|visio|rencontr)|(souhaitons|souhaiterions|aimerions|serions ravis)[^.]{0,80}(entretien|echanger|rencontrer)|(vos|tes) disponibilites|invite[^.]{0,40}interview|schedule[^.]{0,30}(interview|call)/],
 ['recu','Candidature reçue',/bien recu (votre|ta) candidature|accusons reception|candidature a bien ete (recue|envoyee|enregistree|transmise)|received your application|merci (pour|de) (votre|ta) candidature/]];
function classer(texte){const t=flat(texte);for(const[k,nom,re]of SIGNES){const m=t.match(re);if(!m)continue;const avant=t.slice(Math.max(0,m.index-160),m.index);
  if((k==='refus'||k==='entretien')&&/(sans (reponse|retour|nouvelles?)|si (votre|ton) (profil|candidature))[^.]*$/.test(avant))continue;return{k,nom,i:m.index}}return null}
const VAGUES=['cabinet','agence','societe','groupe','design','publicite','production','audiovisuelle','france','energies','active','beauty','communication','digital','marketing','paris'];
function offreDe(m){const t=flat(m.sender+' '+m.subject+' '+m.texte);return S.offers.find(o=>!['Expirée','Écartée'].includes(o.statut)&&flat(o.entreprise).split(/[^a-z0-9]+/).some(w=>w.length>=4&&!VAGUES.includes(w)&&has(t,w)))}
const vus=()=>{try{return JSON.parse(S.prep['mails-vus']||'[]')}catch(e){return[]}};
async function lireReponses(){const p=(await mcp.callTool('Gmail','reponses',{})).payload,l=p.mails||[];l.forEach(m=>S.mcache[m.id]=m);return l}
async function checkReplies(manual){try{jobMsg('Recherche des réponses…');const l=await lireReponses();
  S.replies=l.filter(m=>!vus().includes(m.id)).map(m=>{const c=classer(m.subject+'. '+m.texte);return c&&{...m,...c,offre:offreDe(m)}}).filter(m=>m&&(m.k!=='recu'||m.offre)).sort((a,b)=>String(b.date).localeCompare(String(a.date)))}
 catch(e){S.replyErr='Réponses non lues dans le mail.';if(manual)toast(S.replyErr)}jobMsg('')}
function repliesCard(){if(!S.replies.length)return null;
 const vu=async m=>{S.replies=S.replies.filter(x=>x!==m);await savePrep('mails-vus',JSON.stringify([...vus(),m.id].slice(-300)));render()};
 return h('section',{class:'card'},h('h2',{},'Réponses reçues par mail · '+S.replies.length),S.replies.map(m=>{const o=m.offre&&S.offers.find(x=>x.id===m.offre.id),cible=m.k==='refus'?'Refus':m.k==='entretien'?'Entretien':null,t=m.texte.replace(/\s+/g,' ');
  return h('div',{class:'reply '+m.k},h('div',{class:'row'},h('span',{class:'pill'},m.nom),h('span',{class:'mut'},new Date(m.date).toLocaleDateString('fr-FR',{day:'numeric',month:'short'})+(o?' · '+o.entreprise+' ('+o.statut+')':' · pas reliée à une offre suivie'))),
   h('strong',{},m.subject),h('span',{class:'mut'},m.sender),h('p',{},(m.i>90?'… '+t.slice(m.i-90,m.i+190).replace(/^\S*\s/,''):t.slice(0,280))+'…'),
   h('div',{class:'row'},o&&cible&&o.statut!==cible?btn('Marquer « '+cible+' »',async()=>{o.statut=cible;if(await saveOffer(o))await vu(m)},'p'):null,h('a',{class:'b',href:'https://mail.google.com/mail/u/0/#all/'+encodeURIComponent(m.id),target:'_blank',rel:'noopener'},'Ouvrir le mail ↗'),btn('Vu, masquer',()=>vu(m))))}),
  h('p',{class:'mut'},'Détection automatique : ouvre le mail avant de conclure.'))}

/* ---------- Claude ---------- */
const factsText=()=>JSON.stringify(S.cvs.map(c=>({nom:c.nom,...c.data,email:undefined,tel:undefined})));
const askErr=e=>e&&e.code==='rate_limited'?'Limite atteinte, réessaie dans un moment.':e&&e.code==='not_granted'?'Claude n’est pas autorisé sur cette page.':'Claude n’a pas répondu. Réessaie.';
const cleanTitle=t=>String(t||'').replace(/^\s*(offre d['’])?alternance\s*[:|\-–—]?\s*/i,'').replace(/\s+(chez|[|—])\s+.*$/,'').trim();
const norm=t=>String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const TERMS=['Photoshop','Illustrator','InDesign','Lightroom','Premiere Pro','After Effects','Figma','Canva','CapCut','Excel','PowerPoint','Odoo','Instagram','TikTok','LinkedIn','Facebook','YouTube','SEO','CRM','B2B','newsletter','emailing','community management','social media','réseaux sociaux','contenu','rédaction','retouche','montage','motion','photo','vidéo','identité visuelle','direction artistique','infographie','calendrier éditorial','storytelling','reporting','événement','relation client','gestion de projet','marketing digital','communication','anglais'];
function keywords(o,d){const hay=norm(o.poste+' '+o.annonce),found=TERMS.filter(t=>has(hay,t)),all=[...new Map([...(d.motscles||[]),...found].map(k=>[norm(k),k])).values()];
 const cv=norm([d.titre,d.profil,...(d.hard||[]),...(d.soft||[]),...d.exp.flatMap(e=>[e.role,...e.bullets]),...(d.projets||[]),...(d.fin||[])].join(' '));
 return{oui:all.filter(k=>has(cv,k)),non:all.filter(k=>!has(cv,k))}}
const has=(t,k)=>new RegExp('(^|[^a-z0-9])'+norm(k).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+(norm(k)==='photo'?'(graphie)?':'')+'s?($|[^a-z0-9])').test(t);
const baseFor=o=>{const t=(o.poste||'').toLowerCase(),id=/community|social|réseaux|contenu/.test(t)?'cv-b':/projet|product|digital/.test(t)?'cv-c':/client|commercial|sales|relation/.test(t)?'cv-d':'cv-a';return S.cvs.find(c=>c.id===id)||S.cvs[0]};
async function adaptCore(o,base){
 const r=await sample.json(`Tu adaptes le CV français de Stephen à une annonce d'alternance. Règles absolues : n'utilise QUE des faits présents dans ses CV (aucun outil, chiffre, expérience ou niveau inventé) ; n'ajoute un mot-clé de l'annonce que s'il correspond à un fait ; liste dans "manques" chaque exigence de l'annonce absente de ses CV ; style simple, personnel, sans jargon ; le CV doit tenir sur une page.
Réponds uniquement en JSON : {"titre":"intitulé exact du poste","profil":"2 à 3 phrases","hard":["4 à 5 savoir-faire courts"],"soft":["4 à 5 savoir-être courts"],"tekwin":["4 à 5 missions Tekwin recopiées telles quelles, les plus pertinentes d'abord"],"manques":["..."],"motscles":["8 à 12 mots-clés recopiés de l'annonce : outils, compétences, missions"]}
Chaque mot-clé de l'annonce qui correspond à un fait doit apparaître tel quel dans le profil ou les savoir-faire.
ENTREPRISE : ${o.entreprise}
POSTE : ${o.poste}
ANNONCE : ${o.annonce}
CV DE BASE : ${JSON.stringify(base.data)}
TOUS SES CV (réserve de faits) : ${factsText()}`,{cache:false});
 const d=structuredClone(base.data),arr=x=>Array.isArray(x)&&x.length?x.map(String):null;
 d.titre=cleanTitle(o.poste)||String(r.titre);d.motscles=arr(r.motscles)||[];d.profil=String(r.profil||d.profil);d.hard=arr(r.hard)||d.hard;d.soft=arr(r.soft)||d.soft;
 const pool=new Set(S.cvs.flatMap(c=>c.data.exp.flatMap(e=>e.bullets))),tk=(arr(r.tekwin)||[]).filter(x=>pool.has(x)),e=d.exp.find(e=>/tekwin/i.test(e.org));if(e&&tk.length>2)e.bullets=tk;
 let tries=0;while(window.jspdf&&fit(d).over&&tries++<12){const x=[...d.exp].sort((a,b)=>b.bullets.length-a.bullets.length)[0];if(x&&x.bullets.length>1)x.bullets.pop();else break}
 const m=arr(r.manques)||[];d.manques=m;const old=S.cvs.find(c=>c.id===o.cv&&!/^cv-[a-d]$/.test(c.id)),c={id:old?old.id:'cv-'+Date.now().toString(36),nom:o.entreprise,data:d};
 if(!await saveCV(c))throw{code:'sheet'};if(old)S.cvs[S.cvs.indexOf(old)]=c;else S.cvs.push(c);o.cv=c.id;if(o.statut==='À traiter')o.statut='CV prêt';await saveOffer(o);return c}
async function kitCore(o){const c=S.cvs.find(c=>c.id===o.cv)||baseFor(o);
 const r=await sample(`Prépare le kit de candidature de Stephen pour cette offre d'alternance. Texte brut, sans markdown, titres en MAJUSCULES, français simple et personnel, sans flatterie. N'invente aucun fait sur Stephen ni sur l'entreprise : si l'annonce ne dit pas quelque chose sur elle, écris "à vérifier".
Sections dans cet ordre :
FICHE EXPRESS DE L'ENTREPRISE
TES 3 POINTS FORTS POUR CETTE OFFRE
CE QUI TE MANQUE ET COMMENT EN PARLER
CHECKLIST AVANT DE POSTULER
TON PITCH DE 45 SECONDES
5 QUESTIONS PROBABLES ET UNE BONNE RÉPONSE POUR CHACUNE
PIÈGES À ÉVITER
3 QUESTIONS À POSER
MAIL DE CANDIDATURE (avec objet)
MAIL DE REMERCIEMENT APRÈS ENTRETIEN
MAIL DE RELANCE
Entreprise : ${o.entreprise}. Poste : ${o.poste}. Annonce : ${o.annonce}. CV : ${JSON.stringify(c.data)}`,{cache:false});
 o.kit=String(r.text).slice(0,40000);await saveOffer(o)}
const needs=o=>OPEN.includes(o.statut)&&!(due(o)&&due(o)<Date.now())&&o.annonce.trim()&&(!o.cv||!o.kit||S.redo.has(o.id));
function jobMsg(m){document.getElementById('job').textContent=m}
async function prepareAll(list){if(!list.length||S.busy)return;if(!sample){toast('Adaptation non activée : voir le README (clé API) ou demande à Claude.');return}if(!S.live){toast('Connecte d’abord le Google Sheet.');return}
 S.busy=true;let n=0;const quiet=()=>{if(S.tab==='jour'||(S.tab==='offres'&&!S.sel&&!S.adding))render()};
 try{for(const o of [...list].sort(byDue)){const head=(++n)+' / '+list.length+' · '+o.entreprise+' : ';
  if(!o.cv||S.redo.has(o.id)){jobMsg(head+'adaptation du CV…');await adaptCore(o,baseFor(o));S.redo.delete(o.id)}
  if(!o.kit){jobMsg(head+'kit de préparation…');await kitCore(o)}quiet()}
  toast('Préparation terminée. Relis chaque CV avant envoi.')}
 catch(e){toast(e&&e.code==='sheet'?'Arrêt : le Sheet n’a pas enregistré.':askErr(e))}
 S.busy=false;jobMsg('');if(!S.adding&&S.tab!=='cv'&&!/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName))render()}
async function adapt(o,baseId,ev){if(!sample){toast('Adaptation non activée : voir le README.');return}if(!o.annonce.trim()){toast('Colle d’abord le texte de l’annonce.');return}
 const base=S.cvs.find(c=>c.id===baseId&&/^cv-[a-d]$/.test(c.id))||baseFor(o),b=ev.target;b.disabled=true;b.textContent='Claude adapte le CV…';
 try{const c=await adaptCore(o,base);S.cv=c.id;go('cv')}catch(e){toast(askErr(e));b.disabled=false;b.textContent='Adapter à nouveau'}}
async function draft(o,kind,box,ev){if(!sample){toast('Adaptation non activée : voir le README.');return}const b=ev.target;b.disabled=true;
 const c=S.cvs.find(c=>c.id===o.cv)||S.cvs[0];box.replaceChildren();const pre=h('pre',{class:'out'},'Claude écrit…');box.append(pre);
 const ask={lettre:'Écris une lettre de motivation courte (180 à 230 mots).',mail:'Écris un mail de candidature court avec son objet. Stephen l’enverra lui-même.',entretien:'Prépare une fiche d’entretien d’une page : présentation de 45 secondes, 8 questions probables avec des pistes de réponse, 3 questions à poser, et une fiche pour un appel surprise.'}[kind];
 try{const r=await sample(`${ask} Français simple et personnel, sans flatterie ni tournures toutes faites. N'invente aucun fait. Entreprise : ${o.entreprise}. Poste : ${o.poste}. Annonce : ${o.annonce}. CV : ${JSON.stringify(c.data)}`,{cache:false,onText:({text})=>pre.textContent=text});
  box.append(h('div',{class:'row'},btn('Copier',()=>copy(r.text)),btn('Ajouter aux notes',()=>{o.notes=(o.notes?o.notes+'\n\n':'')+r.text;saveOffer(o).then(render)})))}
 catch(e){pre.textContent=askErr(e)}b.disabled=false}
async function extract(f,ev){if(!sample){toast('Adaptation non activée : voir le README.');return}if(!f.annonce.value.trim()){toast('Colle d’abord le texte de l’annonce.');return}const b=ev.target;b.disabled=true;
 try{const r=await sample.json('Extrais de cette annonce, sans rien inventer (chaîne vide si absent), en JSON : {"entreprise":"","poste":"","lieu":"","echeance":"AAAA-MM-JJTHH:MM","pieces":"","lien":""}. Nous sommes le '+today()+'. ANNONCE : '+f.annonce.value);for(const k of ['entreprise','poste','lieu','echeance','pieces','lien'])if(r[k]&&!f[k].value)f[k].value=r[k]}catch(e){toast(askErr(e))}b.disabled=false}
function copy(t){navigator.clipboard.writeText(t).then(()=>toast('Copié.'),()=>toast('Copie refusée : sélectionne le texte à la main.'))}

/* ---------- mise en page du CV (aperçu et PDF identiques) ---------- */
const fix=s=>String(s??'').replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/…/g,'...').replace(/[–—]/g,'-').replace(/œ/g,'oe').replace(/Œ/g,'OE').replace(/ᵉ/g,'e').replace(/[  ]/g,' ').replace(/[^\x20-\xff\n·]/g,'');
const PORTFOLIO='';
const NAVY='#1b2a4a',GREY='#5a6070',INK='#202330';
function layout(d,fs){const J=window.jspdf.jsPDF,m=new J({unit:'pt',format:'a4'}),ops=[],L=34,R=561,lh=fs*1.2;let y=26;
 const font=(b,i,s)=>{m.setFont('helvetica',b&&i?'bolditalic':b?'bold':i?'italic':'normal');m.setFontSize(s)};
 const width=(t,o)=>{font(o.b,o.i,o.s||fs);return m.getTextWidth(t)};
 const text=(t,x,yy,o={})=>ops.push({k:'t',t,x,y:yy,s:o.s||fs,b:o.b,i:o.i,c:o.c||INK,url:o.url,w:width(t,o)});
 const para=(str,x,o={},bold)=>{const s=o.s||fs;let pre=fix(bold||''),rest=fix(str);const words=[...pre.split(' ').filter(Boolean).map(w=>[w,true]),...rest.split(/\s+/).filter(Boolean).map(w=>[w,o.b])];let cx=x;
  for(const[w,b]of words){const ww=width(w,{...o,b}),sp=width(' ',{...o,b});if(cx+ww>R&&cx>x){y+=s*1.2;cx=x}text(w,cx,y+s,{...o,b});cx+=ww+sp}y+=s*1.2};
 const head=t=>{y+=fs*.55;text(t.toUpperCase(),L,y+fs+1,{s:fs+1,b:true,c:NAVY});y+=(fs+1)*1.3;ops.push({k:'l',x:L,y,w:R-L});y+=4};
 const TX=SEED.photo?108:L;if(SEED.photo)ops.push({k:'img',x:L,y,w:62,h:82.5});
 para('Stephen Anderson SOAHITA',TX,{s:20,b:true,c:NAVY});para(d.titre,TX,{s:12.5,b:true,c:NAVY});para(d.dispo,TX,{c:GREY});para([d.email,d.tel,d.ville].filter(Boolean).join('  |  '),TX);
 let cx=TX;for(const[n,u]of[['Portfolio',safeUrl(d.portfolio||'')||PORTFOLIO],['LinkedIn',d.linkedin]]){if(!safeUrl(u||''))continue;const o={b:true,s:fs+1.5,c:NAVY,url:u},w=width(n,o);text(n,cx,y+fs+2,o);ops.push({k:'l',x:cx,y:y+fs+4,w,t:.9});cx+=w+18}y+=lh+3;y=Math.max(y,SEED.photo?26+84:y);
 head('Profil');para(d.profil,L);
 head('Compétences');const mid=L+(R-L)*.54;text('Savoir-faire',L,y+fs,{b:true,c:NAVY});text('Savoir-être',mid,y+fs,{b:true,c:NAVY});y+=lh;
 const col=(list,x,max)=>{let yy=y;for(const it of list){font(false,false,fs);for(const l of m.splitTextToSize(fix(it),max)){text(l,x,yy+fs);yy+=lh}}return yy};y=Math.max(col(d.hard||[],L,mid-L-10),col(d.soft||[],mid,R-mid));
 head('Expériences professionnelles');for(const e of d.exp||[]){y+=2;const dt=fix(e.dates),dw=width(dt,{i:true}),role=fix(e.role),org=fix(e.org),rw=width(role,{b:true}),ow=width('  |  '+org,{});text(dt,R-dw,y+fs,{i:true,c:GREY});text(role,L,y+fs,{b:true,c:NAVY});
  if(L+rw+ow<R-dw-8)text('  |  '+org,L+rw,y+fs);else{y+=lh;text(org,L,y+fs)}y+=lh+1;for(const bl of (e.bullets||[]).filter(Boolean)){text('·',L+2,y+fs,{b:true});para(bl,L+10)}}
 const named=s=>{const i=s.indexOf(' : ');return i>0?[s.slice(0,i+2),s.slice(i+3)]:['',s]};
 head('Projets personnels · by Stephen');for(const p of (d.projets||[]).filter(Boolean)){const[a,b]=named(p);text('·',L+2,y+fs,{b:true});para(b,L+10,{},a)}
 head('Formation');for(const f of (d.form||[]).filter(Boolean)){const[a,b,c]=f.split('|').map(s=>s.trim());para([b,c&&'('+c+')'].filter(Boolean).join(' '),L,{},a+(b?',':''))}
 head('Langues, outils et loisirs');for(const f of (d.fin||[]).filter(Boolean)){const[a,b]=named(f);para(b,L,{},a)}
 return{ops,end:y}}
function fit(d){let r,fs;for(fs=11;fs>=8;fs-=.25){r=layout(d,fs);if(r.end<=822)break}return{...r,fs:Math.max(fs,8),over:r.end>822}}
function preview(box,note,d){if(!window.jspdf){note.textContent='Aperçu indisponible : la bibliothèque PDF n’a pas chargé.';return}const r=fit(d),sh=h('div',{class:'sheet'});
 for(const o of r.ops){let e;if(o.k==='img'){e=h('img',{src:SEED.photo,alt:'Photo'});e.style.cssText=`left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px`}else if(o.k==='l'){e=h('i');e.style.cssText=`left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.t||.8}px;background:${NAVY}`}
  else{e=h(o.url?'a':'span',o.url?{href:safeUrl(o.url),target:'_blank',rel:'noopener'}:{},o.t);e.style.cssText=`left:${o.x}px;top:${o.y-o.s*.8}px;font-size:${o.s}px;color:${o.c};font-weight:${o.b?700:400};font-style:${o.i?'italic':'normal'}`}sh.append(e)}
 box.replaceChildren(sh);const sc=()=>sh.style.transform=`scale(${box.clientWidth/595})`;sc();new ResizeObserver(sc).observe(box);
 for(const s of sh.querySelectorAll('span,a')){const o=r.ops.filter(o=>o.k==='t')[[...sh.querySelectorAll('span,a')].indexOf(s)];if(o&&s.offsetWidth)s.style.transform=`scaleX(${Math.min(1.1,o.w/s.offsetWidth)})`,s.style.transformOrigin='0 0'}
 note.textContent=r.over?'Trop long pour une page : retire une ou deux lignes.':'1 page · texte '+r.fs.toFixed(2).replace('.',',')+' pt'}
async function pdf(c){if(!window.jspdf){toast('La bibliothèque PDF n’a pas chargé.');return}const r=fit(c.data);if(r.over){toast('Le CV dépasse une page : raccourcis-le d’abord.');return}
 const J=window.jspdf.jsPDF,doc=new J({unit:'pt',format:'a4'});doc.setProperties({title:'CV Stephen Anderson SOAHITA - '+fix(c.data.titre),author:'Stephen Anderson SOAHITA'});
 for(const o of r.ops){if(o.k==='img')doc.addImage(SEED.photo,'JPEG',o.x,o.y,o.w,o.h);else if(o.k==='l'){doc.setDrawColor(NAVY);doc.setLineWidth(o.t||.8);doc.line(o.x,o.y,o.x+o.w,o.y)}else{doc.setFont('helvetica',o.b&&o.i?'bolditalic':o.b?'bold':o.i?'italic':'normal');doc.setFontSize(o.s);doc.setTextColor(o.c);doc.text(o.t,o.x,o.y);if(o.url)doc.link(o.x,o.y-o.s,o.w,o.s*1.2,{url:o.url})}}
 if(!downloads){toast('Le téléchargement n’est pas disponible dans cette vue.');return}
 try{await downloads.save({filename:'CV_Stephen_SOAHITA_'+c.nom.normalize('NFD').replace(/[^\w]+/g,'_')+'.pdf',data:doc.output('blob')})}catch(e){if(e&&e.code!=='cancelled'&&e.code!=='declined')toast('Téléchargement refusé.')}}

/* ---------- écrans ---------- */
function go(t){S.tab=t;try{history.replaceState(null,'','#'+t)}catch(e){}render();scrollTo(0,0)}
const SHORT={jour:'Jour',offres:'Offres',cv:'CV',prepa:'Prépa',guide:'Guide'};
const TABS=[['jour','Aujourd’hui'],['offres','Offres'],['cv','Mes CV'],['prepa','Préparation'],['guide','Guide']];
function offerRow(o){const w=when(o),open=()=>{S.sel=o.id;S.adding=false;go('offres')},late=due(o)&&due(o)<Date.now(),link=safeUrl(o.lien),acts=[];
 const ready=o.cv&&S.cvs.some(c=>c.id===o.cv),shown=S.send===o.id&&ready;
 const live=OPEN.includes(o.statut)&&!late;
 if(live&&needs(o))acts.push(btn('Préparer le CV',()=>prepareAll([o]),'p'));else if(ready)acts.push(btn(shown?'Fermer':live?'Vérifier et envoyer':'CV et état',()=>{S.send=shown?null:o.id;render()},shown||!live?'':'p'));else if(live)acts.push(btn('Coller l’annonce',open,'p'));
 return h('div',{class:'offer '+w.c},h('button',{type:'button',class:'open',onclick:open},h('span',{class:'when'},w.t),h('span',{},h('strong',{},o.entreprise),h('span',{class:'sub'},o.poste+(o.lieu?' · '+o.lieu:''))),h('span',{class:'pill'},o.statut)),acts.length?h('div',{class:'acts'},acts):null,shown&&!(live&&needs(o))?sendSteps(o):null)}
const byDue=(a,b)=>(due(a)||8e15)-(due(b)||8e15);
function vJour(){const c=s=>S.offers.filter(o=>s.includes(o.statut)).length,open=S.offers.filter(o=>OPEN.includes(o.statut)&&!(due(o)&&due(o)<Date.now())).sort(byDue),late=S.offers.filter(o=>OPEN.includes(o.statut)&&due(o)&&due(o)<Date.now());
 const rel=S.offers.filter(o=>o.statut==='Envoyée'&&o.maj&&Date.now()-new Date(o.maj)>=7*864e5);
 return[h('h1',{},new Date().toLocaleDateString('fr-FR',{weekday:'long',day:'numeric',month:'long'}).replace(/^./,x=>x.toUpperCase())),
 h('div',{class:'kpis'},[[open.length,'à déposer'],[c(['Envoyée','Relancée']),'envoyées'],[c(['Entretien']),'entretiens'],[rel.length,'à relancer']].map(([n,l])=>h('div',{class:'kpi'},h('b',{},n),l))),
 updateCard(),repliesCard(),prepButton(),h('h2',{},'À déposer, par échéance'),open.length?open.map(offerRow):h('p',{class:'note'},'Rien en attente. Importe le mail école ou ajoute une offre dans l’onglet Offres.'),
 (()=>{const l=S.offers.filter(o=>['Envoyée','Relancée','Entretien','Offre'].includes(o.statut)&&!rel.includes(o)).sort(byDue);return l.length?[h('h2',{},'En cours'),l.map(offerRow)]:null})(),
 late.length?[h('h2',{},'Date dépassée : à marquer envoyées ou expirées'),late.map(offerRow)]:null,
 rel.length?[h('h2',{},'Relances (7 jours sans réponse)'),rel.map(offerRow)]:null]}
function field(label,el){return h('label',{},label,el)}
function offerForm(o,isNew){const f={},snap=o.poste+'|'+o.annonce;const inp=(k,l,t='text')=>{f[k]=h('input',{id:'f-'+k,type:t,value:o[k]});return field(l,f[k])};
 const sel=(k,l,list)=>{f[k]=h('select',{id:'f-'+k},list.map(([v,t])=>h('option',{value:v},t)));f[k].value=o[k];return field(l,f[k])};
 const area=(k,l,rows)=>{f[k]=h('textarea',{id:'f-'+k,rows});f[k].value=o[k];return field(l,f[k])};
 const fields=h('div',{class:'grid2'},inp('entreprise','Entreprise'),inp('poste','Poste'),inp('lieu','Lieu'),sel('source','Source',SOURCES.map(s=>[s,s])),inp('lien','Lien de dépôt ou de l’annonce','url'),inp('echeance','Échéance','datetime-local'),sel('statut','Statut',STAT.map(s=>[s,s])),inp('pieces','Pièces demandées'),sel('cv','CV utilisé',[['','Aucun'],...S.cvs.map(c=>[c.id,c.nom])]),inp('action','Prochaine action'));
 const ann=area('annonce','Texte de l’annonce',7),notes=area('notes','Notes, contact, lettre',4);
 const read=()=>{for(const k in f)o[k]=f[k].value.trim()};
 const save=async()=>{if(S.busy){toast('Préparation en cours : attends la fin.');return}read();if(!o.entreprise||!o.poste){toast('Entreprise et poste sont obligatoires.');return}if(isNew){o.id=nextId();S.offers.push(o);S.adding=false;S.sel=o.id}if(!isNew&&o.cv&&OPEN.includes(o.statut)&&o.poste+'|'+o.annonce!==snap){S.redo.add(o.id);o.kit=''}await saveOffer(o);render();if(needs(o))await prepareAll([o]);else if(isNew&&!o.annonce)toast('Sans le texte de l’annonce, le CV ne peut pas être adapté.')};
 const out=h('div',{class:'card',style:'padding:0;border:0'});
 const mine=['Mail direct','Appel'].includes(o.source),link=safeUrl(o.lien);
 return h('section',{class:'card'},h('div',{class:'row between'},h('h2',{},isNew?'Nouvelle offre':o.id+' · '+o.entreprise),btn('Fermer',()=>{S.sel=null;S.adding=false;render()})),
  isNew?null:h('p',{class:'mut'},o.poste+' · '+when(o).t+' · '+o.statut),h('div',{class:'step'},h('b',{},'1'),h('h2',{},'L’annonce')),ann,isNew?h('div',{class:'row'},btn('Remplir les champs avec Claude',e=>extract(f,e))):null,h('details',{class:'card',open:isNew},h('summary',{},'Informations et notes'),fields,notes),
  h('div',{class:'row'},btn('Enregistrer',save,'p'),link?h('a',{class:'b',href:link,target:'_blank',rel:'noopener'},'Ouvrir le lien de dépôt'):null),
  isNew?null:[h('div',{class:'step'},h('b',{},'2'),h('h2',{},'CV et préparation')),h('div',{class:'row'},btn(o.cv?'Adapter à nouveau':'Adapter un CV avec Claude',e=>{read();adapt(o,'',e)},o.cv?'':'p'),o.cv&&S.cvs.some(c=>c.id===o.cv)?btn('Voir le CV',()=>{S.cv=o.cv;go('cv')},'p'):null,
    btn(o.kit?'Refaire le kit':'Générer le kit',async e=>{if(!sample){toast('Adaptation non activée : voir le README.');return}read();if(!o.annonce){toast('Colle d’abord le texte de l’annonce.');return}e.target.disabled=true;e.target.textContent='Claude écrit le kit…';try{await kitCore(o)}catch(x){toast(askErr(x))}render()}),btn('Lettre',e=>{read();draft(o,'lettre',out,e)}),btn('Fiche appel surprise',e=>{read();draft(o,'entretien',out,e)})),out,
   o.kit?h('details',{class:'card'},h('summary',{},'Kit de préparation'),h('pre',{class:'out'},o.kit),h('div',{class:'row'},btn('Copier le kit',()=>copy(o.kit)))):null,
   h('div',{class:'step'},h('b',{},'3'),h('h2',{},'Vérifier, envoyer, suivre')),o.cv&&S.cvs.some(c=>c.id===o.cv)?sendSteps(o,read):h('p',{class:'note'},'Prépare d’abord le CV (étape 2).')])}
const ETATS=[['CV prêt','À envoyer'],['Envoyée','Envoyée'],['Relancée','Relancée'],['Entretien','Entretien'],['Offre','Offre reçue'],['Refus','Refus']];
function sendSteps(o,before){const c=S.cvs.find(c=>c.id===o.cv),mine=['Mail direct','Appel'].includes(o.source),link=safeUrl(o.lien),mail=((o.kit.split(/MAIL DE CANDIDATURE[^\n]*\n/)[1]||'').split(/MAIL DE REMERCIEMENT/)[0]||'').trim();
 const open=OPEN.includes(o.statut),box=h('div',{class:'paper'}),note=h('p',{class:'mut'});setTimeout(()=>preview(box,note,c.data));
 const set=v=>{before&&before();o.statut=v;if(v==='Envoyée')o.action='Relancer dans 7 jours';saveOffer(o).then(ok=>{if(ok)toast('État enregistré.');render()})};
 const two=mine?(mail?btn('Copier le mail',()=>copy(mail)):h('span',{class:'mut'},'Envoie ton mail ou appelle')):link?h('a',{class:'b',href:link,target:'_blank',rel:'noopener'},'Déposer sur le site ↗'):h('span',{class:'mut'},'Ajoute le lien de dépôt dans l’offre');
 const order=`Avec Chrome, dépose ma candidature ${o.id} (${o.entreprise}, ${o.poste}). J’autorise l’envoi pour cette offre uniquement, avec le CV « ${c.nom} ». Pièces demandées : ${o.pieces}. Lien : ${o.lien}\nArrête-toi et demande-moi si le site exige une connexion, un CAPTCHA, des conditions à accepter, une pièce ou une information que tu n’as pas. Ensuite marque l’offre envoyée dans le Sheet.`;
 return h('div',{class:'send'},
  h('div',{class:'row between'},h('strong',{},'1 · Vérifie le CV'),btn('Modifier le CV',()=>{S.cv=c.id;S.mob='form';go('cv')})),
  c.data.manques&&c.data.manques.length?h('p',{class:'note bad'},'Demandé mais absent de tes CV : '+c.data.manques.join(' ; ')):null,h('div',{class:'look'},box,note),
  open?[h('strong',{},'2 · Envoie'),o.pieces&&o.pieces.trim()!=='CV'?h('p',{class:'note'},'Pièces demandées : '+o.pieces):null,
   h('div',{class:'steps2'},btn('Télécharger le CV',()=>pdf(c),'p'),two),
   !mine&&link?h('button',{type:'button',class:'alt',onclick:()=>copy(order)},'Faire déposer par Claude : copier la demande, puis la coller dans la conversation'):null]
  :h('div',{class:'row'},btn('Télécharger le CV',()=>pdf(c))),
  h('strong',{},(open?'3':'2')+' · État de la candidature'),
  h('div',{class:'etats',role:'group','aria-label':'État de la candidature'},ETATS.map(([v,t])=>{const on=o.statut===v||(v==='CV prêt'&&open);return h('button',{type:'button',class:'b'+(on?' p':''),'aria-pressed':String(on),onclick:()=>{if(!on)set(v)}},t)})))}
const MATCHUP='Mets ma plateforme « Alternance by Stephen » à jour avec Match’Up : avec Chrome, regarde les offres recommandées et les nouvelles offres d’alternance en Île-de-France (communication, contenu, community management, marketing, chef de projet), ajoute au Sheet celles qui me correspondent, sans doublon, avec le texte de l’annonce. Ne postule à rien.';
const updateCard=()=>h('section',{class:'card'},h('div',{class:'row'},btn('Actualiser',()=>refresh(true),'p'),btn('Match’Up : copier la demande',()=>copy(MATCHUP))),h('p',{class:'mut'},(S.mail||'Mail école pas encore vérifié.')+' Match’Up ne s’actualise pas depuis la page : colle la demande dans la conversation avec Claude.'));
const prepButton=()=>{const l=S.offers.filter(needs);return l.length?h('div',{class:'note'},l.length+' offre(s) sans CV adapté ou sans kit. ',btn('Tout préparer',()=>prepareAll(l),'p')):null};
function vOffres(){if(S.adding)return[h('h1',{},'Offres'),offerForm(toO(['','','','','Site carrière','','','À traiter','CV','','','','','','']),true)];
 const o=S.offers.find(o=>o.id===S.sel);if(o)return[h('h1',{},'Offres'),offerForm(o,false)];
 const F={ouvertes:o=>OPEN.includes(o.statut),envoyees:o=>['Envoyée','Relancée','Entretien','Offre'].includes(o.statut),closes:o=>['Refus','Expirée','Écartée'].includes(o.statut),toutes:()=>true};
 const list=S.offers.filter(F[S.filter]).sort(byDue);
 return[h('div',{class:'row between'},h('h1',{},'Offres'),h('div',{class:'row'},btn('Actualiser',()=>refresh(true)),btn('Ajouter une offre',()=>{S.adding=true;render()},'p'))),
 h('div',{class:'row'},[['ouvertes','À déposer'],['envoyees','En cours'],['closes','Closes'],['toutes','Toutes']].map(([k,l])=>btn(l+' ('+S.offers.filter(F[k]).length+')',()=>{S.filter=k;render()},S.filter===k?'p':''))),
 prepButton(),list.length?list.map(offerRow):h('p',{class:'note'},'Aucune offre dans cette liste.')]}
async function addPhoto(ev){const file=ev.target.files[0];if(!file)return;try{const img=await createImageBitmap(file),cv=document.createElement('canvas'),W=300,H=399;cv.width=W;cv.height=H;const k=Math.max(W/img.width,H/img.height);cv.getContext('2d').drawImage(img,(W-img.width*k)/2,(H-img.height*k)/2,img.width*k,img.height*k);const uri=cv.toDataURL('image/jpeg',.82);if(uri.length>49000)throw 0;SEED.photo=uri;if(await savePrep('photo',uri)){toast('Photo enregistrée.');render()}}catch(e){toast('Photo non reconnue.')}}
function vCV(){if(!S.cvs.length)return[h('h1',{},'Mes CV'),h('p',{class:'note'},'Aucun CV dans le Sheet.'),btn('Restaurer les CV de départ',()=>{S.cvs=structuredClone(SEED.cvs);S.cvs.forEach(saveCV);render()},'p')];
 let c=S.cvs.find(c=>c.id===S.cv)||S.cvs[0];S.cv=c.id;const d=c.data,box=h('div',{class:'paper'}),note=h('p',{class:'mut'}),state=h('span',{class:'mut',role:'status'},c.dirty?'Modifications non enregistrées':'');
 let tm;const changed=()=>{c.dirty=true;state.textContent='Modifications non enregistrées';clearTimeout(tm);tm=setTimeout(()=>preview(box,note,d),250)};
 const inp=(l,get,set,rows)=>{const e=h(rows?'textarea':'input',rows?{rows}:{type:'text'});e.id='cv-'+l.replace(/\W+/g,'-')+Math.random().toString(36).slice(2,6);e.value=get();e.addEventListener('input',()=>{set(e.value);changed()});return field(l,e)};
 const txt=(l,k,rows)=>inp(l,()=>d[k]||'',v=>d[k]=v,rows),lines=(l,k,rows)=>inp(l,()=>(d[k]||[]).join('\n'),v=>d[k]=v.split('\n'),rows);
 const sec=(t,open,...k)=>h('details',{class:'card',open},h('summary',{},t),...k);
 const exps=d.exp.map((e,i)=>h('div',{class:'xp'},h('div',{class:'grid2'},inp('Poste '+(i+1),()=>e.role,v=>e.role=v),inp('Entreprise '+(i+1),()=>e.org,v=>e.org=v),inp('Dates '+(i+1),()=>e.dates,v=>e.dates=v)),inp('Missions, une par ligne ('+(i+1)+')',()=>e.bullets.join('\n'),v=>e.bullets=v.split('\n'),4),
  h('div',{class:'row'},i?btn('Monter',()=>{d.exp.splice(i-1,0,d.exp.splice(i,1)[0]);c.dirty=true;render()}):null,btn('Retirer de ce CV',()=>{d.exp.splice(i,1);c.dirty=true;render()},'d'))));
 const edit=h('div',{class:'edit','data-m':S.mob});
 let armed=false;
 edit.append(h('div',{class:'form'},
  sec('Titre et profil',true,inp('Nom de ce CV',()=>c.nom,v=>c.nom=v),txt('Titre du poste visé','titre'),txt('Disponibilité et rythme','dispo'),txt('Phrase d’accroche (profil)','profil',4)),
  sec('Compétences',false,lines('Savoir-faire, un par ligne','hard',6),lines('Savoir-être, un par ligne','soft',6)),
  sec('Expériences',false,exps,btn('Ajouter une expérience',()=>{d.exp.push({role:'',org:'',dates:'',bullets:[]});c.dirty=true;render()})),
  sec('Projets, formation, langues',false,lines('Projets (Nom : description)','projets',5),lines('Formation (Diplôme | École | dates)','form',5),lines('Langues, outils, loisirs','fin',4)),
  sec('Coordonnées',false,txt('E-mail','email'),txt('Téléphone','tel'),txt('Ville','ville'),txt('Lien du portfolio','portfolio'),txt('Lien LinkedIn','linkedin'),field('Ma photo (enregistrée dans ton Sheet)',h('input',{type:'file',accept:'image/*',onchange:addPhoto})))),
  h('div',{class:'paperbox'},box,note));
 setTimeout(()=>preview(box,note,d));
 return[h('h1',{},'Mes CV'),field('CV affiché',(()=>{const base=x=>/^cv-[a-d]$/.test(x.id),group=(l,list)=>list.length?h('optgroup',{label:l},list.map(x=>h('option',{value:x.id},x.nom))):null,e=h('select',{id:'cvpick',onchange:ev=>{S.cv=ev.target.value;render()}},group('CV de base',S.cvs.filter(base)),group('CV par offre',S.cvs.filter(x=>!base(x))));e.value=c.id;return e})()),
  (()=>{const o=S.offers.find(o=>o.cv===c.id);if(!o)return null;const k=keywords(o,d);return h('section',{class:'card'},h('h2',{},'Face à l’offre '+o.entreprise),h('p',{},norm(d.titre)===norm(cleanTitle(o.poste))?'✓ Titre identique à l’offre':'Titre différent de l’offre : « '+cleanTitle(o.poste)+' »'),h('p',{class:'mut'},k.oui.length+' mot(s)-clé(s) présent(s), '+k.non.length+' absent(s). N’ajoute un mot absent que si c’est vrai.'),h('div',{class:'kw'},k.oui.map(x=>h('span',{},'✓ '+x)),k.non.map(x=>h('span',{class:'no'},x))))})(),
  d.manques&&d.manques.length?h('div',{class:'note bad'},h('strong',{},'Demandé par l’annonce mais absent de tes CV : '),d.manques.join(' ; ')):null,
  h('div',{class:'row'},btn('Enregistrer',()=>saveCV(c).then(ok=>{if(ok){c.dirty=false;state.textContent='Enregistré'}}),'p'),btn('Télécharger le PDF',()=>pdf(c)),safeUrl(d.portfolio||'')?h('a',{class:'b',href:d.portfolio,target:'_blank',rel:'noopener'},'Tester le lien Portfolio ↗'):null,btn('Dupliquer',()=>{const n={id:'cv-'+Date.now().toString(36),nom:c.nom+' (copie)',data:structuredClone(d)};S.cvs.push(n);S.cv=n.id;saveCV(n);render()}),
   btn('Supprimer',ev=>{if(!armed){armed=true;ev.target.textContent='Confirmer la suppression';return}write('CV','D',c.id,['','','','']).then(ok=>{if(ok||!S.live){S.cvs=S.cvs.filter(x=>x!==c);S.cv=null;render()}})},'d'),state),
  h('div',{class:'row mobtoggle'},btn('Modifier',()=>{S.mob='form';render()},S.mob==='form'?'p':''),btn('Aperçu',()=>{S.mob='view';render()},S.mob==='view'?'p':'')),edit]}
const CHECK=['Match’Up : ajouter mes langues (le champ est vide)','Match’Up : ajouter Photoshop, Lightroom Classique, CapCut Pro, montage et photo dans les compétences','Match’Up : terminer le profil comportemental','Match’Up : vérifier que le CV perso est le plus récent','Match’Up : se connecter chaque jour et postuler aux offres du jour','Réserver un coaching individuel (pitch, CV, posture)','Coaching collectif le jeudi à 17 h','LinkedIn : formation INSEEC et bandeau à jour','Rejoindre le groupe WhatsApp Alternance','Consulter les job datings et y participer','Vérifier mon dossier école','Déclarer l’alternance dès qu’elle est trouvée'];
function savePrep(k,v){S.prep[k]=v;return write('Prepa','C',k,[k,clean(v),today()])}
function vPrepa(){let done=[];try{done=JSON.parse(S.prep.check||'[]')}catch(e){}
 const t=h('textarea',{id:'pitch',rows:9});t.value=S.prep.pitch||'';
 const make=async e=>{if(!sample){toast('Adaptation non activée : voir le README.');return}const b=e.target;b.disabled=true;try{await sample(`Écris le pitch de Stephen pour un recruteur, en texte brut : une version de 30 secondes puis une version de 2 minutes, à la première personne, français parlé, simple, aucun fait inventé. CV : ${factsText()}`,{cache:false,onText:({text})=>t.value=text})}catch(x){toast(askErr(x))}b.disabled=false};
 const kits=S.offers.filter(o=>o.kit).sort(byDue);
 return[h('h1',{},'Préparation'),
 h('section',{class:'card'},h('h2',{},'Mon pitch'),field('Relis-le à voix haute et réécris-le avec tes mots',t),h('div',{class:'row'},btn('Enregistrer',()=>savePrep('pitch',t.value),'p'),btn('Proposer avec Claude',make))),
 h('section',{class:'card'},h('h2',{},'Ma checklist école et Match’Up · '+done.length+' / '+CHECK.length),CHECK.map((c,i)=>{const x=h('input',{type:'checkbox',style:'width:20px;height:20px;flex:none'});x.checked=done.includes(i);x.addEventListener('change',()=>{const n=x.checked?[...done,i]:done.filter(j=>j!==i);savePrep('check',JSON.stringify(n));render()});return h('label',{style:'flex-direction:row;align-items:center;gap:10px;font-size:16px;color:var(--ink);font-weight:400'},x,c)})),
 h('section',{class:'card'},h('h2',{},'Rendez-vous de l’école'),h('ul',{},['Live Match’Up : jeudis 3, 10 et 17 décembre à 13 h 30','Coaching collectif : le jeudi à 17 h','Live « CV face aux ATS et à l’IA » : mercredi 9 décembre à 13 h 30'].map(x=>h('li',{},x)))),
 h('h2',{},'Mes kits par offre'),kits.length?kits.map(offerRow):h('p',{class:'note'},'Aucun kit pour l’instant. Ils se créent quand une offre est importée ou ajoutée avec son annonce.')]}
function vGuide(){const card=(t,...k)=>h('section',{class:'card'},h('h2',{},t),...k),ul=a=>h('ul',{},a.map(x=>h('li',{},x))),
 tbl=rows=>h('div',{class:'tw'},h('table',{},rows.map((r,i)=>h('tr',{},r.map(x=>h(i?'td':'th',{},x))))));
 const asks=['Cherche les nouvelles offres de mon mail école et ajoute-les à ma plateforme.','Regarde Match’Up avec Chrome et ajoute les offres qui me correspondent à ma plateforme.','Voici un lien d’offre : lis-le avec Chrome, ajoute l’offre à ma plateforme, adapte mon CV et prépare le kit. Lien : '];
 return[h('h1',{},'Guide'),
 card('Qui fait quoi',tbl([['Étape','Claude','Toi'],['Trouver les offres','Mail école, puis Match’Up et sites avec Chrome, sur ta demande','Signaler les pistes vues ailleurs'],['Adapter le CV','Propose à partir de tes faits','Relis et corrige'],['Candidature sur un site','Envoie l’offre que tu lui demandes','Ta demande, connexion, CAPTCHA'],['Mail direct et appel','Prépare le brouillon et la fiche','Envoie et appelle']])),
 card('Ta journée',ul(['Matin : Match’Up, ajoute les offres intéressantes.','Midi : onglet Offres, « Actualiser ». Certaines offres ferment le jour même à 17 h.','Après-midi : adapte, relis, dépose. Marque « Envoyée ».','Fin de journée : relances à 7 jours et 5 contacts directs.'])),
 card('Avant chaque envoi',ul(['Le titre du CV reprend l’intitulé de l’annonce.','Chaque outil cité, tu sais l’utiliser en entretien.','Les pièces demandées sont jointes (CV, book, portfolio).','Le lien Portfolio s’ouvre.'])),
 card('Match’Up : tout ce qu’il propose (relevé le 1er décembre)',tbl([['Rubrique','Ce qu’on y fait'],['Tableau de bord','État du profil, offres recommandées, raccourci Matching Kit'],['Job dating et événements','Liste des événements par ville (page externe)'],['Mon profil et CV','CV école et CV perso, profil comportemental, titre, coordonnées, formation, langues, compétences, expériences'],['Les offres','Recherche, ville ou proximité du campus ; filtres durée, dates, niveau, famille de métiers, type de contrat, secteur'],['Offres recommandées','Sélection selon ton profil avec un score, et celles de ton conseiller'],['Offres sauvegardées et recherches','Garder une offre ou une recherche'],['Mes candidatures','Internes et externes ; statuts envoyée, entretien, acceptée, déclinée'],['Matching Kit','Par offre : fiche entreprise, 3 points forts, checklist, pitch, 5 questions et réponses, pièges, mails de candidature, remerciement et relance'],['Fiche d’une offre','Générer le kit, postuler (parfois via le site de l’entreprise), partager, sauvegarder']])),
 card('Demandes à copier dans Claude',asks.map(a=>h('div',{class:'row between'},h('span',{},a),btn('Copier',()=>copy(a))))),
 card('Ce que la page ne fait pas seule',ul(['Elle ne lit pas un lien seul : colle le texte de l’annonce, ou donne le lien à Claude.','Elle ne postule pas toute seule : « Vérifier et envoyer » montre le CV, le dépôt et l’état ; pour que Claude dépose, copie la demande et colle-la dans la conversation.','Match’Up demande ta connexion ; la page ne le lit pas.','Rien ne tourne quand elle est fermée. À l’ouverture et avec « Actualiser », elle relit le mail école, cherche les réponses des recruteurs et prépare les CV manquants.']))]}
function render(){const nav=document.getElementById('nav');nav.replaceChildren(...TABS.map(([k,l])=>h('button',{type:'button','aria-current':S.tab===k?'page':false,onclick:()=>{S.sel=null;S.send=null;S.adding=false;go(k)}},h('span',{},matchMedia('(max-width:899px)').matches?SHORT[k]:l),k==='offres'?h('span',{class:'n'},S.offers.filter(o=>OPEN.includes(o.statut)&&!(due(o)&&due(o)<Date.now())).length||''):null)));
 const v=!Serveur.ok()?Serveur.card(h):{jour:vJour,offres:vOffres,cv:vCV,prepa:vPrepa,guide:vGuide}[S.tab]();const banner=loadError&&Serveur.ok()?h('div',{class:'note bad'},loadError+' Les données affichées sont celles de départ. ',btn('Réessayer',()=>refresh(true))):null;
 document.getElementById('app').replaceChildren(...[banner,...v.flat(3)].filter(Boolean))}
const H=location.hash.slice(1);if(TABS.some(t=>t[0]===H))S.tab=H;render();
(async()=>{const use=async n=>{try{return window.claude?await window.claude.use(n):null}catch(e){return null}};
 const[m,s,d]=await Promise.all([use('mcp'),use('sample'),use('downloads')]);mcp=m;sample=s;downloads=d;await refresh(false)})();
