/* ===== State ===== */
const state = {
  apiKey: localStorage.getItem('kfood_api_key') || '',
  history: JSON.parse(localStorage.getItem('kfood_history') || '[]'),
  currentImage: null,
  currentResult: null,
  currentFilter: 'all',
};

/* ===== DOM ===== */
const $ = id => document.getElementById(id);
const uploadArea   = $('uploadArea');
const fileInput    = $('fileInput');
const cameraInput  = $('cameraInput');
const previewArea  = $('previewArea');
const previewImg   = $('previewImg');
const retakeBtn    = $('retakeBtn');
const analyzeBtn   = $('analyzeBtn');
const feedGrid     = $('feedGrid');
const emptyState   = $('emptyState');
const loadingOverlay = $('loadingOverlay');
const todayCalories  = $('todayCalories');
const todayMeals     = $('todayMeals');
const avgScore       = $('avgScore');
const apiModal       = $('apiModal');
const apiKeyInput    = $('apiKeyInput');
const analysisModal  = $('analysisModal');
const analysisContent = $('analysisContent');

/* ===== API Key Modal ===== */
$('apiSettingsBtn').addEventListener('click', () => {
  apiKeyInput.value = state.apiKey;
  apiModal.classList.add('open');
});
$('apiModalCancel').addEventListener('click', () => apiModal.classList.remove('open'));
$('apiModalSave').addEventListener('click', () => {
  state.apiKey = apiKeyInput.value.trim();
  localStorage.setItem('kfood_api_key', state.apiKey);
  apiModal.classList.remove('open');
  showToast('API 키가 저장되었습니다');
});
apiModal.addEventListener('click', e => { if (e.target === apiModal) apiModal.classList.remove('open'); });

/* ===== Image Upload ===== */
function loadImage(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const reader = new FileReader();
  reader.onload = e => {
    state.currentImage = e.target.result;
    previewImg.src = e.target.result;
    uploadArea.classList.add('hidden');
    previewArea.classList.remove('hidden');
  };
  reader.readAsDataURL(file);
}

fileInput.addEventListener('change', e => loadImage(e.target.files[0]));
cameraInput.addEventListener('change', e => loadImage(e.target.files[0]));

uploadArea.addEventListener('dragover', e => { e.preventDefault(); uploadArea.classList.add('drag-over'); });
uploadArea.addEventListener('dragleave', () => uploadArea.classList.remove('drag-over'));
uploadArea.addEventListener('drop', e => {
  e.preventDefault();
  uploadArea.classList.remove('drag-over');
  loadImage(e.dataTransfer.files[0]);
});

retakeBtn.addEventListener('click', () => {
  state.currentImage = null;
  previewImg.src = '';
  fileInput.value = '';
  cameraInput.value = '';
  uploadArea.classList.remove('hidden');
  previewArea.classList.add('hidden');
});

/* ===== GPT Vision Analysis ===== */
analyzeBtn.addEventListener('click', async () => {
  if (!state.currentImage) return;
  if (!state.apiKey) {
    showToast('먼저 API 키를 설정해주세요', 'error');
    apiModal.classList.add('open');
    return;
  }
  await analyzeImage(state.currentImage);
});

