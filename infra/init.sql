-- Camp Loading & Setup 3D Simulator - Initial Schema & Seed Data
-- Note: Weight calculations are intentionally omitted per specification.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- 1. gear_catalog : マスタギア一覧
-- =============================================================================
CREATE TABLE IF NOT EXISTS gear_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  shape_preset TEXT NOT NULL DEFAULT 'box'
    CHECK (shape_preset IN ('shanty_r', 'container', 'pouch', 'lantern', 'table', 'chair', 'box', 'cylinder')),
  model_path TEXT,
  color TEXT NOT NULL DEFAULT '#8c7853',
  -- 車載時（収納状態）サイズ (cm)
  packed_w_cm NUMERIC(6,1) NOT NULL DEFAULT 30.0,
  packed_d_cm NUMERIC(6,1) NOT NULL DEFAULT 30.0,
  packed_h_cm NUMERIC(6,1) NOT NULL DEFAULT 30.0,
  -- 設営時（展開状態）サイズ (cm)
  deployed_w_cm NUMERIC(6,1) NOT NULL DEFAULT 30.0,
  deployed_d_cm NUMERIC(6,1) NOT NULL DEFAULT 30.0,
  deployed_h_cm NUMERIC(6,1) NOT NULL DEFAULT 30.0,
  -- 収納・配置・光源フラグ
  storage_tier TEXT NOT NULL DEFAULT 'item'
    CHECK (storage_tier IN ('large', 'medium', 'item')),
  can_contain_loading BOOLEAN NOT NULL DEFAULT FALSE,
  can_contain_setup BOOLEAN NOT NULL DEFAULT FALSE,
  is_light_source BOOLEAN NOT NULL DEFAULT FALSE,
  light_color TEXT NOT NULL DEFAULT '#ffbe76',
  light_intensity NUMERIC(4,2) NOT NULL DEFAULT 2.50,
  owned_qty INTEGER NOT NULL DEFAULT 1 CHECK (owned_qty >= 0),
  home_location TEXT NOT NULL DEFAULT '未設定',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 1b. vehicles : 車種マスタ（アクア / シエンタ等）
-- =============================================================================
CREATE TABLE IF NOT EXISTS vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  cargo_w_cm NUMERIC(6,1) NOT NULL DEFAULT 120.0,
  cargo_d_cm NUMERIC(6,1) NOT NULL DEFAULT 100.0,
  cargo_h_cm NUMERIC(6,1) NOT NULL DEFAULT 85.0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 2. loadout_presets : 積載＆設営プリセット（パッキング別）
