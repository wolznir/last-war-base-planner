import { CATEGORIES, DEFAULT_BUILDINGS } from './data/buildings.js';
import { generateBuildingSprite } from './data/sprites.js';

const GRID_COLS = 48;
const GRID_ROWS = 36;
const CELL_SIZE = 28;
const RULER_SIZE = 24;
const STORAGE_KEY = 'lw_base_planner_v1';

// ======================== State ========================
const state = {
  catalog: [],           // Building definitions (default + custom)
  customTextures: {},    // { [defId]: dataUrl }
  spriteCache: {},       // { [defId]: dataUrl }
  placed: [],            // [{ uid, defId, x, y, w, h }]
  selectedUid: null,
  activeCategory: 'all',
  searchQuery: '',
  mode: 'select',        // 'select' | 'pan' | 'erase'
  brush: null,           // { defId, w, h } | null
  history: [],
  historyIndex: -1,
  zoom: 1,
  panX: 24,
  panY: 20,
  spacePressed: false,
  isPanning: false,
  panStart: null,
  draggingPlaced: null,  // { uid, offsetX, offsetY, origX, origY, lastX, lastY }
  isPainting: false,
  isErasingDrag: false,
};

// ======================== DOM Elements ========================
const el = {
  viewport: document.getElementById('viewport'),
  boardTransform: document.getElementById('board-transform'),
  gridBoard: document.getElementById('grid-board'),
  placedLayer: document.getElementById('placed-layer'),
  ghost: document.getElementById('ghost-preview'),
  rulerTop: document.getElementById('ruler-top'),
  rulerLeft: document.getElementById('ruler-left'),
  categoryTabs: document.getElementById('category-tabs'),
  paletteList: document.getElementById('palette-list'),
  searchInput: document.getElementById('search-input'),
  btnSearchClear: document.getElementById('btn-search-clear'),
  brushBar: document.getElementById('active-brush-bar'),
  brushImg: document.getElementById('brush-preview-img'),
  brushName: document.getElementById('brush-name'),
  brushSize: document.getElementById('brush-size'),
  btnCancelBrush: document.getElementById('btn-cancel-brush'),
  zoomLabel: document.getElementById('zoom-label'),
  statCoords: document.getElementById('stat-coords'),
  statCount: document.getElementById('stat-count'),
  statArea: document.getElementById('stat-area'),
  inspector: document.getElementById('inspector'),
  inspImg: document.getElementById('insp-img'),
  inspName: document.getElementById('insp-name'),
  inspEn: document.getElementById('insp-en'),
  inspBadge: document.getElementById('insp-badge'),
  inspDesc: document.getElementById('insp-desc'),
  inspX: document.getElementById('insp-x'),
  inspY: document.getElementById('insp-y'),
  inspW: document.getElementById('insp-w'),
  inspH: document.getElementById('insp-h'),
  fileReplaceTex: document.getElementById('file-replace-tex'),
  fileImportJson: document.getElementById('file-import-json'),
  customModal: document.getElementById('custom-modal'),
  customForm: document.getElementById('custom-form'),
  ioDropdown: document.getElementById('io-dropdown'),
  toast: document.getElementById('toast'),
  btnUndo: document.getElementById('btn-undo'),
  btnRedo: document.getElementById('btn-redo'),
  btnModeSelect: document.getElementById('btn-mode-select'),
  btnModePan: document.getElementById('btn-mode-pan'),
  btnModeErase: document.getElementById('btn-mode-erase'),
};

// ======================== Helpers ========================
let toastTimer = null;
function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 2400);
}

function uid() {
  return 'b_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
}

function getDef(defId) {
  return state.catalog.find(d => d.id === defId);
}

function getSprite(defId) {
  if (state.customTextures[defId]) return state.customTextures[defId];
  if (!state.spriteCache[defId]) {
    const def = getDef(defId);
    if (def) state.spriteCache[defId] = generateBuildingSprite(def);
  }
  return state.spriteCache[defId] || '';
}

function getPlacedCount(defId) {
  return state.placed.filter(p => p.defId === defId).length;
}

function inBounds(x, y, w, h) {
  return x >= 0 && y >= 0 && x + w <= GRID_COLS && y + h <= GRID_ROWS;
}

function hasCollision(x, y, w, h, ignoreUid = null) {
  if (!inBounds(x, y, w, h)) return true;
  for (const item of state.placed) {
    if (item.uid === ignoreUid) continue;
    const overlap =
      x < item.x + item.w &&
      x + w > item.x &&
      y < item.y + item.h &&
      y + h > item.y;
    if (overlap) return true;
  }
  return false;
}

function clientToGrid(clientX, clientY) {
  const rect = el.gridBoard.getBoundingClientRect();
  const gx = Math.floor((clientX - rect.left) / (CELL_SIZE * state.zoom));
  const gy = Math.floor((clientY - rect.top) / (CELL_SIZE * state.zoom));
  return { gx, gy };
}

