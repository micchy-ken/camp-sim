import { useEffect } from 'react';
import { useCampStore } from './store/useCampStore';
import { TopBar } from './components/ui/TopBar';
import { LeftSidebar } from './components/ui/LeftSidebar';
import { RightInspector } from './components/ui/RightInspector';
import { ContainerModal } from './components/ui/ContainerModal';
import { GearEditorModal } from './components/ui/GearEditorModal';
import { HomeStorageView } from './components/ui/HomeStorageView';
import { GearListView } from './components/ui/GearListView';
import { StorageContainerModal } from './components/ui/StorageContainerModal';
import { VehicleModal } from './components/ui/VehicleModal';
import { MobileChrome } from './components/ui/MobileChrome';
import { GearActionPopup } from './components/ui/GearActionPopup';
import { SelectedQuickBar } from './components/ui/SelectedQuickBar';
import { ApiKeyGate } from './components/ui/ApiKeyGate';
import { CampCanvas } from './components/scene/CampCanvas';

export function App() {
  const {
    init,
    apiStatus,
    activePreset,
    isDirty,
    isSaving,
    editVersion,
    isDragging3D,
    viewMode,
    errorMessage,
    toastMessage,
    selectedPlacementId,
    selectedHomeItemId,
    selectedHomeShelfId,
    homeItems,
    homeShelves,
    saveActivePreset,
    setGizmoMode,
    selectPlacement,
    selectHomeItem,
    selectHomeShelf,
    openPopup,
    setTapPlaceTarget,
    rotatePlacementBy,
    updateHomeItem,
    updateHomeShelf,
  } = useCampStore();

  useEffect(() => {
    init();
  }, [init]);

  // Debounced auto-save for active preset & placements (waits until 3D drag ends)
  useEffect(() => {
    if (
      apiStatus !== 'online' ||
      !activePreset ||
      !isDirty ||
      isDragging3D ||
      isSaving
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      void saveActivePreset({ silent: true });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    apiStatus,
    activePreset?.id,
    isDirty,
    editVersion,
    isDragging3D,
    isSaving,
    saveActivePreset,
  ]);

  // Flush pending auto-save immediately if user switches tabs / backgrounds app
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        const st = useCampStore.getState();
        if (st.apiStatus === 'online' && st.activePreset && st.isDirty && !st.isSaving) {
          void st.saveActivePreset({ silent: true });
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Keyboard shortcuts for quick 3D editing (G: Move, R: Rotate, Q/E: +-45 deg, Esc: Deselect)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = e.key.toLowerCase();
      if (key === 'g') {
        setGizmoMode('translate');
      } else if (key === 'r') {
        setGizmoMode('rotate');
      } else if (key === 'escape') {
        selectPlacement(null);
        selectHomeItem(null);
        selectHomeShelf(null);
        openPopup(null);
        setTapPlaceTarget(null);
      } else if (key === 'q' || key === 'e') {
        const delta = key === 'q' ? -45 : 45;
        if (viewMode === 'storage') {
          if (selectedHomeItemId) {
            const it = homeItems.find((i) => i.id === selectedHomeItemId);
            if (it) {
              let deg = (it.rot_y + delta) % 360;
              if (deg > 180) deg -= 360;
              if (deg < -180) deg += 360;
              updateHomeItem(it.id, { rot_y: Math.round(deg) });
            }
          } else if (selectedHomeShelfId) {
            const sh = homeShelves.find((s) => s.id === selectedHomeShelfId);
            if (sh) {
              let deg = (sh.rot_y + delta) % 360;
              if (deg > 180) deg -= 360;
              if (deg < -180) deg += 360;
              updateHomeShelf(sh.id, { rot_y: Math.round(deg) });
            }
          }
        } else if (selectedPlacementId) {
          rotatePlacementBy(selectedPlacementId, delta);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    viewMode,
    selectedPlacementId,
    selectedHomeItemId,
    selectedHomeShelfId,
    homeItems,
    homeShelves,
    setGizmoMode,
    selectPlacement,
    selectHomeItem,
    selectHomeShelf,
    openPopup,
    setTapPlaceTarget,
    rotatePlacementBy,
    updateHomeItem,
    updateHomeShelf,
  ]);

  return (
    <div className="app-shell">
      <TopBar />

      {errorMessage && (
        <div className="banner banner-error">{errorMessage}</div>
      )}

      {viewMode === 'storage' ? (
        <HomeStorageView />
      ) : viewMode === 'gearList' ? (
        <GearListView />
      ) : (
        <main className="workspace">
          <LeftSidebar />
          <CampCanvas />
          <RightInspector />
        </main>
      )}

      <SelectedQuickBar />
      <GearActionPopup />
      <StorageContainerModal />
      <VehicleModal />
      <MobileChrome />
      <ContainerModal />
      <GearEditorModal />
      <ApiKeyGate />

      {toastMessage && <div className="toast">{toastMessage}</div>}
    </div>
  );
}

export default App;
