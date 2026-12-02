/**
 * 물리 키 위치(KeyboardEvent.code) 기반 키 입력.
 *
 * Phaser 기본 키보드는 keyCode를 쓰는데, 한글 입력 모드(IME)에서는
 * 글자 키가 keyCode 229로 들어와 C/E/WASD 등이 인식되지 않을 수 있다.
 * code('KeyC', 'Escape', 'F2' …)는 입력기와 상관없이 항상 같은 값이라 이걸 쓴다.
 */
type Handler = (e: KeyboardEvent) => void;

class KeyInputImpl {
  private held = new Set<string>();
  private handlers = new Map<string, Set<Handler>>();

  constructor() {
    window.addEventListener('keydown', (e) => {
      this.held.add(e.code);
      const hs = this.handlers.get(e.code);
      if (hs && hs.size > 0) {
        if (!e.repeat) hs.forEach((h) => h(e));
        e.preventDefault(); // 게임이 쓰는 키는 브라우저 기본 동작(F2 등) 막기
      }
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    // 창 밖으로 포커스가 나가면 눌린 키 초기화 (계속 걷는 버그 방지)
    window.addEventListener('blur', () => this.held.clear());
  }

  isDown(code: string): boolean {
    return this.held.has(code);
  }

  /** 키를 눌렀을 때(반복 입력 제외) 실행. 해제 함수를 반환 */
  on(codes: string | string[], handler: Handler): () => void {
    const list = Array.isArray(codes) ? codes : [codes];
    for (const c of list) {
      if (!this.handlers.has(c)) this.handlers.set(c, new Set());
      this.handlers.get(c)!.add(handler);
    }
    return () => list.forEach((c) => this.handlers.get(c)?.delete(handler));
  }
}

export const KeyInput = new KeyInputImpl();

/** 'Digit1'~'Digit0', 'Numpad1'~'Numpad0' → 핫바 칸 0~9 */
export const SLOT_KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].flatMap((n, i) => [
  { code: `Digit${n}`, slot: i },
  { code: `Numpad${n}`, slot: i },
]);
