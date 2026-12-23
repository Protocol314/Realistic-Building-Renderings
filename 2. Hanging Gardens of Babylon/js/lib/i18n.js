// UI language. English is the source text; KO holds the optional Korean translation, keyed by the English string.
const KO = {
  'The Hanging Gardens of Babylon, 6th century BCE': '바빌론의 공중정원, 기원전 6세기',
  'The Hanging Gardens of Babylon': '바빌론의 공중정원',
  '6th century BCE, the reign of Nebuchadnezzar II': '기원전 6세기, 네부카드네자르 2세 치세',
  '3D scene of the Hanging Gardens of Babylon': '바빌론의 공중정원 3D 장면',
  'Scene controls': '장면 조작',
  'Viewpoint': '시점', 'Walk': '걷기', 'Fly as a pigeon': '비둘기로 날기', 'Background sound': '배경 소리', 'Fly-through': '플라이스루', 'Time of day': '시간대', 'Save video': '영상 저장',
  'Late afternoon': '늦은 오후', 'Noon': '한낮', 'Dusk': '황혼', 'Torchlight': '횃불 켠 밤',
  'Save the 60-second fly-through as a video': '플라이스루 60초를 영상으로 저장',
  'Record live': '실시간 녹화', 'Records 60 seconds exactly as it plays on screen.': '화면에 재생되는 그대로 60초 동안 녹화합니다.',
  'High-quality render': '고품질 렌더', '1920×1080 at 60 fps. Takes 15 to 20 minutes on a laptop with an RTX 4060, because motion blur and depth of field are computed for every frame.': '1920×1080, 60fps. 프레임마다 모션블러와 심도를 계산하므로 RTX 4060 노트북에서 15~20분 걸립니다.',
  'Close': '닫기',
  'Getting ready': '준비 중', 'Making materials': '재질을 만드는 중', 'Terraces and galleries': '테라스와 회랑', 'River and city': '강과 도시', 'Planting': '식생',
  'Water and objects': '수로와 소품', 'People': '인물', 'Preparing shaders': '셰이더를 준비하는 중', 'Sky and atmosphere': '하늘과 대기', 'Bouncing light': '빛 반사 계산',
  'Drag to look around, scroll to zoom, right-drag to slide. Choose the person to walk or the bird to fly': '드래그로 둘러보고, 휠로 확대·축소하고, 오른쪽 버튼 드래그로 이동합니다. 사람을 누르면 걷고, 새를 누르면 날아다닙니다',
  'Drag to look around, pinch to zoom. Choose the person to walk or the bird to fly': '드래그로 둘러보고, 두 손가락으로 확대·축소합니다. 사람을 누르면 걷고, 새를 누르면 날아다닙니다',
  'Click the scene to look with the mouse, Esc to let go. WASD to walk, Shift to run, Space to jump, C for first or third person. Choose the person again for the overview': '화면을 누르면 마우스로 시선을 돌리고 Esc로 풉니다. WASD 걷기, Shift 달리기, Space 점프, C 1인칭·3인칭. 사람을 다시 누르면 전경으로 돌아갑니다',
  'Click the scene to look with the mouse, Esc to let go. WASD to fly, Space to climb, Shift to sink, C for first or third person. Choose the bird again for the overview': '화면을 누르면 마우스로 시선을 돌리고 Esc로 풉니다. WASD 비행, Space 상승, Shift 하강, C 1인칭·3인칭. 새를 다시 누르면 전경으로 돌아갑니다',
  'Drag to look, hold a second finger on the screen to move ahead. Choose the same icon again for the overview': '드래그로 시선을 돌리고, 두 번째 손가락을 대고 있으면 앞으로 갑니다. 같은 아이콘을 다시 누르면 전경으로 돌아갑니다',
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
    document.documentElement.lang = lang; for (const [el, [s, ...a]] of shown) el.textContent = t(s, a); for (const [el, s] of labels) { el.setAttribute('aria-label', t(s)); if (el.matches('.icon')) el.title = t(s); }
    btn.textContent = lang === 'ko' ? 'English' : '한국어'; btn.lang = lang === 'ko' ? 'en' : 'ko';
  };
  btn.onclick = () => { lang = lang === 'ko' ? 'en' : 'ko'; const u = new URL(location.href); lang === 'ko' ? u.searchParams.set('lang', 'ko') : u.searchParams.delete('lang'); history.replaceState(null, '', u); apply(); };
  apply();
}
