// ================================================================
// API HELPER - Connects to backend with localStorage fallback
// ================================================================
const API_BASE = window.location.origin + '/api';
let apiAvailable = true;

async function apiGet(path) {
  try {
    const res = await fetch(API_BASE + path);
    if (!res.ok) throw new Error('API unavailable');
    const data = await res.json();
    return data.success ? data.data : [];
  } catch {
    apiAvailable = false;
    return null;
  }
}

async function apiPost(path, body) {
  try {
    const res = await fetch(API_BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    return data;
  } catch {
    apiAvailable = false;
    return { success: false, message: 'Server unavailable' };
  }
}

async function apiPut(path, body) {
  try {
    const res = await fetch(API_BASE + path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return await res.json();
  } catch {
    apiAvailable = false;
    return { success: false };
  }
}

async function apiDelete(path) {
  try {
    const res = await fetch(API_BASE + path, { method: 'DELETE' });
    return await res.json();
  } catch {
    apiAvailable = false;
    return { success: false };
  }
}

// Storage fallback when API is unavailable
function getLocalData(key, def) {
  try { return JSON.parse(localStorage.getItem('edumatrix_' + key)) || def; } catch { return def; }
}
function setLocalData(key, data) {
  localStorage.setItem('edumatrix_' + key, JSON.stringify(data));
}

// ================================================================
// 3D ANIMATED LOGO
// ================================================================
function initLogo() {
  const c = document.getElementById('logoCanvas');
  if (!c) return;
  const ctx = c.getContext('2d');
  let a = 0;
  function draw() {
    ctx.clearRect(0,0,200,200);
    ctx.beginPath(); ctx.arc(100,100,85,0,Math.PI*2); ctx.strokeStyle='rgba(255,51,102,0.3)'; ctx.lineWidth=2; ctx.stroke();
    ctx.save(); ctx.translate(100,100); ctx.rotate(a);
    ctx.beginPath(); for(let i=0;i<6;i++){let ang=i*Math.PI*2/6-Math.PI/2;let x=55*Math.cos(ang),y=55*Math.sin(ang);i===0?ctx.moveTo(x,y):ctx.lineTo(x,y)} ctx.closePath(); ctx.strokeStyle='#ff3366'; ctx.lineWidth=2.5; ctx.stroke();
    ctx.beginPath(); for(let i=0;i<3;i++){let ang=i*Math.PI*2/3-Math.PI/2-a*2;let x=30*Math.cos(ang),y=30*Math.sin(ang);i===0?ctx.moveTo(x,y):ctx.lineTo(x,y)} ctx.closePath(); ctx.strokeStyle='#00b4d8'; ctx.lineWidth=2; ctx.stroke();
    for(let i=0;i<6;i++){let ang=i*Math.PI*2/6+a*1.5;let x=70*Math.cos(ang),y=70*Math.sin(ang);ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fillStyle=i%2===0?'#ff3366':'#00b4d8';ctx.fill()}
    ctx.restore();
    ctx.fillStyle='rgba(255,255,255,0.8)'; ctx.font='bold 32px Orbitron'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText('E',100,100);
    a+=0.008; requestAnimationFrame(draw);
  }
  draw();
}

// ================================================================
// PARTICLES
// ================================================================
function createParticles() {
  const container = document.getElementById('particles');
  if (!container) return;
  for (let i = 0; i < 40; i++) {
    const p = document.createElement('div');
    const s = Math.random() * 4 + 2;
    p.style.cssText = `position:absolute;width:${s}px;height:${s}px;background:${['#ff3366','#00b4d8','#ff6b35'][Math.floor(Math.random()*3)]};border-radius:50%;left:${Math.random()*100}%;top:${Math.random()*100}%;opacity:${Math.random()*0.5+0.1};animation:float ${Math.random()*6+4}s ease-in-out infinite;animation-delay:${Math.random()*5}s`;
    container.appendChild(p);
  }
}

// ================================================================
// COUNTERS
// ================================================================
function animateCounters() {
  document.querySelectorAll('.stat-num').forEach(c => {
    const t = parseInt(c.dataset.target);
    let cur = 0;
    const inc = Math.ceil(t / 60);
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { const upd = () => { cur += inc; if (cur >= t) { c.textContent = t; return; } c.textContent = cur; requestAnimationFrame(upd); }; upd(); obs.unobserve(c); } }, { threshold: 0.5 });
    obs.observe(c);
  });
}

// ================================================================
// SCROLL ANIMATIONS
// ================================================================
function initScrollAnims() {
  document.querySelectorAll('.feature-card,.course-card,.book-card,.section-header').forEach(el => {
    el.style.opacity = '0'; el.style.transform = 'translateY(30px)'; el.style.transition = 'all 0.6s ease';
    new IntersectionObserver(([e]) => { if (e.isIntersecting) { e.target.style.opacity = '1'; e.target.style.transform = 'translateY(0)'; } }, { threshold: 0.1 }).observe(el);
  });
}

// ================================================================
// NAVBAR
// ================================================================
function initNavbar() {
  window.addEventListener('scroll', () => document.querySelector('.navbar')?.classList.toggle('scrolled', window.scrollY > 50));
}
function toggleMenu() { document.querySelector('.nav-links')?.classList.toggle('mobile-open'); }

// ================================================================
// COURSES DATA
// ================================================================
const coursesData = [
  { id: 1, title: 'Data Structures & Algorithms', desc: 'Master DSA with practical implementations', badge: 'Popular', color: '#667eea,#764ba2', price: 'Free', lectures: 32, instructor: 'Prof. Dr. Kamal Hossain', rating: 4.8 },
  { id: 2, title: 'Machine Learning Fundamentals', desc: 'Learn ML from scratch with Python', badge: 'New', color: '#f093fb,#f5576c', price: '৳499', lectures: 45, instructor: 'Dr. Farhana Rahman', rating: 4.9 },
  { id: 3, title: 'Web Development Bootcamp', desc: 'Full-stack web development with MERN', badge: 'Trending', color: '#4facfe,#00f2fe', price: '৳799', lectures: 60, instructor: 'Ms. Shirin Akter', rating: 4.7 },
  { id: 4, title: 'Database Management Systems', desc: 'SQL, NoSQL, and advanced DB concepts', badge: 'Popular', color: '#a18cd1,#fbc2eb', price: 'Free', lectures: 28, instructor: 'Prof. Abdul Malek', rating: 4.6 },
  { id: 5, title: 'Python Programming', desc: 'Learn Python from scratch', badge: 'New', color: '#00e676,#00b4d8', price: 'Free', lectures: 35, instructor: 'Ms. Shirin Akter', rating: 4.8 },
  { id: 6, title: 'React.js Masterclass', desc: 'Build modern web apps with React', badge: 'Trending', color: '#ff3366,#a29bfe', price: '৳699', lectures: 40, instructor: 'Dr. Farhana Rahman', rating: 4.7 },
];

let allCourses = []; // Combined static + API courses

async function renderLandingCourses() {
  const grid = document.getElementById('coursesGrid');
  if (!grid) return;

  // Try to fetch from API first
  const apiCourses = await apiGet('/courses');
  const teacherCreated = getLocalData('teacher_courses', []);

  // Combine: static courses + API courses + localStorage teacher courses
  allCourses = [...coursesData];
  if (apiCourses && apiCourses.length > 0) {
    apiCourses.forEach(c => {
      if (!allCourses.find(x => x.id === 'api_' + c.id)) {
        allCourses.push({
          id: 'api_' + c.id,
          title: c.title,
          desc: c.description || '',
          badge: c.status === 'published' ? 'Live' : 'Draft',
          color: '#ff3366,#a29bfe',
          price: c.price === 0 || c.price === '0' ? 'Free' : '৳' + c.price,
          lectures: c.duration_hours || 0,
          instructor: c.instructor_name || 'Unknown',
          rating: c.rating || 4.0,
          isFromDB: true,
          dbId: c.id,
          videos: c.videos || []
        });
      }
    });
  }
  // Add teacher-created courses from localStorage
  teacherCreated.forEach(c => {
    if (!allCourses.find(x => x.id === 'local_' + c.id)) {
      allCourses.push({
        id: 'local_' + c.id,
        title: c.title,
        desc: c.desc || '',
        badge: c.status === 'Published' ? 'Live' : 'New',
        color: '#00e676,#00b4d8',
        price: c.price === 0 || c.price === '0' ? 'Free' : '৳' + c.price,
        lectures: (c.videos || []).length,
        instructor: 'Teacher',
        rating: 4.5,
        isLocal: true,
        localId: c.id,
        videos: c.videos || []
      });
    }
  });

  grid.innerHTML = allCourses.map(c => `
    <div class="course-card">
      <div class="course-img" style="background:linear-gradient(135deg,${c.color})">
        <span class="course-badge">${c.badge}</span>
      </div>
      <div class="course-info">
        <h3>${c.title}</h3><p>${c.desc}</p>
        <div class="course-meta">
          <span>&#9733; ${c.rating}</span>
          <span>${c.lectures} Lectures</span>
          <span>${c.instructor}</span>
        </div>
        <div class="course-footer">
          <span class="course-price">${c.price}</span>
          <button class="btn btn-sm btn-primary" onclick="handleEnroll('${c.id}','${c.title.replace(/'/g,"\\'")}','${c.price === 'Free' ? 0 : c.price.replace('৳','')}')">${c.price === 'Free' ? 'Enroll Free' : 'Buy ৳' + c.price.replace('৳','')}</button>
        </div>
      </div>
    </div>`).join('');
}