function resizeImageFile(file, maxDim = 256) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// ======================== Persistence & History ========================
function saveToStorage() {
  try {
    const customDefs = state.catalog.filter(d => d.isCustom);
    const payload = {
      placed: state.placed,
      customDefs,
      customTextures: state.customTextures,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.warn('LocalStorage 保存失败（可能图片过大）:', err);
  }
}

function pushHistory() {
  const snapshot = JSON.stringify(state.placed);
  if (state.historyIndex < state.history.length - 1) {
    state.history = state.history.slice(0, state.historyIndex + 1);
  }
  if (state.history[state.history.length - 1] !== snapshot) {
    state.history.push(snapshot);
    if (state.history.length > 60) state.history.shift();
    state.historyIndex = state.history.length - 1;
  }
  updateHistoryButtons();
  saveToStorage();
}

function updateHistoryButtons() {
  el.btnUndo.disabled = state.historyIndex <= 0;
  el.btnRedo.disabled = state.historyIndex >= state.history.length - 1;
}

function undo() {
  if (state.historyIndex <= 0) return;
  state.historyIndex--;
  state.placed = JSON.parse(state.history[state.historyIndex]);
  state.selectedUid = null;
  renderAll();
  saveToStorage();
}

function redo() {
  if (state.historyIndex >= state.history.length - 1) return;
  state.historyIndex++;
  state.placed = JSON.parse(state.history[state.historyIndex]);
  state.selectedUid = null;
  renderAll();
  saveToStorage();
}

function loadInitialState() {
  state.catalog = DEFAULT_BUILDINGS.map(d => ({ ...d }));

  // 1. Check URL hash share
  const hash = window.location.hash;
  if (hash && hash.startsWith('#layout=')) {
    try {
      const encoded = hash.slice('#layout='.length);
      const decoded = JSON.parse(decodeURIComponent(atob(encoded)));
      if (Array.isArray(decoded)) {
        state.placed = decoded.map(arr => ({
          uid: uid(),
          defId: arr[0],
          x: arr[1],
          y: arr[2],
          w: arr[3],
          h: arr[4],
        }));
        showToast('已从分享链接加载布局！');
        pushHistory();
        return;
      }
    } catch (e) {
      console.warn('分享链接解析失败', e);
    }
  }

  // 2. Load from localStorage
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.customDefs)) {
        state.catalog.push(...parsed.customDefs);
      }
      if (parsed.customTextures && typeof parsed.customTextures === 'object') {
        state.customTextures = parsed.customTextures;
      }
      if (Array.isArray(parsed.placed)) {
        state.placed = parsed.placed;
      }
      pushHistory();
      return;
    }
  } catch (e) {
    console.warn('读取本地存档失败', e);
  }

  // 3. First visit: load sample layout
  loadPresetLayout(false);
}

// ======================== Rulers & Transform ========================
function buildRulers() {
  const topFrag = document.createDocumentFragment();
  for (let x = 0; x < GRID_COLS; x++) {
    const cell = document.createElement('div');
    cell.className = 'ruler-cell' + ((x + 1) % 6 === 0 || x === 0 ? ' major' : '');
    cell.textContent = x + 1;
    topFrag.appendChild(cell);
  }
  el.rulerTop.appendChild(topFrag);

  const leftFrag = document.createDocumentFragment();
  for (let y = 0; y < GRID_ROWS; y++) {
    const cell = document.createElement('div');
    cell.className = 'ruler-cell' + ((y + 1) % 6 === 0 || y === 0 ? ' major' : '');
    cell.textContent = y + 1;
    leftFrag.appendChild(cell);
  }
  el.rulerLeft.appendChild(leftFrag);
}

function applyTransform() {
  el.boardTransform.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
  el.zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
}

function fitToViewport() {
  const rect = el.viewport.getBoundingClientRect();
  const boardW = GRID_COLS * CELL_SIZE + RULER_SIZE;
  const boardH = GRID_ROWS * CELL_SIZE + RULER_SIZE;
  const padding = 28;
  const scaleX = (rect.width - padding * 2) / boardW;
  const scaleY = (rect.height - padding * 2) / boardH;
  state.zoom = Math.max(0.4, Math.min(1.25, Math.min(scaleX, scaleY)));
  state.panX = Math.round((rect.width - boardW * state.zoom) / 2);
  state.panY = Math.round((rect.height - boardH * state.zoom) / 2);
  applyTransform();
}

function setZoom(nextZoom, anchorClientX = null, anchorClientY = null) {
  const clamped = Math.max(0.4, Math.min(2.2, nextZoom));
  const rect = el.viewport.getBoundingClientRect();
  const ax = anchorClientX !== null ? anchorClientX - rect.left : rect.width / 2;
  const ay = anchorClientY !== null ? anchorClientY - rect.top : rect.height / 2;
  const worldX = (ax - state.panX) / state.zoom;
  const worldY = (ay - state.panY) / state.zoom;
  state.zoom = clamped;
  state.panX = ax - worldX * state.zoom;
  state.panY = ay - worldY * state.zoom;
  applyTransform();
}

// ======================== Rendering ========================
function renderCategoryTabs() {
  el.categoryTabs.innerHTML = '';
  for (const cat of CATEGORIES) {
    const btn = document.createElement('button');
    btn.className = 'cat-tab' + (state.activeCategory === cat.id ? ' active' : '');
    btn.textContent = cat.label;
    btn.onclick = () => {
      state.activeCategory = cat.id;
      renderCategoryTabs();
      renderPalette();
    };
    el.categoryTabs.appendChild(btn);
  }
}

