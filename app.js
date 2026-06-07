let allProblems=[],filtered=[],idx=0,voices=[],autoMode=false,speechToken=0;
const $=id=>document.getElementById(id);
const slotDefs=[["sentence_type","文タイプ"],["question_unit","疑問ユニット"],["connector","接続ユニット"],["conditional_unit","仮定ユニット"],["clause_unit","節ユニット"],["verbal_unit","不定詞・動名詞"],["comparison_unit","比較ユニット"],["subject","主語"],["subject_desc","主語の説明"],["unit","意味ユニット"],["pre_adverb","述語前副詞"],["predicate_unit","述語ユニット"],["object","目的語"],["complement","補語"],["post_adverb","述語後副詞"],["place","場所"],["time","時間"],["reason","理由"],["means","手段"]];
const state={ratings:JSON.parse(localStorage.getItem("ratings_v8fixed")||"{}"),excluded:JSON.parse(localStorage.getItem("excluded_v8fixed")||"{}"),settings:JSON.parse(localStorage.getItem("settings_v8fixed")||"{}")};

function saveState(){localStorage.setItem("ratings_v8fixed",JSON.stringify(state.ratings));localStorage.setItem("excluded_v8fixed",JSON.stringify(state.excluded));localStorage.setItem("settings_v8fixed",JSON.stringify(state.settings));}

function parseCSV(text){
  const rows=[];let row=[],cell="",q=false;
  for(let i=0;i<text.length;i++){
    const c=text[i],n=text[i+1];
    if(c=='"'&&q&&n=='"'){cell+='"';i++;}
    else if(c=='"'){q=!q;}
    else if(c==","&&!q){row.push(cell);cell="";}
    else if((c=="\n"||c=="\r")&&!q){
      if(c=="\r"&&n=="\n")i++;
      row.push(cell);
      if(row.some(x=>x.trim()!==""))rows.push(row);
      row=[];cell="";
    }else cell+=c;
  }
  if(cell||row.length){row.push(cell);rows.push(row);}
  const h=rows.shift();
  return rows.map(r=>Object.fromEntries(h.map((x,i)=>[x,r[i]||""])));
}

async function load(){
  try{
    const res=await fetch("problems.csv",{cache:"no-store"});
    const text=await res.text();
    allProblems=parseCSV(text).map((p,i)=>({...p,id:p.id||String(i+1)}));
    setupCategories();applyFilters();setupVoices();restoreSettings();render();renderUnitList();
    if($("autoSpeakCheck").checked)setTimeout(()=>speakCurrent("jp"),400);
  }catch(e){
    $("jpText").textContent="problems.csvを読み込めませんでした。GitHubに全ファイルがアップロードされているか確認してください。";
  }
}

