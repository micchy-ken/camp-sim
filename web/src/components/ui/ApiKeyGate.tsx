import { useState } from 'react';
import { Lock, Tent } from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';

export function ApiKeyGate() {
  const { authLocked, authError, submitApiKey } = useCampStore();
  const [keyInput, setKeyInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!authLocked) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) return;
    setSubmitting(true);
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
          アクセスキー認証が有効です。NAS の `.env` に設定したアクセスキーを入力してください（この端末に保存されます）。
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