function renderPalette() {
  const q = state.searchQuery.trim().toLowerCase();
  const list = state.catalog.filter(def => {
    if (state.activeCategory !== 'all' && def.category !== state.activeCategory) return false;
    if (!q) return true;
    return (
      def.name.toLowerCase().includes(q) ||
      (def.enName && def.enName.toLowerCase().includes(q)) ||
      (def.desc && def.desc.toLowerCase().includes(q))
    );
  });

  el.paletteList.innerHTML = '';
  const frag = document.createDocumentFragment();

  for (const def of list) {
    const count = getPlacedCount(def.id);
    const isMaxed = def.maxCount > 0 && count >= def.maxCount;
    const isSelectedBrush = state.brush && state.brush.defId === def.id;

    const card = document.createElement('div');
    card.className = 'palette-card';
    if (def.rarity) card.classList.add('rarity-' + def.rarity);
    if (isMaxed) card.classList.add('maxed');
    if (isSelectedBrush) card.classList.add('selected');
    card.draggable = true;
    card.title = `${def.name} (${def.enName || ''})\n占格: ${def.w}×${def.h}\n${def.desc || ''}`;

    if (def.rarity) {
      const tag = document.createElement('span');
      tag.className = `rarity-tag ${def.rarity}`;
      tag.textContent = def.rarity;
      card.appendChild(tag);
    }

    const img = document.createElement('img');
    img.className = 'palette-thumb';
    img.src = getSprite(def.id);
    img.alt = def.name;
    card.appendChild(img);

    const name = document.createElement('div');
    name.className = 'palette-name';
    name.textContent = def.name;
    card.appendChild(name);

    const meta = document.createElement('div');
    meta.className = 'palette-meta';
    const sizePill = document.createElement('span');
    sizePill.className = 'size-pill';
    sizePill.textContent = `${def.w}×${def.h}`;
    const countPill = document.createElement('span');
    countPill.className = 'count-pill' + (isMaxed ? ' at-max' : '');
    countPill.textContent = def.maxCount > 0 ? `${count}/${def.maxCount}` : `已放 ${count}`;
    meta.append(sizePill, countPill);
    card.appendChild(meta);

    // Click to toggle brush mode
    card.addEventListener('click', () => {
      if (state.brush && state.brush.defId === def.id) {
        clearBrush();
      } else {
        selectBrush(def.id);
      }
    });

    // HTML5 Drag start from sidebar
    card.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', def.id);
      e.dataTransfer.effectAllowed = 'copy';
      state.dragFromPalette = { defId: def.id, w: def.w, h: def.h };
    });
    card.addEventListener('dragend', () => {
      state.dragFromPalette = null;
      hideGhost();
    });

    frag.appendChild(card);
  }

  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.style.gridColumn = '1 / -1';
    empty.style.textAlign = 'center';
    empty.style.padding = '24px 8px';
    empty.style.color = 'var(--text-secondary)';
    empty.textContent = '没有找到匹配的建筑或装饰';
    frag.appendChild(empty);
  }

  el.paletteList.appendChild(frag);
}

function renderPlaced() {
  el.placedLayer.innerHTML = '';
  const frag = document.createDocumentFragment();

  for (const item of state.placed) {
    const def = getDef(item.defId);
    if (!def) continue;

    const node = document.createElement('div');
    node.className = 'placed-item';
    if (def.isRoad) node.classList.add('is-road');
    if (item.uid === state.selectedUid) node.classList.add('selected');
    node.dataset.uid = item.uid;
    node.style.left = item.x * CELL_SIZE + 'px';
    node.style.top = item.y * CELL_SIZE + 'px';
    node.style.width = item.w * CELL_SIZE + 'px';
    node.style.height = item.h * CELL_SIZE + 'px';
    node.title = `${def.name} (${item.w}×${item.h}) @ (${item.x + 1}, ${item.y + 1})`;

    const inner = document.createElement('div');
    inner.className = 'placed-item-inner';

    const img = document.createElement('img');
    img.src = getSprite(def.id);
    img.alt = def.name;
    inner.appendChild(img);

    if (!def.isRoad) {
      const label = document.createElement('div');
      label.className = 'placed-label';
      label.textContent = def.name;
      inner.appendChild(label);
    }

    node.appendChild(inner);
    frag.appendChild(node);
  }

  el.placedLayer.appendChild(frag);
  updateStats();
}

function updateStats() {
  const totalCells = GRID_COLS * GRID_ROWS;
  const usedCells = state.placed.reduce((sum, item) => sum + item.w * item.h, 0);
  const pct = ((usedCells / totalCells) * 100).toFixed(1);
  el.statCount.textContent = `已放置: ${state.placed.length} 个`;
  el.statArea.textContent = `占格: ${usedCells} / ${totalCells} (${pct}%)`;
}

function renderInspector() {
  const item = state.placed.find(p => p.uid === state.selectedUid);
  if (!item) {
    el.inspector.classList.add('hidden');
    return;
  }
  const def = getDef(item.defId);
  if (!def) return;

  el.inspector.classList.remove('hidden');
  el.inspImg.src = getSprite(def.id);
  el.inspName.textContent = def.name;
  el.inspEn.textContent = def.enName || '自定义建筑';
  el.inspBadge.textContent = def.rarity ? `${def.rarity} 品质` : `${item.w}×${item.h} 网格`;
  el.inspDesc.textContent = def.desc || '可在 48×36 主城网格中自由排布。';
  el.inspX.value = item.x;
  el.inspY.value = item.y;
  el.inspW.value = item.w;
  el.inspH.value = item.h;
}

function renderAll() {
  renderPlaced();
  renderPalette();
  renderInspector();
  updateHistoryButtons();
}

// ======================== Brush & Ghost ========================
function setMode(mode) {
  state.mode = mode;
  if (mode !== 'select') clearBrush();
  el.btnModeSelect.classList.toggle('active', mode === 'select');
  el.btnModePan.classList.toggle('active', mode === 'pan');
  el.btnModeErase.classList.toggle('active', mode === 'erase');
  el.viewport.classList.toggle('panning', mode === 'pan');
  el.viewport.classList.toggle('erasing', mode === 'erase');
}

