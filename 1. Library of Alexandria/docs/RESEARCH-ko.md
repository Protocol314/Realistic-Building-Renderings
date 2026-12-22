# 고증 노트

[English](RESEARCH.md) | 한국어

알렉산드리아 도서관은 건물 도면도, 확인된 유구도 남아 있지 않습니다. 이 씬은 문헌에 나오는 몇 마디와 같은 시대 비교 건물에서 뼈대를 가져오고, 나머지는 설계 가정으로 채웠습니다. 아래에서 둘을 구분해 적습니다.

## 근거가 있는 것

| 항목 | 씬에서의 적용 | 근거 |
|---|---|---|
| 무세이온은 왕궁 구역에 있었고 산책로(peripatos), 앉아서 토론하는 엑세드라(exedra), 공동 식당이 있는 큰 집(oikos)을 갖췄다 | 안뜰을 두른 주랑, 주랑의 토론하는 학자들, 안뜰 끝의 큰 홀 | 스트라본의 기록, [Mouseion](https://en.wikipedia.org/wiki/Mouseion), [Encyclopaedia Romana](https://penelope.uchicago.edu/~grout/encyclopaedia_romana/library.html) |
| 페르가몬 도서관의 주 열람실은 약 13.6 × 15.2 m이고 받침대 위에 큰 신상이 있었다 | 열람실 끝 벽감의 무사 여신상 | [Library of Pergamum](https://www.wikipedia.com/wiki/Library_of_Pergamum), [Encyclopaedia Romana](https://penelope.uchicago.edu/~grout/encyclopaedia_Romana/greece/paganism/pergamumlibrary.html) |
| 헬레니즘 스토아의 규모와 2층 주랑 구성(아탈로스 스토아 115 × 20 m) | 주랑의 기둥 간격과 깊이, 열람실의 2층 회랑 | [Stoa of Attalus](https://EN.wikipedia.com/wiki/Stoa_of_Attalus) |
| 알렉산드리아식 코린토스 주두가 프톨레마이오스 시대에 쓰였다 | 정면과 열람실 1층 주두 | [Archaeopress](https://www.archaeopress.com/Archaeopress/Products/9781803272399) |
| 세라페움이 주랑으로 둘린 넓은 안뜰 구조였다 | 전체 배치의 비례를 잡을 때 참고 | [Journal of Roman Studies](https://www.cambridge.org/core/journals/journal-of-roman-studies/article/abs/reconstructing-the-serapeum-in-alexandria-from-the-archaeological-evidence/2B41066E2FD232545126880FC6D0E5F3) |
| 두루마리는 칸이 나뉜 서가에 눕혀 쌓고, 끝에 이름표(sillybos)를 달았다 | 칸막이 서가와 매달린 이름표 | [History of Information 3089](https://historyofinformation.com/detail.php?entryid=3089), [2678](https://www.historyofinformation.com/detail.php?id=2678), [UCL Digital Egypt](https://www.ucl.ac.uk/museums-static/digitalegypt/writing/library/anceg.html) |
| 파로스 등대는 사각, 팔각, 원통의 3단이고 높이는 약 103~118 m로 추정된다 | 총 높이 약 113 m의 3단 탑 | [Pharos](https://wikipedia.com/wiki/Pharos), [Encyclopaedia Romana](https://penelope.uchicago.edu/encyclopaedia_Romana/greece/paganism/pharos.html) |
| 헵타스타디온 둑길의 길이는 약 1.2 km | 항구와 파로스 섬 사이의 둑길 | [Pharos](https://wikipedia.com/wiki/Pharos) |
| 남성의 옷차림은 키톤 위에 히마티온을 왼쪽 어깨로 둘러 걸치는 방식 | 학자는 히마티온, 사서와 필경사는 허리띠를 맨 키톤 | [Himation](https://en.wikipedia.org/wiki/Himation), [The Met](https://www.metmuseum.org/essays/the-chiton-peplos-and-himation-in-modern-dress) |

## 설계 가정

- 건물의 정확한 위치와 방향, 정면의 기둥 수(6주식), 안뜰과 열람실의 치수
- 열람실 측면의 높은 채광창과 창살, 창에 끼운 얇은 반투명 석판, 2층 회랑의 청동 난간
- 열람실 안쪽 벽을 따라 회랑으로 오르는 계단
- 안뜰의 연못과 파피루스, 사이프러스 화단
- 광장의 오벨리스크 한 쌍. 새긴 기호는 상형문자의 모양을 본뜬 무늬이며 읽을 수 있는 문장이 아닙니다.
- 두루마리의 글씨. 띄어쓰기 없이 이어 쓴 그리스어 대문자처럼 보이게 그린 획이며 실제 글이 아닙니다.
- 책상 위 흙 등잔과 바구니, 필기구의 종류와 놓인 자리. 두루마리 곁에 불을 두었는지도 확인된 바가 없습니다.
- 옷의 염색 색과 인물의 배치, 동작
- 부두의 시장, 정박한 배의 수, 시가지의 집 배치
- 스핑크스와 조각상의 자리
- 소리. 웅성거림은 이집트어로 재구성된 자음과 세 모음에서 무작위로 뽑은 음절을 여러 목소리로 겹친 것이며, 실제 낱말은 없습니다. 이집트 문자는 모음을 거의 적지 않아 발음은 근사치이고, 당시 도시에서는 그리스어도 널리 쓰였습니다.

## 치수

1 unit = 1 m입니다. 눈높이는 1.67 m이고, 건물 치수는 [src/config.js](../src/config.js)의 `DIM`에 모여 있습니다. 기둥은 아래 지름의 약 10배 높이, 엔타시스가 있는 줄기, 24줄 홈으로 잡았습니다.

## 시간대

늦은 오후(태양 고도 28°)가 기본이고 한낮(58°)과 해질녘(9°)으로 바꿀 수 있습니다. 태양의 방위와 고도는 장면에 맞춰 고른 값이며, 하늘색과 햇빛의 색은 그 고도에서 대기 산란을 계산해 얻습니다.

## 사실감 연구

프레임을 "촬영본인가 CG인가"로 물어 판정받은 결과는 [README](../README-ko.md#사실감-판정)에 있습니다. 이 방식은 [렌더링 영상의 사실감 지각 연구](https://mdpi.com/2313-433X/12/3/113)를 참고했습니다. 프로브 기반 간접광은 [DDGI 구현 노트](https://cim.mcgill.ca/~derek/files/DDGI-lowres.pdf)와 [관련 논문](https://ar5iv.arxiv.org/html/2009.10796)을, 주변 차폐는 [three.js GTAOPass 문서](https://threejs.org/docs/pages/GTAOPass.html)를 참고해 새로 작성했습니다.
