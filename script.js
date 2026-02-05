let tasks = []
let timerId = null
let modulesData = null
let marks = {} // stored marks per module/assessment

function normalizeData(data){
  if(Array.isArray(data)){
    const map = {}
    data.forEach(item=>{
      const mod = item.module || 'Unknown Module'
      if(!map[mod]) map[mod]=[]
      map[mod].push({
        title: item.assessmentName || item.title || 'Assessment',
        dueDate: item.deadline || item.due || item.dueDate || null,
        weight: item.weight != null ? Number(item.weight) : null,
        type: item.type || ''
      })
    })
    const modules = Object.keys(map).map(name=>{
      const assessments = map[name]
      const hasWeight = assessments.some(a=>a.weight!=null)
      if(!hasWeight){
        const base = Math.floor(100 / assessments.length)
        let sum = 0
        assessments.forEach((a,i)=>{ a.weight = base; sum += base })
        let rem = 100 - sum, i =0
        while(rem>0){ assessments[i%assessments.length].weight +=1; rem--; i++ }
      } else {
        assessments.forEach(a=>{ if(a.weight==null) a.weight = 0 })
      }
      return { name, assessments }
    })
    return { modules }
  } else if(data && data.modules){
    const modules = data.modules.map(m=>{
      const assessments = (m.assessments||[]).map(a=>({
        title: a.assessmentName || a.title || a.name || 'Assessment',
        dueDate: a.deadline || a.dueDate || a.due || null,
        weight: a.weight != null ? Number(a.weight) : null
      }))
      const hasWeight = assessments.some(a=>a.weight!=null)
      if(!hasWeight && assessments.length){
        const base = Math.floor(100 / assessments.length)
        let sum=0
        assessments.forEach((a,i)=>{ a.weight = base; sum += base })
        let rem = 100 - sum, i=0
        while(rem>0){ assessments[i%assessments.length].weight+=1; rem--; i++ }
      } else {
        assessments.forEach(a=>{ if(a.weight==null) a.weight=0 })
      }
      return { name: m.name || m.module || 'Module', assessments }
    })
    return { modules }
  } else {
    return { modules: [] }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  loadTasks()
  loadMarks()
  loadGoal()
  fetch("data.json")
    .then(res => res.json())
    .then(raw => {
      modulesData = normalizeData(raw)
      renderAllFromData()
    })
    .catch(err => {
      console.error('Failed to load data.json', err)
      modulesData = { modules: [] }
      renderAllFromData()
    })
})

function renderAllFromData(){
  if(!modulesData) return
  showDeadlines(modulesData)
  buildCalendar(modulesData)
  buildMarksTable(modulesData)
  refreshUpcomingAndAlerts()
  updateProgress()
}

function showDeadlines(data) {
  const list = document.getElementById("deadlines")
  list.innerHTML = ""

  data.modules.forEach(module => {
    module.assessments.forEach(a => {
      if(!a.dueDate) return
      const li = document.createElement("li")
      const kind = (a.type || (/exam/i.test(a.title) ? 'exam' : 'coursework')).toLowerCase()
      const badge = document.createElement('span')
      badge.className = `deadline-badge ${kind}`
      badge.textContent = kind === 'exam' ? 'Exam' : 'Coursework'

      li.innerHTML = `<div><strong>${module.name}</strong> — ${a.title}</div><div class="muted">${formatDate(a.dueDate)}</div>`
      li.prepend(badge)
      if (new Date(a.dueDate).getTime() < new Date().setHours(0,0,0,0)) li.classList.add('overdue')
      list.appendChild(li)
    })
  })
} 

function formatDate(iso) {
  try {
    const d = new Date(iso)
    return d.toLocaleDateString()
  } catch (e) { return iso }
}

