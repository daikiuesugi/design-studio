# DESIGN STUDIO - Third-Party Notices

## 状態 / Status

暫定版 / Preliminary notice

作成日：2026-12-31

本書はDESIGN STUDIOの技術検証段階で使用する
第三者ソフトウェアのライセンス情報を整理したものです。

一般公開に必要なすべてのライセンス条件への
適合を宣言するものではありません。

## 1. npm依存パッケージ

| Package | Version | Declared License |
| --- | --- | --- |
| react | 19.3.1 | MIT |
| react-dom | 19.3.1 | MIT |
| scheduler | 0.28.0 | MIT |
| three | 0.188.0 | MIT |
| replicad | 1.2.2 | MIT |
| replicad-opencascadejs | 1.2.1 | LGPL-2.1-only |
| @salusoft89/planegcs | 1.3.0 | LGPL-2.0-or-later |
| fflate | 0.8.4 | MIT |
| flatbush | 4.10.0 | ISC |
| opentype.js | 2.0.0 | MIT |
| @types/opentype.js | 1.3.10 | MIT |

上記はnpmの依存関係およびライセンスメタデータに
基づく一覧です。

実際にブラウザーへ配布されるコードの範囲および
WASM内部の依存ライブラリについては追加確認を行います。

## 2. ライセンス原文 / License Texts

各npmパッケージに同梱されたライセンス原文を、
以下のディレクトリに改変せず保存しています。

- docs/third-party/licenses/

バージョン、取得元情報、ファイルサイズおよび
SHA-256ハッシュの一覧：

- docs/third-party/phase-00.10-npm-license-inventory.json

各ソフトウェアの著作権は、
それぞれの著作権者に帰属します。

## 3. OpenCascade関連

- replicad-opencascadejs: 1.2.1
- OpenCascade.js: 3.1.0
- OCCT: 8.0.1

調査済みの上流ソース情報：

- https://github.com/sgenoud/replicad
- https://github.com/taucad/opencascade.js
- https://github.com/Open-Cascade-SAS/OCCT

OCCTのライセンスおよび例外条項、
WASMに含まれるその他の依存ライブラリ、
対応ソースコードの提供条件を引き続き確認します。

調査記録：

- docs/third-party/phase-00.4-license-review.md
- docs/third-party/opencascadejs-3.1.0-DEPS.json

## 4. PlaneGCS関連

- Package: @salusoft89/planegcs
- Version: 1.3.0
- Repository: https://github.com/Salusoft89/planegcs
- 由来: FreeCAD PlaneGCS

npmメタデータにはLGPL-2.0-or-laterと記載され、
パッケージ同梱文書はLGPL Version 2.1です。

適用される正確なライセンス条件、
FreeCAD由来コードの対応コミット、
完全な対応ソースおよびビルド手順は確認継続とします。

調査記録：

- docs/third-party/phase-00.8-license-review.md

## 5. fflate関連

- Package: fflate
- Version: 0.8.4
- Repository: https://github.com/101arrowz/fflate

調査記録：

- docs/third-party/phase-00.9-license-review.md

## 6. 一般公開前の確認事項

- [x] npm本番依存関係の確認
- [x] npmパッケージ同梱ライセンス原文の収集
- [x] ライセンス原文のハッシュ記録
- [x] 暫定第三者ライセンス通知の作成
- [x] 配布ファイルへの第三者通知の同梱
- [x] アプリ画面から第三者通知を参照可能にする
- [ ] WASM内部の依存ライブラリの確定
- [ ] WASM関連のライセンス原文・例外条項の整理
- [ ] 配布済みWASMと対応ソースコードの確認
- [ ] 対応ソースの提供方法の確定
- [ ] 改変・再ビルド・再リンク条件の確認
- [ ] DESIGN STUDIO自体のライセンス決定
- [ ] 一般公開条件の最終確認

## 7. 公開方針

技術上の採用判断とライセンス上の公開判断を区別します。

未確認事項が解消されるまでは、
現在のCADカーネルおよび幾何拘束エンジンを含む
ビルドの一般公開・製品配布を保留します。
