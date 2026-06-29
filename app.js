/**
 * TASKFLOW — app.js
 * Vanilla ES6+ SPA with JWT auth, task CRUD, profile management, and file uploads.
 */

/* ═══════════════════════════════════════════════════════════════════
   1. CONFIG & STATE
   ═══════════════════════════════════════════════════════════════════ */

const API_BASE = 'https://intern-crud-task-api.onrender.com';

const state = {
  token: localStorage.getItem('tf_token') || null,
  user: null,
  tasks: [],
  filter: 'all',
  searchQuery: '',
  pendingDeleteId: null,
  editingTaskId: null,
  uploadedFileUrl: null,  // URL after successful file upload
  uploadedFileKey: null,  // key for delete
};

const PROFILE_CACHE_KEY = 'tf_profile_cache_v1';
const LAST_PROFILE_KEY = 'tf_profile_last_v1';

/* ═══════════════════════════════════════════════════════════════════
   2. DOM REFERENCES
   ═══════════════════════════════════════════════════════════════════ */

const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

const dom = {
  // Views
  authView:        $('#auth-view'),
  dashboardView:   $('#dashboard-view'),
  globalLoader:    $('#global-loader'),

  // Auth panels
  loginPanel:      $('#login-panel'),
  registerPanel:   $('#register-panel'),

  // Login form
  loginForm:       $('#login-form'),
  loginEmail:      $('#login-email'),
  loginPassword:   $('#login-password'),
  loginError:      $('#login-error'),
  loginBtn:        $('#login-btn'),

  // Register form
  registerForm:    $('#register-form'),
  regUsername:     $('#reg-username'),
  regName:         $('#reg-name'),
  regEmail:        $('#reg-email'),
  regGender:       $('#reg-gender'),
  regPassword:     $('#reg-password'),
  registerError:   $('#register-error'),
  registerBtn:     $('#register-btn'),

  // Navigation
  gotoRegister:    $('#goto-register'),
  gotoLogin:       $('#goto-login'),

  // Sidebar
  sidebar:         $('#sidebar'),
  sidebarClose:    $('#sidebar-close'),
  hamburger:       $('#hamburger'),
  navItems:        $$('.nav-item'),
  themeToggle:     $('#theme-toggle'),
  themeIcon:       $('#theme-icon'),
  sidebarAvatar:   $('#sidebar-avatar'),
  sidebarUsername: $('#sidebar-username'),
  logoutBtn:       $('#logout-btn'),

  // Main content
  topbarTitle:     $('#topbar-title'),
  tasksPanel:      $('#tasks-panel'),
  profilePanel:    $('#profile-panel'),
  newTaskBtn:      $('#new-task-btn'),

  // Task controls
  taskSearch:      $('#task-search'),
  filterPills:     $$('.filter-pill'),

  // Stats
  statTotal:       $('#stat-total'),
  statTodo:        $('#stat-todo'),
  statInprog:      $('#stat-inprog'),
  statDone:        $('#stat-done'),

  // Task grid
  taskGrid:        $('#task-grid'),
  tasksLoading:    $('#tasks-loading'),
  tasksEmpty:      $('#tasks-empty'),

  // Profile
  profileAvatarDisplay: $('#profile-avatar-display'),
  profileDisplayName:   $('#profile-display-name'),
  profileDisplayEmail:  $('#profile-display-email'),
  profileForm:          $('#profile-form'),
  pfName:               $('#pf-name'),
  pfEmail:              $('#pf-email'),
  pfBio:                $('#pf-bio'),
  profileError:         $('#profile-error'),
  profileSaveBtn:       $('#profile-save-btn'),
  avatarUploadBtn:      $('#avatar-upload-btn'),
  avatarFileInput:      $('#avatar-file-input'),

  // Task modal
  taskModal:       $('#task-modal'),
  modalHeading:    $('#modal-heading'),
  taskForm:        $('#task-form'),
  taskId:          $('#task-id'),
  taskTitle:       $('#task-title'),
  taskDescription: $('#task-description'),
  taskPriority:    $('#task-priority'),
  taskDue:         $('#task-due'),
  taskStatus:      $('#task-status'),
  taskStatusGroup: $('#task-status-group'),
  titleImmutableNote: $('#title-immutable-note'),
  taskFormError:   $('#task-form-error'),
  saveTaskBtn:     $('#save-task-btn'),
  cancelTaskBtn:   $('#cancel-task-btn'),
  modalClose:      $('#modal-close'),

  // File upload in modal
  fileUploadArea:  $('#file-upload-area'),
  taskFileInput:   $('#task-file-input'),
  fileBrowseBtn:   $('#file-browse-btn'),
  filePreview:     $('#file-preview'),
  filePreviewImg:  $('#file-preview-img'),
  removeFileBtn:   $('#remove-file-btn'),
  uploadProgress:  $('#upload-progress'),
  progressFill:    $('#progress-fill'),
  progressLabel:   $('#progress-label'),

  // Confirm modal
  confirmModal:    $('#confirm-modal'),
  confirmClose:    $('#confirm-close'),
  confirmCancelBtn:('#confirm-cancel-btn'),
  confirmDeleteBtn: $('#confirm-delete-btn'),
};