function selectBrush(defId) {
  const def = getDef(defId);
  if (!def) return;
  setMode('select');
  state.brush = { defId: def.id, w: def.w, h: def.h };
  el.brushImg.src = getSprite(def.id);
  el.brushName.textContent = def.name;
  el.brushSize.textContent = `${def.w}×${def.h}`;
  el.brushBar.classList.remove('hidden');
  renderPalette();
}

function clearBrush() {
  state.brush = null;
  el.brushBar.classList.add('hidden');
  hideGhost();
  renderPalette();
}

function showGhost(defId, gx, gy, w, h, ignoreUid = null) {
  const valid = !hasCollision(gx, gy, w, h, ignoreUid);
  el.ghost.classList.remove('hidden', 'valid', 'invalid');
  el.ghost.classList.add(valid ? 'valid' : 'invalid');
  el.ghost.style.left = gx * CELL_SIZE + 'px';
  el.ghost.style.top = gy * CELL_SIZE + 'px';
  el.ghost.style.width = w * CELL_SIZE + 'px';
  el.ghost.style.height = h * CELL_SIZE + 'px';

  const sprite = getSprite(defId);
  if (el.ghost.dataset.defId !== defId) {
    el.ghost.dataset.defId = defId;
    el.ghost.innerHTML = `<img src="${sprite}" alt="" />`;
  }
  return valid;
}

function hideGhost() {
  el.ghost.classList.add('hidden');
}

// ======================== Placement & Editing Actions ========================
function placeBuilding(defId, gx, gy, w, h, silent = false) {
  const def = getDef(defId);
  if (!def) return false;
  if (hasCollision(gx, gy, w, h)) {
    if (!silent) showToast('此处空间不足或与已有建筑重叠');
    return false;
  }
  if (def.maxCount > 0 && getPlacedCount(defId) >= def.maxCount) {
    if (!silent) showToast(`提示：${def.name} 已达到游戏内常规上限 (${def.maxCount} 个)，仍已为你放置`);
  }
  const newItem = { uid: uid(), defId, x: gx, y: gy, w, h };
  state.placed.push(newItem);
  state.selectedUid = newItem.uid;
  pushHistory();
  renderAll();
  return true;
}

function removeBuilding(targetUid, recordHistory = true) {
  const idx = state.placed.findIndex(p => p.uid === targetUid);
  if (idx === -1) return false;
  state.placed.splice(idx, 1);
  if (state.selectedUid === targetUid) state.selectedUid = null;
  if (recordHistory) pushHistory();
  renderAll();
  return true;
}

function rotateSelectedOrBrush() {
  if (state.brush) {
    const tmp = state.brush.w;
    state.brush.w = state.brush.h;
    state.brush.h = tmp;
    el.brushSize.textContent = `${state.brush.w}×${state.brush.h}`;
    showToast(`已旋转为 ${state.brush.w}×${state.brush.h}`);
    return;
  }
  const item = state.placed.find(p => p.uid === state.selectedUid);
  if (!item) return;
  if (item.w === item.h) {
    showToast('正方形建筑旋转后尺寸不变');
    return;
  }
  const nextW = item.h;
  const nextH = item.w;
  if (hasCollision(item.x, item.y, nextW, nextH, item.uid)) {
    showToast('旋转后空间不足或会与周围建筑重叠');
    return;
  }
  item.w = nextW;
  item.h = nextH;
  pushHistory();
  renderAll();
}

function duplicateSelected() {
  const item = state.placed.find(p => p.uid === state.selectedUid);
  if (!item) return;
  // Find nearest free spot around the item
  const candidates = [
    [item.x + item.w, item.y],
    [item.x, item.y + item.h],
    [item.x - item.w, item.y],
    [item.x, item.y - item.h],
  ];
  for (const [cx, cy] of candidates) {
    if (!hasCollision(cx, cy, item.w, item.h)) {
      placeBuilding(item.defId, cx, cy, item.w, item.h);
      return;
    }
  }
  // Fallback: enter brush mode
  selectBrush(item.defId);
  showToast('附近已满，已切换为放置模式，点击空位即可放置');
}

