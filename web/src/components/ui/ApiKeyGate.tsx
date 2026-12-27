import { useState } from 'react';
import { Lock, Tent, Settings2 } from 'lucide-react';
import {
  getApiBaseUrl,
  getDefaultApiBaseUrl,
  setCustomApiBaseUrl,
} from '../../api/client';
import { useCampStore } from '../../store/useCampStore';

export function ApiKeyGate() {
  const { authLocked, authError, submitApiKey } = useCampStore();
  const [keyInput, setKeyInput] = useState('');
  const [apiBaseInput, setApiBaseInput] = useState(() => getApiBaseUrl());
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!authLocked) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) return;
    setSubmitting(true);
    setCustomApiBaseUrl(apiBaseInput);
    await submitApiKey(keyInput);
    setSubmitting(false);
  };

  return (
    <div className="auth-gate-backdrop">
      <form className="auth-gate-card" onSubmit={handleSubmit}>
        <div className="auth-gate-icon">
          <Tent size={26} />
        </div>
        <h2>Camp 3D Simulator</h2>
        <p className="auth-gate-desc">
          アクセスキーを入力してください（この端末のブラウザに保存されます）。
        </p>

        {authError && <div className="auth-gate-error">{authError}</div>}

        <label className="field">
          <span className="field-label">
            <Lock size={12} style={{ verticalAlign: -1, marginRight: 4 }} />
            アクセスキー
          </span>
          <input
            type="password"
            autoComplete="current-password"
            placeholder="アクセスキーを入力..."
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            required
          />
        </label>

        <button
          type="button"
          className="btn btn-xs"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => setShowAdvanced((v) => !v)}
        >
          <Settings2 size={12} />
          接続先 API 設定 {showAdvanced ? '▲' : '▼'}
        </button>

        {showAdvanced && (
          <label className="field">
            <span className="field-label">
              API URL（既定: {getDefaultApiBaseUrl()}）
            </span>
            <input
              type="text"
              value={apiBaseInput}
              onChange={(e) => setApiBaseInput(e.target.value)}
              placeholder="https://example.synology.me:9946/api"
            />
          </label>
        )}

        <button
          type="submit"
          className="btn btn-primary btn-full"
          style={{ padding: '10px 14px', fontSize: 14 }}
          disabled={submitting}
        >
          {submitting ? '確認中...' : 'ロック解除して開く'}
        </button>
      </form>
    </div>
  );
}