/* ═══════════════════════════════════════════════════════════════════
   3. API LAYER
   ═══════════════════════════════════════════════════════════════════ */

async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (state.token) headers['Authorization'] = `Bearer ${state.token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  let data;
  try { data = await res.json(); } catch { data = {}; }

  if (!res.ok) {
    // Collect all possible error shapes from the API
    const parts = [];
    if (data?.message) parts.push(data.message);
    if (data?.error)   parts.push(data.error);
    if (data?.errors)  parts.push(JSON.stringify(data.errors));
    if (data?.details) parts.push(JSON.stringify(data.details));
    const msg = parts.length ? parts.join(' | ') : `Request failed (${res.status})`;
    const err = new Error(msg);
    err.raw = data;
    err.status = res.status;
    throw err;
  }
  return data;
}

async function uploadFile(file, onProgress) {
  const formData = new FormData();
  formData.append('file', file);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/api/files/upload`);
    xhr.setRequestHeader('Authorization', `Bearer ${state.token}`);

    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    });

    xhr.addEventListener('load', () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          reject(new Error(data?.message || 'Upload failed'));
        }
      } catch {
        reject(new Error('Upload failed'));
      }
    });

    xhr.addEventListener('error', () => reject(new Error('Network error during upload')));
    xhr.send(formData);
  });
}

async function deleteFile(key) {
  return apiFetch('/api/files/delete', {
    method: 'DELETE',
    body: JSON.stringify({ key }),
  });
}

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getProfileStorageKey(user) {
  const id = user?.id || user?._id || user?.email || 'profile';
  return String(id).trim().toLowerCase();
}

function normalizeProfile(user = {}) {
  const avatar = user.avatar || user.avatarUrl || user.photoUrl || '';
  return {
    ...user,
    name: user.name || user.fullName || user.full_name || '',
    email: user.email || '',
    bio: user.bio || '',
    avatar,
    avatarUrl: avatar,
    id: user.id || user._id,
    _id: user._id || user.id,
  };
}

function readStoredProfile(user) {
  const cache = readJsonStorage(PROFILE_CACHE_KEY, {});
  const key = getProfileStorageKey(user);
  return cache[key] || readJsonStorage(LAST_PROFILE_KEY, null);
}

function storeProfile(user, previousKey = null) {
  const normalized = normalizeProfile(user);
  const cache = readJsonStorage(PROFILE_CACHE_KEY, {});
  const nextKey = getProfileStorageKey(normalized);

  if (previousKey && previousKey !== nextKey) {
    delete cache[previousKey];
  }

  cache[nextKey] = normalized;
  writeJsonStorage(PROFILE_CACHE_KEY, cache);
  writeJsonStorage(LAST_PROFILE_KEY, normalized);
  return normalized;
}

async function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

function syncProfileUI(user) {
  const normalized = normalizeProfile(user);

  renderAvatar(dom.sidebarAvatar, normalized);
  renderAvatar(dom.profileAvatarDisplay, normalized);
  dom.profileDisplayName.textContent = normalized.name || '�';
  dom.profileDisplayEmail.textContent = normalized.email || '�';
  dom.sidebarUsername.textContent = normalized.name || normalized.email || 'User';
  dom.pfName.value = normalized.name || '';
  dom.pfEmail.value = normalized.email || '';
  dom.pfBio.value = normalized.bio || '';

  return normalized;
}

/* ═══════════════════════════════════════════════════════════════════
   4. TOAST NOTIFICATIONS
   ═══════════════════════════════════════════════════════════════════ */

function showToast(message, type = 'info', duration = 4000) {
  const container = $('#toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;

  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('fade-out');
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
  }, duration);
}

/* ═══════════════════════════════════════════════════════════════════
   5. BUTTON LOADING STATE
   ═══════════════════════════════════════════════════════════════════ */