// ======================== Board & Viewport Events ========================
function bindBoardEvents() {
  // HTML5 Drag Over / Drop from Sidebar
  el.gridBoard.addEventListener('dragover', e => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const drag = state.dragFromPalette;
    if (!drag) return;
    const { gx, gy } = clientToGrid(e.clientX, e.clientY);
    const cx = Math.max(0, Math.min(GRID_COLS - drag.w, gx - Math.floor(drag.w / 2)));
    const cy = Math.max(0, Math.min(GRID_ROWS - drag.h, gy - Math.floor(drag.h / 2)));
    showGhost(drag.defId, cx, cy, drag.w, drag.h);
  });

  el.gridBoard.addEventListener('dragleave', e => {
    if (!el.gridBoard.contains(e.relatedTarget)) hideGhost();
  });

  el.gridBoard.addEventListener('drop', e => {
    e.preventDefault();
    const defId = e.dataTransfer.getData('text/plain') || state.dragFromPalette?.defId;
    hideGhost();
    if (!defId) return;
    const def = getDef(defId);
    if (!def) return;
    const { gx, gy } = clientToGrid(e.clientX, e.clientY);
    const cx = Math.max(0, Math.min(GRID_COLS - def.w, gx - Math.floor(def.w / 2)));
    const cy = Math.max(0, Math.min(GRID_ROWS - def.h, gy - Math.floor(def.h / 2)));
    placeBuilding(def.id, cx, cy, def.w, def.h);
  });

  // Wheel Zoom
  el.viewport.addEventListener('wheel', e => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    setZoom(state.zoom * factor, e.clientX, e.clientY);
  }, { passive: false });

  // Prevent context menu on board (right-click pans)
  el.viewport.addEventListener('contextmenu', e => e.preventDefault());

  // Pointer Down on Viewport
  el.viewport.addEventListener('mousedown', e => {
    // Panning: right click, middle click, space+left, or pan mode
    if (e.button === 1 || e.button === 2 || state.spacePressed || state.mode === 'pan') {
      state.isPanning = true;
      state.panStart = { x: e.clientX - state.panX, y: e.clientY - state.panY };
      el.viewport.classList.add('panning', 'is-dragging');
      return;
    }

    if (e.button !== 0) return;

    const placedEl = e.target.closest('.placed-item');

    // Erase mode
    if (state.mode === 'erase') {
      state.isErasingDrag = true;
      if (placedEl) removeBuilding(placedEl.dataset.uid);
      return;
    }

    // Brush placement mode
    if (state.brush) {
      const { gx, gy } = clientToGrid(e.clientX, e.clientY);
      const cx = Math.max(0, Math.min(GRID_COLS - state.brush.w, gx - Math.floor(state.brush.w / 2)));
      const cy = Math.max(0, Math.min(GRID_ROWS - state.brush.h, gy - Math.floor(state.brush.h / 2)));
      const placedOk = placeBuilding(state.brush.defId, cx, cy, state.brush.w, state.brush.h, state.brush.w === 1 && state.brush.h === 1);
      if (state.brush.w === 1 && state.brush.h === 1) {
        state.isPainting = true;
      } else if (placedOk) {
        // Keep brush active so user can easily place multiple mines/barracks
      }
      return;
    }

    // Select & Drag existing placed item
    if (placedEl) {
      const targetUid = placedEl.dataset.uid;
      const item = state.placed.find(p => p.uid === targetUid);
      if (!item) return;
      state.selectedUid = targetUid;
      renderAll();
      const { gx, gy } = clientToGrid(e.clientX, e.clientY);
      state.draggingPlaced = {
        uid: item.uid,
        defId: item.defId,
        w: item.w,
        h: item.h,
        offsetX: gx - item.x,
        offsetY: gy - item.y,
        origX: item.x,
        origY: item.y,
        lastX: item.x,
        lastY: item.y,
      };
      return;
    }

    // Clicked empty grid: deselect
    if (state.selectedUid) {
      state.selectedUid = null;
      renderAll();
    }
  });

  // Pointer Move
  window.addEventListener('mousemove', e => {
    if (state.isPanning && state.panStart) {
      state.panX = e.clientX - state.panStart.x;
      state.panY = e.clientY - state.panStart.y;
      applyTransform();
      return;
    }

    const { gx, gy } = clientToGrid(e.clientX, e.clientY);
    if (gx >= 0 && gx < GRID_COLS && gy >= 0 && gy < GRID_ROWS) {
      el.statCoords.textContent = `坐标: X ${gx + 1}, Y ${gy + 1}`;
    } else {
      el.statCoords.textContent = '坐标: --, --';
    }

    // Continuous erasing
    if (state.isErasingDrag && state.mode === 'erase') {
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('.placed-item');
      if (target) removeBuilding(target.dataset.uid);
      return;
    }

    // Dragging an existing building
    if (state.draggingPlaced) {
      const d = state.draggingPlaced;
      const nx = Math.max(0, Math.min(GRID_COLS - d.w, gx - d.offsetX));
      const ny = Math.max(0, Math.min(GRID_ROWS - d.h, gy - d.offsetY));
      d.lastX = nx;
      d.lastY = ny;
      showGhost(d.defId, nx, ny, d.w, d.h, d.uid);
      return;
    }

    // Brush hover / continuous 1x1 painting
    if (state.brush && gx >= 0 && gx < GRID_COLS && gy >= 0 && gy < GRID_ROWS) {
      const cx = Math.max(0, Math.min(GRID_COLS - state.brush.w, gx - Math.floor(state.brush.w / 2)));
      const cy = Math.max(0, Math.min(GRID_ROWS - state.brush.h, gy - Math.floor(state.brush.h / 2)));
      showGhost(state.brush.defId, cx, cy, state.brush.w, state.brush.h);
      if (state.isPainting && state.brush.w === 1 && state.brush.h === 1) {
        if (!hasCollision(cx, cy, 1, 1)) {
          placeBuilding(state.brush.defId, cx, cy, 1, 1, true);
        }
      }
    } else if (state.brush) {
      hideGhost();
    }
  });

  // Pointer Up
  window.addEventListener('mouseup', () => {
    if (state.isPanning) {
      state.isPanning = false;
      state.panStart = null;
      el.viewport.classList.remove('is-dragging');
      if (state.mode !== 'pan' && !state.spacePressed) {
        el.viewport.classList.remove('panning');
      }
    }

    if (state.isPainting) state.isPainting = false;
    if (state.isErasingDrag) state.isErasingDrag = false;

    if (state.draggingPlaced) {
      const d = state.draggingPlaced;
      state.draggingPlaced = null;
      hideGhost();
      if (d.lastX !== d.origX || d.lastY !== d.origY) {
        if (!hasCollision(d.lastX, d.lastY, d.w, d.h, d.uid)) {
          const item = state.placed.find(p => p.uid === d.uid);
          if (item) {
            item.x = d.lastX;
            item.y = d.lastY;
            pushHistory();
            renderAll();
          }
        } else {
          showToast('目标位置被占用，已还原原位');
        }
      }
    }
  });
}

