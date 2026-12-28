# CHANGELOG

## 0.0.1-dev.3 - 2026-12-28

### Phase 00.3 WebGL2・Three.jsの技術検証

状態：実装・予備検証・テスト公開済み。学校端末での検証待ち。

#### 実装内容
- Three.js 0.188.0を導入
- @types/three 0.188.0を導入
- WebGL2対応状況・描画バッファ検証機能を実装
- 3D描画空間・カメラ・照明を実装
- 立方体・XYZ座標軸・グリッドを表示
- OrbitControlsによる回転・拡大縮小・視点移動を実装
- 描画要求時のみレンダリングする軽量化処理を実装
- 描画性能計測・メモリ解放処理を実装

#### 検証結果
- WebGL2：対応
- 描画バッファ検証：成功
- 回転・拡大縮小・視点移動：成功
- ESLint・TypeScript・ビルド：成功
- GitHub Actionsによる自動公開：成功

#### 描画性能測定
- 測定端末：Windows / Chrome 158
- GPU情報：Microsoft Basic Render Driver / ANGLE D3D11
- 測定モデル：立方体1個（12三角形）
- 測定方法：準備1秒・自動回転計測5秒
- 開発サーバー：60.0 FPS
- 公開前プレビュー：60.0 FPS
- GitHub Pages：60.0 FPS
- 平均フレーム時間：16.66 ms
- P95フレーム時間：16.80 ms（公開環境）
- 描画解像度：1841 × 520
- 描画呼び出し数：3
- 最大テクスチャサイズ：16384
- 公開用JS容量：789.87 KB
- gzip圧縮時：209.30 KB

#### 未確認・今後の課題
- 学校Chromebookでの起動・操作・性能計測
- 複雑なCADモデルでの描画性能
- GPUハードウェアアクセラレーションの確認
- JavaScriptの分割・軽量化
- 30FPS目標の学校実機での合否判定

実装コミット：55c6409
公開URL：https://daikiuesugi.github.io/design-studio/

## 0.0.1-dev.2 - 2026-12-27

### Phase 00.2 GitHub Pagesへのテスト公開
- Viteの公開用ベースパスを設定
- GitHub Actionsによる自動公開を構築
- ESLint・TypeScript・ビルド確認成功
- テスト画面の表示確認成功
- mainへの反映および自動公開成功
- 公開URLでの動作確認成功
- 学校のChromebookでの動作確認は別途実施予定

公開URL: https://daikiuesugi.github.io/design-studio/

## 0.0.1-dev.1 - 2026-12-16

### Phase 00.1 GitHubリポジトリ・開発環境の構築
- GitHubリポジトリを作成
- GitHub Codespacesの開発環境を構築
- React・TypeScript・Viteを導入
- 正式開発資料を格納
- main・developブランチを作成
- 初期画面の表示およびビルド確認成功

## 仕様ベースライン 1.0 — 2026-12-14

STEP 01～12反映、開発資料8分類・要求管理表・初期テスト設計を整備。実装・公開・技術検証は未実施。