// ================================================================
// BOOKS DATA
// ================================================================
const booksData = [
  { id: 1, title: 'Introduction to Algorithms', author: 'CLRS', category: 'Computer Science', cover: '#667eea', emoji: '📘', price: 899, rating: 4.8, popular: 95 },
  { id: 2, title: 'Calculus: Early Transcendentals', author: 'James Stewart', category: 'Mathematics', cover: '#ff3366', emoji: '📐', price: 749, rating: 4.7, popular: 88 },
  { id: 3, title: 'University Physics', author: 'Young & Freedman', category: 'Physics', cover: '#00e676', emoji: '⚛️', price: 699, rating: 4.6, popular: 82 },
  { id: 4, title: 'The Art of Computer Programming', author: 'Donald Knuth', category: 'Computer Science', cover: '#ff3366', emoji: '💻', price: 1299, rating: 4.9, popular: 76 },
  { id: 5, title: 'Linear Algebra', author: 'David C. Lay', category: 'Mathematics', cover: '#ffd700', emoji: '📊', price: 599, rating: 4.5, popular: 70 },
  { id: 6, title: 'Introduction to Electrodynamics', author: 'Griffiths', category: 'Physics', cover: '#0984e3', emoji: '⚡', price: 799, rating: 4.8, popular: 65 },
  { id: 7, title: 'Database Systems', author: 'Garcia-Molina', category: 'Computer Science', cover: '#00b4d8', emoji: '🗄️', price: 949, rating: 4.4, popular: 60 },
  { id: 8, title: 'Abstract Algebra', author: 'Dummit & Foote', category: 'Mathematics', cover: '#ff6b35', emoji: '🔢', price: 849, rating: 4.6, popular: 55 },
  { id: 9, title: 'Engineering Mechanics', author: 'R.C. Hibbeler', category: 'Engineering', cover: '#e17055', emoji: '⚙️', price: 699, rating: 4.5, popular: 72 },
  { id: 10, title: 'Thermodynamics', author: 'Cengel & Boles', category: 'Engineering', cover: '#d63031', emoji: '🔥', price: 799, rating: 4.7, popular: 68 },
  { id: 11, title: 'Principles of Economics', author: 'N. Gregory Mankiw', category: 'Business', cover: '#00e676', emoji: '📈', price: 549, rating: 4.3, popular: 80 },
  { id: 12, title: 'Discrete Mathematics', author: 'Kenneth Rosen', category: 'Mathematics', cover: '#ff3366', emoji: '🧮', price: 649, rating: 4.7, popular: 74 },
  { id: 13, title: 'Clean Code', author: 'Robert C. Martin', category: 'Computer Science', cover: '#00b4d8', emoji: '📝', price: 449, rating: 4.8, popular: 92 },
  { id: 14, title: 'Probability and Statistics', author: 'DeGroot & Schervish', category: 'Mathematics', cover: '#ff3366', emoji: '🎲', price: 599, rating: 4.4, popular: 66 },
  { id: 15, title: 'Digital Logic Design', author: 'Morris Mano', category: 'Engineering', cover: '#0984e3', emoji: '🔌', price: 499, rating: 4.5, popular: 58 },
  { id: 16, title: 'Marketing Management', author: 'Philip Kotler', category: 'Business', cover: '#ffd700', emoji: '📣', price: 649, rating: 4.2, popular: 62 },
];

function renderBooks(list) {
  const container = document.getElementById('booksContainer');
  if (!container) return;
  container.innerHTML = (list || []).map(b => `
    <div class="book-card">
      <div class="book-cover" style="background:linear-gradient(135deg,${b.cover},${b.cover}aa)">${b.emoji}</div>
      <h4>${b.title}</h4>
      <p class="book-author">by ${b.author}</p>
      <span class="book-category">${b.category}</span>
      <div style="color:#ffd700;font-size:0.8rem;margin-bottom:0.5rem">${'★'.repeat(Math.floor(b.rating))}${b.rating%1>=0.5?'½':''} ${b.rating}</div>
      <div class="book-footer"><span class="book-price">৳${b.price}</span><button class="buy-btn" onclick="handleBuy(${b.id},'${b.title.replace(/'/g,"\\'")}',${b.price})">Buy</button></div>
    </div>`).join('');
}

function filterBooks() {
  const s = document.getElementById('bookSearch')?.value.toLowerCase() || '';
  const cat = document.getElementById('categoryFilter')?.value || 'all';
  let f = booksData.filter(b => (b.title.toLowerCase().includes(s) || b.author.toLowerCase().includes(s)) && (cat === 'all' || b.category === cat));
  renderBooks(f);
}

// ================================================================
// PURCHASE SYSTEM (bkash Payment)
// ================================================================
let pendingPurchase = null;

function getPurchases() { return getLocalData('purchases', []); }
function savePurchases(list) { setLocalData('purchases', list); }

function handleBuy(id, title, price) {
  const user = getCurrentUser();
  if (!user) {
    pendingPurchase = { type: 'book', id, title, price };
    openAuthModal('login');
    return;
  }
  openBkashModal('book', id, title, price);
}

function handleEnroll(id, title, price) {
  const user = getCurrentUser();
  if (!user) {
    pendingPurchase = { type: 'course', id, title, price };
    openAuthModal('login');
    return;
  }
  openBkashModal('course', id, title, price);
}

function openBkashModal(type, id, title, price) {
  // Free items — add directly without payment
  if (price === 0 || price === '0' || price === 'Free') {
    const purchases = getPurchases();
    if (purchases.find(p => p.type === type && p.itemId === String(id))) {
      alert('You already have this item.');
      return;
    }
    const purchase = {
      id: Date.now(), type, itemId: String(id), title,
      price: 0, trxID: 'FREE', date: new Date().toLocaleDateString('en-BD'), status: 'completed'
    };
    purchases.push(purchase);
    savePurchases(purchases);
    alert(`✅ "${title}" added to your account!`);
    return;
  }
  document.getElementById('bkashItemName').textContent = title;
  document.getElementById('bkashAmount').textContent = '৳' + price;
  document.getElementById('bkashItemType').value = type;
  document.getElementById('bkashItemId').value = id;
  document.getElementById('bkashItemPrice').value = price;
  document.getElementById('bkashTrxID').value = '';
  document.getElementById('bkashModal').classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeBkashModal() {
  document.getElementById('bkashModal').classList.remove('active');
  document.body.style.overflow = '';
}

function confirmBkashPayment(e) {
  e.preventDefault();
  const type = document.getElementById('bkashItemType').value;
  const id = document.getElementById('bkashItemId').value;
  const title = document.getElementById('bkashItemName').textContent;
  const price = document.getElementById('bkashItemPrice').value;
  const trxID = document.getElementById('bkashTrxID').value.trim().toUpperCase();
  if (!trxID) { alert('Please enter the bkash Transaction ID'); return; }

  const purchases = getPurchases();
  // Check duplicate
  if (purchases.find(p => p.trxID === trxID)) {
    alert('This Transaction ID has already been used.');
    return;
  }

  const purchase = {
    id: Date.now(),
    type,
    itemId: String(id),
    title,
    price: price === '0' || price === 'Free' ? 0 : parseInt(price),
    trxID,
    date: new Date().toLocaleDateString('en-BD'),
    status: 'completed'
  };
  purchases.push(purchase);
  savePurchases(purchases);
  closeBkashModal();
  const user = getCurrentUser();
  if (user && user.role === 'student') {
    showDashboard('student');
    renderDashboard(user);
    switchDashTab('student', 'purchases');
  }
}

// ================================================================
// AUTH SYSTEM
// ================================================================
function openAuthModal(tab) {
  document.getElementById('authModal').classList.add('active');
  document.body.style.overflow = 'hidden';
  if (tab) switchAuthTab(tab);
}
function closeAuthModal() {
  document.getElementById('authModal').classList.remove('active');
  document.body.style.overflow = '';
}
function switchAuthTab(tab) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active-form'));
  if (tab === 'login') { document.querySelectorAll('.tab-btn')[0].classList.add('active'); document.getElementById('loginForm').classList.add('active-form'); }
  else { document.querySelectorAll('.tab-btn')[1].classList.add('active'); document.getElementById('signupForm').classList.add('active-form'); }
}

// Demo users for instant login
const demoUsers = {
  student: { id: 1, name: 'Rafiq Hasan', email: 'student@edumatrix.com', role: 'student', password: '123' },
  teacher: { id: 2, name: 'Prof. Dr. Kamal Hossain', email: 'teacher@edumatrix.com', role: 'teacher', password: '123' },
  admin: { id: 3, name: 'Abdul Karim', email: 'admin@edumatrix.com', role: 'admin', password: '123' },
};

function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value;
  const pass = document.getElementById('loginPassword').value;
  const role = document.getElementById('loginRole').value;
  const user = demoUsers[role];
  if (user && email === user.email && pass === user.password) {
    loginUser(user);
  } else {
    // Allow any login for demo
    const name = email.split('@')[0];
    loginUser({ id: Date.now(), name, email, role, password: pass });
  }
}

function handleSignup(e) {
  e.preventDefault();
  const name = document.getElementById('signupName').value;
  const email = document.getElementById('signupEmail').value;
  const role = document.getElementById('signupRole').value;
  const user = { id: Date.now(), name, email, role, password: '123' };
  loginUser(user);
}

function loginUser(user) {
  localStorage.setItem('edumatrix_user', JSON.stringify(user));
  closeAuthModal();
  // Check if there's a pending purchase
  if (pendingPurchase) {
    const pp = pendingPurchase;
    pendingPurchase = null;
    openBkashModal(pp.type, pp.id, pp.title, pp.price);
    return;
  }
  showDashboard(user.role);
  renderDashboard(user);
  renderLandingCourses();
  updateCartBadge();
}

function handleLogout() {
  localStorage.removeItem('edumatrix_user');
  hideAllDashboards();
  document.getElementById('landingPage').style.display = 'block';
  document.querySelector('.navbar').style.display = 'flex';
}

