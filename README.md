# Camp 3D Simulator（キャンプ積載＆設営＆家の収納 3Dシミュレーター）

自分専用の **家の収納（3D棚＆展示）＋車載（Loading）＋設営（Setup）** 3Dシミュレーターです。
PC・スマホ両対応。Synology NAS 上の Docker Compose（PostgreSQL 非公開＋Tailscale 専用＋アクセスキー認証）でセキュアに常駐運用できます。

## 構成

```text
camp/
├── infra/
│   ├── compose.yaml       # ローカル開発用 PostgreSQL 16
│   ├── compose.nas.yaml   # 本番（案A）: NAS完結 Web + API + PostgreSQL（DB非公開）
│   ├── .env.example       # 環境変数テンプレート（実 .env は Git 除外・chmod 600）
│   └── init.sql           # テーブル定義＋初期シード
├── api/                   # Express + TypeScript + pg CRUD API（アクセスキー認証対応）
│   └── Dockerfile
└── web/                   # React + TypeScript + Vite + Three.js (R3F / drei / zustand)
    ├── Dockerfile
    ├── nginx.conf
    └── public/models/     # ogawa シャンティR 専用モデル (shanty_r.glb) 配置先
```

## 主な機能

1. **家の収納（3Dギアルーム）**
   - 3Dの棚（1〜6段・木×鉄 / スチール / ウッド）を自由に作成・配置。
   - ギアを棚から取り出して床の展示スペースに展開飾り可能（収納/展開状態は車載・設営と完全別管理）。
   - ワンクリックで車載へ持ち出すと、家の棚上のギアが**半透明（ゴースト）表示**に変化。
2. **車載（Loading）＆設営（Setup）**
   - 任意入れ子収納（全ギア直置き可・ツリー表示／モーダル表示切替）。
   - 設営モードでは `ogawa シャンティR` の **9パターン張り方アレンジ＋側面メッシュ切替**・幕内配置・夜モードのランタン光源＆幕内透過光に対応。
   - `shanty_r.glb` を配置すると GLTFLoader で自動読込（未配置時は高精細プロシージャルモデル表示）。
   - サイト種別（芝 / 砂利 / 土 / ウッドデッキ）、天気（晴れ / 曇り / 雨）、時間帯（朝 / 昼 / 夕方 / 夜＋スカイドーム）に対応。
3. **PC・スマホ全画面対応**
   - スマホ幅ではフル画面 3D キャンバス＋下部操作バー＋スライドアップシートで快適に操作可能。
4. **重量計算は省略**しています。

## セキュアな本番運用（案A: NAS完結 ＋ Tailscale）

- ルーターのポート開放は行わず、**Tailscale 経由のみ**でアクセスします。
- PostgreSQL と API は Docker 内部ネットワークに閉じ、Nginx ゲートウェイ（デフォルト `:8088`）のみ公開します。
- `APP_API_KEY` を設定するとブラウザ初回アクセス時にアクセスキー認証が必須になります。

```bash
# NAS 上の作業ディレクトリで（.env は chmod 600 で管理）
cd /volume1/docker/camp-sim
cp infra/.env.example infra/.env
chmod 600 infra/.env
# infra/.env の POSTGRES_PASSWORD と APP_API_KEY を強力なランダム値に設定

sudo /var/packages/ContainerManager/target/usr/bin/docker compose \
  -f infra/compose.nas.yaml --env-file infra/.env up -d --build
```

- 自宅LANから: `http://<NASのLAN IP>:8088`
- 外出先・スマホ（Tailscale ON）から: `http://<NASのTailscale IP>:8088`

## ローカル開発起動

```powershell
# 1. API
cd api
Copy-Item .env.example .env
npm.cmd install
npm.cmd run dev

# 2. Web（別ターミナル）
cd web
npm.cmd install
npm.cmd run dev
```