// ======================== Export PNG / JSON / Share ========================
async function exportPNG() {
  showToast('正在生成高清 PNG 布局图...');
  const scale = 2;
  const pad = 32;
  const canvasW = (GRID_COLS * CELL_SIZE + pad * 2) * scale;
  const canvasH = (GRID_ROWS * CELL_SIZE + pad * 2 + 28) * scale;
  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  // Background
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, canvasW / scale, canvasH / scale);

  // Title bar
  ctx.fillStyle = '#e6edf3';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('Last War 主城布局图 (48 × 36)', pad, 22);
  ctx.fillStyle = '#8b949e';
  ctx.font = '12px sans-serif';
  ctx.fillText(`建筑总数: ${state.placed.length}  |  Generated by Last War Base Planner`, pad + 260, 22);

  const ox = pad;
  const oy = pad + 12;
  const bw = GRID_COLS * CELL_SIZE;
  const bh = GRID_ROWS * CELL_SIZE;

  // Grass board
  ctx.fillStyle = '#233128';
  ctx.fillRect(ox, oy, bw, bh);

  // Grid lines
  for (let x = 0; x <= GRID_COLS; x++) {
    ctx.strokeStyle = x % 6 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)';
    ctx.lineWidth = x % 6 === 0 ? 1 : 0.7;
    ctx.beginPath();
    ctx.moveTo(ox + x * CELL_SIZE, oy);
    ctx.lineTo(ox + x * CELL_SIZE, oy + bh);
    ctx.stroke();
  }
  for (let y = 0; y <= GRID_ROWS; y++) {
    ctx.strokeStyle = y % 6 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)';
    ctx.lineWidth = y % 6 === 0 ? 1 : 0.7;
    ctx.beginPath();
    ctx.moveTo(ox, oy + y * CELL_SIZE);
    ctx.lineTo(ox + bw, oy + y * CELL_SIZE);
    ctx.stroke();
  }

  // Load images & draw buildings (roads first)
  const ordered = [...state.placed].sort((a, b) => {
    const da = getDef(a.defId)?.isRoad ? 0 : 1;
    const db = getDef(b.defId)?.isRoad ? 0 : 1;
    return da - db;
  });

  const loadImg = src => new Promise(res => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });

  const showLabels = document.getElementById('chk-labels').checked;

  for (const item of ordered) {
    const def = getDef(item.defId);
    if (!def) continue;
    const ix = ox + item.x * CELL_SIZE;
    const iy = oy + item.y * CELL_SIZE;
    const iw = item.w * CELL_SIZE;
    const ih = item.h * CELL_SIZE;
    const img = await loadImg(getSprite(def.id));
    if (img) {
      const m = def.isRoad ? 0 : 2;
      ctx.drawImage(img, ix + m, iy + m, iw - m * 2, ih - m * 2);
    }
    if (showLabels && !def.isRoad) {
      ctx.fillStyle = 'rgba(9,13,18,0.78)';
      ctx.fillRect(ix + 2, iy + ih - 14, iw - 4, 12);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(def.name.slice(0, 8), ix + iw / 2, iy + ih - 5);
    }
  }

  // Border
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.strokeRect(ox, oy, bw, bh);

  const link = document.createElement('a');
  link.download = `last-war-base-48x36.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('高清 PNG 布局图已导出！');
}

function exportJSON() {
  const payload = {
    version: 1,
    grid: { cols: GRID_COLS, rows: GRID_ROWS },
    placed: state.placed,
    customDefs: state.catalog.filter(d => d.isCustom),
    customTextures: state.customTextures,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `last-war-layout-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('布局 JSON 已导出！');
}

function importJSON(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!Array.isArray(data.placed)) throw new Error('格式不正确');
      state.catalog = DEFAULT_BUILDINGS.map(d => ({ ...d }));
      if (Array.isArray(data.customDefs)) state.catalog.push(...data.customDefs);
      if (data.customTextures) state.customTextures = data.customTextures;
      state.spriteCache = {};
      state.placed = data.placed;
      state.selectedUid = null;
      pushHistory();
      renderAll();
      showToast('布局 JSON 导入成功！');
    } catch (err) {
      showToast('导入失败：JSON 文件格式无效');
    }
  };
  reader.readAsText(file);
}

function copyShareLink() {
  const compact = state.placed.map(p => [p.defId, p.x, p.y, p.w, p.h]);
  const encoded = btoa(encodeURIComponent(JSON.stringify(compact)));
  const url = `${window.location.origin}${window.location.pathname}#layout=${encoded}`;
  navigator.clipboard?.writeText(url).then(
    () => showToast('分享链接已复制到剪贴板！'),
    () => {
      window.location.hash = 'layout=' + encoded;
      showToast('已更新地址栏分享链接，直接复制浏览器地址即可');
    }
  );
}

