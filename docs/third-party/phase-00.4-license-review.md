
# Phase 00.4 外部ライブラリ・ライセンス調査記録

調査日：2026-12-29

状態：技術検証済み・公開条件確認中

## 1. 使用ライブラリ

| ライブラリ | バージョン | ライセンス |
|---|---|---|
| three | 0.188.0 | MIT |
| replicad | 1.2.2 | MIT |
| replicad-opencascadejs | 1.2.1 | LGPL-2.1-only |
| OpenCascade.js | 3.1.0 | 詳細確認継続 |
| OCCT | 8.0.1 | LGPL 2.1 + OCCT Exception |

## 2. ソースコード情報

### replicad

- バージョン：1.2.2
- リポジトリ：https://github.com/sgenoud/replicad
- npm gitHead：7904f46d3f08f16198c8a218ae5df37cbb23d20d

### replicad-opencascadejs

- バージョン：1.2.1
- リポジトリ：https://github.com/sgenoud/replicad
- ソースディレクトリ：packages/replicad-opencascadejs
- npm gitHead：5e4ad9bb5a35bb9ae0571e91c25fa1897ba0570c
- 使用方式：シングルスレッド版
- ビルド設定取得確認済み

### OpenCascade.js

- バージョン：3.1.0
- リポジトリ：https://github.com/taucad/opencascade.js
- タグ：v3.1.0
- コミット：341fa789f49ce73db76a0209d89ae518cc64a52d
- 使用Dockerイメージ：
  ghcr.io/taucad/opencascade.js:3.1.0-single-threaded
- 依存関係情報：opencascadejs-3.1.0-DEPS.json

### Open CASCADE Technology（OCCT）

- バージョン：8.0.1
- リポジトリ：https://github.com/Open-Cascade-SAS/OCCT
- タグ：V8_0_1
- コミット：b8f597c677811d1f9f4d8a97f5ae2825c0353a42

## 3. ビルド元の関連ライブラリ・ツール

- OCCT 8.0.1
- RapidJSON post-1.1.0
- FreeType 2.13.0
- Emscripten
- LLVM 17.0.6

詳細は opencascadejs-3.1.0-DEPS.json を参照する。

実際の配布ファイルに含まれるライブラリの範囲は別途確認する。

## 4. 公開前の確認事項

- [x] npmパッケージのバージョン確認
- [x] npmパッケージのライセンス確認
- [x] Replicadのリポジトリ特定
- [x] OpenCascade.jsのソースコードのコミット特定
- [x] OCCTのバージョン・コミット特定
- [x] 依存関係情報の取得・保存
- [ ] 著作権表示の整理
- [ ] ライセンス原文の収集
- [ ] アプリ画面へのライセンス表示
- [ ] 配布バイナリと対応ソースコードの確認
- [ ] 対応するソースコードの提供方法の確定
- [ ] 改変・再ビルド・再リンクの手順の整備
- [ ] 関連ライブラリのライセンス確認
- [ ] 公開条件の適合性の最終確認

## 5. 現時点の方針

ReplicadおよびOpenCascade.jsをCAD計算エンジンの
採用候補として、技術検証を継続する。

技術検証の成功とライセンス条件への適合は
別々に判定する。

ライセンス条件の確認が完了するまでは、
CAD計算エンジンを含むビルドの一般公開を保留する。

## 6. 参考資料

- https://replicad.pages.dev/
- https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html
- https://spdx.org/licenses/LGPL-2.1-only.html
- https://github.com/Open-Cascade-SAS/OCCT
