# K-Food AI Analyzer

> GPT-4o Vision 기반 K-Food 분석 & 식단 기록 서비스

Cal AI의 "사진 → AI 분석 → 영양정보" UX와 Pinterest 스타일 카드 피드를 결합한 K-Food 특화 AI 영양 코치 MVP입니다.

---

## 주요 기능

| 기능 | 설명 |
|---|---|
| 사진 업로드 / 카메라 촬영 | 드래그앤드롭, 파일 선택, 모바일 카메라 지원 |
| GPT-4o Vision 분석 | 음식명, K-Food 분류, 칼로리, 6종 영양소 자동 산출 |
| 건강점수 계산 | 0–100점, 영양소 기반 자체 공식 |
| 식사 구분 저장 | 아침 / 점심 / 저녁 / 간식 선택 후 LocalStorage 저장 |
| Pinterest Masonry 피드 | 식단 히스토리 카드 뷰, 필터 탭 |
| 오늘 요약 | 총 칼로리 · 식사 횟수 · 평균 건강점수 |

---

## 기술 스택

```
Browser (Vanilla JS)
    ↓
OpenAI GPT-4o Vision API
    ↓
Food Analysis Engine (클라이언트 계산)
    ↓
LocalStorage (식단 기록 영속화)
```

- **Frontend**: HTML · CSS · Vanilla JS (프레임워크 없음)
- **AI**: OpenAI GPT-4o (`gpt-4o`)
- **저장소**: Browser LocalStorage
- **폰트**: Inter / Pretendard

---

## 파일 구조

```
goorm-260619-kfood-gpt-vision-api/
├── index.html   — 전체 레이아웃, 모달, 로딩 오버레이
├── styles.css   — Pinterest 카드 UI, 반응형, 컬러 시스템
└── app.js       — GPT Vision 연동, 건강점수, LocalStorage, 피드 렌더링
```

---

## 시작하기

### 1. 저장소 클론

```bash
git clone https://github.com/junsang-dong/goorm-260619-kfood-gpt-vision-api.git
cd goorm-260619-kfood-gpt-vision-api
```

### 2. 로컬 서버 실행

```bash
npx serve .
# → http://localhost:3000
```

### 3. API 키 설정

앱 우상단 **API 설정** 버튼 → OpenAI API 키 입력 → 저장  
(키는 브라우저 LocalStorage에만 저장되며 외부로 전송되지 않습니다)

### 4. 사용 흐름

```
사진 업로드 / 촬영
    ↓
AI 분석하기 클릭
    ↓
영양정보 · 건강점수 확인
    ↓
식사 구분 선택 → 식단에 저장하기
    ↓
Pinterest 피드에 기록 반영
```

---

## 이미지 분석 신뢰도 계산 방식

### GPT Vision API의 실제 동작

OpenAI GPT Vision API는 **이미지 인식 신뢰도(confidence score)를 직접 반환하지 않습니다.**  
API 응답에 포함되는 값은 다음과 같습니다.

| 응답 필드 | 포함 여부 | 설명 |
|---|---|---|
| `confidence` | ❌ 없음 | API가 직접 산출하지 않음 |
| `logprobs` | ✅ 옵션 | 토큰별 로그 확률 (요청 시 포함) |
| `finish_reason` | ✅ 항상 | `stop` / `length` / `content_filter` |

### 현재 MVP의 구현 방식

프롬프트에 `"confidence": 0.0` 필드를 포함시켜 **GPT 모델이 음식 인식 난이도를 스스로 추정**하도록 유도합니다.

```javascript
// app.js
const prompt = `Analyze this food image and return ONLY valid JSON.
{
  ...
  "confidence": 0.0,  // GPT가 자체 판단하여 0.0~1.0 사이 값 반환
  ...
}`;
```

이 값은 모델이 생성한 **추정치**이며, API가 보장하는 통계적 수치가 아닙니다.

### 향후 개선 방향

`logprobs` 파라미터를 활용해 토큰 수준의 확률을 평균내는 방식으로 교체하면 보다 신뢰성 있는 값을 얻을 수 있습니다.

```javascript
// fetch body 옵션 추가
{ logprobs: true, top_logprobs: 1 }
```

---

## 건강점수 계산 공식

```javascript
score = 100
  - sugar   * 0.3    // 당류 패널티
  - sodium  * 0.02   // 나트륨 패널티
  + protein * 0.2    // 단백질 보너스
  + fiber   * 0.3    // 식이섬유 보너스

score = Math.min(100, Math.max(0, Math.round(score)))
```

| 점수 범위 | 등급 | 색상 |
|---|---|---|
| 80 – 100 | 좋음 | 초록 |
| 60 – 79 | 보통 | 노랑 |
| 0 – 59 | 주의 | 빨강 |

---

## 수정 사항

### v1.0.0 (2026-06-19)

- **신뢰도 표기 명확화**: "인식 신뢰도"가 GPT Vision API의 공식 수치가 아닌 모델 자체 추정값임을 확인 및 문서화
- **GPT 모델 변경**: 명세서의 `gpt-5.5` → 현재 공개 API 지원 모델인 `gpt-4o` 로 적용
- **응답 파싱 안전화**: GPT 응답의 마크다운 코드펜스(` ```json `) 자동 제거 처리 추가

```javascript
// app.js
const json = raw.replace(/```json|```/g, '').trim();
```

---

## 향후 로드맵 (V2)

- [ ] 음식량 추정 (1인분 / 0.5인분 / 2인분)
- [ ] 음성 기록 ("오늘 점심 김치찌개 먹었어")
- [ ] 영수증 OCR / 바코드 스캔
- [ ] Apple HealthKit 연동
- [ ] 음식 인식 전용 파인튜닝 모델
- [ ] RAG 기반 한국 음식 영양 DB

---

## 라이선스

MIT
