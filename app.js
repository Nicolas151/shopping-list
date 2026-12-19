"use strict";
const API="https://n8n.capozzi.fr/webhook/shopping-list-v1";
const STORE="shopping-list-session-v1";
const CATS=["Fruits et légumes","Produits frais","Boucherie et poisson","Boulangerie","Épicerie","Surgelés","Boissons","Hygiène et entretien","Autres"];
const UNITS=["","pièce","kg","g","L","mL","paquet","boîte","bouteille","sachet"];
const SEED={"Fruits et légumes":["Tomates","Avocats","Pommes","Carottes","Courgettes","Salade","Bananes","Oignons","Pommes de terre","Citron","Poivrons","Concombres"],"Produits frais":["Lait","Œufs","Beurre","Fromage","Yaourts","Crème","Mozzarella","Jambon"],"Boucherie et poisson":["Poulet","Bœuf","Steak","Saumon","Poisson"],"Boulangerie":["Pain","Baguette","Croissants"],"Épicerie":["Pâtes","Riz","Café","Farine","Sucre","Sel","Huile","Conserves","Céréales"],"Surgelés":["Glace","Frites surgelées"],"Boissons":["Eau","Jus","Thé"],"Hygiène et entretien":["Papier toilette","Lessive","Liquide vaisselle","Dentifrice","Savon"]};
const $=id=>document.getElementById(id);
const norm=s=>s.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
let token="",items=[],history=[],busy=false,activeTab="list",editing=null,lastRefresh=0,appOpen=false,remembered=false;
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el}
function announce(message="",err=false){$("status").textContent=message;$("status").classList.toggle("error",err)}
function loginMessage(message="",err=false){$("login-message").textContent=message;$("login-message").classList.toggle("error",err)}
function switchScreen(screen){for(const id of ["login","loading","app"])$(id).hidden=id!==screen;appOpen=screen==="app"}
function readSession(){try{return localStorage.getItem(STORE)||sessionStorage.getItem(STORE)||""}catch{return ""}}
function saveSession(t,remember){try{localStorage.removeItem(STORE);sessionStorage.removeItem(STORE);(remember?localStorage:sessionStorage).setItem(STORE,t);return true}catch{return false}}
function clearSession(){token="";items=[];history=[];try{localStorage.removeItem(STORE);sessionStorage.removeItem(STORE)}catch{}}
function unauth(message){clearSession();for(const d of document.querySelectorAll("dialog[open]"))d.close();switchScreen("login");loginMessage(message||"Session terminée. Saisis de nouveau le code.",true)}
async function action(name,fields={}){
 const b={action:name,...fields};if(name!=="login")b.token=token;
 const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),15000);
 try{
 const res=await fetch(API,{method:"POST",body:new URLSearchParams({payload:JSON.stringify(b)}),credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal});
 let data;try{data=await res.json()}catch{throw new Error("Le serveur a répondu de manière inattendue.")}
 if(!res.ok||!data?.ok){const e=new Error(data?.error||"La requête a échoué.");e.status=res.status;throw e}
 return data;
 }catch(e){if(e.name==="AbortError")throw new Error("Le serveur ne répond pas. Réessaie dans un instant.");if(e instanceof TypeError)throw new Error("Connexion indisponible. Vérifie le réseau et réessaie.");throw e}
 finally{clearTimeout(timeout)}
}
function busyState(on){busy=on;for(const btn of document.querySelectorAll("button,input,select")){if(btn.id==="code"||btn.id==="remember")continue;btn.disabled=on}}
function updateData(data){if(!Array.isArray(data.items)||!Array.isArray(data.history))throw new Error("Réponse de la liste incomplète.");items=data.items;history=data.history;lastRefresh=Date.now();render()}
async function mutate(name,fields={},message="Liste mise à jour"){
 if(busy)return false;busyState(true);announce("Synchronisation…");
 try{const data=await action(name,fields);updateData(data);announce(message);return true}
 catch(e){if(e.status===401)unauth();else{announce(e.message,true);render()}return false}
 finally{busyState(false)}
}
async function refresh(quiet=false){
 if(busy||!token)return;
 busyState(true);if(!quiet)announce("Actualisation…");
 try{updateData(await action("list"));switchScreen("app");announce("Liste à jour")}
 catch(e){if(e.status===401)unauth();else if(appOpen)announce(e.message,true);else{$("loading").querySelector("p").textContent=e.message;$("retry-start").hidden=false}}
 finally{busyState(false)}
}
function catalog(){
 const map=new Map();
 for(const [category,names] of Object.entries(SEED))for(const product of names)map.set(norm(product),{product,category,quantity:1,unit:"",count:0});
 for(const item of [...history].reverse().concat(items)){
  const key=norm(item.product),prev=map.get(key);
  map.set(key,{product:item.product,category:item.category,quantity:item.quantity||1,unit:item.unit||"",count:(prev?.count||0)+1})
 }
 return [...map.values()].sort((a,b)=>b.count-a.count||a.product.localeCompare(b.product,"fr"));
}
function detect(name){const key=norm(name);return catalog().find(x=>norm(x.product)===key)?.category||"Autres"}
function fillSelect(id,values,emptyLabel){const sel=$(id);for(const v of values){const o=node("option","",v||emptyLabel);o.value=v;sel.append(o)}}
function options(){for(const id of ["unit","edit-unit"])fillSelect(id,UNITS.filter(x=>id==="edit-unit"||x!==""),"Aucune");for(const id of ["category","edit-category"])fillSelect(id,CATS,"")}
function renderQuick(){
 const query=norm($("product").value);
 let suggestions=catalog().filter(x=>!query||norm(x.product).includes(query)).slice(0,6);
 if(!query&&!history.length&&!items.length)suggestions=["Lait","Pain","Œufs","Beurre","Café"].map(product=>({product,category:detect(product),quantity:1,unit:""}));
 $("quick").replaceChildren();
 for(const item of suggestions){const b=node("button","chip","+ "+item.product);b.type="button";b.title="Ajouter "+item.product;b.disabled=busy;b.onclick=async()=>{if(busy)return;await mutate("add",{product:item.product,category:item.category,quantity:1,unit:item.unit||""},item.product+" ajouté");$("product").value="";renderQuick()};$("quick").append(b)}
}
function quantityLabel(item){return new Intl.NumberFormat("fr-FR",{maximumFractionDigits:3}).format(item.quantity)+(item.unit?" "+item.unit:"")}
function itemRow(item){
 const row=node("div","item"+(item.done?" done":""));const label=node("label","item-check");const cb=node("input");cb.type="checkbox";cb.checked=!!item.done;cb.disabled=busy;cb.setAttribute("aria-label",(item.done?"Décocher ":"Cocher ")+item.product);cb.onchange=()=>{const value=cb.checked;cb.checked=!value;mutate("toggle",{id:item.id,done:value},value?item.product+" acheté":item.product+" remis sur la liste")};label.append(cb,node("span","item-name",item.product));const edit=node("button","qty",quantityLabel(item));edit.append(node("span","pencil","✎"));edit.type="button";edit.setAttribute("aria-label","Modifier "+item.product+", "+quantityLabel(item));edit.disabled=busy;edit.onclick=()=>openEdit(item);row.append(label,edit);return row;
}
function empty(title,body){const el=node("div","empty");el.append(node("strong","",title),node("p","",body));return el}
function render(){
 const remaining=items.filter(x=>!x.done),done=items.filter(x=>x.done);
 $("remaining").textContent=remaining.length;$("remaining-unit").textContent=" produit"+(remaining.length===1?"":"s");$("tab-count").textContent=remaining.length;$("complete-label").textContent=done.length+"/"+items.length;
 const progress=items.length?Math.round(done.length/items.length*100):0;$("progress").style.width=progress+"%";$("progress").parentElement.setAttribute("aria-valuenow",progress);
 $("groups").replaceChildren();$("checked-items").replaceChildren();
 if(!remaining.length)$("groups").append(empty(items.length?"Tout est dans le panier !":"La liste est vide.",items.length?"Tu peux terminer les courses ci-dessous.":"Ajoute ce qu'il manque, au fur et à mesure."));
 const allCats=[...CATS,...new Set(remaining.map(x=>x.category).filter(c=>!CATS.includes(c)))];
 for(const cat of allCats){const products=remaining.filter(x=>x.category===cat);if(!products.length)continue;const group=node("section","group");const header=node("div","section-title");header.append(node("h2","",cat),node("span","muted small",products.length+""));const rows=node("div","rows");for(const item of products.sort((a,b)=>a.product.localeCompare(b.product,"fr")))rows.append(itemRow(item));group.append(header,rows);$("groups").append(group)}
 $("bought").hidden=!done.length;$("bought-count").textContent="("+done.length+")";if(done.length){const rows=node("div","rows");for(const item of done)rows.append(itemRow(item));$("checked-items").append(rows)}
 $("history-items").replaceChildren();if(!history.length)$("history-items").append(empty("Pas encore d'historique.","Les produits achetés apparaîtront ici après avoir terminé les courses."));
 else{const rows=node("div","rows");for(const item of history){const r=node("div","item"),label=node("div","history-label");const date=new Date(item.updatedAt);label.append(node("span","",item.product),node("small","",quantityLabel(item)+(isNaN(date)?"":" · "+date.toLocaleDateString("fr-FR"))));const b=node("button","history-add","+");b.type="button";b.disabled=busy;b.setAttribute("aria-label","Réajouter "+item.product);b.onclick=()=>mutate("add",{product:item.product,quantity:item.quantity,unit:item.unit,category:item.category},item.product+" ajouté");r.append(label,b);rows.append(r)}$("history-items").append(rows)}
 renderQuick();
}
function openEdit(item){if(busy)return;editing=item.id;$("edit-product").value=item.product;$("edit-quantity").value=item.quantity;$("edit-unit").value=item.unit||"";$("edit-category").value=CATS.includes(item.category)?item.category:"Autres";$("edit-dialog").showModal()}
function setTab(tab){activeTab=tab;for(const b of document.querySelectorAll(".tab")){const selected=b.dataset.tab===tab;b.classList.toggle("active",selected);b.setAttribute("aria-selected",selected)}$("list-view").hidden=tab!=="list";$("history-view").hidden=tab!=="history"}
$("login-form").addEventListener("submit",async e=>{e.preventDefault();if(busy)return;busyState(true);loginMessage("Connexion…");try{const data=await action("login",{code:$("code").value.trim()});if(typeof data.token!=="string"||!data.token)throw new Error("Jeton de connexion manquant.");token=data.token;remembered=saveSession(token,$("remember").checked);$("code").value="";loginMessage("");switchScreen("loading");$("loading").querySelector("p").textContent="Chargement de la liste…";$("retry-start").hidden=true;busyState(false);await refresh();if(!remembered&&appOpen)announce("Liste à jour. Le navigateur n'a pas permis de mémoriser l'appareil.")}catch(e){loginMessage(e.message,true)}finally{busyState(false)}});
$("add-form").addEventListener("submit",async e=>{e.preventDefault();const product=$("product").value.trim();if(!product||busy)return;const ok=await mutate("add",{product,quantity:$("quantity").value===""?1:Number($("quantity").value),unit:$("unit").value,category:$("category").value||detect(product)},product+" ajouté");if(ok){$("product").value="";$("quantity").value="";$("unit").value="";$("category").value="";renderQuick();setTab("list");$("product").focus()}});
$("product").addEventListener("input",renderQuick);
$("details-toggle").onclick=()=>{const open=$("add-details").hidden;$("add-details").hidden=!open;$("details-toggle").setAttribute("aria-expanded",open)};
$("edit-form").addEventListener("submit",async e=>{e.preventDefault();const ok=await mutate("update",{id:editing,product:$("edit-product").value.trim(),quantity:Number($("edit-quantity").value),unit:$("edit-unit").value,category:$("edit-category").value},"Produit modifié");if(ok)$("edit-dialog").close()});
$("remove").onclick=async()=>{if(!confirm("Supprimer ce produit de la liste ?"))return;if(await mutate("remove",{id:editing},"Produit supprimé"))$("edit-dialog").close()};
$("archive").onclick=()=>{if(confirm("Archiver tous les produits cochés ? Les autres resteront dans la liste."))mutate("clear",{},"Achats enregistrés dans l'historique")};
$("refresh").onclick=()=>refresh();$("retry-start").onclick=()=>refresh();$("settings").onclick=()=>$("settings-dialog").showModal();
$("logout").onclick=async()=>{if(busy)return;busyState(true);try{await action("logout")}catch(e){if(e.status!==401){announce(e.message,true);return}}finally{busyState(false)}clearSession();$("settings-dialog").close();switchScreen("login");loginMessage("Téléphone déconnecté.")};
for(const b of document.querySelectorAll("[data-close]"))b.onclick=()=>$(b.dataset.close).close();
for(const b of document.querySelectorAll(".tab"))b.onclick=()=>setTab(b.dataset.tab);
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&appOpen&&Date.now()-lastRefresh>3000)refresh(true)});
window.addEventListener("focus",()=>{if(appOpen&&Date.now()-lastRefresh>3000)refresh(true)});
window.addEventListener("online",()=>{if(appOpen)refresh(true)});
options();token=readSession();if(token)refresh();else switchScreen("login");