function setupCategories(){const cats=["すべて",...Array.from(new Set(allProblems.map(p=>p.category).filter(Boolean)))];$("categorySelect").innerHTML=cats.map(c=>`<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");}
function haystack(p){return [p.jp,p.en,p.category,p.explanation,...slotDefs.map(([k])=>p[k]||"")].join(" ").toLowerCase();}
function applyFilters(){const cat=$("categorySelect").value||"すべて",q=$("searchInput").value.trim().toLowerCase(),order=$("orderSelect").value;filtered=allProblems.filter(p=>{if(cat!="すべて"&&p.category!=cat)return false;if(order=="excluded"&&!state.excluded[p.id])return false;if(order!="excluded"&&state.excluded[p.id])return false;if(q&&!haystack(p).includes(q))return false;return true;});if(order=="random")filtered.sort(()=>Math.random()-.5);if(order=="weak")filtered.sort((a,b)=>(state.ratings[a.id]||99)-(state.ratings[b.id]||99));idx=Math.min(idx,Math.max(0,filtered.length-1));}
function current(){return filtered[idx];}
function render(){const p=current();$("answerInput").value="";$("answerInput").classList.remove("correctish");if(!p){$("counter").textContent="0 / 0";$("tagBadge").textContent="問題なし";$("jpText").textContent="条件に合う問題がありません。";$("slotInputs").innerHTML="";return;}$("counter").textContent=`${idx+1} / ${filtered.length}`;$("tagBadge").textContent=p.category;$("jpText").textContent=p.jp;renderSlots(p);$("enText").textContent=p.en;$("structureText").textContent=slotDefs.filter(([k])=>(p[k]||"").trim()).map(([k,label])=>`${label}: ${p[k]}`).join("\n") || "この問題のスロットは未設定です。";$("exText").textContent=p.explanation;}
function renderSlots(p){const mode=$("modeSelect").value;const hint=$("hintLevel").value;let html="";slotDefs.forEach(([key,label])=>{const ans=(p[key]||"").trim();if(!ans&&mode!="review")return;let show=false;if(mode=="review"||hint=="all")show=true;if(hint!="all"){const n=Number(hint);if(n>=1&&["sentence_type","question_unit","connector","conditional_unit","clause_unit"].includes(key))show=true;if(n>=2&&["subject","subject_desc"].includes(key))show=true;if(n>=3&&["unit","pre_adverb"].includes(key))show=true;if(n>=4&&["predicate_unit"].includes(key))show=true;}html+=`<div class="slotBox" data-key="${key}"><div class="slotLabel"><span>${label}</span></div><input class="slotInput" data-key="${key}" placeholder="${label}を入力" value="${show?escapeAttr(ans):""}" ${mode=="review"||show?"readonly":""}><div class="slotAnswer">${escapeHtml(ans||"なし")}</div></div>`;});$("slotInputs").innerHTML=html;}
function checkSlots(){const p=current();if(!p)return;document.querySelectorAll(".slotBox").forEach(box=>{const key=box.dataset.key;const input=box.querySelector("input").value;const ans=p[key]||"";box.querySelector(".slotAnswer").style.display="block";if(!ans.trim()||norm(input)==norm(ans)){box.classList.remove("wrong");box.classList.add("correct");}else{box.classList.remove("correct");box.classList.add("wrong");}});}
function renderUnitList(){const field=$("listFieldSelect").value;const q=($("listSearchInput").value||"").trim().toLowerCase();const groups=new Map();allProblems.forEach(p=>{const raw=(p[field]||"").trim();if(!raw)return;raw.split(/\s*\/\s*/).map(x=>x.trim()).filter(Boolean).forEach(val=>{if(q&&!val.toLowerCase().includes(q)&&!p.jp.toLowerCase().includes(q)&&!p.en.toLowerCase().includes(q))return;if(!groups.has(val))groups.set(val,[]);groups.get(val).push(p);});});const entries=[...groups.entries()].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]));$("listStats").textContent=`${entries.length} 種類 / ${entries.reduce((s,e)=>s+e[1].length,0)} 例`;$("unitList").innerHTML=entries.map(([val,items])=>{const examples=items.slice(0,4).map(p=>`<div class="exampleItem"><div class="exampleJp">${escapeHtml(p.jp)}</div><div class="exampleEn">${escapeHtml(p.en)}</div><button class="jumpBtn" data-id="${escapeHtml(p.id)}">この問題へ</button></div>`).join("");return `<div class="unitItem"><div class="unitTitle"><span>${escapeHtml(val)}</span><span class="unitCount">${items.length}例</span></div><div class="exampleList">${examples}</div></div>`;}).join("")||`<div class="unitItem">該当する項目がありません。</div>`;document.querySelectorAll(".jumpBtn").forEach(btn=>btn.addEventListener("click",()=>{const id=btn.dataset.id;let pos=filtered.findIndex(p=>p.id===id);if(pos<0){$("categorySelect").value="すべて";$("orderSelect").value="sequential";$("searchInput").value="";applyFilters();pos=filtered.findIndex(p=>p.id===id);}idx=pos>=0?pos:0;render();showTab("practice");}));}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));}
function escapeAttr(s){return escapeHtml(s).replace(/"/g,"&quot;");}
function norm(s){return String(s).toLowerCase().replace(/[.,!?;:]/g,"").replace(/\s+/g," ").trim();}
function showAnswer(){const p=current();if(!p)return;document.querySelectorAll(".slotAnswer").forEach(x=>x.style.display="block");checkSlots();if(norm($("answerInput").value)&&norm($("answerInput").value)==norm(p.en))$("answerInput").classList.add("correctish");showTab("explain");}
function clearInputs(){document.querySelectorAll(".slotInput").forEach(i=>{if(!i.readOnly)i.value="";});$("answerInput").value="";}
function next(){if(!filtered.length)return;idx=(idx+1)%filtered.length;render();if($("autoSpeakCheck").checked&&!autoMode)setTimeout(()=>speakCurrent("jp"),250);}
function prev(){if(!filtered.length)return;idx=(idx-1+filtered.length)%filtered.length;render();}
function showTab(id){document.querySelectorAll(".tabPage").forEach(p=>p.classList.remove("activePage"));document.querySelectorAll(".tab").forEach(t=>t.classList.remove("active"));$(id).classList.add("activePage");document.querySelector(`.tab[data-tab="${id}"]`).classList.add("active");}
function setupVoices(){function fill(){voices=speechSynthesis.getVoices();const ja=voices.filter(v=>v.lang.startsWith("ja")),en=voices.filter(v=>v.lang.startsWith("en"));$("jaVoice").innerHTML=ja.map(v=>`<option value="${v.name}">${v.name} (${v.lang})</option>`).join("");$("enVoice").innerHTML=en.map(v=>`<option value="${v.name}">${v.name} (${v.lang})</option>`).join("");if(state.settings.jaVoice)$("jaVoice").value=state.settings.jaVoice;if(state.settings.enVoice)$("enVoice").value=state.settings.enVoice;}fill();speechSynthesis.onvoiceschanged=fill;}
function chunkText(text,maxLen=80){const parts=[];let buf="";const tokens=String(text).split(/([。．！？!?、，,])/);for(let i=0;i<tokens.length;i++){const t=tokens[i];if((buf+t).length>maxLen&&buf){parts.push(buf);buf=t;}else buf+=t;}if(buf.trim())parts.push(buf);return parts.length?parts:[String(text)];}
function speakSequence(text,lang,voiceName,token){return new Promise(resolve=>{const chunks=chunkText(text,lang.startsWith("ja")?55:90);let i=0;const run=()=>{if(token!==speechToken){resolve(false);return;}if(i>=chunks.length){resolve(true);return;}const u=new SpeechSynthesisUtterance(chunks[i++]);u.lang=lang;u.rate=Number($("rateRange").value||.85);const v=voices.find(x=>x.name==voiceName)||voices.find(x=>x.lang.startsWith(lang.slice(0,2)));if(v)u.voice=v;u.onend=()=>setTimeout(run,80);u.onerror=()=>setTimeout(run,80);speechSynthesis.speak(u);};run();});}
function stopSpeech(){speechToken++;speechSynthesis.cancel();}
function speakCurrent(kind){const p=current();if(!p)return;stopSpeech();const token=speechToken;if(kind=="jp")speakSequence(p.jp,"ja-JP",$("jaVoice").value,token);else speakSequence(p.en,"en-US",$("enVoice").value,token);}
function wait(ms){return new Promise(r=>setTimeout(r,ms));}
async function autoLoop(){while(autoMode){const p=current();if(!p)break;showTab("explain");const token=++speechToken;speechSynthesis.cancel();const okJp=await speakSequence(p.jp,"ja-JP",$("jaVoice").value,token);if(!autoMode||!okJp)break;await wait(Number($("gapRange").value||900));if(!autoMode)break;const okEn=await speakSequence(p.en,"en-US",$("enVoice").value,token);if(!autoMode||!okEn)break;await wait(900);if(!autoMode)break;idx=(idx+1)%filtered.length;render();}}
function startAuto(){autoMode=!autoMode;$("autoBtn").textContent=autoMode?"停止":"連続再生";if(autoMode)autoLoop();else stopSpeech();}
function restoreSettings(){if(state.settings.mode)$("modeSelect").value=state.settings.mode;if(state.settings.hint)$("hintLevel").value=state.settings.hint;if(state.settings.rate)$("rateRange").value=state.settings.rate;if(state.settings.gap)$("gapRange").value=state.settings.gap;if(state.settings.font)$("fontRange").value=state.settings.font;document.body.style.fontSize=$("fontRange").value+"px";$("autoSpeakCheck").checked=state.settings.autoSpeak!==false;}
function persistSettings(){state.settings={mode:$("modeSelect").value,hint:$("hintLevel").value,jaVoice:$("jaVoice").value,enVoice:$("enVoice").value,rate:$("rateRange").value,gap:$("gapRange").value,font:$("fontRange").value,autoSpeak:$("autoSpeakCheck").checked};document.body.style.fontSize=$("fontRange").value+"px";saveState();}
document.querySelectorAll(".tab").forEach(t=>t.addEventListener("click",()=>showTab(t.dataset.tab)));
["categorySelect","orderSelect"].forEach(id=>$(id).addEventListener("change",()=>{applyFilters();render();}));
$("searchInput").addEventListener("input",()=>{applyFilters();render();});
$("modeSelect").addEventListener("change",()=>{persistSettings();render();});
$("hintLevel").addEventListener("change",()=>{persistSettings();render();});
$("listFieldSelect").addEventListener("change",renderUnitList);
$("listSearchInput").addEventListener("input",renderUnitList);
$("checkBtn").addEventListener("click",showAnswer);
$("clearBtn").addEventListener("click",clearInputs);
$("nextBtn").addEventListener("click",next);
$("prevBtn").addEventListener("click",prev);
$("autoBtn").addEventListener("click",startAuto);
$("speakJpBtn").addEventListener("click",()=>speakCurrent("jp"));
$("speakEnBtn").addEventListener("click",()=>speakCurrent("en"));
$("resetBtn").addEventListener("click",()=>{if(confirm("履歴と除外をリセットしますか？")){state.ratings={};state.excluded={};saveState();applyFilters();render();}});
$("excludeBtn").addEventListener("click",()=>{const p=current();if(!p)return;state.excluded[p.id]=!state.excluded[p.id];saveState();applyFilters();render();});
document.querySelectorAll(".ratingRow button[data-rate]").forEach(b=>b.addEventListener("click",()=>{const p=current();if(!p)return;state.ratings[p.id]=Number(b.dataset.rate);saveState();next();}));
["jaVoice","enVoice","rateRange","gapRange","fontRange","autoSpeakCheck"].forEach(id=>$(id).addEventListener("change",persistSettings));
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("service-worker.js").catch(()=>{}));
load();
