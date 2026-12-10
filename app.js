import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, addDoc, query, orderBy, getDocs, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDDOGY4wn2YhtEkcH8jzbwlQADTp1NlVps",
  authDomain: "my-life-365-b29ae.firebaseapp.com",
  databaseURL: "https://my-life-365-b29ae-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "my-life-365-b29ae",
  storageBucket: "my-life-365-b29ae.firebasestorage.app",
  messagingSenderId: "260360286057",
  appId: "1:260360286057:web:a3511a1e6f4dbc0eb957f8",
  measurementId: "G-E76H2XHPSB"
};
const app=initializeApp(firebaseConfig), auth=getAuth(app), db=getFirestore(app);
const $=id=>document.getElementById(id);
const today=new Date().toISOString().slice(0,10);
["attDate","moneyDate","workDate","outingDate"].forEach(id=>$(id).value=today);
$("todayText").textContent=new Date().toLocaleDateString("en-IN",{weekday:"long",year:"numeric",month:"long",day:"numeric"});
let currentUser=null, records=[];
function message(id,text){$(id).textContent=text}
function money(n){return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(n||0)}
async function saveRecord(data,msgId){
 if(!currentUser) return;
 try{await addDoc(collection(db,"users",currentUser.uid,"records"),{...data,createdAt:serverTimestamp()});message(msgId,"Saved successfully ✓");await loadRecords()}
 catch(e){message(msgId,"Save failed: "+e.message)}
}
$("signupBtn").onclick=async()=>{try{await createUserWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);message("authMsg","Account created ✓")}catch(e){message("authMsg",e.message)}};
$("loginBtn").onclick=async()=>{try{await signInWithEmailAndPassword(auth,$("email").value.trim(),$("password").value);message("authMsg","Logged in ✓")}catch(e){message("authMsg",e.message)}};
$("logoutBtn").onclick=()=>signOut(auth);
onAuthStateChanged(auth,async user=>{currentUser=user;$("authView").hidden=!!user;$("appView").hidden=!user;$("userLabel").textContent=user?user.email:"";if(user)await loadRecords()});
$("presentBtn").onclick=()=>saveRecord({type:"attendance",status:"Present",date:$("attDate").value,checkIn:new Date().toISOString()},"attMsg");
$("absentBtn").onclick=()=>saveRecord({type:"attendance",status:"Absent",date:$("attDate").value},"attMsg");
$("saveMoney").onclick=()=>{const amount=Number($("moneyAmount").value);if(!(amount>0))return message("moneyMsg","कृपया योग्य रक्कम टाका.");saveRecord({type:$("moneyType").value,amount,note:$("moneyNote").value.trim(),date:$("moneyDate").value},"moneyMsg");$("moneyAmount").value="";$("moneyNote").value=""};
$("saveWork").onclick=()=>{if(!$("workText").value.trim())return message("workMsg","कामाची माहिती लिहा.");saveRecord({type:"work",details:$("workText").value.trim(),date:$("workDate").value},"workMsg");$("workText").value=""};
$("saveOuting").onclick=()=>{if(!$("outingPlace").value.trim())return message("outingMsg","ठिकाण लिहा.");saveRecord({type:"outing",place:$("outingPlace").value.trim(),details:$("outingText").value.trim(),date:$("outingDate").value},"outingMsg");$("outingPlace").value="";$("outingText").value=""};
document.querySelectorAll("nav button").forEach(btn=>btn.onclick=()=>{document.querySelectorAll("nav button").forEach(b=>b.classList.toggle("active",b===btn));document.querySelectorAll(".tab").forEach(t=>t.hidden=t.id!==btn.dataset.tab);if(btn.dataset.tab==="history")renderHistory()});
$("refreshBtn").onclick=loadRecords;
async function loadRecords(){try{const q=query(collection(db,"users",currentUser.uid,"records"),orderBy("createdAt","desc"));const snap=await getDocs(q);records=snap.docs.map(d=>({id:d.id,...d.data()}));const income=records.filter(r=>r.type==="income").reduce((s,r)=>s+(r.amount||0),0),expense=records.filter(r=>r.type==="expense").reduce((s,r)=>s+(r.amount||0),0);$("incomeTotal").textContent=money(income);$("expenseTotal").textContent=money(expense);$("balanceTotal").textContent=money(income-expense);renderHistory()}catch(e){$("historyList").textContent="Could not load records: "+e.message}}
function renderHistory(){const host=$("historyList");if(!records.length){host.innerHTML='<p class="muted">अजून कोणतीही नोंद नाही.</p>';return}host.innerHTML=records.map(r=>{let title=r.type==="attendance"?r.status:r.type==="income"?"Income "+money(r.amount):r.type==="expense"?"Expense "+money(r.amount):r.type==="work"?"Work note":"Outing: "+(r.place||"");let detail=r.note||r.details||r.date||"";return `<article class="record"><span class="tag">${escapeHtml(r.type||"record")}</span><strong>${escapeHtml(title)}</strong><span class="muted">${escapeHtml(r.date||"")} · ${escapeHtml(detail)}</span></article>`}).join("")}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
