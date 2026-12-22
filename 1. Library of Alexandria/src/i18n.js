// UI language. English is the source text; KO holds the optional Korean translation, keyed by the English string.
const KO = {
  'The Library of Alexandria, 3rd century BCE': '알렉산드리아 도서관, 기원전 3세기',
  'The Library of Alexandria': '알렉산드리아 도서관',
  '3rd century BCE, Ptolemaic Egypt': '기원전 3세기, 프톨레마이오스 왕조',
  '3D scene of the Library of Alexandria': '알렉산드리아 도서관 3D 장면',
  'Scene controls': '장면 조작',
  'Walk': '걷기', 'Fly-through': '플라이스루', 'Time of day': '시간대', 'Save video': '영상 저장',
  'Late afternoon': '늦은 오후', 'Noon': '한낮', 'Sunset': '해질녘',
  'Save the 60-second fly-through as a video': '플라이스루 60초를 영상으로 저장',
  'Record live': '실시간 녹화', 'Records 60 seconds exactly as it plays on screen.': '화면에 재생되는 그대로 60초 동안 녹화합니다.',
  'High-quality render': '고품질 렌더', '1920×1080 at 24 fps. Takes several minutes, because motion blur and depth of field are computed for every frame.': '1920×1080, 24fps. 모션블러와 심도를 계산하므로 몇 분 걸립니다.',
  'Close': '닫기',
  'Getting ready': '준비 중', 'Making materials': '재질을 만드는 중', 'Library architecture': '도서관 건축', 'Harbour and city': '항구와 도시', 'Planting': '식생',
  'Stacks and objects': '서가와 소품', 'People': '인물', 'Preparing shaders': '셰이더를 준비하는 중', 'Sky and atmosphere': '하늘과 대기', 'Bouncing light': '빛 반사 계산',
  'Click the scene to start walking. WASD to move, mouse to look, Shift to run, Esc to release': '화면을 클릭하면 걷기가 시작됩니다. WASD 이동, 마우스 시선, Shift 달리기, Esc 해제',
  'Click the scene to keep walking. WASD to move, mouse to look, Shift to run, Esc to release': '화면을 클릭하면 계속 걷습니다. WASD 이동, 마우스 시선, Shift 달리기, Esc 해제',
  'Recalculating the light': '빛을 다시 계산하는 중',
  'Stop recording': '녹화 중지', 'Recording': '녹화 중', 'Preparing the file': '파일을 정리하는 중', 'Video saved.': '영상을 저장했습니다.',
  'Stop rendering': '렌더 중지', 'Rendering {0}%': '고품질 렌더 {0}%', 'Rendering {0}%, about {1} min left': '고품질 렌더 {0}%, 약 {1}분 남음', 'Rendering stopped.': '렌더를 중지했습니다.',
  'Could not open the scene. {0}': '장면을 열지 못했습니다. {0}',
  'This browser does not support MediaRecorder video capture.': '이 브라우저는 MediaRecorder 영상 녹화를 지원하지 않습니다.',
  'High-quality render needs a browser with WebCodecs (Chrome or Edge).': '고품질 렌더는 WebCodecs를 지원하는 브라우저(크롬·엣지)에서 사용할 수 있습니다.',
  'No VP9 encoder is available.': 'VP9 인코더를 사용할 수 없습니다.',
  'This browser or GPU does not support EXT_color_buffer_float.': '이 브라우저/GPU는 EXT_color_buffer_float를 지원하지 않습니다.',
};
let lang = new URLSearchParams(location.search).get('lang') === 'ko' ? 'ko' : 'en';
const shown = new Map(); // element -> [text, ...args], so everything on screen can be redrawn when the language changes
const t = (s, a = []) => ((lang === 'ko' && KO[s]) || s).replace(/\{(\d)\}/g, (_, i) => t(String(a[i])));
export const put = (el, s, ...a) => { shown.set(el, [s, ...a]); el.textContent = t(s, a); };
export const current = (el) => shown.get(el) || [''];

// Static markup: data-t translates the text, data-t-label the aria-label. The button switches in place, without reloading the scene
export function initLang(btn) {
  const labels = [...document.querySelectorAll('[data-t-label]')].map((el) => [el, el.getAttribute('aria-label')]);
  for (const el of document.querySelectorAll('[data-t]')) put(el, el.textContent.trim());
  const apply = () => {
    document.documentElement.lang = lang; for (const [el, [s, ...a]] of shown) el.textContent = t(s, a); for (const [el, s] of labels) el.setAttribute('aria-label', t(s));
    btn.textContent = lang === 'ko' ? 'English' : '한국어'; btn.lang = lang === 'ko' ? 'en' : 'ko';
  };
  btn.onclick = () => { lang = lang === 'ko' ? 'en' : 'ko'; const u = new URL(location.href); lang === 'ko' ? u.searchParams.set('lang', 'ko') : u.searchParams.delete('lang'); history.replaceState(null, '', u); apply(); };
  apply();
}