function getCurrentUser() {
  const d = localStorage.getItem('edumatrix_user');
  return d ? JSON.parse(d) : null;
}

// ================================================================
// DASHBOARD CONTROLLER
// ================================================================
function showDashboard(role) {
  document.getElementById('landingPage').style.display = 'none';
  document.querySelector('.navbar').style.display = 'none';
  hideAllDashboards();
  const map = { student: 'studentDashboard', teacher: 'teacherDashboard', admin: 'adminDashboard' };
  document.getElementById(map[role]).style.display = 'flex';
}

function hideAllDashboards() {
  ['studentDashboard', 'teacherDashboard', 'adminDashboard'].forEach(id => document.getElementById(id).style.display = 'none');
}

function toggleSidebar() {
  document.querySelector('.dash-sidebar')?.classList.toggle('open');
}

function switchDashTab(role, tab) {
  // Update active nav
  document.querySelectorAll(`#${role}Dashboard .dash-nav-item`).forEach(i => i.classList.remove('active'));
  document.querySelector(`#${role}Dashboard .dash-nav-item[onclick*="'${tab}'"]`)?.classList.add('active');
  // Close sidebar on mobile
  document.querySelector('.dash-sidebar')?.classList.remove('open');
  const user = getCurrentUser();
  if (user) renderDashboard(user, tab);
}

// ================================================================
// RENDER DASHBOARD
// ================================================================
function renderDashboard(user, activeTab) {
  if (user.role === 'student') renderStudentDashboard(user, activeTab);
  else if (user.role === 'teacher') renderTeacherDashboard(user, activeTab);
  else if (user.role === 'admin') renderAdminDashboard(user, activeTab);
}

// ==================== STUDENT DASHBOARD ====================
function renderStudentDashboard(user, tab = 'overview') {
  document.getElementById('studentNameDisplay').textContent = user.name;
  document.getElementById('dashTitle').textContent = `Student - ${tab.charAt(0).toUpperCase() + tab.slice(1)}`;
  const content = document.getElementById('studentContent');
  const map = { overview: renderStudentOverview, mycourses: renderStudentCourses, library: renderStudentLibrary, purchases: renderStudentPurchases, videos: renderStudentVideos, report: renderStudentReport, profile: renderStudentProfile };
  if (map[tab]) map[tab](user, content); else renderStudentOverview(user, content);
}

function renderStudentOverview(user, el) {
  el.innerHTML = `
    <div class="dash-stats">
      <div class="dash-stat-card"><div class="icon">&#128218;</div><div class="num">4</div><div class="label">Enrolled Courses</div></div>
      <div class="dash-stat-card"><div class="icon">&#128214;</div><div class="num">3</div><div class="label">Books Purchased</div></div>
      <div class="dash-stat-card"><div class="icon">&#127919;</div><div class="num">65%</div><div class="label">Avg Progress</div></div>
      <div class="dash-stat-card"><div class="icon">&#9989;</div><div class="num">2</div><div class="label">Completed</div></div>
    </div>
    <div class="dash-stat-card" style="padding:1.5rem;margin-bottom:1rem">
      <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:0.8rem">&#128200; Your Learning Progress</h3>
      <div style="display:flex;flex-direction:column;gap:0.8rem">
        <div><div style="display:flex;justify-content:space-between;font-size:0.85rem;margin-bottom:0.3rem"><span>Data Structures & Algorithms</span><span>100%</span></div><div style="height:6px;background:rgba(255,255,255,0.1);border-radius:3px"><div style="width:100%;height:100%;background:var(--gradient-1);border-radius:3px"></div></div></div>
        <div><div style="display:flex;justify-content:space-between;font-size:0.85rem;margin-bottom:0.3rem"><span>Web Development Bootcamp</span><span>65%</span></div><div style="height:6px;background:rgba(255,255,255,0.1);border-radius:3px"><div style="width:65%;height:100%;background:var(--gradient-2);border-radius:3px"></div></div></div>
        <div><div style="display:flex;justify-content:space-between;font-size:0.85rem;margin-bottom:0.3rem"><span>Python Programming</span><span>30%</span></div><div style="height:6px;background:rgba(255,255,255,0.1);border-radius:3px"><div style="width:30%;height:100%;background:var(--gradient-1);border-radius:3px"></div></div></div>
        <div><div style="display:flex;justify-content:space-between;font-size:0.85rem;margin-bottom:0.3rem"><span>DBMS</span><span>80%</span></div><div style="height:6px;background:rgba(255,255,255,0.1);border-radius:3px"><div style="width:80%;height:100%;background:var(--gradient-2);border-radius:3px"></div></div></div>
      </div>
    </div>
    <div class="dash-stat-card" style="padding:1.5rem">
      <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:0.8rem">&#128195; Recent Activity</h3>
      <div style="display:flex;flex-direction:column;gap:0.6rem;font-size:0.85rem;color:var(--text-muted)">
        <div>&#8226; Watched "Arrays & Linked Lists" in DSA course</div>
        <div>&#8226; Purchased "Clean Code" from Library</div>
        <div>&#8226; Completed "Python Basics" module</div>
        <div>&#8226; Submitted DBMS assignment</div>
        <div>&#8226; Enrolled in Web Development Bootcamp</div>
      </div>
    </div>`;
}

function renderStudentCourses(user, el) {
  el.innerHTML = `
    <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:1rem">&#128218; My Enrolled Courses</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:1rem">
      ${coursesData.slice(0,4).map(c => `
        <div class="course-card">
          <div class="course-img" style="background:linear-gradient(135deg,${c.color});height:100px"><span class="course-badge">${c.badge}</span></div>
          <div class="course-info">
            <h3>${c.title}</h3><p>${c.desc}</p>
            <div class="course-footer"><span class="course-price">${c.price}</span><button class="btn btn-sm btn-primary" onclick="openVideoPlayer(${c.id},'${c.title}')">&#9654; Watch</button></div>
          </div>
        </div>`).join('')}
    </div>`;
}

function renderStudentLibrary(user, el) {
  el.innerHTML = `
    <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:1rem">&#128218; Library - Buy Books</h3>
    <div style="display:flex;gap:0.8rem;margin-bottom:1rem;flex-wrap:wrap">
      <input type="text" id="dashBookSearch" placeholder="Search books..." style="flex:1;min-width:200px;padding:0.6rem 0.8rem;border-radius:8px;border:1px solid var(--glass-border);background:var(--card-bg);color:var(--text);outline:none" oninput="dashFilterBooks()">
      <select id="dashBookCat" style="padding:0.6rem;border-radius:8px;border:1px solid var(--glass-border);background:var(--card-bg);color:var(--text);outline:none" onchange="dashFilterBooks()">
        <option value="all">All</option>
        <option>Computer Science</option><option>Mathematics</option><option>Physics</option><option>Engineering</option><option>Business</option>
      </select>
    </div>
    <div class="books-grid" id="dashBooksContainer"></div>`;
  dashFilterBooks();
}

function dashFilterBooks() {
  const s = document.getElementById('dashBookSearch')?.value.toLowerCase() || '';
  const cat = document.getElementById('dashBookCat')?.value || 'all';
  let f = booksData.filter(b => (b.title.toLowerCase().includes(s) || b.author.toLowerCase().includes(s)) && (cat === 'all' || b.category === cat));
  const container = document.getElementById('dashBooksContainer');
  if (container) container.innerHTML = f.map(b => `
    <div class="book-card">
      <div class="book-cover" style="background:linear-gradient(135deg,${b.cover},${b.cover}aa)">${b.emoji}</div>
      <h4>${b.title}</h4>
      <p class="book-author">by ${b.author}</p>
      <span class="book-category">${b.category}</span>
      <div style="color:#ffd700;font-size:0.8rem;margin:0.3rem 0">${'★'.repeat(Math.floor(b.rating))} ${b.rating}</div>
      <div style="display:flex;justify-content:space-between;align-items:center"><span style="font-family:'Orbitron',sans-serif;font-weight:700;color:var(--secondary)">৳${b.price}</span><button class="btn btn-sm btn-primary" onclick="handleBuy(${b.id},'${b.title.replace(/'/g,"\\'")}',${b.price})">Buy</button></div>
    </div>`).join('');
}

function renderStudentPurchases(user, el) {
  const purchases = getPurchases();
  const booksCount = purchases.filter(p => p.type === 'book').length;
  const coursesCount = purchases.filter(p => p.type === 'course').length;
  el.innerHTML = `
    <div class="dash-stats">
      <div class="dash-stat-card"><div class="icon">&#128230;</div><div class="num">${purchases.length}</div><div class="label">Total Purchases</div></div>
      <div class="dash-stat-card"><div class="icon">&#128214;</div><div class="num">${booksCount}</div><div class="label">Books Bought</div></div>
      <div class="dash-stat-card"><div class="icon">&#127891;</div><div class="num">${coursesCount}</div><div class="label">Courses Enrolled</div></div>
      <div class="dash-stat-card"><div class="icon">&#128176;</div><div class="num">৳${purchases.reduce((s,p) => s + (p.price || 0), 0).toLocaleString()}</div><div class="label">Total Spent</div></div>
    </div>
    <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:1rem">&#128230; My Purchases</h3>
    ${purchases.length === 0 ? '<p style="color:var(--text-muted);text-align:center;padding:2rem">No purchases yet. Browse the Library or Courses to buy!</p>' : `
    <div style="display:flex;flex-direction:column;gap:0.8rem">
      ${[...purchases].reverse().map(p => `
        <div class="purchase-card">
          <div class="purchase-icon ${p.type}">${p.type === 'book' ? '&#128214;' : '&#127891;'}</div>
          <div class="purchase-info">
            <h4>${p.title}</h4>
            <p>${p.type === 'book' ? 'Digital Book' : 'Online Course'}</p>
            <div class="purchase-meta">
              <span class="purchase-trx">TrxID: ${p.trxID}</span>
              <span class="purchase-date">${p.date}</span>
              <span style="font-family:'Orbitron',sans-serif;font-size:0.8rem;color:var(--secondary)">${p.price === 0 ? 'Free' : '৳' + p.price}</span>
            </div>
          </div>
        </div>`).join('')}
    </div>`}`;
}