function addTask() {
  const descEl = document.getElementById("desc")
  const dateEl = document.getElementById("date")
  const resourceEl = document.getElementById("resource")
  const completedEl = document.getElementById("completed")
  const desc = descEl.value.trim()
  const date = dateEl.value
  const resource = resourceEl.value.trim()
  const completed = completedEl.value || null

  if (!desc || /<[^>]+>/.test(desc)) {
    alert("Please enter a valid description without HTML tags")
    return
  }
  if (!date) {
    alert("Please select a due date")
    return
  }
  if (new Date(date) < new Date().setHours(0,0,0,0)) {
    alert("Due date cannot be in the past")
    return
  }

  tasks.push({ desc, date, resource: resource || null, completed })
  saveTasks()
  showTasks()
  descEl.value = ''
  dateEl.value = ''
  resourceEl.value = ''
  completedEl.value = ''
  refreshUpcomingAndAlerts()
}

function showTasks() {
  tasks.sort((a,b)=> new Date(a.date) - new Date(b.date))
  const list = document.getElementById("tasks")
  list.innerHTML = ""

  tasks.forEach((task, idx) => {
    const li = document.createElement("li")
    const resourceHTML = task.resource ? ` <a href="${escapeHtml(task.resource)}" target="_blank">resource</a>` : ''
    const completedHTML = task.completed ? ` • done ${formatDate(task.completed)}` : ''
    li.innerHTML = `<div class="task-row"><div><strong>${escapeHtml(task.desc)}</strong>${resourceHTML}${completedHTML}</div><div class="muted">${formatDate(task.date)}</div></div>`
    if (new Date(task.date) < new Date().setHours(0,0,0,0) && !task.completed) li.classList.add('overdue')

    const del = document.createElement('button')
    del.className = 'btn'
    del.textContent = 'Remove'
    del.onclick = () => { tasks.splice(idx,1); saveTasks(); showTasks(); refreshUpcomingAndAlerts() }
    li.appendChild(del)

    const markBtn = document.createElement('button')
    markBtn.className = 'btn'
    markBtn.textContent = 'Mark done'
    markBtn.onclick = () => { tasks[idx].completed = new Date().toISOString().slice(0,10); saveTasks(); showTasks(); refreshUpcomingAndAlerts() }
    li.appendChild(markBtn)

    list.appendChild(li)
  })
}

function clearTasks(){
  if(!confirm('Clear all saved revision tasks?')) return
  tasks = []
  saveTasks()
  showTasks()
  refreshUpcomingAndAlerts()
}

function saveTasks(){
  localStorage.setItem('study_tasks', JSON.stringify(tasks))
}

function loadTasks(){
  try{
    const raw = localStorage.getItem('study_tasks')
    tasks = raw ? JSON.parse(raw) : []
  }catch(e){ tasks = [] }
  showTasks()
}

