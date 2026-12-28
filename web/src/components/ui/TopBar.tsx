import { useRef } from 'react';
import {
  Home,
  Car,
  Tent,
  Save,
  Plus,
  Trash2,
  Download,
  Upload,
  Eye,
  Move,
  RotateCw,
  MousePointer,
  RefreshCw,
  Lock,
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
    presets,
    activePreset,
    isDirty,
    isSaving,
    gizmoMode,
    setGizmoMode,
    xrayContainers,
    toggleXrayContainers,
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
    const name = window.prompt('新規プリセット名を入力してください', '週末キャンプ');
    if (name) {
      await createNewPreset(name);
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

        {/* Mode Switcher: Home Storage -> Loading -> Setup */}
        <div className="segmented mode-segmented">
          <button
            className={viewMode === 'storage' ? 'active' : ''}
            onClick={() => setViewMode('storage')}
            title="家の収納（倉庫）から車載へ持ち出し管理"
          >
            <Home size={15} />
            <span>家の収納</span>
          </button>
          <button
            className={viewMode === 'loading' ? 'active' : ''}
            onClick={() => setViewMode('loading')}
          >
            <Car size={15} />
            <span>車載</span>
          </button>
          <button
            className={viewMode === 'setup' ? 'active' : ''}
            onClick={() => setViewMode('setup')}
          >
            <Tent size={15} />
            <span>設営</span>
          </button>
        </div>
      </div>

      {/* Preset Controls */}
      <div className="topbar-group topbar-save-group">
        <select
          className="select-compact desktop-only"
          value={activePreset?.id ?? ''}
          onChange={(e) => selectPreset(e.target.value)}
          disabled={presets.length === 0}
        >
          {presets.length === 0 && <option value="">プリセットなし</option>}
          {presets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <button
          className={`btn btn-primary ${isDirty ? 'btn-pulse' : ''}`}
          onClick={saveActivePreset}
          disabled={!activePreset || isSaving}
          title="PostgreSQLに保存"
        >
          <Save size={14} />
          {isSaving ? '保存中...' : isDirty ? '保存*' : '保存'}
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

        {viewMode !== 'storage' && (
          <button
            className={`btn ${xrayContainers ? 'btn-active' : ''}`}
            onClick={toggleXrayContainers}
            title="コンテナ・幕の透過表示切替"
          >
            <Eye size={14} />
            透視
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