function renderStudentVideos(user, el) {
  el.innerHTML = `
    <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:1rem">&#127909; Course Videos</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:1rem">
      ${[
        { course: 'DSA', title: 'Arrays & Linked Lists', dur: '15:30' },
        { course: 'DSA', title: 'Stacks & Queues', dur: '12:45' },
        { course: 'Web Dev', title: 'HTML & CSS Basics', dur: '20:10' },
        { course: 'Python', title: 'Variables & Data Types', dur: '18:00' },
        { course: 'DBMS', title: 'SQL Queries', dur: '22:30' },
        { course: 'DSA', title: 'Trees & Graphs', dur: '25:00' },
      ].map(v => `
        <div class="dash-stat-card" style="cursor:pointer" onclick="openVideoPlayer(1,'${v.title}')">
          <div style="display:flex;align-items:center;gap:1rem">
            <div style="width:80px;height:50px;background:linear-gradient(135deg,#ff3366,#a29bfe);border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:1.5rem">&#9654;</div>
            <div><div style="font-weight:600;font-size:0.9rem">${v.title}</div><div style="font-size:0.75rem;color:var(--text-muted)">${v.course} &bull; ${v.dur}</div></div>
          </div>
        </div>`).join('')}
    </div>`;
}

function renderStudentReport(user, el) {
  el.innerHTML = `
    <div class="dash-form">
      <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:1rem">&#128196; Report an Issue</h3>
      <form onsubmit="submitReport(event)">
        <div class="form-group"><label>Subject</label><input type="text" id="reportSubject" placeholder="e.g., Video not loading" required></div>
        <div class="form-group"><label>Category</label><select id="reportCategory"><option>Technical Issue</option><option>Course Content</option><option>Payment Problem</option><option>Account Issue</option><option>Other</option></select></div>
        <div class="form-group"><label>Description</label><textarea id="reportDesc" rows="4" placeholder="Describe your issue in detail..." required></textarea></div>
        <button type="submit" class="btn btn-primary">Submit Report</button>
      </form>
    </div>`;
}

function submitReport(e) {
  e.preventDefault();
  alert('✅ Report submitted successfully! Our team will review it within 24 hours.');
  e.target.reset();
}

function renderStudentProfile(user, el) {
  el.innerHTML = `
    <div class="dash-stat-card" style="padding:2rem;max-width:500px">
      <div style="width:80px;height:80px;background:var(--gradient-1);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:2rem;font-weight:700;margin-bottom:1rem">${user.name.charAt(0)}</div>
      <h3 style="font-family:'Rajdhani',sans-serif;font-size:1.3rem">${user.name}</h3>
      <p style="color:var(--text-muted);margin-bottom:1rem">${user.email}</p>
      <div class="badge badge-student" style="margin-bottom:1rem;display:inline-block">Student</div>
      <div style="display:flex;flex-direction:column;gap:0.5rem;font-size:0.85rem;color:var(--text-muted)">
        <div><strong style="color:var(--text)">Joined:</strong> January 2026</div>
        <div><strong style="color:var(--text)">Courses:</strong> 4 Enrolled</div>
        <div><strong style="color:var(--text)">Books:</strong> 3 Purchased</div>
      </div>
    </div>`;
}

// ==================== TEACHER DASHBOARD ====================
async function renderTeacherDashboard(user, tab = 'overview') {
  document.getElementById('teacherNameDisplay').textContent = user.name;
  document.getElementById('teacherDashTitle').textContent = `Teacher - ${tab.charAt(0).toUpperCase() + tab.slice(1)}`;
  const content = document.getElementById('teacherContent');
  if (!teacherLoaded) await loadTeacherCourses();
  const map = { overview: renderTeacherOverview, courses: renderTeacherCourses, create: renderTeacherCreate, upload: renderTeacherUpload, wallet: renderTeacherWallet, students: renderTeacherStudents, profile: renderTeacherProfile };
  if (map[tab]) map[tab](user, content); else renderTeacherOverview(user, content);
}

let teacherCourses = []; // Will be loaded from API + localStorage
let teacherLoaded = false;

async function loadTeacherCourses() {
  // Load from localStorage first (fast)
  teacherCourses = getLocalData('teacher_courses', [
    { id: 1, title: 'Data Structures & Algorithms', desc: 'Master arrays, trees, graphs & sorting', category: 'Computer Science', price: 0, difficulty: 'Intermediate', students: 45, revenue: 0, status: 'Published', videos: [
      { id: 101, title: 'Arrays & Linked Lists', url: 'https://youtube.com/watch?v=example1', duration: '15:30' },
      { id: 102, title: 'Stacks & Queues', url: 'https://youtube.com/watch?v=example2', duration: '12:45' },
      { id: 103, title: 'Trees & Graphs', url: 'https://youtube.com/watch?v=example3', duration: '25:00' },
    ]},
    { id: 2, title: 'Machine Learning Fundamentals', desc: 'Learn ML from scratch with Python', category: 'Computer Science', price: 499, difficulty: 'Advanced', students: 32, revenue: 15968, status: 'Published', videos: [
      { id: 201, title: 'Introduction to ML', url: 'https://youtube.com/watch?v=example4', duration: '18:20' },
      { id: 202, title: 'Linear Regression', url: 'https://youtube.com/watch?v=example5', duration: '20:10' },
    ]},
    { id: 3, title: 'Advanced SQL', desc: 'Complex queries, subqueries & performance tuning', category: 'Computer Science', price: 299, difficulty: 'Advanced', students: 28, revenue: 8372, status: 'Published', videos: [] },
    { id: 4, title: 'Python Programming', desc: 'Learn Python from scratch', category: 'Computer Science', price: 0, difficulty: 'Beginner', students: 23, revenue: 0, status: 'Draft', videos: [] },
  ]);

  // Try to load from API and merge
  const apiCourses = await apiGet('/courses?teacher_id=' + (getCurrentUser()?.id || 0));
  if (apiCourses && apiCourses.length > 0) {
    apiCourses.forEach(apiC => {
      const exists = teacherCourses.find(tc => tc.id === 'db_' + apiC.id);
      if (!exists) {
        teacherCourses.push({
          id: 'db_' + apiC.id,
          dbId: apiC.id,
          title: apiC.title,
          desc: apiC.description || '',
          category: apiC.category_name || 'General',
          price: apiC.price || 0,
          difficulty: apiC.difficulty || 'Beginner',
          students: 0,
          revenue: 0,
          status: apiC.status === 'published' ? 'Published' : 'Draft',
          videos: apiC.videos || [],
          isFromDB: true
        });
      }
    });
  }

  // Save merged data
  saveTeacherCourses();
  teacherLoaded = true;
}

function saveTeacherCourses() {
  setLocalData('teacher_courses', teacherCourses);
  // Also update landing page if visible
  if (document.getElementById('coursesGrid')) renderLandingCourses();
}

function renderTeacherOverview(user, el) {
  const totalStudents = teacherCourses.reduce((s, c) => s + c.students, 0);
  const totalRevenue = teacherCourses.reduce((s, c) => s + c.revenue, 0);
  const totalVideos = teacherCourses.reduce((s, c) => s + c.videos.length, 0);
  el.innerHTML = `
    <div class="dash-stats">
      <div class="dash-stat-card"><div class="icon">&#128218;</div><div class="num">${teacherCourses.length}</div><div class="label">My Courses</div></div>
      <div class="dash-stat-card"><div class="icon">&#128101;</div><div class="num">${totalStudents}</div><div class="label">Total Students</div></div>
      <div class="dash-stat-card"><div class="icon">&#128176;</div><div class="num">৳${totalRevenue.toLocaleString()}</div><div class="label">Total Earnings</div></div>
      <div class="dash-stat-card"><div class="icon">&#127909;</div><div class="num">${totalVideos}</div><div class="label">Total Videos</div></div>
    </div>
    <div class="dash-stat-card" style="padding:1.5rem;margin-bottom:1rem">
      <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:0.8rem">&#128200; Course Performance</h3>
      <table class="dash-table">
        <tr><th>Course</th><th>Students</th><th>Videos</th><th>Revenue</th></tr>
        ${teacherCourses.map(c => `<tr><td>${c.title}</td><td>${c.students}</td><td>${c.videos.length}</td><td>৳${c.revenue.toLocaleString()}</td></tr>`).join('')}
      </table>
    </div>
    <div style="display:flex;gap:0.8rem">
      <button class="btn btn-primary" onclick="switchDashTab('teacher','create')">&#10133; Create Course</button>
      <button class="btn btn-outline" onclick="switchDashTab('teacher','upload')">&#128249; Add Video</button>
    </div>`;
}

