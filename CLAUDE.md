# CLAUDE.md

이 파일은 이 저장소에서 작업하는 Claude Code에게 프로젝트 맥락과 규칙을 알려준다.

## 프로젝트 개요

- **장르**: 탑다운 2D 샌드박스 생존/생활 게임 (지하 광산 탐험 + 농사). 코어키퍼 같은 *분위기와 장르*를 참고하되, 이름·캐릭터·아트·맵·사운드는 모두 오리지널로 만든다.
- **플랫폼**: 웹 브라우저 (데스크톱 우선, 키보드+마우스)
- **개발 기간**: 짧음 → 범위를 작게 유지하고, 매 단계마다 플레이 가능한 상태를 유지한다.
- **핵심 루프**: 채광 → 자원 획득 → 제작/업그레이드 → 농사로 식량·버프 확보 → 더 깊이 채광

## 우선순위 (스코프 규칙)

1. **광질 (최우선)** — 타일 파괴, 광석 드롭, 곡괭이 단계별 업그레이드, 깊이/구역별 광석 분포
2. **농사 (최우선)** — 땅 갈기, 씨앗 심기, 물주기, 성장 단계, 수확, 작물 → 음식(버프/회복)
3. **제작/인벤토리** — 위 두 루프를 잇는 최소한의 작업대·레시피·핫바
4. **전투 (가볍게)** — 단순 근접 공격, 체력, 슬라임류 2~3종 정도. 보스·스킬트리·복잡한 AI는 만들지 않는다.

새 기능을 제안하거나 구현할 때 1·2번에 직접 기여하지 않으면 뒤로 미룬다. 애매하면 구현 전에 사용자에게 물어본다.

## 기술 스택

- **언어**: TypeScript (strict)
- **엔진**: Phaser 3 (3.90 고정. `npm install phaser`만 치면 4.x가 깔리므로 버전 올리지 말 것)
- **번들러/개발 서버**: Vite
- **패키지 매니저**: npm
- **저장**: `localStorage` (세이브/로드, JSON 직렬화)
- 서버·멀티플레이는 범위 밖

## 명령어

```bash
npm install        # 의존성 설치
npm run dev        # 개발 서버 (http://localhost:5173)
npm run build      # 프로덕션 빌드 → dist/
npm run preview    # 빌드 결과 미리보기
npm run typecheck  # tsc --noEmit
```

## 폴더 구조 (목표)

```
src/
  main.ts              # Phaser 게임 설정/부팅
  scenes/              # Boot, Preload, World, UI(HUD) 씬
  world/               # 타일맵 생성, 청크, 타일 정의
  systems/             # mining, farming, crafting, inventory, combat, save
  entities/            # Player, Enemy, DroppedItem
  data/                # 아이템·광석·작물·레시피 정의 (순수 데이터, TS 객체 or JSON)
  ui/                  # 핫바, 인벤토리, 제작 창
public/
  assets/
    sprites/           # 캐릭터·몬스터·아이템 (VARCO 생성 후 가공)
    tiles/             # 타일셋
    audio/
docs/
  asset-prompts.md     # VARCO에 쓴 프롬프트 기록
```

## 코드 규칙