function setButtonLoading(btn, loading) {
  const text   = btn.querySelector('.btn-text');
  const spinner = btn.querySelector('.btn-spinner');
  btn.disabled = loading;
  if (text)    text.style.opacity = loading ? '0' : '1';
  if (spinner) spinner.classList.toggle('hidden', !loading);
}

/* ═══════════════════════════════════════════════════════════════════
   6. VIEW SWITCHING
   ═══════════════════════════════════════════════════════════════════ */

function showView(viewName) {
  dom.authView.classList.add('hidden');
  dom.dashboardView.classList.add('hidden');

  if (viewName === 'auth') {
    dom.authView.classList.remove('hidden');
  } else if (viewName === 'dashboard') {
    dom.dashboardView.classList.remove('hidden');
  }
}

function showDashboardPanel(panelName) {
  dom.tasksPanel.classList.add('hidden');
  dom.profilePanel.classList.add('hidden');
  dom.navItems.forEach(n => n.classList.remove('active'));

  if (panelName === 'tasks') {
    dom.tasksPanel.classList.remove('hidden');
    dom.topbarTitle.textContent = 'My Tasks';
    dom.newTaskBtn.style.display = '';
    $('[data-view="tasks"]').classList.add('active');
  } else if (panelName === 'profile') {
    dom.profilePanel.classList.remove('hidden');
    dom.topbarTitle.textContent = 'Profile';
    dom.newTaskBtn.style.display = 'none';
    $('[data-view="profile"]').classList.add('active');
  }

  closeSidebar();
}

/* ═══════════════════════════════════════════════════════════════════
   7. AUTH PANEL TOGGLE
   ═══════════════════════════════════════════════════════════════════ */

function showLogin() {
  dom.loginPanel.classList.remove('hidden');
  dom.registerPanel.classList.add('hidden');
  dom.loginError.classList.add('hidden');
  dom.loginForm.reset();
}

function showRegister() {
  dom.registerPanel.classList.remove('hidden');
  dom.loginPanel.classList.add('hidden');
  dom.registerError.classList.add('hidden');
  dom.registerForm.reset();
  dom.regGender.value = '';
  dom.regUsername.value = '';
}

/* ═══════════════════════════════════════════════════════════════════
   8. AUTH HANDLERS
   ═══════════════════════════════════════════════════════════════════ */

async function handleLogin(e) {
  e.preventDefault();
  dom.loginError.classList.add('hidden');
  setButtonLoading(dom.loginBtn, true);

  try {
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email:    dom.loginEmail.value.trim(),
        password: dom.loginPassword.value,
      }),
    });

    const token = data.accessToken || data.token || data.access_token;
    if (!token) throw new Error('No token received from server.');

    state.token = token;
    localStorage.setItem('tf_token', token);
    await initDashboard();
  } catch (err) {
    dom.loginError.textContent = err.message;
    dom.loginError.classList.remove('hidden');
  } finally {
    setButtonLoading(dom.loginBtn, false);
  }
}

async function handleRegister(e) {
  e.preventDefault();
  dom.registerError.classList.add('hidden');
  setButtonLoading(dom.registerBtn, true);

  try {
    const signupPayload = {
      fullName: dom.regName.value.trim(),
      email:    dom.regEmail.value.trim(),
      gender:   dom.regGender.value,
      password: dom.regPassword.value,
    };
    await apiFetch('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(signupPayload),
    });

    showToast('Account created! Please sign in.', 'success');
    showLogin();
    dom.loginEmail.value = dom.regEmail.value.trim();
  } catch (err) {
    let msg = err.message;
    if (err.raw && Object.keys(err.raw).length) {
      msg += '\n\nServer response: ' + JSON.stringify(err.raw, null, 2);
    }
    dom.registerError.textContent = msg;
    dom.registerError.style.whiteSpace = 'pre-wrap';
    dom.registerError.style.fontFamily = 'monospace';
    dom.registerError.style.fontSize = '0.75rem';
    dom.registerError.classList.remove('hidden');
  } finally {
    setButtonLoading(dom.registerBtn, false);
  }
}

async function handleLogout() {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } catch { /* ignore */ }

  state.token = null;
  state.user  = null;
  state.tasks = [];
  localStorage.removeItem('tf_token');
  showView('auth');
  showLogin();
  showToast('Signed out successfully.', 'info');
}

/* ═══════════════════════════════════════════════════════════════════
   9. PROFILE
   ═══════════════════════════════════════════════════════════════════ */

