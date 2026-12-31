import { useRef } from 'react';
import {
  Home,
  Car,
  Tent,
  ListTree,
  Save,
  Check,
  Plus,
  Trash2,
  Download,
  Upload,
  Eye,
  EyeOff,
  Move,
  RotateCw,
  MousePointer,
  RefreshCw,
  Lock,
  Truck,
} from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';
import type { ExportBundle } from '../../types';

export function TopBar() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    apiStatus,
    authRequired,
    viewMode,
    setViewMode,
    vehicles,
    presets,
    activePreset,
    isDirty,
    isSaving,
    lastSavedAt,
    gizmoMode,
    setGizmoMode,
    xrayContainers,
    toggleXrayContainers,
    showGhostStatus,
    toggleShowGhostStatus,
    setVehicleModalOpen,
    assignVehicleToActivePreset,
    init,
    selectPreset,
    saveActivePreset,
    createNewPreset,
    deleteActivePreset,
    exportJson,
    importJson,
    logoutApiKey,
    showToast,
  } = useCampStore();

  const handleNewPreset = async () => {
    const name = window.prompt(
      '新規パッキング名を入力してください（例: デュオA / ソロ冬）',
      'デュオA'
    );
    if (name) {
      await createNewPreset(name, activePreset?.vehicle_id ?? null);
    }
  };

  const handleDeletePreset = async () => {
    if (!activePreset) return;
    if (window.confirm(`プリセット「${activePreset.name}」を削除しますか？`)) {
      await deleteActivePreset();
    }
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
    } catch (err) {
      showToast(
        err instanceof Error ? `エクスポート失敗: ${err.message}` : 'エクスポート失敗'
      );
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as ExportBundle;
      await importJson(parsed, 'merge');
    } catch (err) {
      showToast(
        err instanceof Error ? `インポート失敗: ${err.message}` : 'インポート失敗'
      );
    } finally {
      e.target.value = '';
    }
  };

  return (
    <header className="topbar">
      <div className="topbar-group topbar-primary">
        <div className="brand desktop-only">
          <Tent size={18} />
          <span>Camp 3D Sim</span>
        </div>

        {/* 4-Screen Mode Switcher: 家 / 車 / キャンプ場 / ギア一覧 */}
        <div className="segmented mode-segmented mode-segmented-4">
          <button
            className={viewMode === 'storage' ? 'active' : ''}
            onClick={() => setViewMode('storage')}
            title="家の収納（倉庫）"
          >
            <Home size={14} />
            <span>家</span>
          </button>
          <button
            className={viewMode === 'loading' ? 'active' : ''}
            onClick={() => setViewMode('loading')}
            title="車載パッキング"
          >
            <Car size={14} />
            <span>車</span>
          </button>
          <button
            className={viewMode === 'setup' ? 'active' : ''}
            onClick={() => setViewMode('setup')}
            title="キャンプ場設営"
          >
            <Tent size={14} />
            <span>キャンプ場</span>
          </button>
          <button
            className={viewMode === 'gearList' ? 'active' : ''}
            onClick={() => setViewMode('gearList')}
            title="所有ギア一覧・ツリー管理"
          >
            <ListTree size={14} />
            <span>ギア一覧</span>
          </button>
        </div>
      </div>

      {/* Vehicle & Packing Preset Controls */}
      <div className="topbar-group topbar-save-group">
        <select
          className="select-compact desktop-only"
          style={{ minWidth: 100 }}
          value={activePreset?.vehicle_id ?? ''}
          onChange={(e) =>
            assignVehicleToActivePreset(e.target.value ? e.target.value : null)
          }
          disabled={!activePreset}
          title="パッキングの車種を選択（アクア / シエンタ等）"
        >
          <option value="">車種: カスタム</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>

        <button
          className="btn desktop-only"
          onClick={() => setVehicleModalOpen(true)}
          title="車種マスタ管理（アクア / シエンタ 等）"
        >
          <Truck size={14} />
        </button>

        <select
          className="select-compact desktop-only"
          value={activePreset?.id ?? ''}
          onChange={(e) => selectPreset(e.target.value)}
          disabled={presets.length === 0}
          title="パッキングプリセット切替"
        >
          {presets.length === 0 && <option value="">パッキングなし</option>}
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.vehicle_name ? `[${p.vehicle_name}] ` : ''}
              {p.name}
            </option>
          ))}
        </select>

        <button
          className={`btn ${isDirty ? 'btn-primary btn-pulse' : ''}`}
          onClick={() => void saveActivePreset()}
          disabled={!activePreset || isSaving}
          title={
            lastSavedAt
              ? `自動保存 ON（最終保存 ${lastSavedAt}）— クリックで手動保存`
              : '自動保存 ON — 変更後すぐPostgreSQLへ自動保存されます'
          }
        >
          {isSaving || isDirty ? <Save size={14} /> : <Check size={14} />}
          {isSaving
            ? '保存中...'
            : isDirty
              ? '自動保存中…'
              : lastSavedAt
                ? `保存済 ${lastSavedAt}`
                : '自動保存'}
        </button>

        <button
          className="btn desktop-only"
          onClick={handleNewPreset}
          title="新規プリセット作成"
        >
          <Plus size={14} />
        </button>

        <button
          className="btn btn-danger-ghost desktop-only"
          onClick={handleDeletePreset}
          disabled={!activePreset}
          title="プリセット削除"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {/* 3D Tools & JSON Transfer (Desktop) */}
      <div className="topbar-group desktop-only">
        {viewMode !== 'gearList' && (
          <div className="segmented">
            <button
              className={gizmoMode === 'none' ? 'active' : ''}
              onClick={() => setGizmoMode('none')}
              title="直接ドラッグ＆ドロップ移動"
            >
              <MousePointer size={13} />
              D&D
            </button>
            <button
              className={gizmoMode === 'translate' ? 'active' : ''}
              onClick={() => setGizmoMode('translate')}
              title="3D移動ギズモ (ショートカット: G)"
            >
              <Move size={13} />
              移動
            </button>
            <button
              className={gizmoMode === 'rotate' ? 'active' : ''}
              onClick={() => setGizmoMode('rotate')}
              title="3D回転ギズモ (ショートカット: R)"
            >
              <RotateCw size={13} />
              回転
            </button>
          </div>
        )}

        <button
          className={`btn ${showGhostStatus ? 'btn-active' : ''}`}
          onClick={toggleShowGhostStatus}
          title="持ち出し中・展開中のギアを半透明表示 ON/OFF（OFF時は元の不透明表示）"
        >
          {showGhostStatus ? <Eye size={14} /> : <EyeOff size={14} />}
          半透明:{showGhostStatus ? 'ON' : 'OFF'}
        </button>

        {viewMode === 'setup' && (
          <button
            className={`btn ${xrayContainers ? 'btn-active' : ''}`}
            onClick={toggleXrayContainers}
            title="幕の透過表示切替"
          >
            幕透視
          </button>
        )}

        <button className="btn" onClick={handleExport} title="JSONエクスポート">
          <Download size={14} />
          出力
        </button>

        <button
          className="btn"
          onClick={() => fileInputRef.current?.click()}
          title="JSONインポート"
        >
          <Upload size={14} />
          読込
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          style={{ display: 'none' }}
          onChange={handleImportFile}
        />

        <button
          className={`status-badge status-${apiStatus}`}
          onClick={init}
          title="DB接続状態を再確認"
        >
          <RefreshCw size={12} />
          {apiStatus === 'online'
            ? 'DB接続済'
            : apiStatus === 'connecting'
              ? '接続中'
              : '未接続'}
        </button>

        {authRequired && (
          <button
            className="btn"
            onClick={logoutApiKey}
            title="アクセスロック"
          >
            <Lock size={13} />
          </button>
        )}
      </div>
    </header>
  );
}
