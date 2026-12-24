# Realistic Building Renderings

[English](README.md) | 한국어

![Three.js](https://img.shields.io/badge/Three.js-Pure_WebGL%2FWebGPU-black?logo=three.js)
![GitHub Pages](https://img.shields.io/badge/Deploy-Static_Web-222222?logo=githubpages)
![Language](https://img.shields.io/badge/Prompts-EN%20%7C%20KO-blue)

**순수 Three.js**로 실사에 가까운 3D 건축 웹 장면을 만드는 재사용 프롬프트 템플릿(영어·한국어) 모음입니다. 서브에이전트로 사실감을 반복 검증하는 과정까지 담았고, 이 프롬프트로 만든 장면도 함께 모읍니다.

## 렌더링

[![알렉산드리아 도서관의 대열람실을 나는 비둘기](1.%20Library%20of%20Alexandria/media/poster.jpg)](https://protocol314.github.io/Realistic-Building-Renderings/1.%20Library%20of%20Alexandria/?lang=ko)

| # | 건물 | 링크 |
|---|---|---|
| 1 | 알렉산드리아 도서관, 기원전 3세기 | [장면 열기](https://protocol314.github.io/Realistic-Building-Renderings/1.%20Library%20of%20Alexandria/?lang=ko) · [60초 소개 영상](https://protocol314.github.io/Realistic-Building-Renderings/1.%20Library%20of%20Alexandria/media/tour-60s.mp4) · [24초 쇼츠](https://protocol314.github.io/Realistic-Building-Renderings/1.%20Library%20of%20Alexandria/media/short-9x16.mp4) · [설명](https://github.com/Protocol314/Realistic-Building-Renderings/blob/main/1.%20Library%20of%20Alexandria/README-ko.md) |
| 2 | 바빌론의 공중정원, 기원전 6세기 | [장면 열기](https://protocol314.github.io/Realistic-Building-Renderings/2.%20Hanging%20Gardens%20of%20Babylon/?lang=ko) · [60초 소개 영상](https://protocol314.github.io/Realistic-Building-Renderings/2.%20Hanging%20Gardens%20of%20Babylon/media/tour-60s.mp4) · [28초 쇼츠](https://protocol314.github.io/Realistic-Building-Renderings/2.%20Hanging%20Gardens%20of%20Babylon/media/short-9x16.mp4) · [설명](https://github.com/Protocol314/Realistic-Building-Renderings/blob/main/2.%20Hanging%20Gardens%20of%20Babylon/README-ko.md) |

알렉산드리아 도서관은 블렌더도 언리얼 엔진도 3D 모델 파일도 없이 코드만으로 만들었습니다. 하늘에서 내려다보거나, 걸어 다니거나, 비둘기가 되어 날아다닐 수 있습니다. Claude Opus 5.6에 준 프롬프트 하나로 시작해 AI 심사위원 두 명의 지적을 열 차례 받으며 고쳤고, 작업에는 세 시간쯤 걸렸습니다.

바빌론의 공중정원도 같은 방식으로 만들었습니다. 걸어서 오르는 다섯 단의 정원과 그 아래의 볼트 회랑, 유프라테스강 물을 끌어 올리는 양수기를 낮에도, 횃불 켠 밤에도 볼 수 있습니다. 프롬프트 하나로 시작해 AI 심사위원 세 명의 지적을 열한 차례 받으며 고쳤습니다.

폴더마다 빌드 과정 없이 실행되는 독립된 정적 사이트입니다. WebGL2를 지원하는 데스크톱 브라우저와 외장 GPU를 권합니다.

## 프롬프트에 담긴 내용

- **분할된 정적 구조:** 코드를 `index.html`, `styles.css`, ES 자바스크립트 모듈로 나누게 해, 관리하기 쉽고 빌드 없이 GitHub Pages에 올릴 수 있습니다.
- **실제 치수의 절차적 장면:** 미터 단위(`1 unit = 1 m`), 코드로 만드는 형상, Canvas로 그리는 PBR 맵(`Albedo`, `Bump/Normal`, `Roughness`)과 풍화 표현.
- **걷기와 영상 모드:** 충돌 처리를 갖춘 1인칭 `WASD` 이동(`PointerLockControls`), 스플라인 플라이스루, `MediaRecorder` 영상 저장.
- **서브에이전트 사실감 검증:** 장면을 나눠 캡처하고, 모든 구간이 `Real` 판정을 받을 때까지 비평, 조사, 수정, 재렌더링을 반복합니다.

## 저장소 구조

```text
.
├── 1. Library of Alexandria/       # 장면 1: index.html, styles.css, src/, docs/, media/
├── 2. Hanging Gardens of Babylon/  # 장면 2: index.html, styles.css, js/, docs/, media/
├── plan.md                         # 완료한 건물과 앞으로 만들 건물(영어·한국어)
├── prompt-en.md                    # 영어 프롬프트 템플릿
├── prompt-ko.md                    # 한국어 프롬프트 템플릿
├── LICENSE
├── README.md
└── README-ko.md
```

## 사용법

1. `prompt-en.md`나 `prompt-ko.md`를 복사합니다.
2. 대괄호로 표시된 자리(건물 이름과 위치, 시대와 상태, 주요 재료, 시간대와 날씨 등)를 원하는 건물에 맞게 채웁니다.
3. 여러 파일을 만들고 서브에이전트로 검증할 수 있는 AI 코딩 에이전트에서 실행합니다.
