import { lazy, Suspense, useEffect } from 'react';
import { useGame } from '../state/store';
import { TitleScreen, LoginScreen, SelectScreen, LoadingScreen, MenuBackdrop, LoadingView } from '../screens/Screens';
import { AdminScreen } from '../screens/Admin';
import { HUD } from '../ui/HUD';
import { Controls } from '../ui/Controls';
import { Notifications, Celebrations, Dialogue, Puzzle, Minigame, Cutscene, ChatTicker } from '../ui/Overlays';
import { Menus } from '../ui/menus/Menus';

// o mundo 3D é carregado sob demanda (Three.js + Rapier ficam fora do pacote inicial)
const GameCanvas = lazy(() => import('../game/Game').then((m) => ({ default: m.GameCanvas })));

function GameScreen() {
  return (
    <div className="game-root">
      <Suspense fallback={<LoadingView msg="Carregando a cidade..." progress={0.92} />}>
        <GameCanvas />
      </Suspense>
      <Controls />
      <HUD />
      <ChatTicker />
      <Dialogue />
      <Puzzle />
      <Minigame />
      <Cutscene />
    </div>
  );
}

export function App() {
  const screen = useGame((s) => s.screen);
  useEffect(() => {
    // salvamento ao sair/ocultar: o servidor persiste ao desconectar; aqui só evitamos zoom/gestos indesejados
    const prevent = (e: Event) => e.preventDefault();
    document.addEventListener('gesturestart', prevent);
    document.addEventListener('contextmenu', prevent);
    return () => {
      document.removeEventListener('gesturestart', prevent);
      document.removeEventListener('contextmenu', prevent);
    };
  }, []);
  return (
    <>
      {(screen === 'title' || screen === 'login' || screen === 'select') && <MenuBackdrop paused={screen === 'select'} />}
      {screen === 'title' && <TitleScreen />}
      {screen === 'login' && <LoginScreen />}
      {screen === 'select' && <SelectScreen />}
      {screen === 'loading' && <LoadingScreen />}
      {screen === 'game' && <GameScreen />}
      {screen === 'admin' && <AdminScreen />}
      <Menus />
      <Notifications />
      <Celebrations />
      <div className="rotate-hint">↻ Gire o celular para jogar na horizontal</div>
    </>
  );
}