async function analyzeImage(base64Image) {
  loadingOverlay.classList.remove('hidden');

  const base64Data = base64Image.split(',')[1];
  const mimeType   = base64Image.match(/data:(.*?);/)[1];

  const prompt = `Analyze this food image and return ONLY valid JSON (no markdown, no explanation).

{
  "food_name": "음식 이름 (한글)",
  "food_name_en": "Food name in English",
  "cuisine": "Korean | Chinese | Japanese | Western | FastFood | Dessert | Beverage | Other",
  "k_food_category": "Bibimbap | Kimchi | Kimchi Jjigae | Samgyeopsal | Bulgogi | Japchae | Tteokbokki | Kimbap | Naengmyeon | Galbitang | Other",
  "calories": 0,
  "carbs": 0,
  "protein": 0,
  "fat": 0,
  "sodium": 0,
  "fiber": 0,
  "sugar": 0,
  "confidence": 0.0,
  "health_score": 0,
  "description": "한 줄 설명"
}

All numeric values should be realistic estimates for one serving. health_score is 0-100.`;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${state.apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Data}`, detail: 'low' } },
          ],
        }],
        max_tokens: 400,
      }),
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error?.message || `HTTP ${response.status}`);
    }

    const data = await response.json();
    const raw  = data.choices[0].message.content.trim();
    const json = raw.replace(/```json|```/g, '').trim();
    const result = JSON.parse(json);

    result.health_score = calcHealthScore(result);
    state.currentResult = result;
    loadingOverlay.classList.add('hidden');
    showAnalysisModal(result, state.currentImage);

  } catch (err) {
    loadingOverlay.classList.add('hidden');
    showToast('분석 실패: ' + err.message, 'error');
    console.error(err);
  }
}

/* ===== Health Score ===== */
function calcHealthScore(r) {
  const score = 100
    - (r.sugar  || 0) * 0.3
    - (r.sodium || 0) * 0.02
    + (r.protein|| 0) * 0.2
    + (r.fiber  || 0) * 0.3;
  return Math.min(100, Math.max(0, Math.round(score)));
}

function scoreColor(s) {
  if (s >= 80) return '#10B981';
  if (s >= 60) return '#F59E0B';
  return '#EF4444';
}

function scoreBadgeClass(s) {
  if (s >= 80) return 'health-high';
  if (s >= 60) return 'health-mid';
  return 'health-low';
}

/* ===== Analysis Modal ===== */
function showAnalysisModal(result, imageData) {
  const s = result.health_score;
  analysisContent.innerHTML = `
    <img class="result-img" src="${imageData}" alt="${result.food_name}" />
    <div class="result-header">
      <div>
        <div class="result-food-name">${result.food_name}</div>
        <div class="result-cuisine">${result.cuisine} · ${result.k_food_category !== 'Other' ? result.k_food_category : result.food_name_en}</div>
        ${result.description ? `<div style="font-size:12px;color:var(--muted);margin-top:6px">${result.description}</div>` : ''}
      </div>
      <div class="result-score-circle" style="background:${scoreColor(s)}">
        <span class="result-score-num">${s}</span>
        <span class="result-score-label">건강점수</span>
      </div>
    </div>

    <div class="result-calories">
      <div class="result-cal-num">${result.calories}</div>
      <div class="result-cal-unit">kcal / 1인분</div>
    </div>

    <div class="result-nutrients">
      ${nutrientCard('탄수화물', result.carbs, 'g')}
      ${nutrientCard('단백질',   result.protein, 'g')}
      ${nutrientCard('지방',     result.fat, 'g')}
      ${nutrientCard('나트륨',   result.sodium, 'mg')}
      ${nutrientCard('식이섬유', result.fiber, 'g')}
      ${nutrientCard('당류',     result.sugar, 'g')}
    </div>

    <div class="confidence-bar-wrap">
      <div class="confidence-label">인식 신뢰도 ${Math.round((result.confidence||0)*100)}%</div>
      <div class="confidence-bar">
        <div class="confidence-fill" style="width:${Math.round((result.confidence||0)*100)}%"></div>
      </div>
    </div>

    <div class="meal-select-wrap">
      <span class="meal-select-label">식사 구분</span>
      <div class="meal-select-group">
        ${mealRadio('breakfast','아침')}
        ${mealRadio('lunch','점심',true)}
        ${mealRadio('dinner','저녁')}
        ${mealRadio('snack','간식')}
      </div>
    </div>

    <button class="btn-primary" id="saveBtn" style="width:100%">식단에 저장하기</button>
  `;

  analysisModal.classList.add('open');
  document.getElementById('saveBtn').addEventListener('click', saveRecord);
}

function nutrientCard(label, val, unit) {
  return `<div class="nutrient-card">
    <span class="nutrient-label">${label}</span>
    <span class="nutrient-val">${val ?? '-'}</span>
    <span class="nutrient-unit">${unit}</span>
  </div>`;
}

function mealRadio(val, label, checked=false) {
  return `<input type="radio" class="meal-radio" name="mealType" id="meal_${val}" value="${val}" ${checked?'checked':''}>
  <label class="meal-label" for="meal_${val}">${label}</label>`;
}

$('analysisModalClose').addEventListener('click', () => analysisModal.classList.remove('open'));
analysisModal.addEventListener('click', e => { if (e.target === analysisModal) analysisModal.classList.remove('open'); });

/* ===== Save Record ===== */
function saveRecord() {
  const mealType = document.querySelector('input[name="mealType"]:checked')?.value || 'lunch';
  const record = {
    id: Date.now(),
    date: new Date().toISOString().split('T')[0],
    time: new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }),
    meal: mealType,
    image: state.currentImage,
    ...state.currentResult,
  };

  state.history.unshift(record);
  localStorage.setItem('kfood_history', JSON.stringify(state.history));

  analysisModal.classList.remove('open');
  retakeBtn.click();
  renderFeed();
  updateSummary();
  showToast('식단에 저장되었습니다 ✓');
}

/* ===== Feed Render ===== */
const mealLabel = { breakfast:'아침', lunch:'점심', dinner:'저녁', snack:'간식' };

function renderFeed() {
  const filtered = state.currentFilter === 'all'
    ? state.history
    : state.history.filter(r => r.meal === state.currentFilter);

  if (filtered.length === 0) {
    feedGrid.innerHTML = `<div class="empty-state" id="emptyState">
      <p>🍽️</p><p>아직 식단 기록이 없어요</p><p>음식 사진을 분석해보세요!</p>
    </div>`;
    return;
  }

  feedGrid.innerHTML = filtered.map(r => `
    <div class="feed-card" data-id="${r.id}">
      ${r.image ? `<img class="feed-card-img" src="${r.image}" alt="${r.food_name}" loading="lazy" />` : ''}
      <div class="feed-card-body">
        <div class="feed-card-name">${r.food_name}</div>
        <div class="feed-card-meta">
          <span class="feed-card-cal">${r.calories} kcal</span>
          <span class="health-badge ${scoreBadgeClass(r.health_score)}">${r.health_score}점</span>
        </div>
        <div class="feed-card-meal">${mealLabel[r.meal] || r.meal} · ${r.time || ''}</div>
        <div class="feed-card-date">${r.date}</div>
      </div>
    </div>
  `).join('');

  feedGrid.querySelectorAll('.feed-card').forEach(card => {
    card.addEventListener('click', () => {
      const id = Number(card.dataset.id);
      const record = state.history.find(r => r.id === id);
      if (record) showAnalysisModal(record, record.image);
    });
  });
}

/* ===== Summary ===== */
function updateSummary() {
  const today = new Date().toISOString().split('T')[0];
  const todayRecords = state.history.filter(r => r.date === today);
  const totalCal = todayRecords.reduce((s, r) => s + (r.calories || 0), 0);
  const avg = todayRecords.length
    ? Math.round(todayRecords.reduce((s, r) => s + (r.health_score || 0), 0) / todayRecords.length)
    : null;

  todayCalories.textContent = totalCal.toLocaleString();
  todayMeals.textContent = todayRecords.length;
  avgScore.textContent = avg ?? '-';
}

/* ===== Filter Tabs ===== */
document.querySelectorAll('.filter-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    state.currentFilter = tab.dataset.filter;
    renderFeed();
  });
});

/* ===== Clear ===== */
$('clearBtn').addEventListener('click', () => {
  if (!confirm('식단 기록을 모두 삭제할까요?')) return;
  state.history = [];
  localStorage.removeItem('kfood_history');
  renderFeed();
  updateSummary();
  showToast('기록이 삭제되었습니다');
});

/* ===== Toast ===== */
function showToast(msg, type = 'success') {
  const t = document.createElement('div');
  t.textContent = msg;
  Object.assign(t.style, {
    position: 'fixed', bottom: '28px', left: '50%', transform: 'translateX(-50%)',
    background: type === 'error' ? '#EF4444' : '#111827',
    color: '#fff', padding: '10px 20px', borderRadius: '999px',
    fontSize: '13px', fontWeight: '500', zIndex: '999',
    boxShadow: '0 4px 12px rgba(0,0,0,.2)',
    animation: 'fadeInUp .2s ease',
  });
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

const style = document.createElement('style');
style.textContent = `@keyframes fadeInUp { from { opacity:0; transform:translateX(-50%) translateY(8px); } to { opacity:1; transform:translateX(-50%) translateY(0); } }`;
document.head.appendChild(style);

/* ===== Init ===== */
renderFeed();
updateSummary();
