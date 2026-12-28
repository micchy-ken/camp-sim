import { useState } from 'react';
import { X, Plus, Trash2, Check, Truck } from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';
import type { VehicleInput } from '../../types';

const EMPTY_VEHICLE: VehicleInput = {
  name: '',
  cargo_w_cm: 115,
  cargo_d_cm: 95,
  cargo_h_cm: 85,
  notes: '',
};

export function VehicleModal() {
  const {
    vehicleModalOpen,
    setVehicleModalOpen,
    vehicles,
    activePreset,
    saveVehicle,
    deleteVehicle,
    assignVehicleToActivePreset,
  } = useCampStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<VehicleInput>(EMPTY_VEHICLE);

  if (!vehicleModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    await saveVehicle(form, editingId ?? undefined);
    setEditingId(null);
    setForm(EMPTY_VEHICLE);
  };

  return (
    <div className="modal-backdrop" onClick={() => setVehicleModalOpen(false)}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>
              <Truck size={16} style={{ verticalAlign: -2, marginRight: 6 }} />
              車種マスタ管理（アクア / シエンタ 等）
            </h3>
            <p className="modal-sub">
              車種ごとの荷室サイズを登録し、パッキング別に切り替えて使えます
            </p>
          </div>
          <button className="icon-btn" onClick={() => setVehicleModalOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Existing Vehicles */}
          <div className="modal-list">
            {vehicles.map((v) => {
              const isActive = activePreset?.vehicle_id === v.id;
              return (
                <div key={v.id} className="modal-list-item">
                  <div className="list-row-text">
                    <div className="list-row-title">
                      {v.name}{' '}
                      {isActive && <span className="pill pill-car">使用中</span>}
                    </div>
                    <div className="list-row-sub">
                      荷室: {v.cargo_w_cm} × {v.cargo_d_cm} × {v.cargo_h_cm} cm
                      {v.notes ? ` ・ ${v.notes}` : ''}
                    </div>
                  </div>
                  <button
                    className={`btn btn-xs ${isActive ? 'btn-active' : 'btn-primary'}`}
                    disabled={!activePreset}
                    onClick={() => assignVehicleToActivePreset(v.id)}
                  >
                    <Check size={12} />
                    選択
                  </button>
                  <button
                    className="btn btn-xs"
                    onClick={() => {
                      setEditingId(v.id);
                      setForm({
                        name: v.name,
                        cargo_w_cm: v.cargo_w_cm,
                        cargo_d_cm: v.cargo_d_cm,
                        cargo_h_cm: v.cargo_h_cm,
                        notes: v.notes,
                      });
                    }}
                  >
                    編集
                  </button>
                  <button
                    className="icon-btn danger"
                    onClick={() => {
                      if (window.confirm(`車種「${v.name}」を削除しますか？`)) {
                        deleteVehicle(v.id);
                      }
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Add / Edit Form */}
          <form className="vehicle-form" onSubmit={handleSubmit}>
            <h4 className="modal-section-title">
              {editingId ? '車種を編集' : '新しい車種を追加'}
            </h4>
            <label className="field">
              <span className="field-label">車種名 *</span>
              <input
                type="text"
                required
                placeholder="例: アクア / シエンタ / ジムニー"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <div className="form-grid-3">
              <label>
                荷室幅 W (cm)
                <input
                  type="number"
                  min={40}
                  max={300}
                  value={form.cargo_w_cm}
                  onChange={(e) =>
                    setForm({ ...form, cargo_w_cm: Number(e.target.value) || 100 })
                  }
                />
              </label>
              <label>
                荷室奥行 D
                <input
                  type="number"
                  min={40}
                  max={300}
                  value={form.cargo_d_cm}
                  onChange={(e) =>
                    setForm({ ...form, cargo_d_cm: Number(e.target.value) || 80 })
                  }
                />
              </label>
              <label>
                荷室高 H
                <input
                  type="number"
                  min={30}
                  max={200}
                  value={form.cargo_h_cm}
                  onChange={(e) =>
                    setForm({ ...form, cargo_h_cm: Number(e.target.value) || 70 })
                  }
                />
              </label>
            </div>
            <label className="field">
              <span className="field-label">メモ</span>
              <input
                type="text"
                placeholder="例: 後席フラット時"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </label>
            <div className="modal-footer">
              {editingId && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setEditingId(null);
                    setForm(EMPTY_VEHICLE);
                  }}
                >
                  新規に戻す
                </button>
              )}
              <div className="spacer" />
              <button type="submit" className="btn btn-primary">
                <Plus size={14} />
                {editingId ? '車種を更新' : '車種を登録'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
