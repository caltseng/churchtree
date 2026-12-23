import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { BondSettings, FrameSettings, GridSettings, QuicksumSettings } from './GameSettings.tsx';
import { NumberBonds } from './NumberBonds.tsx';
import { Quicksum } from './Quicksum.tsx';
import { TenFrame } from './TenFrame.tsx';
import { defaultArcadeRounds, validArcadeRounds, type ArcadePlay } from './arcade.ts';
import { bondSettingsError, readBondProfile } from './number-bonds.ts';
import { readProfile, type Preferences } from './profile.ts';
import { defaultQuicksumSettings } from './quicksum.ts';
import { readFrameProfile } from './ten-frame.ts';
import { secondsLabel } from './timing.ts';

const games = {
  grid: 'GridSum',
  frame: 'Ten Frame',
  bonds: 'Number Bonds',
  quicksum: 'Quicksum',
};
type GameId = keyof typeof games;

export function Arcade({ GridSum }: { GridSum: ComponentType<{ arcade: ArcadePlay<Preferences> }> }) {
  const [game, setGame] = useState<GameId>('grid');
  const [rounds, setRounds] = useState(defaultArcadeRounds);
  const [grid, setGrid] = useState(() => readProfile().preferences);
  const [frame, setFrame] = useState(readFrameProfile);
  const [bonds, setBonds] = useState(() => readBondProfile().settings);
  const [quicksum, setQuicksum] = useState(defaultQuicksumSettings);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<{ completed: number; total: number } | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const summary = useRef<HTMLHeadingElement>(null);
  const gamePicker = useRef<HTMLSelectElement>(null);
  const replaying = useRef(false);
  const finished = progress !== null && progress.completed === rounds;

  useEffect(() => {
    if (!finished) return;
    const timer = window.setTimeout(() => setShowSummary(true), 900);
    return () => window.clearTimeout(timer);
  }, [finished]);

  useLayoutEffect(() => {
    if (showSummary) summary.current?.focus();
    else if (!progress && replaying.current) {
      gamePicker.current?.focus();
      replaying.current = false;
    }
  }, [showSummary, progress]);

  function onComplete(milliseconds: number) {
    setProgress((current) => current && current.completed < rounds
      ? { completed: current.completed + 1, total: current.total + milliseconds }
      : current);
  }

  if (showSummary && progress) {
    return (
      <section className="card arcade-panel" aria-labelledby="arcade-summary">
        <h2 id="arcade-summary" ref={summary} tabIndex={-1}>Arcade complete!</h2>
        <p>{games[game]}: {progress.completed} {progress.completed === 1 ? 'round' : 'rounds'} completed</p>
        <p>Average time per question: <strong>{secondsLabel(progress.total / progress.completed)}</strong></p>
        <button type="button" className="primary" onClick={() => {
          replaying.current = true;
          setShowSummary(false);
          setProgress(null);
        }}>Play again</button>
      </section>
    );
  }

  if (progress) {
    const play = { finished, onComplete };
    return (
      <>
        <p className="arcade-progress" role="status">{progress.completed} of {rounds} rounds completed</p>
        {game === 'grid' && <GridSum arcade={{ ...play, settings: grid }} />}
        {game === 'frame' && <TenFrame arcade={{ ...play, settings: frame }} />}
        {game === 'bonds' && <NumberBonds arcade={{ ...play, settings: bonds }} />}
        {game === 'quicksum' && <Quicksum arcade={{ ...play, settings: quicksum }} />}
      </>
    );
  }

  return (
    <section className="card arcade-panel" aria-labelledby="arcade-setup">
      <h2 id="arcade-setup">Arcade setup</h2>
      <form className="settings" onChange={() => setError('')} onSubmit={(event) => {
        event.preventDefault();
        const problem = !validArcadeRounds(rounds)
          ? 'Enter a positive whole number of rounds.'
          : game === 'bonds' ? bondSettingsError(bonds) : '';
        if (problem) {
          setError(problem);
          return;
        }
        setProgress({ completed: 0, total: 0 });
      }}>
        <div className="settings-field">
          <label htmlFor="arcade-game">Game</label>
          <select id="arcade-game" ref={gamePicker} value={game} onChange={(event) => setGame(event.target.value as GameId)}>
            {Object.entries(games).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </div>
        <label>
          Rounds
          <input type="number" min={1} step={1} required value={Number.isNaN(rounds) ? '' : rounds}
            onChange={(event) => setRounds(event.target.valueAsNumber)} />
        </label>
        <fieldset className="settings">
          <legend>Game settings</legend>
          {game === 'grid' && <GridSettings value={grid} onChange={(changes) => setGrid({ ...grid, ...changes })} />}
          {game === 'frame' && <FrameSettings value={frame} onChange={(changes) => setFrame({ ...frame, ...changes })} />}
          {game === 'bonds' && <BondSettings value={bonds} onChange={setBonds} />}
          {game === 'quicksum' && <QuicksumSettings value={quicksum} onChange={setQuicksum} />}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="primary">Start arcade</button>
      </form>
    </section>
  );
}