-- =============================================================================
CREATE TABLE IF NOT EXISTS loadout_presets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
  -- 車載ラゲッジ空間サイズ (cm)
  cargo_w_cm NUMERIC(6,1) NOT NULL DEFAULT 120.0,
  cargo_d_cm NUMERIC(6,1) NOT NULL DEFAULT 100.0,
  cargo_h_cm NUMERIC(6,1) NOT NULL DEFAULT 85.0,
  -- 設営環境プリセット
  site_type TEXT NOT NULL DEFAULT 'grass'
    CHECK (site_type IN ('grass', 'gravel', 'wood_chip', 'dirt', 'wood_deck')),
  location_type TEXT NOT NULL DEFAULT 'meadow'
    CHECK (location_type IN ('meadow', 'forest', 'riverside')),
  weather TEXT NOT NULL DEFAULT 'sunny'
    CHECK (weather IN ('sunny', 'cloudy', 'rain', 'snow')),
  time_of_day TEXT NOT NULL DEFAULT 'day'
    CHECK (time_of_day IN ('morning', 'day', 'evening', 'night')),
  snow_depth_cm INTEGER NOT NULL DEFAULT 0
    CHECK (snow_depth_cm BETWEEN 0 AND 40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 3. placements : ギア配置データ（車載 / 設営 共通・任意入れ子対応）
-- =============================================================================
CREATE TABLE IF NOT EXISTS placements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  preset_id UUID NOT NULL REFERENCES loadout_presets(id) ON DELETE CASCADE,
  gear_id UUID NOT NULL REFERENCES gear_catalog(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('loading', 'setup')),
  parent_placement_id UUID REFERENCES placements(id) ON DELETE SET NULL,
  label TEXT NOT NULL DEFAULT '',
  -- 位置 (cm): ルート配置時は空間中心基準、入れ子配置時は親オブジェクト基準のローカル座標
  pos_x NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  pos_y NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  pos_z NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  -- 回転 Y軸 (度)
  rot_y NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  color_override TEXT,
  is_lit BOOLEAN NOT NULL DEFAULT TRUE,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_placements_preset_mode ON placements(preset_id, mode);
CREATE INDEX IF NOT EXISTS idx_placements_parent ON placements(parent_placement_id);

-- =============================================================================
-- 4. home_shelves : 家の収納（倉庫）の棚定義
-- =============================================================================
CREATE TABLE IF NOT EXISTS home_shelves (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  pos_x NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  pos_z NUMERIC(8,2) NOT NULL DEFAULT -140.00,
  rot_y NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  width_cm NUMERIC(6,1) NOT NULL DEFAULT 150.0,
  depth_cm NUMERIC(6,1) NOT NULL DEFAULT 50.0,
  height_cm NUMERIC(6,1) NOT NULL DEFAULT 165.0,
  tiers INTEGER NOT NULL DEFAULT 3 CHECK (tiers BETWEEN 1 AND 6),
  style TEXT NOT NULL DEFAULT 'wood_steel'
    CHECK (style IN ('wood_steel', 'metal', 'wood')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =============================================================================
-- 5. home_items : 家の収納に配置されたギア（収納/展開状態は車載・設営と独立管理）
-- =============================================================================
CREATE TABLE IF NOT EXISTS home_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gear_id UUID NOT NULL REFERENCES gear_catalog(id) ON DELETE CASCADE,
  shelf_id UUID REFERENCES home_shelves(id) ON DELETE SET NULL,
  parent_home_item_id UUID REFERENCES home_items(id) ON DELETE SET NULL,
  tier_index INTEGER NOT NULL DEFAULT 0,
  label TEXT NOT NULL DEFAULT '',
  display_state TEXT NOT NULL DEFAULT 'packed'
    CHECK (display_state IN ('packed', 'deployed')),
  pos_x NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  pos_y NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  pos_z NUMERIC(8,2) NOT NULL DEFAULT 0.00,
  rot_y NUMERIC(6,2) NOT NULL DEFAULT 0.00,
  color_override TEXT,
  is_lit BOOLEAN NOT NULL DEFAULT FALSE,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  memory JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_home_items_shelf ON home_items(shelf_id);
CREATE INDEX IF NOT EXISTS idx_home_items_gear ON home_items(gear_id);
CREATE INDEX IF NOT EXISTS idx_home_items_parent ON home_items(parent_home_item_id);

-- =============================================================================
-- updated_at 自動更新トリガー
-- =============================================================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_gear_catalog_updated ON gear_catalog;
CREATE TRIGGER trg_gear_catalog_updated
  BEFORE UPDATE ON gear_catalog
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_loadout_presets_updated ON loadout_presets;
CREATE TRIGGER trg_loadout_presets_updated
  BEFORE UPDATE ON loadout_presets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_placements_updated ON placements;
CREATE TRIGGER trg_placements_updated
  BEFORE UPDATE ON placements
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_vehicles_updated ON vehicles;
CREATE TRIGGER trg_vehicles_updated
  BEFORE UPDATE ON vehicles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_home_shelves_updated ON home_shelves;
CREATE TRIGGER trg_home_shelves_updated
  BEFORE UPDATE ON home_shelves
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_home_items_updated ON home_items;
CREATE TRIGGER trg_home_items_updated
  BEFORE UPDATE ON home_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =============================================================================
-- 初期シードデータ (固定UUIDで冪等投入)
-- =============================================================================

-- 1. ギアカタログ
INSERT INTO gear_catalog (
  id, name, category, shape_preset, model_path, color,
  packed_w_cm, packed_d_cm, packed_h_cm,
  deployed_w_cm, deployed_d_cm, deployed_h_cm,
  can_contain_loading, can_contain_setup, is_light_source, light_color, light_intensity, notes
) VALUES
  (
    '10000000-0000-4000-8000-000000000001',
    'ogawa シャンティR',
    'tent',
    'shanty_r',
    '/models/shanty_r.glb',
    '#c4b48a',
    68.0, 28.0, 28.0,
    260.0, 450.0, 215.0,
    FALSE, TRUE, FALSE, '#ffbe76', 0.00,
    '専用GLB (/models/shanty_r.glb) 対応。設営モードでは幕内配置の親として指定可能。'
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    'トランクカーゴ 50L（コンテナ）',
    'container',
    'container',
    NULL,
    '#556b2f',
    60.0, 39.0, 37.0,
    60.0, 39.0, 37.0,
    TRUE, TRUE, FALSE, '#ffbe76', 0.00,
    '小分け袋やランタンなどの入れ子収納に対応。直置きも可能。'
  ),
  (
    '10000000-0000-4000-8000-000000000003',
    'ギア小分け袋（スタッフサック）',
    'pouch',
    'pouch',
    NULL,
    '#b5895a',
    24.0, 18.0, 14.0,
    24.0, 18.0, 14.0,
    TRUE, TRUE, FALSE, '#ffbe76', 0.00,
    'コンテナ内収納・直置きのどちらにも対応。小物の入れ子親にも可能。'
  ),
  (
    '10000000-0000-4000-8000-000000000004',
    'LEDランタン',
    'lantern',
    'lantern',
    NULL,
    '#d4892a',
    11.0, 11.0, 19.0,
    11.0, 11.0, 23.0,
    FALSE, FALSE, TRUE, '#ffb347', 3.50,
    '夜モードで暖色光源を点灯。シャンティR内に置くと幕内透過光が強まります。'
  ),
  (
    '10000000-0000-4000-8000-000000000005',
    'ウッドロールテーブル',
    'table',
    'table',
    NULL,
    '#a67c52',
    92.0, 22.0, 14.0,
    90.0, 60.0, 44.0,
    FALSE, FALSE, FALSE, '#ffbe76', 0.00,
    '展開時は前室やリビングスペースに配置。'
  ),
  (
    '10000000-0000-4000-8000-000000000006',
    'コンパクトローチェア',
    'chair',
    'chair',
    NULL,
    '#3d444d',
    16.0, 16.0, 72.0,
    56.0, 58.0, 68.0,
    FALSE, FALSE, FALSE, '#ffbe76', 0.00,
    'ロースタイル向け折りたたみチェア。'
  )
ON CONFLICT (id) DO NOTHING;

-- 1b. 車種マスタ初期シード
INSERT INTO vehicles (
  id, name, cargo_w_cm, cargo_d_cm, cargo_h_cm, notes
) VALUES
  (
    '70000000-0000-4000-8000-000000000001',
    'アクア',
    100.0, 72.0, 70.0,
    'コンパクトハッチバック想定（後席倒し時は奥行を調整してください）'
  ),
  (
    '70000000-0000-4000-8000-000000000002',
    'シエンタ',
    125.0, 115.0, 105.0,
    'コンパクトミニバン想定（2列目後方ラゲッジ空間）'
  )
ON CONFLICT (id) DO NOTHING;

-- 2. 初期プリセット
INSERT INTO loadout_presets (
  id, name, description,
  cargo_w_cm, cargo_d_cm, cargo_h_cm,
  site_type, weather, time_of_day
) VALUES (
  '20000000-0000-4000-8000-000000000001',
  'シャンティR 基本ソロセット',
  'コンテナ内への入れ子収納と直置きを併用した車載＋シャンティR幕内設営のサンプルプリセット',
  120.0, 100.0, 85.0,
  'grass', 'sunny', 'day'
)
ON CONFLICT (id) DO NOTHING;

-- 3. 初期配置データ（車載モード）
INSERT INTO placements (
  id, preset_id, gear_id, mode, parent_placement_id, label,
  pos_x, pos_y, pos_z, rot_y, color_override, is_lit
) VALUES
  -- 車載: シャンティR（直置き）
  (
    '30000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'loading', NULL, 'シャンティR 収納袋',
    -20.0, 0.0, -30.0, 0.0, NULL, FALSE
  ),
  -- 車載: コンテナ（直置き）
  (
    '30000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000002',
    'loading', NULL, 'メインコンテナ',
    -25.0, 0.0, 15.0, 0.0, NULL, FALSE
  ),
  -- 車載: 小分け袋（コンテナ内に入れ子収納）
  (
    '30000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000003',
    'loading', '30000000-0000-4000-8000-000000000002', '小物・照明袋',
    -10.0, 4.0, 0.0, 0.0, NULL, FALSE
  ),
  -- 車載: ランタン（小分け袋内に入れ子収納）
  (
    '30000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000004',
    'loading', '30000000-0000-4000-8000-000000000003', 'メインランタン',
    0.0, 2.0, 0.0, 0.0, NULL, FALSE
  ),
  -- 車載: テーブル（直置き）
  (
    '30000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000005',
    'loading', NULL, 'ロールテーブル',
    10.0, 0.0, -2.0, 90.0, NULL, FALSE
  ),
  -- 車載: チェア（直置き）
  (
    '30000000-0000-4000-8000-000000000006',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000006',
    'loading', NULL, 'ローチェア',
    40.0, 0.0, -5.0, 0.0, NULL, FALSE
  )
ON CONFLICT (id) DO NOTHING;

-- 4. 初期配置データ（設営モード：シャンティR内配置を含む）
INSERT INTO placements (
  id, preset_id, gear_id, mode, parent_placement_id, label,
  pos_x, pos_y, pos_z, rot_y, color_override, is_lit
) VALUES
  -- 設営: シャンティR（サイト中央に配置）
  (
    '40000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    'setup', NULL, 'シャンティR（メインテント）',
    0.0, 0.0, -20.0, 0.0, NULL, FALSE
  ),
  -- 設営: テーブル（シャンティR前室内に配置）
  (
    '40000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000005',
    'setup', '40000000-0000-4000-8000-000000000001', '前室テーブル',
    0.0, 0.0, 95.0, 0.0, NULL, FALSE
  ),
  -- 設営: チェア（シャンティR前室内に配置）
  (
    '40000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000006',
    'setup', '40000000-0000-4000-8000-000000000001', '前室ローチェア',
    -55.0, 0.0, 120.0, 35.0, NULL, FALSE
  ),
  -- 設営: ランタン（シャンティR内に配置・夜モードで幕内透過光を有効化）
  (
    '40000000-0000-4000-8000-000000000004',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000004',
    'setup', '40000000-0000-4000-8000-000000000001', '幕内ランタン',
    0.0, 44.0, 95.0, 0.0, NULL, TRUE
  ),
  -- 設営: コンテナ（テント横に直置き）
  (
    '40000000-0000-4000-8000-000000000005',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000002',
    'setup', NULL, 'サイドコンテナ',
    185.0, 0.0, 80.0, -15.0, NULL, FALSE
  ),
  -- 設営: 小分け袋（コンテナ内に収納）
  (
    '40000000-0000-4000-8000-000000000006',
    '20000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000003',
    'setup', '40000000-0000-4000-8000-000000000005', '小物袋',
    0.0, 5.0, 0.0, 0.0, NULL, FALSE
  )
ON CONFLICT (id) DO NOTHING;

-- 5. 初期シード: 家の収納（棚 2台＋ギア配置）
INSERT INTO home_shelves (
  id, name, pos_x, pos_z, rot_y, width_cm, depth_cm, height_cm, tiers, style
) VALUES
  (
    '50000000-0000-4000-8000-000000000001',
    'メインギアラック（3段）',
    -95.0, -170.0, 0.0, 160.0, 55.0, 165.0, 3, 'wood_steel'
  ),
  (
    '50000000-0000-4000-8000-000000000002',
    'コンテナ＆小物棚（3段）',
    95.0, -170.0, 0.0, 150.0, 55.0, 165.0, 3, 'wood_steel'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO home_items (
  id, gear_id, shelf_id, tier_index, label, display_state,
  pos_x, pos_y, pos_z, rot_y, color_override, is_lit, config
) VALUES
  -- メインラック: シャンティR（中段に収納状態）
  (
    '60000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000001',
    '50000000-0000-4000-8000-000000000001', 1, 'シャンティR 収納袋', 'packed',
    -25.0, 73.0, 0.0, 0.0, NULL, FALSE, '{"shantyPattern": 6, "sideMesh": true}'::jsonb
  ),
  -- メインラック: ウッドロールテーブル（下段に収納状態）
  (
    '60000000-0000-4000-8000-000000000002',
    '10000000-0000-4000-8000-000000000005',
    '50000000-0000-4000-8000-000000000001', 0, 'ロールテーブル', 'packed',
    -15.0, 16.0, 0.0, 0.0, NULL, FALSE, '{}'::jsonb
  ),
  -- メインラック: ローチェア #1（上段に収納状態・車載中）
  (
    '60000000-0000-4000-8000-000000000003',
    '10000000-0000-4000-8000-000000000006',
    '50000000-0000-4000-8000-000000000001', 2, 'ローチェア #1', 'packed',
    -45.0, 130.0, 0.0, 0.0, NULL, FALSE, '{}'::jsonb
  ),
  -- 床ディスプレイ: ローチェア #2（棚から取り出して展開飾り中・家保管！）
  (
    '60000000-0000-4000-8000-000000000004',
    '10000000-0000-4000-8000-000000000006',
    NULL, 0, 'ローチェア #2（飾り）', 'deployed',
    -65.0, 0.0, 35.0, 28.0, NULL, FALSE, '{}'::jsonb
  ),
  -- 小物棚: トランクカーゴ 50L（下段）
  (
    '60000000-0000-4000-8000-000000000005',
    '10000000-0000-4000-8000-000000000002',
    '50000000-0000-4000-8000-000000000002', 0, 'メインコンテナ 50L', 'packed',
    -20.0, 16.0, 0.0, 0.0, NULL, FALSE, '{}'::jsonb
  ),
  -- 小物棚: 小分け袋（中段）
  (
    '60000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000003',
    '50000000-0000-4000-8000-000000000002', 1, 'ギア小分け袋', 'packed',
    -35.0, 73.0, 0.0, 0.0, NULL, FALSE, '{}'::jsonb
  ),
  -- 小物棚: LEDランタン #1（上段・車載中）
  (
    '60000000-0000-4000-8000-000000000007',
    '10000000-0000-4000-8000-000000000004',
    '50000000-0000-4000-8000-000000000002', 2, 'メインランタン', 'packed',
    -25.0, 130.0, 0.0, 0.0, NULL, FALSE, '{}'::jsonb
  ),
  -- 小物棚: LEDランタン #2（上段・展開＆点灯飾り中・家保管！）
  (
    '60000000-0000-4000-8000-000000000008',
    '10000000-0000-4000-8000-000000000004',
    '50000000-0000-4000-8000-000000000002', 2, 'サブランタン（飾り）', 'deployed',
    25.0, 130.0, 0.0, 0.0, NULL, TRUE, '{}'::jsonb
  )
ON CONFLICT (id) DO NOTHING;
