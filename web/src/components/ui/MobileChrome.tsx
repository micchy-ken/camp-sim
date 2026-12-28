import { useRef } from 'react';
import {
  Layers,
  SlidersHorizontal,
  Move,
  RotateCw,
  MoreHorizontal,
  X,
  Plus,
  Trash2,
  Download,
  Upload,
  Eye,
  Lock,
  RefreshCw,
  Truck,
  EyeOff,
} from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';
import type { ExportBundle } from '../../types';

export function MobileChrome() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    viewMode,
    mode,
    mobileDrawer,
    setMobileDrawer,
    gizmoMode,
    setGizmoMode,
    xrayContainers,
    toggleXrayContainers,
    showGhostStatus,
    toggleShowGhostStatus,
    vehicles,
    setVehicleModalOpen,
    assignVehicleToActivePreset,
    selectedPlacementId,
    selectedHomeItemId,
    selectedHomeShelfId,
    popupTarget,
    tapPlaceTarget,
    placements,
    gearCatalog,
    presets,
    activePreset,
    apiStatus,
    authRequired,
    init,
    selectPreset,
    createNewPreset,
    deleteActivePreset,
    rotatePlacementBy,
    exportJson,
    importJson,
    logoutApiKey,
    showToast,
  } = useCampStore();

  const hasSelection =
    viewMode === 'storage'
      ? Boolean(selectedHomeItemId || selectedHomeShelfId)
      : Boolean(selectedPlacementId);

  const selectedPlacement =
    viewMode !== 'storage' && selectedPlacementId
      ? placements.find((p) => p.id === selectedPlacementId && p.mode === mode)
      : undefined;
  const selectedGear = selectedPlacement
    ? gearCatalog.find((g) => g.id === selectedPlacement.gear_id)
    : undefined;

  const toggleDrawer = (target: 'left' | 'right' | 'menu') => {
    setMobileDrawer(mobileDrawer === target ? 'none' : target);
  };

  const handleExport = async () => {
    try {
      const bundle = await exportJson(false);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `camp-sim-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('JSONファイルをエクスポートしました');
      setMobileDrawer('none');
    } catch (err) {
      showToast(err instanceof Error ? `出力失敗: ${err.message}` : '出力失敗');
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ExportBundle;
      await importJson(parsed, 'merge');
      setMobileDrawer('none');
    } catch (err) {
      showToast(err instanceof Error ? `読込失敗: ${err.message}` : '読込失敗');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <>
      {/* Backdrop when any mobile drawer is open */}
      {mobileDrawer !== 'none' && (
        <div
          className="mobile-sheet-backdrop"
          onClick={() => setMobileDrawer('none')}
        />
      )}

      {/* Compact Quick Bar for Selected Gear in Loading/Setup on Mobile (hidden while popup or tap-place is open) */}
      {viewMode !== 'storage' &&
        selectedPlacement &&
        mobileDrawer === 'none' &&
        !popupTarget &&
        !tapPlaceTarget && (
        <div className="mobile-selected-bar">
          <span className="mobile-selected-name">
            {selectedPlacement.label || selectedGear?.name}
          </span>
          <div className="mobile-selected-btns">
            <button
              className="btn btn-xs"
              onClick={() => rotatePlacementBy(selectedPlacement.id, -45)}
            >
              -45°
            </button>
            <button
              className="btn btn-xs"
              onClick={() => rotatePlacementBy(selectedPlacement.id, 45)}
            >
              +45°
            </button>
            <button
              className="btn btn-xs btn-primary"
              onClick={() => setMobileDrawer('right')}
            >
              編集
            </button>
          </div>
        </div>
      )}

      {/* Mobile Preset & Tools Sheet */}
      {mobileDrawer === 'menu' && (
        <div className="mobile-menu-sheet">
          <div className="mobile-sheet-header">
            <strong>プリセット・ツール</strong>
            <button className="icon-btn" onClick={() => setMobileDrawer('none')}>
              <X size={18} />
            </button>
          </div>

          <div className="mobile-menu-body">
            <label className="field">
              <span className="field-label">車種（アクア / シエンタ 等）</span>
              <div className="form-grid-2">
                <select
                  value={activePreset?.vehicle_id ?? ''}
                  onChange={(e) =>
                    assignVehicleToActivePreset(
                      e.target.value ? e.target.value : null
                    )
                  }
                  disabled={!activePreset}
                >
                  <option value="">カスタム寸法</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.cargo_w_cm}×{v.cargo_d_cm}×{v.cargo_h_cm})
                    </option>
                  ))}
                </select>
                <button
                  className="btn"
                  onClick={() => {
                    setMobileDrawer('none');
                    setVehicleModalOpen(true);
                  }}
                >
                  <Truck size={14} /> 車種管理
                </button>
              </div>
            </label>

            <button
              className={`btn btn-full ${showGhostStatus ? 'btn-active' : ''}`}
              onClick={() => toggleShowGhostStatus()}
            >
              {showGhostStatus ? <Eye size={14} /> : <EyeOff size={14} />}
              持ち出し・展開中の半透明表示: {showGhostStatus ? 'ON' : 'OFF'}
            </button>

            <label className="field">
              <span className="field-label">現在のパッキング（プリセット）</span>
              <select
                value={activePreset?.id ?? ''}
                onChange={(e) => {
                  selectPreset(e.target.value);
                  setMobileDrawer('none');
                }}
                disabled={presets.length === 0}
              >
                {presets.length === 0 && <option value="">プリセットなし</option>}
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="form-grid-2">
              <button
                className="btn"
                onClick={async () => {
                  const name = window.prompt('新規プリセット名', '週末キャンプ');
                  if (name) {
                    await createNewPreset(name);
                    setMobileDrawer('none');
                  }
                }}
              >
                <Plus size={14} />
                新規プリセット
              </button>
              <button
                className="btn btn-danger"
                disabled={!activePreset}
                onClick={async () => {
                  if (
                    activePreset &&
                    window.confirm(`「${activePreset.name}」を削除しますか？`)
                  ) {
                    await deleteActivePreset();
                    setMobileDrawer('none');
                  }
                }}
              >
                <Trash2 size={14} />
                プリセット削除
              </button>
            </div>

            {viewMode !== 'storage' && (
              <button
                className={`btn btn-full ${xrayContainers ? 'btn-active' : ''}`}
                onClick={() => toggleXrayContainers()}
              >
                <Eye size={14} />
                コンテナ・幕の透過表示: {xrayContainers ? 'ON' : 'OFF'}
              </button>
            )}

            <div className="form-grid-2">
              <button className="btn" onClick={handleExport}>
                <Download size={14} />
                JSONエクスポート
              </button>
              <button
                className="btn"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} />
                JSONインポート
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                style={{ display: 'none' }}
                onChange={handleImport}
              />
            </div>

            <div className="form-grid-2">
              <button
                className={`btn status-${apiStatus}`}
                onClick={() => init()}
              >
                <RefreshCw size={14} />
                DB状態: {apiStatus === 'online' ? '接続済' : '未接続'}
              </button>
              {authRequired && (
                <button className="btn btn-danger" onClick={() => logoutApiKey()}>
                  <Lock size={14} />
                  ロックする
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      {viewMode !== 'gearList' && (
      <nav className="mobile-bottom-bar" aria-label="モバイル操作バー">
        <button
          className={mobileDrawer === 'left' ? 'active' : ''}
          onClick={() => toggleDrawer('left')}
        >
          <Layers size={18} />
          <span>{viewMode === 'storage' ? '棚・追加' : '配置・ギア'}</span>
        </button>

        <button
          className={gizmoMode === 'rotate' ? 'active' : ''}
          onClick={() =>
            setGizmoMode(gizmoMode === 'rotate' ? 'none' : 'rotate')
          }
        >
          {gizmoMode === 'rotate' ? <RotateCw size={18} /> : <Move size={18} />}
          <span>{gizmoMode === 'rotate' ? '回転ギズモ' : 'D&D移動'}</span>
        </button>

        <button
          className={mobileDrawer === 'right' ? 'active' : ''}
          onClick={() => toggleDrawer('right')}
        >
          <span className="mobile-tab-icon-wrap">
            <SlidersHorizontal size={18} />
            {hasSelection && <span className="mobile-dot" />}
          </span>
          <span>{viewMode === 'setup' ? '編集・環境' : '編集・設定'}</span>
        </button>

        <button
          className={mobileDrawer === 'menu' ? 'active' : ''}
          onClick={() => toggleDrawer('menu')}
        >
          <MoreHorizontal size={18} />
          <span>メニュー</span>
        </button>
      </nav>
      )}
    </>
  );
}