function renderTeacherCourses(user, el) {
  el.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
      <h3 style="font-family:'Rajdhani',sans-serif">&#128218; My Courses</h3>
      <button class="btn btn-sm btn-primary" onclick="switchDashTab('teacher','create')">+ New Course</button>
    </div>
    ${teacherCourses.length === 0 ? '<p style="color:var(--text-muted)">No courses yet. Click "+ New Course" to create one!</p>' : `
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(350px,1fr));gap:1rem">
      ${teacherCourses.map(c => `
        <div class="dash-stat-card" style="padding:1.2rem">
          <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:0.5rem">
            <h4 style="font-family:'Rajdhani',sans-serif;font-size:1.1rem">${c.title}</h4>
            <span class="status ${c.status === 'Published' ? 'status-active' : 'status-pending'}">${c.status}</span>
          </div>
          <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:0.5rem">${c.desc || ''}</p>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.8rem">
            <span>&#128101; ${c.students} students</span> &bull;
            <span>&#127909; ${c.videos.length} videos</span> &bull;
            <span>${c.difficulty}</span>
          </div>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap">
            <button class="btn btn-sm btn-primary" onclick="manageCourseVideos(${c.id})">&#127909; Manage Videos</button>
            <button class="btn btn-sm btn-success" onclick="uploadToCourse(${c.id})">&#10133; Add Lesson</button>
            <button class="btn btn-sm btn-danger" onclick="removeTeacherCourse(${c.id})">Remove</button>
          </div>
        </div>`).join('')}
    </div>`}
    ${teacherCourses.length > 0 ? `
    <div style="margin-top:1rem">
      <table class="dash-table">
        <tr><th>Course</th><th>Students</th><th>Videos</th><th>Revenue</th><th>Status</th><th>Actions</th></tr>
        ${teacherCourses.map(c => `
          <tr>
            <td>${c.title}</td>
            <td>${c.students}</td>
            <td>${c.videos.length}</td>
            <td>৳${c.revenue.toLocaleString()}</td>
            <td><span class="status ${c.status === 'Published' ? 'status-active' : 'status-pending'}">${c.status}</span></td>
            <td>
              <button class="btn btn-sm btn-primary" onclick="uploadToCourse(${c.id})">+ Video</button>
              <button class="btn btn-sm btn-danger" onclick="removeTeacherCourse(${c.id})">Delete</button>
            </td>
          </tr>`).join('')}
      </table>
    </div>` : ''}`;
}

function manageCourseVideos(courseId) {
  const course = teacherCourses.find(c => c.id === courseId);
  if (!course) return;
  const user = getCurrentUser();
  if (!user) return;
  const content = document.getElementById('teacherContent');
  content.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
      <h3 style="font-family:'Rajdhani',sans-serif">&#127909; Videos for: ${course.title}</h3>
      <div>
        <button class="btn btn-sm btn-primary" onclick="uploadToCourse(${course.id})">+ Add Video</button>
        <button class="btn btn-sm btn-outline" onclick="switchDashTab('teacher','courses')">&#8592; Back</button>
      </div>
    </div>
    ${course.videos.length === 0 ? '<p style="color:var(--text-muted);padding:2rem;text-align:center">No videos yet. Click "+ Add Video" to add your first lesson!</p>' : `
    <table class="dash-table">
      <tr><th>#</th><th>Lesson Title</th><th>Duration</th><th>URL</th><th>Action</th></tr>
      ${course.videos.map((v, i) => `
        <tr>
          <td>${i + 1}</td>
          <td>${v.title}</td>
          <td>${v.duration}</td>
          <td style="font-size:0.75rem;max-width:200px;overflow:hidden;text-overflow:ellipsis">${v.url}</td>
          <td><button class="btn btn-sm btn-danger" onclick="removeVideo(${course.id}, ${v.id})">Remove</button></td>
        </tr>`).join('')}
    </table>`}`;
}

async function removeTeacherCourse(id) {
  if (!confirm('Remove this course and all its videos?')) return;
  const course = teacherCourses.find(c => c.id === id);
  if (course?.isFromDB && course?.dbId) {
    await apiDelete('/courses/' + course.dbId);
  }
  teacherCourses = teacherCourses.filter(c => c.id !== id);
  saveTeacherCourses();
  const user = getCurrentUser();
  if (user) renderTeacherCourses(user, document.getElementById('teacherContent'));
}

async function removeVideo(courseId, videoId) {
  if (!confirm('Remove this video?')) return;
  const course = teacherCourses.find(c => c.id === courseId);
  if (!course) return;
  if (typeof videoId === 'number' && videoId > 10000) {
    await apiDelete('/videos/' + videoId);
  }
  course.videos = course.videos.filter(v => v.id !== videoId);
  saveTeacherCourses();
  const user = getCurrentUser();
  if (user) manageCourseVideos(courseId);
}

function renderTeacherCreate(user, el) {
  el.innerHTML = `
    <div class="dash-form">
      <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:1rem">&#10133; Create New Course</h3>
      <form onsubmit="createCourse(event)">
        <div class="form-group"><label>Course Title</label><input type="text" id="courseTitle" placeholder="e.g., Advanced React" required></div>
        <div class="form-group"><label>Description</label><textarea id="courseDesc" rows="3" placeholder="Course description" required></textarea></div>
        <div class="form-group"><label>Category</label><select id="courseCat"><option>Computer Science</option><option>Mathematics</option><option>Physics</option><option>Engineering</option><option>Business</option></select></div>
        <div class="form-group"><label>Price (৳)</label><input type="number" id="coursePrice" placeholder="0 = Free" min="0" value="0"></div>
        <div class="form-group"><label>Difficulty</label><select id="courseDiff"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></div>
        <div style="display:flex;gap:0.8rem">
          <button type="submit" class="btn btn-primary">Create Course</button>
          <button type="button" class="btn btn-outline" onclick="switchDashTab('teacher','courses')">Cancel</button>
        </div>
      </form>
    </div>`;
}

async function createCourse(e) {
  e.preventDefault();
  const title = document.getElementById('courseTitle').value;
  const desc = document.getElementById('courseDesc').value;
  const cat = document.getElementById('courseCat').value;
  const price = parseInt(document.getElementById('coursePrice').value) || 0;
  const diff = document.getElementById('courseDiff').value;
  const user = getCurrentUser();

  // Generate new course object
  const newCourse = { id: Date.now(), title, desc, category: cat, price, difficulty: diff, students: 0, revenue: 0, status: 'Draft', videos: [] };

  // Try to save to API (database)
  if (apiAvailable && user) {
    const catMap = { 'Computer Science': 1, 'Mathematics': 2, 'Physics': 3, 'Engineering': 4, 'Business': 5 };
    const result = await apiPost('/courses', {
      title,
      description: desc,
      instructor_id: user.id || 2,
      price,
      category_id: catMap[cat] || 1,
      difficulty: diff.toLowerCase()
    });
    if (result.success && result.data?.id) {
      newCourse.id = 'db_' + result.data.id;
      newCourse.dbId = result.data.id;
      newCourse.isFromDB = true;
    }
  }

  teacherCourses.push(newCourse);
  saveTeacherCourses();
  alert(`✅ "${title}" created! Now add video lessons.`);
  manageCourseVideos(newCourse.id);
}

function uploadToCourse(courseId) {
  const course = teacherCourses.find(c => c.id === courseId);
  if (!course) { switchDashTab('teacher','upload'); return; }
  const user = getCurrentUser();
  if (!user) return;
  const content = document.getElementById('teacherContent');
  content.innerHTML = `
    <div class="dash-form">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
        <h3 style="font-family:'Rajdhani',sans-serif">&#128249; Add Lesson to: ${course.title}</h3>
        <button class="btn btn-sm btn-outline" onclick="manageCourseVideos(${course.id})">&#8592; Back</button>
      </div>
      <form onsubmit="uploadVideoToCourse(event, ${course.id})">
        <div class="form-group"><label>Lesson Title</label><input type="text" id="videoTitle" placeholder="e.g., Introduction to Arrays" required></div>
        <div class="form-group"><label>Video URL (YouTube)</label><input type="url" id="videoUrl" placeholder="https://youtube.com/watch?v=..." required></div>
        <div class="form-group"><label>Duration (minutes)</label><input type="number" id="videoDuration" placeholder="15" min="1" value="10" required></div>
        <div style="display:flex;gap:0.8rem">
          <button type="submit" class="btn btn-primary">Upload Video</button>
          <button type="button" class="btn btn-outline" onclick="manageCourseVideos(${course.id})">Cancel</button>
        </div>
      </form>
    </div>
    <div style="margin-top:1rem">
      <h4 style="font-family:'Rajdhani',sans-serif;margin-bottom:0.5rem">Current Lessons (${course.videos.length})</h4>
      ${course.videos.length === 0 ? '<p style="color:var(--text-muted);font-size:0.85rem">No lessons yet</p>' : `
      <table class="dash-table">
        <tr><th>Lesson</th><th>Duration</th><th>Action</th></tr>
        ${course.videos.map(v => `<tr><td>${v.title}</td><td>${v.duration}</td><td><button class="btn btn-sm btn-danger" onclick="removeVideo(${course.id},${v.id})">Remove</button></td></tr>`).join('')}
      </table>`}
    </div>`;
}

async function uploadVideoToCourse(e, courseId) {
  e.preventDefault();
  const course = teacherCourses.find(c => c.id === courseId);
  if (!course) return;
  const title = document.getElementById('videoTitle').value;
  const url = document.getElementById('videoUrl').value;
  const dur = document.getElementById('videoDuration').value;
  const mins = parseInt(dur) || 10;
  const newVideo = { id: Date.now(), title, url, duration: mins + ':00' };

  // Try to save to API (database)
  if (apiAvailable && course.isFromDB && course.dbId) {
    const result = await apiPost('/videos', {
      course_id: course.dbId,
      title,
      video_url: url,
      duration_min: mins
    });
    if (result.success && result.data?.id) {
      newVideo.id = result.data.id;
    }
  }

  course.videos.push(newVideo);
  saveTeacherCourses();
  alert(`✅ "${title}" added to ${course.title}!`);
  manageCourseVideos(courseId);
}