// ======================== Sample Preset Layout ========================
function loadPresetLayout(record = true) {
  const items = [];
  const add = (defId, x, y, w, h) => {
    const def = getDef(defId);
    if (!def) return;
    items.push({ uid: uid(), defId, x, y, w: w || def.w, h: h || def.h });
  };

  // Main Crossroad Avenue (X=23,24 and Y=17,18)
  for (let x = 4; x < 44; x++) {
    if (x === 23 || x === 24) continue;
    add('road_asphalt', x, 17, 1, 1);
  }
  for (let y = 3; y < 33; y++) {
    if (y === 17) continue;
    add('road_asphalt', 23, y, 1, 1);
  }
  add('road_cross', 23, 17, 1, 1);

  // Core Zone (Center-North)
  add('hq', 22, 11, 4, 4);
  add('alliance_center', 18, 12, 3, 3);
  add('tech_center', 27, 12, 3, 3);
  add('tech_center', 31, 12, 3, 3);
  add('radar_station', 14, 12, 3, 3);
  add('drone_center', 18, 8, 3, 3);
  add('gear_factory', 27, 8, 3, 3);
  add('tavern', 22, 7, 3, 3);
  add('arena', 31, 8, 3, 3);
  add('alert_tower', 25, 8, 2, 2);

  // Military Zone (West-South)
  add('barracks', 9, 19, 3, 3);
  add('barracks', 13, 19, 3, 3);
  add('barracks', 9, 23, 3, 3);
  add('barracks', 13, 23, 3, 3);
  add('tank_center', 17, 19, 3, 3);
  add('aircraft_center', 17, 23, 3, 3);
  add('missile_center', 17, 27, 3, 3);
  add('drill_ground', 9, 27, 4, 3);
  add('drill_ground', 13, 27, 4, 3);
  add('hospital', 5, 19, 3, 3);
  add('hospital', 5, 23, 3, 3);
  add('emergency_center', 5, 27, 3, 3);

  // Economy & Resource Zone (East-South)
  for (let i = 0; i < 4; i++) add('gold_mine', 26 + i * 3, 19, 2, 2);
  for (let i = 0; i < 4; i++) add('iron_mine', 26 + i * 3, 22, 2, 2);
  for (let i = 0; i < 4; i++) add('farmland', 26 + i * 3, 25, 2, 2);
  for (let i = 0; i < 4; i++) add('smelter', 26 + i * 3, 28, 2, 2);
  for (let i = 0; i < 4; i++) add('training_base', 39, 19 + i * 3, 2, 2);
  add('food_warehouse', 39, 12, 2, 2);
  add('iron_warehouse', 42, 12, 2, 2);
  add('coin_vault', 39, 9, 2, 2);
  add('chip_lab', 35, 12, 3, 3);

  // UR Decoration Plaza (North-West)
  add('ur_win2025', 6, 8, 2, 2);
  add('ur_torch_relay', 9, 8, 2, 2);
  add('ur_rock_end', 12, 8, 2, 2);
  add('ur_god_judgement', 6, 11, 2, 2);
  add('ur_eternal_pyramid', 9, 11, 2, 2);
  add('ur_tower_victory', 12, 11, 2, 2);
  add('sr_fountain', 20, 19, 2, 2);

  // Perimeter Walls (North & South accents)
  for (let x = 4; x <= 43; x += 1) {
    if (x === 23) continue;
    add('wall', x, 3, 1, 1);
    add('wall', x, 32, 1, 1);
  }

  state.placed = items;
  state.selectedUid = null;
  if (record) pushHistory();
  else {
    state.history = [JSON.stringify(state.placed)];
    state.historyIndex = 0;
  }
  renderAll();
}