function renderAvatar(container, user) {
  container.innerHTML = '';
  if (user?.avatar || user?.avatarUrl) {
    const img = document.createElement('img');
    const fallback = (user?.name || user?.email || '?').charAt(0).toUpperCase();
    img.src = user.avatar || user.avatarUrl;
    img.alt = user.name || 'Avatar';
    img.addEventListener('error', () => {
      container.textContent = fallback;
    }, { once: true });
    container.appendChild(img);
  } else {
    const name = user?.name || user?.email || '?';
    container.textContent = name.charAt(0).toUpperCase();
  }
}

async function loadProfile() {
  try {
    const data = await apiFetch('/api/profile');
    // API may nest under data.user or data.profile
    const apiUser = normalizeProfile(data.user || data.profile || data);
    const cachedUser = readStoredProfile(apiUser) || {};
    state.user = storeProfile({
      ...cachedUser,
      ...apiUser,
      avatar: apiUser.avatar || apiUser.avatarUrl || cachedUser.avatar || cachedUser.avatarUrl || '',
      avatarUrl: apiUser.avatarUrl || apiUser.avatar || cachedUser.avatarUrl || cachedUser.avatar || '',
    });
    syncProfileUI(state.user);
  } catch (err) {
    const cachedUser = readStoredProfile(state.user);
    if (cachedUser) {
      state.user = normalizeProfile(cachedUser);
      syncProfileUI(state.user);
      showToast('Loaded saved profile from this browser.', 'info');
      return;
    }

    showToast('Could not load profile: ' + err.message, 'error');
  }
}

async function handleProfileSave(e) {
  e.preventDefault();
  dom.profileError.classList.add('hidden');
  setButtonLoading(dom.profileSaveBtn, true);

  try {
    const previousKey = getProfileStorageKey(state.user);
    const payload = {
      name:  dom.pfName.value.trim(),
      email: dom.pfEmail.value.trim(),
      bio:   dom.pfBio.value.trim(),
    };
    state.user = storeProfile({
      ...state.user,
      ...payload,
    }, previousKey);
    syncProfileUI(state.user);

    const data = await apiFetch('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });

    const serverUser = normalizeProfile(data.user || data.profile || data);
    state.user = storeProfile({
      ...state.user,
      ...serverUser,
    }, previousKey);
    syncProfileUI(state.user);
    showToast('Profile updated!', 'success');
  } catch (err) {
    showToast(`Profile saved locally, but server sync failed: ${err.message}`, 'info');
  } finally {
    setButtonLoading(dom.profileSaveBtn, false);
  }
}

async function handleAvatarUpload(file) {
  if (!file) return;
  if (!file.type || !file.type.startsWith('image/')) {
    showToast('Please choose an image file.', 'error');
    dom.avatarFileInput.value = '';
    return;
  }

  try {
    const previousKey = getProfileStorageKey(state.user);
    const localPreview = await readFileAsDataUrl(file);
    let remoteAvatar = '';

    try {
      const data = await uploadFile(file, () => {});
      remoteAvatar = data.url || data.fileUrl || data.secure_url || '';
    } catch {
      remoteAvatar = '';
    }

    const avatarSource = remoteAvatar || localPreview;
    state.user = storeProfile({
      ...state.user,
      avatar: avatarSource,
      avatarUrl: avatarSource,
    }, previousKey);
    syncProfileUI(state.user);

    if (remoteAvatar) {
      try {
        const data = await apiFetch('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify({ avatar: remoteAvatar, avatarUrl: remoteAvatar }),
        });
        state.user = storeProfile({
          ...state.user,
          ...normalizeProfile(data.user || data.profile || data),
        }, previousKey);
        syncProfileUI(state.user);
      } catch {
        showToast('Avatar saved in this browser, but server sync failed.', 'info');
        return;
      }
    }

    showToast('Avatar updated!', 'success');
  } catch (err) {
    showToast('Avatar upload failed: ' + err.message, 'error');
  } finally {
    dom.avatarFileInput.value = '';
  }
}
/* ═══════════════════════════════════════════════════════════════════
   10. TASKS — FETCH & RENDER
   ═══════════════════════════════════════════════════════════════════ */

async function loadTasks() {
  dom.tasksLoading.classList.remove('hidden');
  dom.tasksEmpty.classList.add('hidden');
  // Clear existing cards only (not loading/empty)
  $$('.task-card', dom.taskGrid).forEach(c => c.remove());

  try {
    const data = await apiFetch('/api/tasks');
    state.tasks = Array.isArray(data) ? data : (data.tasks || data.data || []);
    renderTasks();
  } catch (err) {
    showToast('Could not load tasks: ' + err.message, 'error');
  } finally {
    dom.tasksLoading.classList.add('hidden');
  }
}