function renderTeacherUpload(user, el) {
  el.innerHTML = `
    <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:1rem">&#128249; Add Video to Course</h3>
    <p style="color:var(--text-muted);margin-bottom:1rem">Select a course to add a lesson:</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:1rem">
      ${teacherCourses.map(c => `
        <div class="dash-stat-card" style="cursor:pointer" onclick="uploadToCourse(${c.id})">
          <div style="display:flex;align-items:center;gap:1rem">
            <div style="width:50px;height:50px;background:var(--gradient-1);border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:1.5rem">&#127909;</div>
            <div>
              <div style="font-weight:600">${c.title}</div>
              <div style="font-size:0.78rem;color:var(--text-muted)">${c.videos.length} lessons</div>
            </div>
          </div>
        </div>`).join('')}
    </div>
    <h4 style="font-family:'Rajdhani',sans-serif;margin:1.5rem 0 0.5rem">All Uploaded Videos</h4>
    <table class="dash-table">
      <tr><th>Course</th><th>Lesson</th><th>Duration</th><th>Action</th></tr>
      ${teacherCourses.flatMap(c => c.videos.map(v => ({ ...v, courseTitle: c.title, courseId: c.id }))).length === 0 ?
        '<tr><td colspan="4" style="text-align:center;color:var(--text-muted)">No videos uploaded yet</td></tr>' :
        teacherCourses.flatMap(c => c.videos.map(v =>
          `<tr><td>${c.title}</td><td>${v.title}</td><td>${v.duration}</td><td><button class="btn btn-sm btn-danger" onclick="removeVideo(${c.id},${v.id})">Remove</button></td></tr>`
        )).join('')}
    </table>`;}

function renderTeacherWallet(user, el) {
  const totalEarnings = 45600;
  const pendingPayout = 12500;
  el.innerHTML = `
    <div class="dash-stats">
      <div class="dash-stat-card"><div class="icon">&#128176;</div><div class="num">৳${totalEarnings.toLocaleString()}</div><div class="label">Total Earnings</div></div>
      <div class="dash-stat-card"><div class="icon">&#9200;</div><div class="num">৳${pendingPayout.toLocaleString()}</div><div class="label">Pending Payout</div></div>
      <div class="dash-stat-card"><div class="icon">&#128200;</div><div class="num">৳${(totalEarnings - pendingPayout).toLocaleString()}</div><div class="label">Withdrawn</div></div>
    </div>
    <div class="dash-stat-card" style="padding:1.5rem">
      <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:0.8rem">&#128202; Earnings Breakdown</h3>
      <table class="dash-table">
        <tr><th>Course</th><th>Students</th><th>Revenue</th><th>Your Share (70%)</th></tr>
        <tr><td>Machine Learning</td><td>32</td><td>৳15,968</td><td>৳11,178</td></tr>
        <tr><td>Advanced SQL</td><td>28</td><td>৳8,372</td><td>৳5,860</td></tr>
        <tr><td>DSA (Free)</td><td>45</td><td>৳0</td><td>৳0</td></tr>
      </table>
    </div>`;
}

function renderTeacherStudents(user, el) {
  el.innerHTML = `
    <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:1rem">&#128101; My Students</h3>
    <table class="dash-table">
      <tr><th>Name</th><th>Email</th><th>Course</th><th>Progress</th><th>Joined</th></tr>
      <tr><td>Rafiq Hasan</td><td>rafiq@email.com</td><td>DSA</td><td>100%</td><td>Jan 2026</td></tr>
      <tr><td>Taslima Begum</td><td>taslima@email.com</td><td>DSA</td><td>100%</td><td>Jan 2026</td></tr>
      <tr><td>Nusrat Jahan</td><td>nusrat@email.com</td><td>DSA</td><td>80%</td><td>Feb 2026</td></tr>
      <tr><td>Shahidul Islam</td><td>shahidul@email.com</td><td>ML</td><td>45%</td><td>Mar 2026</td></tr>
      <tr><td>Sabina Yasmin</td><td>sabina@email.com</td><td>Python</td><td>95%</td><td>Feb 2026</td></tr>
      <tr><td>Minhaz Uddin</td><td>minhaz@email.com</td><td>SQL</td><td>40%</td><td>Apr 2026</td></tr>
    </table>`;
}

function renderTeacherProfile(user, el) {
  el.innerHTML = `
    <div class="dash-stat-card" style="padding:2rem;max-width:500px">
      <div style="width:80px;height:80px;background:var(--gradient-1);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:2rem;font-weight:700;margin-bottom:1rem">${user.name.charAt(0)}</div>
      <h3 style="font-family:'Rajdhani',sans-serif;font-size:1.3rem">${user.name}</h3>
      <p style="color:var(--text-muted);margin-bottom:1rem">${user.email}</p>
      <div class="badge badge-teacher" style="margin-bottom:1rem;display:inline-block">Teacher</div>
      <div style="display:flex;flex-direction:column;gap:0.5rem;font-size:0.85rem;color:var(--text-muted)">
        <div><strong style="color:var(--text)">Specialization:</strong> Computer Science</div>
        <div><strong style="color:var(--text)">Courses:</strong> 4 Active</div>
        <div><strong style="color:var(--text)">Students:</strong> 128 Total</div>
        <div><strong style="color:var(--text)">Joined:</strong> January 2026</div>
      </div>
    </div>`;
}

// ==================== ADMIN DASHBOARD ====================
function renderAdminDashboard(user, tab = 'overview') {
  document.getElementById('adminNameDisplay').textContent = user.name;
  document.getElementById('adminDashTitle').textContent = `Admin - ${tab.charAt(0).toUpperCase() + tab.slice(1)}`;
  const content = document.getElementById('adminContent');
  const map = { overview: renderAdminOverview, users: renderAdminUsers, courses: renderAdminCourses, books: renderAdminBooks, teachers: renderAdminTeachers, logs: renderAdminLogs, reports: renderAdminReports, settings: renderAdminSettings };
  if (map[tab]) map[tab](user, content); else renderAdminOverview(user, content);
}

function renderAdminOverview(user, el) {
  el.innerHTML = `
    <div class="dash-stats">
      <div class="dash-stat-card"><div class="icon">&#128101;</div><div class="num">1,248</div><div class="label">Total Users</div></div>
      <div class="dash-stat-card"><div class="icon">&#128218;</div><div class="num">156</div><div class="label">Total Courses</div></div>
      <div class="dash-stat-card"><div class="icon">&#128214;</div><div class="num">2,340</div><div class="label">Books in Library</div></div>
      <div class="dash-stat-card"><div class="icon">&#128176;</div><div class="num">৳2.4L</div><div class="label">Total Revenue</div></div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
      <div class="dash-stat-card" style="padding:1.5rem">
        <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:0.8rem">&#128200; Platform Overview</h3>
        <div style="display:flex;flex-direction:column;gap:0.6rem;font-size:0.85rem">
          <div style="display:flex;justify-content:space-between"><span>Students</span><span style="color:var(--secondary)">1,024 (82%)</span></div>
          <div style="display:flex;justify-content:space-between"><span>Teachers</span><span style="color:var(--primary)">48 (4%)</span></div>
          <div style="display:flex;justify-content:space-between"><span>Admins</span><span style="color:var(--accent)">6 (0.5%)</span></div>
          <div style="display:flex;justify-content:space-between"><span>Active Today</span><span>342 users</span></div>
        </div>
      </div>
      <div class="dash-stat-card" style="padding:1.5rem">
        <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:0.8rem">&#128200; Quick Actions</h3>
        <div style="display:flex;flex-direction:column;gap:0.5rem">
          <button class="btn btn-sm btn-primary btn-full" onclick="switchDashTab('admin','users')">Manage Users</button>
          <button class="btn btn-sm btn-primary btn-full" onclick="switchDashTab('admin','courses')">Manage Courses</button>
          <button class="btn btn-sm btn-primary btn-full" onclick="switchDashTab('admin','books')">Manage Books</button>
          <button class="btn btn-sm btn-primary btn-full" onclick="switchDashTab('admin','logs')">View Login Logs</button>
        </div>
      </div>
    </div>`;
}

let adminUsers = [
  { id: 1, name: 'Rafiq Hasan', email: 'rafiq@email.com', role: 'student', status: 'Active', joined: 'Jan 2026' },
  { id: 2, name: 'Taslima Begum', email: 'taslima@email.com', role: 'student', status: 'Active', joined: 'Jan 2026' },
  { id: 3, name: 'Prof. Dr. Kamal Hossain', email: 'kamal@email.com', role: 'teacher', status: 'Active', joined: 'Dec 2025' },
  { id: 4, name: 'Dr. Farhana Rahman', email: 'farhana@email.com', role: 'teacher', status: 'Active', joined: 'Jan 2026' },
  { id: 5, name: 'Shahidul Islam', email: 'shahidul@email.com', role: 'student', status: 'Blocked', joined: 'Feb 2026' },
  { id: 6, name: 'Nusrat Jahan', email: 'nusrat@email.com', role: 'student', status: 'Active', joined: 'Feb 2026' },
  { id: 7, name: 'Ms. Shirin Akter', email: 'shirin@email.com', role: 'teacher', status: 'Pending', joined: 'Mar 2026' },
  { id: 8, name: 'Minhaz Uddin', email: 'minhaz@email.com', role: 'student', status: 'Active', joined: 'Mar 2026' },
  { id: 9, name: 'Prof. Abdul Malek', email: 'malek@email.com', role: 'teacher', status: 'Active', joined: 'Nov 2025' },
  { id: 10, name: 'Sabina Yasmin', email: 'sabina@email.com', role: 'student', status: 'Active', joined: 'Feb 2026' },
];