// ======================== UI Wiring ========================
function bindUIEvents() {
  // Modes
  el.btnModeSelect.onclick = () => setMode('select');
  el.btnModePan.onclick = () => setMode('pan');
  el.btnModeErase.onclick = () => setMode('erase');

  // Undo / Redo
  el.btnUndo.onclick = undo;
  el.btnRedo.onclick = redo;

  // Zoom
  document.getElementById('btn-zoom-in').onclick = () => setZoom(state.zoom + 0.15);
  document.getElementById('btn-zoom-out').onclick = () => setZoom(state.zoom - 0.15);
  document.getElementById('btn-zoom-fit').onclick = fitToViewport;

  // Toggles
  document.getElementById('chk-labels').onchange = e => {
    el.gridBoard.classList.toggle('hide-labels', !e.target.checked);
  };
  document.getElementById('chk-grid').onchange = e => {
    el.gridBoard.classList.toggle('hide-grid', !e.target.checked);
  };

  // Preset & Clear
  document.getElementById('btn-preset').onclick = () => {
    if (state.placed.length === 0 || confirm('加载示例主城布局将覆盖当前排布，是否继续？')) {
      loadPresetLayout(true);
      showToast('已加载参考主城布局');
    }
  };
  document.getElementById('btn-clear').onclick = () => {
    if (state.placed.length === 0) return;
    if (confirm('确定要清空整个 48×36 网格吗？（之后可按 Ctrl+Z 撤销）')) {
      state.placed = [];
      state.selectedUid = null;
      pushHistory();
      renderAll();
      showToast('已清空网格');
    }
  };

  // Save/Export Dropdown
  const ioBtn = document.getElementById('btn-io-menu');
  ioBtn.onclick = e => {
    e.stopPropagation();
    el.ioDropdown.classList.toggle('hidden');
  };
  window.addEventListener('click', () => el.ioDropdown.classList.add('hidden'));
  document.getElementById('btn-export-png').onclick = exportPNG;
  document.getElementById('btn-export-json').onclick = exportJSON;
  document.getElementById('btn-import-json').onclick = () => el.fileImportJson.click();
  document.getElementById('btn-copy-share').onclick = copyShareLink;

  el.fileImportJson.onchange = e => {
    const file = e.target.files[0];
    if (file) importJSON(file);
    e.target.value = '';
  };

  // Search
  el.searchInput.oninput = e => {
    state.searchQuery = e.target.value;
    el.btnSearchClear.classList.toggle('hidden', !state.searchQuery);
    renderPalette();
  };
  el.btnSearchClear.onclick = () => {
    state.searchQuery = '';
    el.searchInput.value = '';
    el.btnSearchClear.classList.add('hidden');
    renderPalette();
  };

  // Brush cancel
  el.btnCancelBrush.onclick = clearBrush;

  // Inspector controls
  document.getElementById('btn-close-inspector').onclick = () => {
    state.selectedUid = null;
    renderAll();
  };
  document.getElementById('btn-insp-rotate').onclick = rotateSelectedOrBrush;
  document.getElementById('btn-insp-duplicate').onclick = duplicateSelected;
  document.getElementById('btn-insp-delete').onclick = () => {
    if (state.selectedUid) removeBuilding(state.selectedUid);
  };
  document.getElementById('btn-insp-upload-tex').onclick = () => el.fileReplaceTex.click();

  el.fileReplaceTex.onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || !state.selectedUid) return;
    const item = state.placed.find(p => p.uid === state.selectedUid);
    if (!item) return;
    try {
      const dataUrl = await resizeImageFile(file, 256);
      state.customTextures[item.defId] = dataUrl;
      saveToStorage();
      renderAll();
      showToast('贴图已替换并自动保存！');
    } catch {
      showToast('图片读取失败');
    }
  };

  const applyInspGeometry = () => {
    const item = state.placed.find(p => p.uid === state.selectedUid);
    if (!item) return;
    const nx = Math.max(0, Math.min(GRID_COLS - 1, parseInt(el.inspX.value, 10) || 0));
    const ny = Math.max(0, Math.min(GRID_ROWS - 1, parseInt(el.inspY.value, 10) || 0));
    const nw = Math.max(1, Math.min(12, parseInt(el.inspW.value, 10) || item.w));
    const nh = Math.max(1, Math.min(12, parseInt(el.inspH.value, 10) || item.h));
    if (hasCollision(nx, ny, nw, nh, item.uid)) {
      showToast('该位置/尺寸超出边界或与其他建筑重叠');
      renderInspector();
      return;
    }
    item.x = nx;
    item.y = ny;
    item.w = nw;
    item.h = nh;
    pushHistory();
    renderAll();
  };
  [el.inspX, el.inspY, el.inspW, el.inspH].forEach(inp => {
    inp.onchange = applyInspGeometry;
  });

  // Custom Building Modal
  const closeModal = () => el.customModal.classList.add('hidden');
  document.getElementById('btn-add-custom').onclick = () => el.customModal.classList.remove('hidden');
  document.getElementById('btn-close-modal').onclick = closeModal;
  document.getElementById('btn-cancel-modal').onclick = closeModal;

  el.customForm.onsubmit = async e => {
    e.preventDefault();
    const name = document.getElementById('custom-name').value.trim();
    const w = Math.max(1, Math.min(10, parseInt(document.getElementById('custom-w').value, 10) || 2));
    const h = Math.max(1, Math.min(10, parseInt(document.getElementById('custom-h').value, 10) || 2));
    const maxCount = Math.max(0, parseInt(document.getElementById('custom-max').value, 10) || 0);
    const category = document.getElementById('custom-cat').value;
    const color = document.getElementById('custom-color').value;
    const imgFile = document.getElementById('custom-image').files[0];

    const newDef = {
      id: 'custom_' + Date.now().toString(36),
      name,
      enName: 'Custom Structure',
      category,
      w,
      h,
      maxCount,
      color,
      spriteType: 'decor_sr',
      desc: '用户自定义添加的建筑/装饰。',
      isCustom: true,
    };

    if (imgFile) {
      try {
        state.customTextures[newDef.id] = await resizeImageFile(imgFile, 256);
      } catch {
        showToast('自定义图片读取失败，已使用默认矢量贴图');
      }
    }

    state.catalog.unshift(newDef);
    saveToStorage();
    el.customForm.reset();
    closeModal();
    state.activeCategory = 'all';
    renderCategoryTabs();
    renderPalette();
    selectBrush(newDef.id);
    showToast(`已添加自定义建筑「${name}」`);
  };

  // Keyboard shortcuts
  window.addEventListener('keydown', e => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

    if (e.code === 'Space') {
      e.preventDefault();
      state.spacePressed = true;
      el.viewport.classList.add('panning');
    } else if (e.key === 'Escape') {
      clearBrush();
      state.selectedUid = null;
      setMode('select');
      renderAll();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    } else if (e.key.toLowerCase() === 'r') {
      rotateSelectedOrBrush();
    } else if (e.key.toLowerCase() === 'd') {
      if (state.selectedUid) {
        e.preventDefault();
        duplicateSelected();
      }
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (state.selectedUid) {
        e.preventDefault();
        removeBuilding(state.selectedUid);
      }
    } else if (e.key.toLowerCase() === 'v') {
      setMode('select');
    } else if (e.key.toLowerCase() === 'e') {
      setMode('erase');
    }
  });

  window.addEventListener('keyup', e => {
    if (e.code === 'Space') {
      state.spacePressed = false;
      if (state.mode !== 'pan' && !state.isPanning) {
        el.viewport.classList.remove('panning');
      }
    }
  });

  window.addEventListener('resize', () => applyTransform());
}

// ======================== Init ========================
function init() {
  buildRulers();
  loadInitialState();
  renderCategoryTabs();
  renderAll();
  bindBoardEvents();
  bindUIEvents();
  requestAnimationFrame(fitToViewport);
}

init();
