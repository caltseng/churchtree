export interface ArcadePlay<Settings> {
  settings: Settings;
  finished: boolean;
  onComplete: (milliseconds: number) => void;
}

export const defaultArcadeRounds = 10;

export function validArcadeRounds(rounds: number) {
  return Number.isSafeInteger(rounds) && rounds > 0;
}

export type ArcadeCelebrationVariant = 'lift' | 'flip';
const celebrationKey = 'trainyobrain.arcade-celebration';
let lastCelebration: ArcadeCelebrationVariant | null = null;

export function nextArcadeCelebration(): ArcadeCelebrationVariant {
  let previousWasLift = lastCelebration === 'lift';
  try {
    if (lastCelebration === null) previousWasLift = sessionStorage.getItem(celebrationKey) === 'lift';
    sessionStorage.setItem(celebrationKey, previousWasLift ? 'flip' : 'lift');
  } catch (error) {
    console.warn('Could not retain the arcade celebration across navigation.', error);
  }
  lastCelebration = previousWasLift ? 'flip' : 'lift';
  return lastCelebration;
}