- 게임 데이터(아이템, 광석, 작물, 레시피, 몬스터 스탯)는 `src/data/`에 **데이터로** 정의하고, 로직에 하드코딩하지 않는다. 밸런스 조정은 데이터만 고쳐서 가능해야 한다.
- 시스템은 씬과 분리한다. 씬은 시스템을 조립·호출만 하고, 규칙은 `systems/`에 둔다.
- 아이템/타일은 문자열 ID(`"ore_copper"`, `"crop_carrot"`)로 참조한다.
- 타일 크기는 **16px 기준**, 화면 배율은 정수 스케일(픽셀 아트가 뭉개지지 않도록 `pixelArt: true`).
- 프레임 독립적으로 동작하도록 `delta`를 사용한다 (작물 성장, 이동, 쿨다운).
- 작물 성장은 게임 내 시간 기준으로 계산해 세이브/로드 후에도 일관되게 한다.
- 플레이스홀더 텍스처는 `src/world/textures.ts`에서 코드로 생성한다. VARCO 에셋으로 교체할 때는 같은 텍스처 키(`tiles`, `player`, `item_<id>` 등)로 로드하면 된다.
- 타일셋은 2줄: 0번 줄 = 타일 본체(벽은 윗면만), 1번 줄 = 벽 앞면(`FACE_OFFSET + 벽 인덱스`). 앞면은 `faces` 레이어에서 "벽 바로 아래 빈 칸"에만 그린다. 벽을 부수거나 설치하면 `refreshFace`로 해당 칸과 아래 칸을 갱신할 것.
- 개발 모드 전용: `window.__world`로 WorldScene 접근 가능, `F2`로 테스트 재료(흙·돌·광석·씨앗) 지급.
- 키보드 입력은 반드시 `src/systems/KeyInput.ts`(물리 키 `KeyboardEvent.code` 기준)를 쓴다. Phaser의 `input.keyboard`(keyCode 기준)는 한글 입력 모드에서 글자 키가 229로 들어와 인식이 안 되므로 쓰지 않는다.
- 플레이어 설정(화면 흔들림 등)은 `src/systems/Settings.ts`, localStorage에 저장. ESC: 열린 창이 있으면 닫기, 없으면 설정 창.
- 타일맵 레이어(아래→위): `floor` → `soil`(경작지) → `faces`(벽 앞면) → `walls`.
- 농사는 `src/systems/FarmingSystem.ts`, 작물 수치는 `src/data/crops.ts`. 경작지 상태(물·작물·성장도)는 `FarmingSystem`의 plot 맵이 들고 있고 `soil` 레이어는 표시용이다.
- 인벤토리는 30칸: 0~9 핫바(`HOTBAR_SIZE`), 10~29 가방(`E`). 새 아이템은 핫바부터 채운다.
- 제작 레시피는 `src/data/recipes.ts`. 제작대(`station`)는 벽 레이어에 설치되는 타일이며, `WorldScene.nearbyStations()`가 플레이어 주변 `STATION_RANGE`칸 안에서 찾는다. 새 제작대를 추가하면 `Station` 타입·타일·아이템(`places`)·`nearbyStations`를 함께 갱신할 것.
- 과한 추상화(ECS 프레임워크 도입 등)는 하지 않는다. 짧은 기간이므로 단순하고 읽기 쉬운 클래스/함수로 충분하다.

## 아트 에셋 파이프라인 (VARCO)

- 캐릭터·몬스터·아이템·타일 이미지는 **VARCO**(VARCO 3D MCP 도구)로 생성한다.
- 스타일 통일을 위해 공통 스타일 키워드를 프롬프트에 항상 포함한다:
  `top-down 3/4 view, pixel art, 16x16 (or 32x32) sprite, limited palette, soft cave lighting, transparent background`
- 생성 흐름: VARCO flow에서 이미지 생성 → `get_output_downloads`로 다운로드 → 필요 시 배경 제거/리사이즈 → `public/assets/` 아래 저장.
- 사용한 프롬프트와 결과 파일명은 `docs/asset-prompts.md`에 기록한다 (재생성·톤 맞추기용).
- 에셋이 아직 없을 때는 단색 사각형/플레이스홀더로 먼저 구현하고, 로직을 막지 않는다.
- VARCO 생성은 크레딧을 소모하고 느리므로(수 초~수 분), 대량 생성 전에는 사용자에게 확인한다.
- 기존 상용 게임의 캐릭터·아트를 흉내 내는 프롬프트는 쓰지 않는다.

## 조작 (기본안)

- `WASD` 이동, 마우스 방향으로 행동
- 좌클릭: 채광/공격/땅 갈기 (들고 있는 도구에 따라)
- 우클릭: 설치/심기/물주기/수확/사용
- `1~0` 핫바, `E` 인벤토리, `C` 제작

## 작업 방식

- 기능 하나를 추가할 때마다 `npm run dev`로 실제 동작을 확인한다.
- 커밋은 사용자가 요청할 때만 한다.
- 큰 구조 변경이나 새 의존성 추가는 먼저 사용자에게 알린다.