function renderAdminUsers(user, el) {
  el.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
      <h3 style="font-family:'Rajdhani',sans-serif">&#128101; User Management</h3>
      <button class="btn btn-sm btn-primary" onclick="addAdminUser()">+ Add User</button>
    </div>
    <table class="dash-table">
      <tr><th>ID</th><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th><th>Action</th></tr>
      ${adminUsers.map(u => `
        <tr>
          <td>${u.id}</td>
          <td>${u.name}</td>
          <td>${u.email}</td>
          <td><span class="badge ${u.role === 'student' ? 'badge-student' : u.role === 'teacher' ? 'badge-teacher' : 'badge-admin'}">${u.role}</span></td>
          <td><span class="status ${u.status === 'Active' ? 'status-active' : u.status === 'Pending' ? 'status-pending' : 'status-blocked'}">${u.status}</span></td>
          <td>${u.joined}</td>
          <td>
            <button class="btn btn-sm ${u.status === 'Active' ? 'btn-danger' : 'btn-success'}" onclick="toggleUserStatus(${u.id})">${u.status === 'Active' ? 'Block' : 'Activate'}</button>
            <button class="btn btn-sm btn-danger" onclick="removeAdminUser(${u.id})">Delete</button>
          </td>
        </tr>`).join('')}
    </table>`;
}

function toggleUserStatus(id) {
  const u = adminUsers.find(x => x.id === id);
  if (u) { u.status = u.status === 'Active' ? 'Blocked' : 'Active'; const user = getCurrentUser(); if (user) renderAdminUsers(user, document.getElementById('adminContent')); }
}

function removeAdminUser(id) {
  if (confirm('Delete this user?')) { adminUsers = adminUsers.filter(u => u.id !== id); const user = getCurrentUser(); if (user) renderAdminUsers(user, document.getElementById('adminContent')); }
}

function addAdminUser() {
  const name = prompt('Enter user name:');
  if (name) {
    adminUsers.push({ id: Date.now(), name, email: name.toLowerCase().replace(/\s/g,'.')+'@email.com', role: 'student', status: 'Active', joined: new Date().toLocaleString('en-US',{month:'short',year:'numeric'}) });
    const user = getCurrentUser(); if (user) renderAdminUsers(user, document.getElementById('adminContent'));
  }
}

function renderAdminCourses(user, el) {
  el.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
      <h3 style="font-family:'Rajdhani',sans-serif">&#128218; Course Management</h3>
      <button class="btn btn-sm btn-primary" onclick="switchDashTab('admin','settings')">+ Add Course</button>
    </div>
    <table class="dash-table">
      <tr><th>ID</th><th>Title</th><th>Instructor</th><th>Students</th><th>Price</th><th>Status</th><th>Action</th></tr>
      ${coursesData.map(c => `
        <tr>
          <td>${c.id}</td>
          <td>${c.title}</td>
          <td>${c.instructor}</td>
          <td>${Math.floor(Math.random()*50+10)}</td>
          <td>${c.price}</td>
          <td><span class="status status-active">Published</span></td>
          <td><button class="btn btn-sm btn-danger" onclick="alert('Course removed')">Remove</button></td>
        </tr>`).join('')}
    </table>`;
}

