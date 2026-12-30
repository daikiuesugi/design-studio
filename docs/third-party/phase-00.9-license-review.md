# Phase 00.9 fflateライセンス調査記録

調査日：2026-12-31

## 使用ライブラリ

- パッケージ：fflate
- 使用バージョン：0.8.4
- 用途：専用ファイル.dstudioのZIP生成・読み込み
- リポジトリ：https://github.com/101arrowz/fflate
- npmライセンス表記：MIT
- 同梱LICENSE：MIT License
- 著作権表示：Copyright (c) 2026 Arjun Barrett
- バージョン固定：実施済み

## 配布パッケージの確認

- パッケージ展開サイズ：836063 bytes
- npm packによる実体確認：実施済み
- shasum：a30a20ba2cadec377d4a029cb9e530e9af10c880
- gitHead：取得できず、対応ソースコミット未確認

同梱ライセンス文書とnpmの表記が
MIT Licenseで一致することを確認した。

## ライセンス文書

同梱のライセンス文書を以下に保存する。

fflate-0.8.4-LICENSE.txt

一般公開時には、必要な著作権表示・ライセンス文書を
第三者通知および配布物に反映する。

## 採用方針

Phase 00.9の技術検証用として暫定採用する。

現段階では非圧縮ZIPの限定形式を採用。
一般的なZIPすべてへの対応を保証しない。

OpenCascade・PlaneGCSを含む全依存関係の
最終ライセンス確認が完了するまで、
一般公開・製品配布は保留する。