function filteredTasks() {
  let list = [...state.tasks];

  if (state.filter !== 'all') {
    list = list.filter(t => normalizeStatus(t.status) === state.filter);
  }

  if (state.searchQuery) {
    const q = state.searchQuery.toLowerCase();
    list = list.filter(t =>
      (t.title || '').toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q)
    );
  }

  return list;
}

function normalizeStatus(raw) {
  const s = (raw || '').toLowerCase().replace(/[\s_]/g, '-');
  if (s === 'in-progress' || s === 'inprogress') return 'in-progress';
  if (s === 'completed' || s === 'done')          return 'completed';
  return 'todo';
}

function renderTasks() {
  $$('.task-card', dom.taskGrid).forEach(c => c.remove());

  const tasks = filteredTasks();
  const all   = state.tasks;

  // Stats
  dom.statTotal.textContent  = all.length;
  dom.statTodo.textContent   = all.filter(t => normalizeStatus(t.status) === 'todo').length;
  dom.statInprog.textContent = all.filter(t => normalizeStatus(t.status) === 'in-progress').length;
  dom.statDone.textContent   = all.filter(t => normalizeStatus(t.status) === 'completed').length;

  if (tasks.length === 0) {
    dom.tasksEmpty.classList.remove('hidden');
    return;
  }
  dom.tasksEmpty.classList.add('hidden');

  tasks.forEach((task, i) => {
    const card = buildTaskCard(task, i);
    dom.taskGrid.appendChild(card);
  });
}

function buildTaskCard(task, index) {
  const status   = normalizeStatus(task.status);
  const priority = (task.priority || 'medium').toLowerCase();
  const dueDate  = task.dueDate || task.due_date || task.due || null;
  const imageUrl = task.imageUrl || task.image || task.attachment || null;

  const card = document.createElement('div');
  card.className = `task-card status-${status} priority-${priority}`;
  card.style.animationDelay = `${index * 40}ms`;
  card.dataset.id = task._id || task.id;

  const isOverdue = dueDate && new Date(dueDate) < new Date() && status !== 'completed';

  card.innerHTML = `
    <div class="card-header">
      <span class="card-title">${escHtml(task.title || 'Untitled')}</span>
      <div class="card-menu">
        <button class="card-menu-btn card-action-btn" title="Edit task" data-action="edit">✎</button>
      </div>
    </div>

    ${task.description ? `<p class="card-desc">${escHtml(task.description)}</p>` : ''}

    ${imageUrl ? `
    <div class="card-attachment">
      <img src="${escHtml(imageUrl)}" alt="Attachment" loading="lazy" />
    </div>` : ''}

    <div class="card-footer">
      <div class="card-meta">
        <span class="badge badge-${status === 'in-progress' ? 'inprogress' : status}">
          ${statusLabel(status)}
        </span>
        <span class="badge badge-${priority}">${priority}</span>
        ${dueDate ? `<span class="card-due ${isOverdue ? 'overdue' : ''}">📅 ${formatDate(dueDate)}</span>` : ''}
      </div>
      <div class="card-actions">
        <select class="card-status-select" data-action="status" aria-label="Change status">
          <option value="todo"        ${status === 'todo'        ? 'selected' : ''}>To Do</option>
          <option value="in-progress" ${status === 'in-progress' ? 'selected' : ''}>In Progress</option>
          <option value="completed"   ${status === 'completed'   ? 'selected' : ''}>Done</option>
        </select>
        <button class="card-action-btn delete" data-action="delete" title="Delete task">🗑</button>
      </div>
    </div>
  `;

  // Event delegation on card
  card.addEventListener('click', handleCardClick);
  card.querySelector('[data-action="status"]').addEventListener('change', handleStatusChange);

  return card;
}

function handleCardClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.tagName === 'SELECT') return;

  const card   = e.currentTarget;
  const taskId = card.dataset.id;

  if (btn.dataset.action === 'edit') {
    openEditModal(taskId);
  } else if (btn.dataset.action === 'delete') {
    openDeleteConfirm(taskId);
  }
}