function renderAdminBooks(user, el) {
  el.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem">
      <h3 style="font-family:'Rajdhani',sans-serif">&#128214; Book Management</h3>
      <button class="btn btn-sm btn-primary" onclick="addAdminBook()">+ Add Book</button>
    </div>
    <table class="dash-table">
      <tr><th>ID</th><th>Title</th><th>Author</th><th>Price</th><th>Stock</th><th>Action</th></tr>
      ${booksData.slice(0,10).map(b => `
        <tr>
          <td>${b.id}</td>
          <td>${b.title}</td>
          <td>${b.author}</td>
          <td>৳${b.price}</td>
          <td>${Math.floor(Math.random()*20+5)}</td>
          <td><button class="btn btn-sm btn-danger" onclick="alert('Book removed')">Remove</button></td>
        </tr>`).join('')}
    </table>`;
}

function addAdminBook() {
  const title = prompt('Enter book title:');
  if (title) alert(`✅ Book "${title}" added to library!`);
}

function renderAdminTeachers(user, el) {
  const teachers = adminUsers.filter(u => u.role === 'teacher');
  const pending = adminUsers.filter(u => u.role === 'teacher' && u.status === 'Pending');
  el.innerHTML = `
    <div class="dash-stats">
      <div class="dash-stat-card"><div class="num">${teachers.length}</div><div class="label">Total Teachers</div></div>
      <div class="dash-stat-card"><div class="num">${pending.length}</div><div class="label">Pending Applications</div></div>
    </div>
    <table class="dash-table">
      <tr><th>Name</th><th>Email</th><th>Status</th><th>Courses</th><th>Action</th></tr>
      ${teachers.map(t => `
        <tr>
          <td>${t.name}</td>
          <td>${t.email}</td>
          <td><span class="status ${t.status === 'Active' ? 'status-active' : 'status-pending'}">${t.status}</span></td>
          <td>${Math.floor(Math.random()*5+1)}</td>
          <td>
            ${t.status === 'Pending' ? `<button class="btn btn-sm btn-success" onclick="approveTeacher(${t.id})">Approve</button>` : ''}
            <button class="btn btn-sm btn-danger" onclick="removeAdminUser(${t.id})">Remove</button>
          </td>
        </tr>`).join('')}
    </table>`;
}

function approveTeacher(id) {
  const t = adminUsers.find(x => x.id === id);
  if (t) { t.status = 'Active'; const user = getCurrentUser(); if (user) renderAdminTeachers(user, document.getElementById('adminContent')); alert('✅ Teacher approved!'); }
}

const loginLogs = [
  { user: 'Rafiq Hasan', role: 'student', time: '2026-07-11 10:30 AM', ip: '192.168.1.101', device: 'Chrome / Windows' },
  { user: 'Taslima Begum', role: 'student', time: '2026-07-11 10:15 AM', ip: '192.168.1.102', device: 'Firefox / Mac' },
  { user: 'Prof. Dr. Kamal Hossain', role: 'teacher', time: '2026-07-11 09:45 AM', ip: '192.168.1.103', device: 'Chrome / Windows' },
  { user: 'Dr. Farhana Rahman', role: 'teacher', time: '2026-07-11 09:30 AM', ip: '192.168.1.104', device: 'Safari / iOS' },
  { user: 'Nusrat Jahan', role: 'student', time: '2026-07-11 09:00 AM', ip: '192.168.1.105', device: 'Chrome / Android' },
  { user: 'Abdul Karim', role: 'admin', time: '2026-07-11 08:45 AM', ip: '192.168.1.100', device: 'Chrome / Windows' },
  { user: 'Minhaz Uddin', role: 'student', time: '2026-07-10 11:20 PM', ip: '192.168.1.106', device: 'Edge / Windows' },
  { user: 'Prof. Abdul Malek', role: 'teacher', time: '2026-07-10 10:50 PM', ip: '192.168.1.107', device: 'Chrome / Linux' },
];

function renderAdminLogs(user, el) {
  el.innerHTML = `
    <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:1rem">&#128214; Login & Activity Logs</h3>
    <table class="dash-table">
      <tr><th>User</th><th>Role</th><th>Time</th><th>IP Address</th><th>Device</th></tr>
      ${loginLogs.map(l => `
        <tr>
          <td>${l.user}</td>
          <td><span class="badge ${l.role === 'student' ? 'badge-student' : l.role === 'teacher' ? 'badge-teacher' : 'badge-admin'}">${l.role}</span></td>
          <td>${l.time}</td>
          <td>${l.ip}</td>
          <td>${l.device}</td>
        </tr>`).join('')}
    </table>
    <div style="margin-top:1rem;padding:1rem;background:var(--card-bg);border-radius:12px;border:1px solid var(--glass-border)">
      <h4 style="font-family:'Rajdhani',sans-serif;margin-bottom:0.5rem">&#128200; Login Statistics</h4>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1rem;font-size:0.85rem">
        <div><strong style="color:var(--text)">Today:</strong> 128 logins</div>
        <div><strong style="color:var(--text)">This Week:</strong> 892 logins</div>
        <div><strong style="color:var(--text)">Students:</strong> 74%</div>
        <div><strong style="color:var(--text)">Teachers:</strong> 18%</div>
        <div><strong style="color:var(--text)">Admins:</strong> 8%</div>
      </div>
    </div>`;
}

function renderAdminReports(user, el) {
  el.innerHTML = `
    <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:1rem">&#128200; Platform Reports</h3>
    <div class="dash-stats">
      <div class="dash-stat-card"><div class="icon">&#128176;</div><div class="num">৳2,45,600</div><div class="label">Total Revenue</div></div>
      <div class="dash-stat-card"><div class="icon">&#128101;</div><div class="num">1,248</div><div class="label">Registered Users</div></div>
      <div class="dash-stat-card"><div class="icon">&#128218;</div><div class="num">4,892</div><div class="label">Total Enrollments</div></div>
      <div class="dash-stat-card"><div class="icon">&#128214;</div><div class="num">1,560</div><div class="label">Books Sold</div></div>
    </div>
    <table class="dash-table">
      <tr><th>Metric</th><th>Value</th><th>Change</th></tr>
      <tr><td>New Users (This Month)</td><td>142</td><td style="color:var(--secondary)">+12%</td></tr>
      <tr><td>Course Completions</td><td>856</td><td style="color:var(--secondary)">+8%</td></tr>
      <tr><td>Avg Session Duration</td><td>24 min</td><td style="color:var(--secondary)">+5%</td></tr>
      <tr><td>Books Purchased</td><td>234</td><td style="color:var(--secondary)">+15%</td></tr>
      <tr><td>Revenue This Month</td><td>৳32,450</td><td style="color:var(--secondary)">+10%</td></tr>
    </table>`;
}

function renderAdminSettings(user, el) {
  el.innerHTML = `
    <div class="dash-form" style="max-width:500px">
      <h3 style="font-family:'Rajdhani',sans-serif;margin-bottom:1rem">&#9881; Platform Settings</h3>
      <form onsubmit="saveSettings(event)">
        <div class="form-group"><label>Platform Name</label><input type="text" value="Edumatrix" required></div>
        <div class="form-group"><label>Default Currency</label><select><option>BDT (৳)</option><option>USD ($)</option></select></div>
        <div class="form-group"><label>New User Registration</label><select><option>Open (Anyone can register)</option><option>Admin Approval Required</option></select></div>
        <div class="form-group"><label>Teacher Commission (%)</label><input type="number" value="70" min="0" max="100"></div>
        <div class="form-group"><label>Maintenance Mode</label><select><option>Off</option><option>On</option></select></div>
        <button type="submit" class="btn btn-primary">Save Settings</button>
      </form>
    </div>`;
}

function saveSettings(e) {
  e.preventDefault();
  alert('✅ Settings saved successfully!');
}

// ================================================================
// VIDEO PLAYER
// ================================================================
let videoPlaying = false;
function openVideoPlayer(courseId, title) {
  document.getElementById('videoModal').classList.add('active');
  document.getElementById('videoModalTitle').textContent = title || 'Course Video';
  document.getElementById('videoLessonTitle').textContent = title || 'Lesson Title';
  document.getElementById('videoLessonDesc').textContent = 'This is a simulated video player. In production, actual video content would be streamed here.';
  document.getElementById('videoProgressFill').style.width = '0%';
  document.getElementById('videoTimeDisplay').textContent = '00:00 / 15:30';
  videoPlaying = false;

  const playlist = document.getElementById('playlistItems');
  playlist.innerHTML = `
    <div class="playlist-item active" onclick="selectLesson(this, 'Introduction', 'First lesson covering basics')">1. Introduction</div>
    <div class="playlist-item" onclick="selectLesson(this, 'Core Concepts', 'Main theoretical concepts')">2. Core Concepts</div>
    <div class="playlist-item" onclick="selectLesson(this, 'Practical Examples', 'Hands-on examples')">3. Practical Examples</div>
    <div class="playlist-item" onclick="selectLesson(this, 'Advanced Topics', 'Deep dive into advanced')">4. Advanced Topics</div>
    <div class="playlist-item" onclick="selectLesson(this, 'Summary & Quiz', 'Review and test knowledge')">5. Summary & Quiz</div>`;
}

function selectLesson(el, title, desc) {
  document.querySelectorAll('.playlist-item').forEach(i => i.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('videoLessonTitle').textContent = title;
  document.getElementById('videoLessonDesc').textContent = desc;
  document.getElementById('videoProgressFill').style.width = '0%';
  document.getElementById('videoTimeDisplay').textContent = '00:00 / 15:30';
  videoPlaying = false;
  document.getElementById('playBtn').innerHTML = '&#9654;';
}

function closeVideoModal() { document.getElementById('videoModal').classList.remove('active'); }

function toggleVideoPlay() {
  videoPlaying = !videoPlaying;
  document.getElementById('playBtn').innerHTML = videoPlaying ? '&#10074;&#10074;' : '&#9654;';
  if (videoPlaying) {
    let p = 0;
    const interval = setInterval(() => {
      p += 0.5;
      document.getElementById('videoProgressFill').style.width = p + '%';
      const min = Math.floor(p * 15.5 / 100);
      const sec = Math.floor((p * 15.5 / 100 - min) * 60);
      document.getElementById('videoTimeDisplay').textContent = `${String(min).padStart(2,'0')}:${String(sec).padStart(2,'0')} / 15:30`;
      if (p >= 100 || !videoPlaying) clearInterval(interval);
    }, 500);
  }
}

// ================================================================
// AI CHATBOT
// ================================================================
function toggleChatbot() {
  document.getElementById('chatbotWidget').classList.toggle('active');
  document.getElementById('chatbotFab').classList.toggle('hidden');
}

function addMessage(text, type) {
  const c = document.getElementById('chatMessages');
  const m = document.createElement('div'); m.className = `message ${type}`;
  const t = new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
  m.innerHTML = `<div class="msg-content">${text}</div><span class="msg-time">${t}</span>`;
  c.appendChild(m); c.scrollTop = c.scrollHeight;
}

function sendQuickMsg(t) { document.getElementById('chatInput').value = t; sendMessage(); }

function sendMessage() {
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text) return;
  addMessage(text, 'user');
  input.value = '';
  setTimeout(() => addMessage(getBotResponse(text), 'bot'), 400 + Math.random()*500);
}

function getBotResponse(input) {
  const l = input.toLowerCase();
  if (l.includes('2+2')||l.includes('2 + 2')) return '2 + 2 = 4';
  if (l.includes('5+3')) return '5 + 3 = 8';
  if (l.includes('5x + 3 = 18')||l.includes('5x+3=18')) return 'Solve: 5x + 3 = 18\n1. Subtract 3: 5x = 15\n2. Divide by 5: x = 3';
  if (l.includes('pythagorean')||l.includes('pythagoras')) return '📐 a² + b² = c²\nc = hypotenuse (longest side)\nExample: a=3, b=4 → c = √(9+16) = 5';
  if (l.includes('quadratic')) return '📊 x = [-b ± √(b²-4ac)]/2a\nDiscriminant D = b²-4ac\n• D>0: Two real roots\n• D=0: One root\n• D<0: Complex roots';
  if (l.includes('sin')||l.includes('cos')||l.includes('tan')||l.includes('trig')) return 'sin(θ)=opp/hyp, cos(θ)=adj/hyp, tan(θ)=opp/adj\nsin(0°)=0, sin(30°)=½, sin(45°)=1/√2, sin(60°)=√3/2, sin(90°)=1';
  if (l.includes('derivative')||l.includes('differentiate')) return 'd/dx(xⁿ)=n·xⁿ⁻¹\nd/dx(sin x)=cos x\nd/dx(cos x)=-sin x\nd/dx(eˣ)=eˣ\nd/dx(ln x)=1/x';
  if (l.includes('integrate')||l.includes('integration')) return '∫xⁿ dx = xⁿ⁺¹/(n+1)+C\n∫sin x dx = -cos x+C\n∫cos x dx = sin x+C\n∫eˣ dx = eˣ+C';
  if (l.includes('prime')) return 'Prime: divisible by 1 and itself only\nFirst primes: 2,3,5,7,11,13,17,19,23,29\n2 is the only even prime';
  if (l.includes('mean')||l.includes('average')) return 'Mean = sum/n\nMedian = middle value\nMode = most frequent\nRange = max - min';
  if (l.includes('probability')) return 'P = favorable/total (0 to 1)\nExample: rolling a 6 = 1/6 ≈ 0.167';
  if (l.includes('area')&&l.includes('circle')) return 'A = πr²\nex: r=5 → A=π×25≈78.54';
  if (l.includes('area')&&l.includes('triangle')) return 'A = ½ × base × height\nex: b=6,h=4 → A=12';
  if (l.includes('volume')&&l.includes('sphere')) return 'V = (4/3)πr³';
  if (l.includes('gcd')||l.includes('hcf')) return 'GCD via Euclidean algorithm\nex: GCD(48,18)\n48=2×18+12\n18=1×12+6\n12=2×6+0\nGCD=6';
  if (l.includes('lcm')) return 'LCM(a,b)=a×b/GCD(a,b)\nex: LCM(12,15)=12×15/3=60';
  if (l.includes('book')||l.includes('library')) {
    if (l.includes('math')) return '📚 Math books:\n• Calculus by Stewart (৳749)\n• Linear Algebra by Lay (৳599)\n• Discrete Math by Rosen (৳649)';
    return '📚 Our library has 1000+ books in CS, Math, Physics, Engineering, Business. Browse the Library section!';
  }
  if (l.includes('course')||l.includes('learn')) return '🎓 Courses: DSA (Free), ML (৳499), Web Dev (৳799), Python (Free), DBMS (Free)';
  if (l.includes('hello')||l.includes('hi')||l.includes('hey')) return 'Hello! 👋 I\'m EduBot. Ask me about math, courses, books, or the platform!';
  if (l.includes('who are you')||l.includes('about you')) return 'I\'m EduBot - your AI learning assistant for Edumatrix! I help with math, courses, books & more.';
  if (l.includes('edumatrix')) return 'Edumatrix: Online learning platform with AI assistant, library, role-based dashboards (Student/Teacher/Admin), and video courses.';
  return 'I can help with math problems, course info, books & more! Try asking: "What is 2+2?", "Pythagorean theorem", or "Suggest books"';
}

// ================================================================
// CONTACT FORM
// ================================================================
function handleContact(e) { e.preventDefault(); alert('📧 Message sent! We will get back to you shortly.'); e.target.reset(); }

// ================================================================
// MODAL CLOSE ON CLICK OUTSIDE
// ================================================================
document.addEventListener('click', e => {
  if (e.target === document.getElementById('authModal')) closeAuthModal();
  if (e.target === document.getElementById('videoModal')) closeVideoModal();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeAuthModal(); closeVideoModal(); }
});

// ================================================================
// INIT
// ================================================================
document.addEventListener('DOMContentLoaded', () => {
  initLogo();
  createParticles();
  animateCounters();
  initScrollAnims();
  initNavbar();
  renderLandingCourses();
  renderBooks(booksData);

  // Check if user already logged in
  const user = getCurrentUser();
  if (user) { showDashboard(user.role); renderDashboard(user); }
});
