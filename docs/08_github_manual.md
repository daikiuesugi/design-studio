# 08 GitHub導入・運用マニュアル

**Phase 00.1開始用 / 2026-12-14時点の手順案**。この資料はリポジトリを作成・公開したものではない。URLは例示。操作は学校の規程とアカウント権限に従う。

## 1. 事前確認
先生の開発PCにGit・Viteの採用版が要求するNode.js（対応LTS）を用意する。生徒端末には何もインストールしない。学校ネットワークで github.io、WASM、WebGL2、Worker、ダウンロード/読込が許可されるかを確認する。GitHub FreeのPagesは公開リポジトリが対象なのでソースが公開される前提。学校の公開許可と依存ライセンスを確認し、生徒作品や秘密を登録しない。未許可なら公開せず検証を保留し承認を取る。

## 2. リポジトリの準備
GitHubに開発者としてログインし New repository → 名前 design-studio → Public（許可確認後）→ Create repository。開発者用アカウントは必要だが、生徒は不要。必要なら非公開のローカル作業で準備し、公開許可後に公開する。ZIP内のdocsとREADMEをリポジトリに配置する。LICENSEは依存条件確認後に決定し、無断でMIT等を確定しない。

## 3. ローカル開発の例
空のリポジトリに対して開発PCのターミナルで以下を行う。USERは自身のGitHub名に置き換える。採用するNode/npmの版はPhase 00.1で記録し、package-lock.jsonをコミットする。既存ファイルのあるディレクトリでは上書きせず別フォルダで初期化する。

```sh
# 空ディレクトリで初期化する例（バージョン選定後に実施）
npm create vite@latest design-studio -- --template react-ts
cd design-studio
npm install
npm run dev
npm run build
npm run preview
git init -b main
git add .
git commit -m "chore: initialize phase 00.1"
git remote add origin https://github.com/USER/design-studio.git
git push -u origin main
```

このコマンドは例であり、本資料作成時に実行していない。既存GitHubリポジトリにREADME等のコミットがある場合は先にcloneして差分を取り込む（強制pushしない）。.gitignoreでnode_modules、dist、秘密情報、実作品、ローカルログを除外する。

## 4. Pages公開（Phase 00.2）
Viteのbaseを '/design-studio/' に設定（実リポジトリ名に合わせる）。GitHub Settings → Pages → Build and deployment → Source: GitHub Actions。Vite公式静的デプロイのPages workflowを採用し、版を固定。CIでnpm ci、型チェック、テスト、npm run buildを実行し、distをPages artifactとして登録・deployする。公開用workflowはmainの合格版のみを対象にする。初期にテストが未作成なら未検証の技術プレビューとして扱う。Actionsログ、実URL、版表示、学校端末でのアクセスを確認。例：https://USER.github.io/design-studio/ 。

開発環境＝ローカル、検証環境＝別のPagesサイト（例 design-studio-test リポジトリ）または承認された検証公開先、正式環境＝design-studio。別リポジトリを同じ github.io ホスト上に配置する場合、同じオリジンのためIndexedDB名とキャッシュ名・Service Worker scopeを明確に分離する。正式URLを固定。検証データに実生徒情報を使用しない。

## 5. 通常の開発・リリース
mainを安定版、developを統合、feature/phase-XX.Yとfix/phase-XX.Yを個別作業用とする。Pull Requestで差分・テスト・要件IDを確認し、必要な検証合格後に統合。GitHub Issuesで不具合・保留・要望を管理し、Releases/タグとCHANGELOGに版・変更・互換性・既知の問題を記録。公開前に手動ファイル保存を案内する。誤公開の際は前の合格コミットに戻す変更をレビューして再公開する（履歴破壊を避ける）。新形式で保存済みの作品は旧アプリが開けない場合があるため、移行前の元ファイルを確保する。

## 6. 費用・安全・運用確認
GitHub Free・Pages・Actions等の無料条件と容量・通信量を利用前に確認する。サイト容量1GB、月間通信量100GBソフトリミット等の条件があり、超過時は利用方式を見直し自動課金しない。生徒アカウントや個人情報は不要。不要な外部通信を避ける。正式版のデータはブラウザ内のみでは消失し得るので、授業終了時に.dstudioをダウンロードし指定された場所へ保管する。GitHubにはソース・資料・架空テストデータだけを載せる。

## 公式資料（参照日 2026-12-14）
- GitHub Pages公開設定：https://docs.github.com/ja/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- GitHub Pages制限：https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- GitHub Pagesワークフロー：https://docs.github.com/ja/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
- Vite静的公開：https://ja.vite.dev/guide/static-deploy.html