async function handleStatusChange(e) {
  const select = e.target;
  const card   = select.closest('.task-card');
  const taskId = card.dataset.id;
  const newStatus = select.value;

  select.disabled = true;
  try {
    await apiFetch(`/api/tasks/${taskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: newStatus }),
    });

    const task = state.tasks.find(t => (t._id || t.id) === taskId);
    if (task) task.status = newStatus;
    renderTasks();
    showToast('Status updated.', 'success');
  } catch (err) {
    showToast('Status update failed: ' + err.message, 'error');
    select.disabled = false;
  }
}

/* ═══════════════════════════════════════════════════════════════════
   11. TASK MODAL
   ═══════════════════════════════════════════════════════════════════ */

function openNewTaskModal() {
  state.editingTaskId = null;
  state.uploadedFileUrl = null;
  state.uploadedFileKey = null;

  dom.modalHeading.textContent = 'New Task';
  dom.saveTaskBtn.querySelector('.btn-text').textContent = 'Create Task';

  dom.taskForm.reset();
  dom.taskId.value = '';
  dom.taskTitle.disabled = false;
  dom.titleImmutableNote.classList.add('hidden');
  dom.taskStatusGroup.style.display = 'none';
  dom.taskFormError.classList.add('hidden');
  resetFileUploadUI();

  openModal(dom.taskModal);
  dom.taskTitle.focus();
}

function openEditModal(taskId) {
  const task = state.tasks.find(t => (t._id || t.id) === taskId);
  if (!task) return;

  state.editingTaskId = taskId;
  state.uploadedFileUrl = task.imageUrl || task.image || task.attachment || null;
  state.uploadedFileKey = task.imageKey || task.fileKey || null;

  dom.modalHeading.textContent = 'Edit Task';
  dom.saveTaskBtn.querySelector('.btn-text').textContent = 'Save Changes';

  dom.taskId.value            = taskId;
  dom.taskTitle.value         = task.title || '';
  dom.taskTitle.disabled      = true;
  dom.titleImmutableNote.classList.remove('hidden');
  dom.taskDescription.value   = task.description || '';
  dom.taskPriority.value      = (task.priority || 'medium').toLowerCase();
  dom.taskDue.value           = task.dueDate ? isoDate(task.dueDate) : (task.due_date ? isoDate(task.due_date) : '');
  dom.taskStatus.value        = normalizeStatus(task.status);
  dom.taskStatusGroup.style.display = '';
  dom.taskFormError.classList.add('hidden');

  resetFileUploadUI();
  if (state.uploadedFileUrl) {
    showFilePreview(state.uploadedFileUrl);
  }

  openModal(dom.taskModal);
}

async function handleTaskFormSubmit(e) {
  e.preventDefault();
  dom.taskFormError.classList.add('hidden');
  setButtonLoading(dom.saveTaskBtn, true);

  try {
    const payload = {
      description: dom.taskDescription.value.trim(),
      priority:    dom.taskPriority.value,
      dueDate:     dom.taskDue.value || undefined,
    };

    if (state.uploadedFileUrl) {
      payload.imageUrl   = state.uploadedFileUrl;
      payload.imageKey   = state.uploadedFileKey;
    }

    if (state.editingTaskId) {
      // PATCH — title excluded (immutable)
      if (dom.taskStatus.value) payload.status = dom.taskStatus.value;
      const data = await apiFetch(`/api/tasks/${state.editingTaskId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const updated = data.task || data;
      const idx = state.tasks.findIndex(t => (t._id || t.id) === state.editingTaskId);
      if (idx !== -1) state.tasks[idx] = { ...state.tasks[idx], ...updated };
      showToast('Task updated!', 'success');
    } else {
      // POST — include title
      payload.title = dom.taskTitle.value.trim();
      if (!payload.title) throw new Error('Title is required.');
      const data = await apiFetch('/api/tasks', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const created = data.task || data;
      state.tasks.unshift(created);
      showToast('Task created!', 'success');
    }

    renderTasks();
    closeModal(dom.taskModal);
  } catch (err) {
    dom.taskFormError.textContent = err.message;
    dom.taskFormError.classList.remove('hidden');
  } finally {
    setButtonLoading(dom.saveTaskBtn, false);
  }
}

/* ═══════════════════════════════════════════════════════════════════
   12. FILE UPLOAD IN MODAL
   ═══════════════════════════════════════════════════════════════════ */

function resetFileUploadUI() {
  dom.filePreview.classList.add('hidden');
  dom.uploadProgress.classList.add('hidden');
  $('#file-upload-placeholder').classList.remove('hidden');
  dom.taskFileInput.value = '';
  dom.filePreviewImg.src = '';
}

function showFilePreview(url) {
  $('#file-upload-placeholder').classList.add('hidden');
  dom.filePreviewImg.src = url;
  dom.filePreview.classList.remove('hidden');
}

async function handleFileSelected(file) {
  if (!file) return;

  // Show progress
  $('#file-upload-placeholder').classList.add('hidden');
  dom.filePreview.classList.add('hidden');
  dom.uploadProgress.classList.remove('hidden');
  dom.progressFill.style.width = '0%';
  dom.progressLabel.textContent = 'Uploading…';

  try {
    const data = await uploadFile(file, (pct) => {
      dom.progressFill.style.width = pct + '%';
      dom.progressLabel.textContent = `Uploading… ${pct}%`;
    });

    const url = data.url || data.fileUrl || data.secure_url;
    const key = data.key || data.public_id || data.fileKey;

    state.uploadedFileUrl = url;
    state.uploadedFileKey = key;

    dom.uploadProgress.classList.add('hidden');
    showFilePreview(url);
    showToast('File uploaded!', 'success');
  } catch (err) {
    dom.uploadProgress.classList.add('hidden');
    resetFileUploadUI();
    showToast('Upload failed: ' + err.message, 'error');
  }
}

async function removeUploadedFile() {
  if (state.uploadedFileKey) {
    try {
      await deleteFile(state.uploadedFileKey);
    } catch { /* non-critical */ }
  }
  state.uploadedFileUrl = null;
  state.uploadedFileKey = null;
  resetFileUploadUI();
}

/* ═══════════════════════════════════════════════════════════════════
   13. DELETE CONFIRM
   ═══════════════════════════════════════════════════════════════════ */

function openDeleteConfirm(taskId) {
  state.pendingDeleteId = taskId;
  openModal(dom.confirmModal);
}

async function handleConfirmDelete() {
  if (!state.pendingDeleteId) return;
  const btn = dom.confirmDeleteBtn;
  setButtonLoading(btn, true);

  try {
    await apiFetch(`/api/tasks/${state.pendingDeleteId}`, { method: 'DELETE' });
    state.tasks = state.tasks.filter(t => (t._id || t.id) !== state.pendingDeleteId);
    renderTasks();
    showToast('Task deleted.', 'info');
    closeModal(dom.confirmModal);
  } catch (err) {
    showToast('Delete failed: ' + err.message, 'error');
  } finally {
    setButtonLoading(btn, false);
    state.pendingDeleteId = null;
  }
}

/* ═══════════════════════════════════════════════════════════════════
   14. MODAL HELPERS
   ═══════════════════════════════════════════════════════════════════ */

function openModal(modal)  { modal.classList.remove('hidden'); document.body.style.overflow = 'hidden'; }
function closeModal(modal) { modal.classList.add('hidden');    document.body.style.overflow = ''; }

/* ═══════════════════════════════════════════════════════════════════
   15. SIDEBAR
   ═══════════════════════════════════════════════════════════════════ */

let sidebarOverlay = null;

function openSidebar() {
  dom.sidebar.classList.add('open');
  if (!sidebarOverlay) {
    sidebarOverlay = document.createElement('div');
    sidebarOverlay.className = 'sidebar-overlay visible';
    sidebarOverlay.addEventListener('click', closeSidebar);
    document.body.appendChild(sidebarOverlay);
  }
}

function closeSidebar() {
  dom.sidebar.classList.remove('open');
  if (sidebarOverlay) {
    sidebarOverlay.remove();
    sidebarOverlay = null;
  }
}

/* ═══════════════════════════════════════════════════════════════════
   16. THEME
   ═══════════════════════════════════════════════════════════════════ */

function initTheme() {
  const saved = localStorage.getItem('tf_theme') || 'dark';
  applyTheme(saved);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  dom.themeIcon.textContent = theme === 'dark' ? '☀' : '☾';
  localStorage.setItem('tf_theme', theme);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

/* ═══════════════════════════════════════════════════════════════════
   17. UTILITIES
   ═══════════════════════════════════════════════════════════════════ */

function escHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatDate(dateStr) {
  try {
    return new Date(dateStr).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch { return dateStr; }
}

function isoDate(dateStr) {
  try { return new Date(dateStr).toISOString().split('T')[0]; }
  catch { return ''; }
}

function statusLabel(status) {
  return { todo: 'To Do', 'in-progress': 'In Progress', completed: 'Completed' }[status] || status;
}

/* ═══════════════════════════════════════════════════════════════════
   18. INIT DASHBOARD
   ═══════════════════════════════════════════════════════════════════ */

async function initDashboard() {
  showView('dashboard');
  showDashboardPanel('tasks');
  await Promise.all([loadProfile(), loadTasks()]);
}

/* ═══════════════════════════════════════════════════════════════════
   19. EVENT WIRING
   ═══════════════════════════════════════════════════════════════════ */

function wireEvents() {
  // Auth toggles
  dom.gotoRegister.addEventListener('click', showRegister);
  dom.gotoLogin.addEventListener('click', showLogin);

  // Auth forms
  dom.loginForm.addEventListener('submit', handleLogin);
  dom.registerForm.addEventListener('submit', handleRegister);

  // Logout
  dom.logoutBtn.addEventListener('click', handleLogout);

  // Nav items
  dom.navItems.forEach(item => {
    item.addEventListener('click', () => showDashboardPanel(item.dataset.view));
  });

  // Theme
  dom.themeToggle.addEventListener('click', toggleTheme);

  // New task
  dom.newTaskBtn.addEventListener('click', openNewTaskModal);

  // Task modal controls
  dom.taskForm.addEventListener('submit', handleTaskFormSubmit);
  dom.cancelTaskBtn.addEventListener('click', () => closeModal(dom.taskModal));
  dom.modalClose.addEventListener('click',    () => closeModal(dom.taskModal));
  dom.taskModal.addEventListener('click', e => { if (e.target === dom.taskModal) closeModal(dom.taskModal); });

  // Delete confirm modal
  dom.confirmClose.addEventListener('click',      () => closeModal(dom.confirmModal));
  dom.confirmCancelBtn.addEventListener('click',  () => closeModal(dom.confirmModal));
  dom.confirmDeleteBtn.addEventListener('click',  handleConfirmDelete);
  dom.confirmModal.addEventListener('click', e => { if (e.target === dom.confirmModal) closeModal(dom.confirmModal); });

  // Sidebar
  dom.hamburger.addEventListener('click',    openSidebar);
  dom.sidebarClose.addEventListener('click', closeSidebar);

  // Profile
  dom.profileForm.addEventListener('submit', handleProfileSave);
  dom.avatarUploadBtn.addEventListener('click',  () => dom.avatarFileInput.click());
  dom.avatarFileInput.addEventListener('change', e => handleAvatarUpload(e.target.files[0]));

  // Filter pills
  dom.filterPills.forEach(pill => {
    pill.addEventListener('click', () => {
      dom.filterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      state.filter = pill.dataset.filter;
      renderTasks();
    });
  });

  // Search
  let searchTimer;
  dom.taskSearch.addEventListener('input', e => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.searchQuery = e.target.value.trim();
      renderTasks();
    }, 250);
  });

  // File upload in modal
  dom.fileBrowseBtn.addEventListener('click', () => dom.taskFileInput.click());
  dom.taskFileInput.addEventListener('change', e => handleFileSelected(e.target.files[0]));
  dom.removeFileBtn.addEventListener('click', removeUploadedFile);

  // Drag and drop on file area
  dom.fileUploadArea.addEventListener('dragover', e => {
    e.preventDefault();
    dom.fileUploadArea.classList.add('drag-over');
  });
  dom.fileUploadArea.addEventListener('dragleave', () => {
    dom.fileUploadArea.classList.remove('drag-over');
  });
  dom.fileUploadArea.addEventListener('drop', e => {
    e.preventDefault();
    dom.fileUploadArea.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      handleFileSelected(file);
    } else {
      showToast('Please drop an image file.', 'error');
    }
  });

  // Close modals on Escape
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!dom.taskModal.classList.contains('hidden'))    closeModal(dom.taskModal);
      if (!dom.confirmModal.classList.contains('hidden')) closeModal(dom.confirmModal);
    }
  });
}

/* ═══════════════════════════════════════════════════════════════════
   20. BOOTSTRAP
   ═══════════════════════════════════════════════════════════════════ */

async function boot() {
  initTheme();
  wireEvents();

  dom.globalLoader.classList.remove('hidden');

  if (state.token) {
    try {
      await initDashboard();
    } catch {
      // Token invalid; clear and show auth
      state.token = null;
      localStorage.removeItem('tf_token');
      showView('auth');
      showLogin();
    }
  } else {
    showView('auth');
    showLogin();
  }

  dom.globalLoader.classList.add('hidden');
}

// Fix missing references after DOM parsing
dom.confirmCancelBtn = $('#confirm-cancel-btn');
dom.confirmDeleteBtn = $('#confirm-delete-btn');

document.addEventListener('DOMContentLoaded', boot);
