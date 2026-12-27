import { useMemo } from 'react';
import { X, Plus, ArrowUpRight, Trash2 } from 'lucide-react';
import { useCampStore } from '../../store/useCampStore';

export function ContainerModal() {
  const {
    mode,
    modalContainerId,
    placements,
    gearCatalog,
    openContainerModal,
    selectPlacement,
    addPlacement,
    reparentPlacement,
    deletePlacement,
  } = useCampStore();

  const gearById = useMemo(
    () => new Map(gearCatalog.map((g) => [g.id, g])),
    [gearCatalog]
  );

  if (!modalContainerId) return null;

  const container = placements.find((p) => p.id === modalContainerId);
  if (!container) return null;
  const containerGear = gearById.get(container.gear_id);

  const children = placements.filter(
    (p) => p.mode === mode && p.parent_placement_id === container.id
  );

  const looseRootItems = placements.filter(
    (p) =>
      p.mode === mode &&
      p.parent_placement_id === null &&
      p.id !== container.id
  );

  return (
    <div className="modal-backdrop" onClick={() => openContainerModal(null)}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3>{container.label || containerGear?.name} の中身</h3>
            <p className="modal-sub">
              モーダル表示モード — 入れ子収納・幕内配置を管理
            </p>
          </div>
          <button
            className="icon-btn"
            onClick={() => openContainerModal(null)}
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <h4 className="modal-section-title">
            収納・配置中のアイテム ({children.length})
          </h4>
          {children.length === 0 ? (
            <div className="empty-state">中は空です。下から追加または移動できます。</div>
          ) : (
            <div className="modal-list">
              {children.map((child) => {
                const g = gearById.get(child.gear_id);
                const nestedCount = placements.filter(
                  (p) => p.mode === mode && p.parent_placement_id === child.id
                ).length;
                const canDrill =
                  g &&
                  (mode === 'loading'
                    ? g.can_contain_loading
                    : g.can_contain_setup);

                return (
                  <div key={child.id} className="modal-list-item">
                    <span
                      className="color-dot"
                      style={{
                        backgroundColor: child.color_override || g?.color || '#888',
                      }}
                    />
                    <div
                      className="list-row-text clickable"
                      onClick={() => {
                        selectPlacement(child.id);
                        openContainerModal(null);
                      }}
                    >
                      <div className="list-row-title">{child.label || g?.name}</div>
                      <div className="list-row-sub">
                        座標 ({child.pos_x}, {child.pos_y}, {child.pos_z}) cm
                      </div>
                    </div>
                    {canDrill && (
                      <button
                        className="btn btn-xs"
                        onClick={() => openContainerModal(child.id)}
                      >
                        さらに中 ({nestedCount})
                      </button>
                    )}
                    <button
                      className="btn btn-xs"
                      title="直置きに出す"
                      onClick={() => reparentPlacement(child.id, null)}
                    >
                      <ArrowUpRight size={13} />
                      外に出す
                    </button>
                    <button
                      className="icon-btn danger"
                      onClick={() => deletePlacement(child.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {looseRootItems.length > 0 && (
            <>
              <h4 className="modal-section-title">直置きギアをこの中へ移動</h4>
              <div className="chip-wrap">
                {looseRootItems.map((item) => {
                  const g = gearById.get(item.gear_id);
                  return (
                    <button
                      key={item.id}
                      className="chip"
                      onClick={() => reparentPlacement(item.id, container.id)}
                    >
                      <Plus size={12} />
                      {item.label || g?.name}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <h4 className="modal-section-title">カタログから新規追加</h4>
          <div className="chip-wrap">
            {gearCatalog
              .filter((g) => g.shape_preset !== 'shanty_r' || mode === 'loading')
              .map((gear) => (
                <button
                  key={gear.id}
                  className="chip"
                  onClick={() => addPlacement(gear.id, container.id)}
                >
                  <span
                    className="color-dot"
                    style={{ backgroundColor: gear.color }}
                  />
                  + {gear.name}
                </button>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
