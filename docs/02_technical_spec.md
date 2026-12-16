# 02 技術仕様書

**仕様案 1.0 / Phase 00で技術検証を行う**

## 構成と採用方針
TypeScript・React・Vite・Three.jsを採用。OpenCascade.js系をB-repカーネル第一候補、PlaneGCS系を拘束ソルバー候補とする。実際の版・配布条件・動作は未検証。GitHub Pagesは静的資源の配布のみ、形状計算は端末側。AI API、外部DB、認証、外部CDNの実行時依存を設けない。必要なWASM/JS/フォントを同梱し、無料条件を満たす依存関係のみ利用する。

| 層 | 責務 |
| --- | --- |
| UI / workspaces | 5作業空間、パネル、編集・閲覧。設計データを直接変更しない |
| core / commands | 型付きコマンド、入力検証、トランザクション、Undo/Redo |
| core / model | 共通プロジェクト・永続ID・依存グラフ・単位・履歴 |
| geometry / constraints | B-rep生成、幾何拘束、再計算、エラー・許容差 |
| assembly / drawing | 組立拘束・運動学・投影・参照寸法 |
| fabrication | 独立した造形配置、メッシュ解析・修復・概算 |
| renderer | B-repから生成した表示メッシュ、面/辺/頂点との対応、視点・選択 |
| storage / importers / exporters | 保存・移行・復元・形式変換、制限と検証 |
| workers | 形状計算・解析・必要な変換の非同期処理 |
| learning / advisor / i18n | 操作判定、非AI改善提案、教材、日英表示 |

## リポジトリ構造（提案）
- src/app, src/components, src/core, src/geometry, src/constraints, src/renderer, src/workers, src/storage, src/importers, src/exporters, src/learning, src/advisor, src/i18n
- src/workspaces/{sketch,modeling,assembly,drawing,fabrication}
- public/（WASMなど配布資源）、tests/（単体・形状・統合・E2E・性能）、docs/（正本）、.github/workflows/（CI・公開）
- package.json・ロックファイル・vite.config.ts・README.md・CHANGELOG.md・LICENSE・THIRD_PARTY_NOTICES（LICENSEは採用条件の検証後に決定）

## 設計モデルと履歴
以下は実装時のデータ契約案。形状エンジンのオブジェクトをUI状態に直接格納せず、永続IDで参照する。内部長さはmm、角度は内部単位を明記し、UI単位と変換する。右手XYZ。表示桁数で内部値を丸めない。

| データ | 主なフィールド・不変条件 |
| --- | --- |
| Project | schemaVersion, appVersion, projectId, name, units, timestamps, rootAssemblyId |
| Parameter | id, name, dimensionType, expression, value, dependencies。循環禁止 |
| Sketch | id, planeRef, entities, constraints, solverState。参照切れを検出 |
| Feature | id, kind, inputRefs, parameters, dependencies, enabled, resultRefs。依存順に評価 |
| Body | id, featureRef, shapeRef, materialRef, transform。正確形状と表示メッシュを分離 |
| Component / Instance | 定義IDと配置IDを分離、リンク複製は定義共有。階層の循環禁止 |
| Joint | id, instanceRefs, localFrames, kind, limits, value |
| Drawing | modelRefs, views, projection, annotations, sheetSettings。参照切れを表示 |
| Fabrication | profileSnapshot, placements, scale, meshSettings, repairHistory。元モデル非破壊 |
| Learning | taskId, objectiveResults, hints, progress, reflection。個人情報を必須にしない |

コマンドは入力→検証→作業コピーで計算→プレビュー（必要時）→承認→アトミックな確定→履歴・保存予約。失敗・キャンセルでは正常状態を維持。Undo/Redoは操作履歴、Feature依存グラフは設計履歴、プロジェクトのスナップショットはバージョン履歴として区別する。

面・辺・頂点の参照には安定ID、生成元Feature、幾何的特徴と参照関係を用いる案とする。再計算で一意に解決できない参照は未解決として利用者に再選択を求める。形状を勝手に別の面へ結び付けない。スケッチソルバーは自由度、矛盾、重複を報告し、不成立条件を確定しない。組立ソルバーは別モジュール。

## 保存・ファイル契約
.dstudio（実際の拡張子は .dstudio）をZIPコンテナ候補とする。manifest.json（schemaVersion、作成版、各資源一覧・サイズ・ハッシュ候補）、project.json（型付き設計情報）、geometry/（正確形状・必要なメッシュ）、assets/（下絵・素材）、preview/（サムネイル）。履歴再生成と正確形状の保存を検証し、依存データを同梱。圧縮前後の容量上限、ファイル数、パス逸脱、重複名、型・数値・参照整合性を検査する。スキーマ移行は元ファイルを変更せず、旧版fixtureでテストする。未知の新版は編集を停止し案内。

IndexedDBはプロジェクト・復元用スナップショット・ライブラリ・学習記録。LocalStorageはテーマなどの小規模設定。正式保存はファイルダウンロード、直接上書きは対応時のみ。保存はトランザクションを用い、成功時のみ「保存済み」。自動保存60秒、10世代は暫定。容量不足時は既存保存を保護して明示的にダウンロードを案内。別タブ競合を検知し無断上書きしない。

## 描画・性能・オフライン
表示用メッシュとSTL等の出力用メッシュを別精度で生成し、計測は原則B-rep基準。カーネルのWASMオブジェクトを明示解放。WorkerとUIのメッセージは要求ID・プロジェクト世代・結果/エラーで識別し、古い結果を破棄。中断非対応処理はWorker終了・再初期化・正常データ復元で対応する。初期はSharedArrayBuffer必須の構成を避ける。重い処理に進捗または処理中表示を用意。

4GB Chromebook、1366×768、30FPS以上、基本生成1秒、単純ブーリアン3秒を暫定目標とし、モデル・測定方法をPhase 00で記録。高品質描画に依存せず、遅延読み込み・インスタンス描画・差分更新・メモリ解放で改善。オフライン準備完了は必要資源をすべてキャッシュできた場合のみ表示。Service Workerは版ごとのキャッシュ、更新は保存後にユーザーが適用。異なる版の資源を混在させない。学校の管理設定で不可の場合は記録し代替運用を検討。

## 安全性と配布
HTTPS、同一サイトからの資源取得を基本に、設計データの外部送信、追跡、アプリ内AIは禁止。許可リスト式コマンドと数式パーサーを用いeval等で実行しない。SVGは危険要素・外部参照を除去し、ZIPやCADの解析は制限・タイムアウトを設定。ファイル読み込みは別の作業状態で検証後に切替。公開資源・コードに秘密を入れない。依存版固定、脆弱性・配布条件・第三者通知を管理する。学校のフィルタ・端末制限に従う。アクセスログ等ホスティング側の通信は残り得る。

## 技術検証で決める事項
カーネル/拘束エンジンの実際のAPI・ライセンスと配布物、正確形状の永続化、幾何許容差、安定参照の方法、メモリ予算・入力上限・描画性能、学校のChrome版・端末・ネットワーク、Service Worker可否、プリンター/スライサー互換性、図面規格適合範囲。採用判断をADR（設計判断記録）に残す。候補が不成立なら無断で機能を縮小せず計画変更を記録する。