function escapeHtml(s){ return s.replace(/[&<>\"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]) }

/* Calendar */
function buildCalendar(data){
  const container = document.getElementById('calendar')
  container.innerHTML = ''
  const now = new Date()
  const year = now.getFullYear(), month = now.getMonth()
  const first = new Date(year, month, 1)
  const startDay = first.getDay() // 0-6 (Sun-Sat)
  const daysInMonth = new Date(year, month+1, 0).getDate()

  // week day headers
  const weekdays = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
  weekdays.forEach(w => {
    const el = document.createElement('div'); el.className='day'; el.innerHTML=`<div class="date"><strong>${w}</strong></div>`; container.appendChild(el)
  })

  // fill blanks before 1st
  for(let i=0;i<startDay;i++){ const el=document.createElement('div'); el.className='day'; container.appendChild(el) }

  // collect deadlines with optional type
  const deadlines = []
  data.modules.forEach(m => m.assessments.forEach(a => { if(a.dueDate) deadlines.push({module:m.name,title:a.title,due:a.dueDate, type: (a.type || (/exam/i.test(a.title) ? 'exam' : 'coursework')) }) }))

  for(let d=1; d<=daysInMonth; d++){
    const cell = document.createElement('div')
    cell.className='day'
    const dateIso = new Date(year,month,d).toISOString().slice(0,10)
    cell.innerHTML = `<div class="date">${d}</div>`
    deadlines.filter(ev => ev.due && ev.due.startsWith(dateIso)).forEach(ev => {
      const e = document.createElement('div')
      e.className = 'event ' + (ev.type ? ev.type.toLowerCase() : '')
      e.textContent = `${ev.module}: ${ev.title}`
      e.setAttribute('aria-label', `${ev.type ? ev.type + ' — ' : ''}${ev.module} — ${ev.title}`)
      e.title = `${ev.module} — ${ev.title}`
      cell.appendChild(e)
    })
    container.appendChild(cell)
  }
}

/* Upcoming and overdue */
function refreshUpcomingAndAlerts(){
  const upcomingEl = document.getElementById('upcoming')
  upcomingEl.innerHTML = ''
  const now = new Date().setHours(0,0,0,0)
  const in30 = new Date(now + 30*24*60*60*1000)

  const upcomingItems = []
  // deadlines
  if(modulesData){
    modulesData.modules.forEach(m=> m.assessments.forEach(a=>{
      if(!a.dueDate) return
      const due = new Date(a.dueDate)
      if(due.getTime() >= now && due.getTime() <= in30.getTime()) upcomingItems.push({type:'deadline',module:m.name,title:a.title,date:a.dueDate})
    }))
  }
  // tasks
  tasks.forEach(t=>{
    const due = new Date(t.date)
    if(due >= now && due <= in30) upcomingItems.push({type:'task',title:t.desc,date:t.date})
  })

  upcomingItems.sort((a,b)=> new Date(a.date) - new Date(b.date))
  upcomingItems.forEach(it=>{
    const li = document.createElement('li')
    if(it.type==='deadline') li.textContent = `${it.module} — ${it.title} — ${formatDate(it.date)}`
    else li.textContent = `${it.title} — ${formatDate(it.date)}`
    upcomingEl.appendChild(li)
  })

  // overdue tasks alert
  const overdue = tasks.filter(t => new Date(t.date) < now && !t.completed)
  const overdueAlert = document.getElementById('overdueAlert')
  if(overdue.length){
    overdueAlert.textContent = `You have ${overdue.length} overdue revision task(s).`;
    overdueAlert.style.display = 'block'
  } else {
    overdueAlert.textContent = '';
    overdueAlert.style.display = 'none'
  }
}

/* Marks and goals */
function buildMarksTable(data){
  const container = document.getElementById('marksContainer')
  container.innerHTML = ''

  data.modules.forEach((m,mi)=>{
    const title = document.createElement('h4')
    const final = computeModuleFinal(m)
    title.textContent = m.name + (final!=null ? ` — Final: ${final}` : '')
    container.appendChild(title)

    const table = document.createElement('table')
    table.className = 'marks-table'
    const thead = document.createElement('thead')
    thead.innerHTML = '<tr><th>Assessment</th><th>Due</th><th>Weight</th><th>Mark</th></tr>'
    table.appendChild(thead)
    const tbody = document.createElement('tbody')
    m.assessments.forEach((a,ai)=>{
      const tr = document.createElement('tr')
      const markVal = (marks[m.name] && marks[m.name][a.title] != null) ? marks[m.name][a.title] : ''
      tr.innerHTML = `<td>${a.title}</td><td>${formatDate(a.dueDate)}</td><td>${a.weight}</td><td><input type="number" min="0" max="100" data-module="${escapeHtml(m.name)}" data-assessment="${escapeHtml(a.title)}" value="${markVal}"></td>`
      tbody.appendChild(tr)
    })
    table.appendChild(tbody)
    container.appendChild(table)
  })
}

function loadMarks(){
  try{ marks = JSON.parse(localStorage.getItem('study_marks')||'{}') }catch(e){ marks = {} }
}

function saveMarks(){
  // read inputs
  const inputs = document.querySelectorAll('.marks-table input')
  const newMarks = {}
  for(const inp of inputs){
    const m = inp.dataset.module
    const a = inp.dataset.assessment
    const v = inp.value.trim()
    if(!newMarks[m]) newMarks[m] = {}
    if(v==='') { newMarks[m][a] = null; continue }
    const n = Number(v)
    if(!Number.isInteger(n) || n<0 || n>100){ alert('Marks must be integers 0-100'); return }
    newMarks[m][a] = n
  }
  marks = newMarks
  localStorage.setItem('study_marks', JSON.stringify(marks))
  buildMarksTable(modulesData)
  updateProgress()
  alert('Marks saved')
}

function clearMarks(){
  if(!confirm('Clear all saved marks?')) return
  marks = {}
  localStorage.removeItem('study_marks')
  buildMarksTable(modulesData)
  updateProgress()
}

function computeModuleFinal(m){
  // weights sum
  const totalW = m.assessments.reduce((s,a)=>s + (a.weight||0),0)
  if(totalW===0) return null
  let score = 0
  m.assessments.forEach(a=>{
    const val = (marks[m.name] && marks[m.name][a.title] != null) ? marks[m.name][a.title] : null
    if(val != null){ score += val * (a.weight||0) }
  })
  return Math.round(score / totalW)
}

function overallAverage(){
  if(!modulesData) return null
  const finals = modulesData.modules.map(m=>computeModuleFinal(m)).filter(x=>x!=null)
  if(finals.length===0) return null
  const avg = finals.reduce((s,v)=>s+v,0)/finals.length
  return Math.round(avg)
}

function updateProgress(){
  const goal = Number(document.getElementById('goalSelect').value || 60)
  const avg = overallAverage()
  const bar = document.getElementById('progressBar')
  const info = document.getElementById('progressInfo')
  if(avg==null){ bar.style.width='0%'; info.textContent='No marks entered yet'; return }
  const pct = Math.min(100, Math.round((avg / goal) * 100))
  bar.style.width = pct + '%'
  info.textContent = `Current overall average: ${avg} — Target: ${goal}`
}

document.getElementById('goalSelect')?.addEventListener('change', ()=>{ localStorage.setItem('study_goal', document.getElementById('goalSelect').value); updateProgress() })

function loadGoal(){
  try{ const g = localStorage.getItem('study_goal'); if(g) document.getElementById('goalSelect').value = g }catch(e){}
}

/* Timer with beep */
function startTimer() {
  stopTimer()
  let minutes = parseInt(document.getElementById('minutes').value || 25)
  if(Number.isNaN(minutes) || minutes < 15 || minutes > 40){ alert('Please choose a duration between 15 and 40 minutes'); return }
  let seconds = minutes * 60
  updateTimerDisplay(seconds)

  timerId = setInterval(() => {
    seconds--
    updateTimerDisplay(seconds)
    if (seconds <= 0) {
      stopTimer()
      playBeep()
      alert("Focus time finished!")
    }
  }, 1000)
}

function stopTimer(){ if(timerId){ clearInterval(timerId); timerId = null } }

function updateTimerDisplay(seconds){
  const el = document.getElementById('timer')
  const m = Math.max(0, Math.floor(seconds/60))
  const s = Math.max(0, seconds%60)
  el.textContent = `${m}:${s.toString().padStart(2,'0')}`
}

function playBeep(){
  try{
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(880, ctx.currentTime)
    g.gain.setValueAtTime(0.0001, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.01)
    o.connect(g); g.connect(ctx.destination); o.start()
    setTimeout(()=>{ g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.05); o.stop(); }, 600)
  }catch(e){ console.warn('beep failed',e) }
}

// initial listeners
document.addEventListener('DOMContentLoaded', ()=>{
  document.getElementById('goalSelect')?.addEventListener('change', ()=>{ loadGoal(); updateProgress() })
})

// refresh upcoming periodically and when tasks change
setInterval(()=> refreshUpcomingAndAlerts(), 1000*60*5)
