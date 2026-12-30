# Phase 00.8 PlaneGCSライセンス調査記録

調査日：2026-12-30

## 使用ライブラリ

- パッケージ：@salusoft89/planegcs
- 使用バージョン：1.3.0
- 用途：2Dスケッチの幾何拘束計算
- 実行方式：WebAssembly / Web Worker
- 由来：FreeCAD PlaneGCS

## 配布パッケージの確認結果

- npmライセンス表記：LGPL-2.0-or-later
- 同梱LICENSE：GNU Lesser General Public License Version 2.1
- WebAssemblyファイル：planegcs.wasm
- WASMサイズ：484003 bytes

npmメタデータと同梱ライセンス文書に表記の差異がある。
適用される正確なライセンス条件の確認を継続する。

## ソースコードの確認

- リポジトリ：
  https://github.com/Salusoft89/planegcs

- npmパッケージのgitHead：
  9d26baef0b240fe0eef4186d4e5e5e66ec3620b7

- 上記コミットの取得と存在確認：実施済み
- コミットメッセージ：1.3.0
- DockerfileのEmscripten SDK：6.0.10
- 主要ビルド依存関係：Eigen3、Boost

FreeCADソース取得スクリプトの存在と、
LGPL-2.1-or-laterのヘッダー表記を確認した。

ただし、配布済みWASMと対応するFreeCADの正確な
コミットおよび完全なビルド再現性は未確認。

## メモリ管理

GcsWrapper.clear_data()によるソルバーデータ解放を実装。

診断用ベクトルの変換処理では、通常完了時に
vec.delete()が実行されることを確認した。

公開されたWASMメモリ容量取得APIは調査範囲では
確認できていない。

連続テストへの合格は、メモリリークが存在しない
ことを保証するものではない。

## 一般公開前の確認事項

- [ ] 適用ライセンスの正確な特定
- [ ] 配布バイナリに対応するソースの確保
- [ ] FreeCAD由来コードのバージョンとライセンス確認
- [ ] LGPLに関する配布条件の確認
- [ ] 著作権表示とライセンス文書の整備
- [ ] 対応ソースの提供方法の確認
- [ ] 改変・再ビルド・差し替え条件の確認
- [ ] OpenCascadeを含む全依存ライブラリの確認

## 現時点の判断

技術検証用として暫定採用する。

一般公開・製品配布に必要なライセンス対応は
完了していない。

GitHub Pagesへの新バージョン公開は保留する。
