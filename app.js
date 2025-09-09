// --- Firebase Imports ---
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.2/firebase-app.js";
import { 
  getFirestore, 
  collection, 
  addDoc, 
  doc, 
  setDoc, 
  updateDoc,
  onSnapshot, 
  query, 
  orderBy, 
  serverTimestamp 
} from "https://www.gstatic.com/firebasejs/9.22.2/firebase-firestore.js";

// --- Deine Firebase Config ---
const firebaseConfig = {
  apiKey: "AIzaSyDt65unznHTkxcENnlTj7n-qZ8vtXG5In4",
  authDomain: "online-agenda-88d92.firebaseapp.com",
  projectId: "online-agenda-88d92",
  storageBucket: "online-agenda-88d92.firebasestorage.app",
  messagingSenderId: "695245994830",
  appId: "1:695245994830:web:1b0ec7f792a6aed526bc1f",
  measurementId: "G-8TC7L9F4Q4"
};

// --- Init Firebase + Firestore ---
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const TASKS_COL = collection(db, "sa1c_tasks");

// --- Utils ---
function formatDate(iso) {
  try { return new Date(iso).toLocaleDateString("de-DE"); }
  catch(e) { return iso; }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&","&amp;").replaceAll("<","&lt;")
    .replaceAll(">","&gt;").replaceAll('"',"&quot;");
}

function isOverdue(dueIso) {
  if(!dueIso) return false;
  const today = new Date();
  const due = new Date(dueIso);
  return due.setHours(23,59,59,999) < today;
}

// --- State + DOM ---
let tasks = [];
const form = document.getElementById("taskForm");
const listEl = document.getElementById("taskList");
const emptyEl = document.getElementById("empty");
const searchEl = document.getElementById("search");
const filterSubject = document.getElementById("filterSubject");
const sortBy = document.getElementById("sortBy");

// --- Render ---
function renderFilters() {
  const subjects = Array.from(new Set(tasks.map(t=>t.subject))).sort();
  filterSubject.innerHTML = '<option value="">Alle Fächer</option>';
  subjects.forEach(s=>{
    const opt = document.createElement("option");
    opt.value = s; opt.textContent = s;
    filterSubject.appendChild(opt);
  });
}

function render() {
  listEl.innerHTML = "";

  const q = (searchEl.value||"").toLowerCase();
  let out = tasks.slice();
  if(filterSubject.value) out = out.filter(t=>t.subject===filterSubject.value);
  if(q) out = out.filter(t=>{
    return (t.subject+t.desc+t.author).toLowerCase().includes(q);
  });

  if(!out.length) {
    emptyEl.style.display = "block";
    return;
  }
  emptyEl.style.display = "none";

  if(sortBy.value==="due") {
    out.sort((a,b)=> new Date(a.due) - new Date(b.due));
  } else {
    out.sort((a,b)=> b.created - a.created);
  }

  out.forEach(t=>{
    const li = document.createElement("li");
    li.className = "task";
    const dueText = formatDate(t.due);

    if(t.completed) li.classList.add("completed");
    if(isOverdue(t.due) && !t.completed) li.classList.add("overdue");

    li.innerHTML = `
      <div class="meta">
        <div class="left">
          <label class="check-wrap">
            <input type="checkbox" class="chk-completed" ${t.completed ? "checked":""}> 
          </label>
          <div class="tag">${escapeHtml(t.subject)}</div>
          <div><small>Fällig: ${dueText}</small></div>
        </div>
        <div><small>${escapeHtml(t.author)}</small></div>
      </div>
      <div class="desc ${isOverdue(t.due) && !t.completed ? "overdue":""}">
        ${escapeHtml(t.desc)}
      </div>
      <div class="controls">
        <button class="btn-edit btn-ghost">Bearbeiten</button>
      </div>
    `;

    // --- Aktionen ---
    li.querySelector(".btn-edit").addEventListener("click",()=>{
      fillFormForEdit(t);
    });

    // Completed-Checkbox → Firestore update
    li.querySelector(".chk-completed").addEventListener("change", async (ev)=>{
      const checked = ev.target.checked;
      try {
        await updateDoc(doc(db, "sa1c_tasks", t.id), { completed: checked });
      } catch(err) {
        console.error("Update failed:", err);
      }
    });

    listEl.appendChild(li);
  });
}

// --- Form Handling ---
function fillFormForEdit(t){
  form.subject.value = t.subject;
  form.due.value = t.due;
  form.desc.value = t.desc;
  form.author.value = t.author;
  form.dataset.editId = t.id;
  form.querySelector(".primary").textContent = "Speichern";
  window.scrollTo({top:0,behavior:"smooth"});
}

form.addEventListener("submit", e=>{
  e.preventDefault();
  const fd = new FormData(form);
  const t = {
    subject: (fd.get("subject")||"").trim(),
    due: fd.get("due"),
    desc: (fd.get("desc")||"").trim(),
    author: (fd.get("author")||"").trim(),
  };
  if(!t.subject || !t.due || !t.desc || !t.author) return alert("Bitte alle Felder ausfüllen.");

  const editId = form.dataset.editId;
  (async ()=>{
    try{
      if(editId){
        const d = doc(db, "sa1c_tasks", editId);
        await setDoc(d, {...t, id: editId, updated: serverTimestamp()}, {merge: true});
        delete form.dataset.editId;
        form.querySelector(".primary").textContent = "Eintragen";
      } else {
        const created = serverTimestamp();
        const added = await addDoc(TASKS_COL, {...t, created, completed: false});
        await setDoc(doc(db, "sa1c_tasks", added.id), {id: added.id}, {merge: true});
      }
      form.reset();
    }catch(err){
      console.error("Firestore write failed:", err);
      alert("Speichern fehlgeschlagen. Bitte erneut versuchen.");
    }
  })();
});

// --- Filter Events ---
searchEl.addEventListener("input", render);
filterSubject.addEventListener("change", render);
sortBy.addEventListener("change", render);

// --- Firestore Realtime Sync ---
const q = query(TASKS_COL, orderBy("created", "asc"));
onSnapshot(q, snapshot=>{
  const list = [];
  snapshot.forEach(docSnap=>{
    const d = docSnap.data();
    list.push({
      id: d.id || docSnap.id,
      subject: d.subject || "",
      due: d.due || "",
      desc: d.desc || "",
      author: d.author || "",
      created: d.created && d.created.toMillis ? d.created.toMillis() : (d.created || Date.now()),
      completed: !!d.completed
    });
  });
  tasks = list;
  renderFilters();
  render();
});

// --- Initial ---
renderFilters();
render();
