import { Fragment, useEffect } from 'react';
import { useGameStore } from '../state/gameStore';
import { useSettings } from '../state/settingsStore';
import { useOnline } from '../online/onlineStore';
import { HistoryScreen } from './HistoryScreen';
import { LegalScreen } from './LegalScreen';
import { OnlineScreen } from './OnlineScreen';
import { SchoolScreen } from './SchoolScreen';
import { Overlays } from './Overlays';
import { ReplayScreen } from './ReplayScreen';
import { RulesScreen } from './RulesScreen';
import { StatsScreen } from './StatsScreen';
import { SettingsScreen } from './SettingsScreen';
import { StartScreen } from './StartScreen';
import { SoloTable } from './SoloTable';

export function App() {
  const screen = useGameStore((s) => s.screen);
  const fourColorDeck = useSettings((s) => s.fourColorDeck);
  const animations = useSettings((s) => s.animations);
  // Sprachwechsel: alles neu aufbauen, damit jeder Text in der neuen Sprache erscheint.
  const language = useSettings((s) => s.language);

  useEffect(() => {
    document.documentElement.classList.toggle('four-color', fourColorDeck);
    document.documentElement.classList.toggle('no-anim', !animations);
  }, [fourColorDeck, animations]);

  // Online-Verbindung aufbauen; wer an einen Tisch kommt, wechselt in die Online-Ansicht.
  useEffect(() => {
    useOnline.setState({ onEnterTable: () => useGameStore.getState().suspend('online') });
    useOnline.getState().init();
  }, []);

  return (
    <Fragment key={language}>
      {page(screen)}
      <Overlays />
    </Fragment>
  );
}

function page(screen: ReturnType<typeof useGameStore.getState>['screen']) {
  switch (screen) {
    case 'online':
      return <OnlineScreen />;
    case 'legal':
      return <LegalScreen />;
    case 'school':
      return <SchoolScreen />;
    case 'stats':
      return <StatsScreen />;
    case 'replay':
      return <ReplayScreen />;
    case 'table':
      return <SoloTable />;
    case 'rules':
      return <RulesScreen />;
    case 'history':
      return <HistoryScreen />;
    case 'settings':
      return <SettingsScreen />;
    default:
      return <StartScreen />;
  }
}
