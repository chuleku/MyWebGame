/** 작물 성장 단계 수 (0 = 막 심음 … 마지막 = 수확 가능) */
export const CROP_STAGES = 4;
/** 물을 안 준 경작지의 성장 속도 배율 */
export const DRY_GROWTH = 0.3;

export interface CropDef {
  id: string;
  name: string;
  /** 심을 때 쓰는 아이템 */
  seed: string;
  /** 수확물 아이템 */
  product: string;
  /** 물 준 상태에서 한 단계 자라는 시간(ms) */
  stageMs: number;
  yieldMin: number;
  yieldMax: number;
  /** 수확 시 씨앗 1개는 항상 돌려주고, 이 확률로 1개 더 */
  extraSeedChance: number;
}

export const CROPS: Record<string, CropDef> = {
  carrot: {
    id: 'carrot', name: '당근', seed: 'seed_carrot', product: 'carrot',
    stageMs: 15000, yieldMin: 1, yieldMax: 2, extraSeedChance: 0.5,
  },
  mushroom: {
    id: 'mushroom', name: '동굴버섯', seed: 'spore_mushroom', product: 'mushroom',
    stageMs: 22000, yieldMin: 2, yieldMax: 3, extraSeedChance: 0.4,
  },
};
