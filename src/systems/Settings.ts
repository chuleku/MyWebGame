/** 플레이어 설정. 브라우저 localStorage에 저장되어 새로고침해도 유지된다. */

export const SHAKE_LEVELS = [
  { label: '끔', intensity: 0 },
  { label: '약하게', intensity: 0.0006 },
  { label: '보통', intensity: 0.0015 },
] as const;

interface SettingsData {
  /** SHAKE_LEVELS 인덱스 */
  shake: number;
}

const STORAGE_KEY = 'mywebgame.settings';
const DEFAULTS: SettingsData = { shake: 0 }; // 어지럽다는 피드백 → 기본은 흔들림 끔

function load(): SettingsData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}

export const Settings = {
  data: load(),

  get shakeIntensity(): number {
    return SHAKE_LEVELS[this.data.shake]?.intensity ?? 0;
  },

  set<K extends keyof SettingsData>(key: K, value: SettingsData[K]) {
    this.data[key] = value;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // 저장 실패(사생활 보호 모드 등)는 무시 — 이번 세션 동안만 적용
    }
  },
};
