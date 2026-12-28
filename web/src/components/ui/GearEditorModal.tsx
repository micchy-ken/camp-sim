import { useEffect, useState } from 'react';
import { X, Trash2 } from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';
import {
  COLOR_PALETTE,
  HOME_LOCATION_SUGGESTIONS,
  SHAPE_PRESET_LABELS,
  STORAGE_TIER_LABELS,
  type GearInput,
  type ShapePreset,
  type StorageTier,
} from '../../types';

const DEFAULT_GEAR: GearInput = {
  name: '',
  category: 'other',
  shape_preset: 'box',
  model_path: null,
  color: '#556b2f',
  packed_w_cm: 30,
  packed_d_cm: 25,
  packed_h_cm: 20,
  deployed_w_cm: 30,
  deployed_d_cm: 25,
  deployed_h_cm: 20,
  storage_tier: 'item',
  can_contain_loading: false,
  can_contain_setup: false,
  is_light_source: false,
  light_color: '#ffb347',
  light_intensity: 3.0,
  owned_qty: 1,
  home_location: '未設定',
  notes: '',
};

export function GearEditorModal() {
  const { editingGear, setEditingGear, saveGear, deleteGear } = useCampStore();
  const [form, setForm] = useState<GearInput>(DEFAULT_GEAR);

  useEffect(() => {
    if (!editingGear) return;
    if (editingGear === 'new') {
      setForm(DEFAULT_GEAR);
    } else {
      const { id: _id, ...rest } = editingGear;
      setForm(rest);
    }
  }, [editingGear]);

  if (!editingGear) return null;

  const isEdit = editingGear !== 'new';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    await saveGear(form, isEdit ? editingGear.id : undefined);
  };

  return (
    <div className="modal-backdrop" onClick={() => setEditingGear(null)}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{isEdit ? 'ギア編集' : '新規ギア登録'}</h3>
          <button className="icon-btn" onClick={() => setEditingGear(null)}>
            <X size={18} />
          </button>
        </div>

        <form className="modal-body" onSubmit={handleSubmit}>
          <div className="form-grid-2">
            <label className="field">
              <span className="field-label">ギア名 *</span>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="例: ソフトクーラー 25L"
              />
            </label>

            <label className="field">
              <span className="field-label">型プリセット</span>
              <select
                value={form.shape_preset}
                onChange={(e) => {
                  const preset = e.target.value as ShapePreset;
                  setForm({
                    ...form,
                    shape_preset: preset,
                    is_light_source:
                      preset === 'lantern' ? true : form.is_light_source,
                    model_path:
                      preset === 'shanty_r'
                        ? '/models/shanty_r.glb'
                        : form.model_path,
                  });
                }}
              >
                {(Object.keys(SHAPE_PRESET_LABELS) as ShapePreset[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {SHAPE_PRESET_LABELS[key]}
                    </option>
                  )
                )}
              </select>
            </label>
          </div>

          <div className="field">
            <span className="field-label">収納種別（大収納 / 中収納 / 通常ギア）</span>
            <div className="chip-grid chip-grid-3">
              {(['item', 'medium', 'large'] as StorageTier[]).map((t) => (
                <button
                  type="button"
                  key={t}
                  className={`chip ${form.storage_tier === t ? 'active' : ''}`}
                  onClick={() =>
                    setForm({
                      ...form,
                      storage_tier: t,
                      can_contain_loading: t === 'large' || t === 'medium',
                      can_contain_setup:
                        t === 'large' ||
                        t === 'medium' ||
                        form.shape_preset === 'shanty_r',
                    })
                  }
                >
                  {STORAGE_TIER_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">カラー選択</span>
            <div className="swatch-grid">
              {COLOR_PALETTE.map((c) => (
                <button
                  type="button"
                  key={c.hex}
                  className={`swatch ${form.color === c.hex ? 'active' : ''}`}
                  style={{ backgroundColor: c.hex }}
                  title={c.name}
                  onClick={() => setForm({ ...form, color: c.hex })}
                />
              ))}
              <input
                type="color"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <span className="field-label">収納時サイズ (車載モード・cm)</span>
            <div className="form-grid-3">
              <input
                type="number"
                step="0.5"
                min="1"
                value={form.packed_w_cm}
                onChange={(e) =>
                  setForm({ ...form, packed_w_cm: Number(e.target.value) || 10 })
                }
                placeholder="幅"
              />
              <input
                type="number"
                step="0.5"
                min="1"
                value={form.packed_d_cm}
                onChange={(e) =>
                  setForm({ ...form, packed_d_cm: Number(e.target.value) || 10 })
                }
                placeholder="奥行"
              />
              <input
                type="number"
                step="0.5"
                min="1"
                value={form.packed_h_cm}
                onChange={(e) =>
                  setForm({ ...form, packed_h_cm: Number(e.target.value) || 10 })
                }
                placeholder="高さ"
              />
            </div>
          </div>

          <div className="field">
            <span className="field-label">展開時サイズ (設営モード・cm)</span>
            <div className="form-grid-3">
              <input
                type="number"
                step="0.5"
                min="1"
                value={form.deployed_w_cm}
                onChange={(e) =>
                  setForm({
                    ...form,
                    deployed_w_cm: Number(e.target.value) || 10,
                  })
                }
                placeholder="幅"
              />
              <input
                type="number"
                step="0.5"
                min="1"
                value={form.deployed_d_cm}
                onChange={(e) =>
                  setForm({
                    ...form,
                    deployed_d_cm: Number(e.target.value) || 10,
                  })
                }
                placeholder="奥行"
              />
              <input
                type="number"
                step="0.5"
                min="1"
                value={form.deployed_h_cm}
                onChange={(e) =>
                  setForm({
                    ...form,
                    deployed_h_cm: Number(e.target.value) || 10,
                  })
                }
                placeholder="高さ"
              />
            </div>
          </div>

          <div className="form-grid-2">
            <label className="field">
              <span className="field-label">所持数（家の収納ベース）</span>
              <input
                type="number"
                min={0}
                max={99}
                value={form.owned_qty}
                onChange={(e) =>
                  setForm({
                    ...form,
                    owned_qty: Math.max(0, Number(e.target.value) || 0),
                  })
                }
              />
            </label>

            <label className="field">
              <span className="field-label">家の保管場所（倉庫・棚など）</span>
              <input
                type="text"
                list="home-location-options"
                value={form.home_location}
                onChange={(e) =>
                  setForm({ ...form, home_location: e.target.value })
                }
                placeholder="例: 物置・下段 / 玄関クローク"
              />
              <datalist id="home-location-options">
                {HOME_LOCATION_SUGGESTIONS.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </label>
          </div>

          <div className="checkbox-row">
            <label>
              <input
                type="checkbox"
                checked={form.can_contain_loading}
                onChange={(e) =>
                  setForm({ ...form, can_contain_loading: e.target.checked })
                }
              />
              車載時に他ギアを入れ子収納可能
            </label>
            <label>
              <input
                type="checkbox"
                checked={form.can_contain_setup}
                onChange={(e) =>
                  setForm({ ...form, can_contain_setup: e.target.checked })
                }
              />
              設営時に他ギアを内部配置可能
            </label>
            <label>
              <input
                type="checkbox"
                checked={form.is_light_source}
                onChange={(e) =>
                  setForm({ ...form, is_light_source: e.target.checked })
                }
              />
              夜モード光源 (ランタン)
            </label>
          </div>

          <div className="modal-footer">
            {isEdit && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  if (window.confirm(`ギア「${editingGear.name}」を削除しますか？`)) {
                    deleteGear(editingGear.id);
                  }
                }}
              >
                <Trash2 size={14} />
                削除
              </button>
            )}
            <div className="spacer" />
            <button
              type="button"
              className="btn"
              onClick={() => setEditingGear(null)}
            >
              キャンセル
            </button>
            <button type="submit" className="btn btn-primary">
              {isEdit ? '更新' : '登録'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
