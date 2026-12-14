# Civitai Downloader

Civitai のモデルを検索・プレビュー・ダウンロードするデスクトップアプリです（Electron + React + TypeScript）。

- リポジトリ: https://github.com/karin-888/civitai-downlerder
- 配布ファイル: https://github.com/karin-888/civitai-downlerder/releases

---

## 利用者向け：インストール方法

1. [Releases](https://github.com/karin-888/civitai-downlerder/releases) を開く
2. **Draft ではなく Publish 済み**の最新リリースを選ぶ
3. OS に合うファイルをダウンロードする

| OS | ファイルの目安 |
|---|---|
| Mac（Apple Silicon / M1・M2・M3 など） | `Civitai-Downloader-*-arm64.dmg` または `*-arm64-mac.zip` |
| Mac（Intel） | `Civitai-Downloader-*.dmg` または `*-mac.zip`（arm64 が付いていない方） |
| Windows | `Civitai-Downloader-Setup-*.exe`（インストーラー）または `Civitai-Downloader-*.exe`（ポータブル） |

### Windows でセットアップに失敗する場合

「終了できません」「Uninstall … の作成エラー」などが出るときは、だいたい **古いプロセスが残っている**か、**Program Files への書き込み権限**が原因です。

1. タスクマネージャーで `Civitai Downloader` を終了する（残っていれば）
2. インストーラーを右クリック → **管理者として実行**
3. インストール先はできれば **自分のユーザー用**（`AppData\Local\Programs` など）を選ぶ  
   ※ `C:\Program Files` は管理者権限が必要で、実行中だと上書きに失敗しやすいです
4. それでもダメなときは、同リリースの **ポータブル版**（`Civitai.Downloader.*.exe` / Setup が付かない方）を使う

### Mac で「開発元を確認できない」と出る場合

未署名のため初回は警告が出ることがあります。

1. `システム設定` → `プライバシーとセキュリティ`
2. 「このまま開く」を選ぶ

または、ダウンロードしたアプリを右クリック → `開く`。

---

## 利用者向け：アップデート方法

### A. アプリ内の自動アップデート（おすすめ）

パッケージ版（`.dmg` / `.exe` で入れたアプリ）のみ動作します。`npm start` の開発起動では動きません。

1. アプリを起動する（数秒後にバックグラウンドで更新確認）
2. 新しい版があると、ヘッダー右上に **`vX.Y.Z に更新`** ボタンが出る
3. ボタンを押してダウンロード
4. **`再起動して更新`** を押すと最新版になる

手動で確認する場合:

1. ヘッダーの **設定** を開く
2. **アプリ更新** の「アップデートを確認」を押す

### B. Releases から手動で入れ直す

自動更新がうまくいかないとき:

1. [Releases](https://github.com/karin-888/civitai-downlerder/releases) から最新版をダウンロード
2. 古いアプリを上書き（または一度削除してから）インストール

設定・ダウンロード履歴はアプリのデータ領域に残るため、基本的に消えません。

---

## 開発者向け：新しいバージョンの出し方

コードを直したあと、次の手順で Mac / Windows の配布ファイルを作れます。  
（Mac と Windows は **1つの Release** にまとまります）

### 1. 変更を `main` に push する

```bash
cd /Users/hiori222/Projects/civitai-downloader
git add .
git commit -m "変更内容の説明"
git push origin main
```

> `.github/workflows/` を初めて更新するときは、GitHub トークンに `workflow` 権限が必要です。  
> `gh auth login -h github.com -p https -w -s workflow`

### 2. `package.json` の version を上げる

例: `0.1.1` → `0.1.2`

```bash
# 例（手動で package.json の "version" を編集してもOK）
npm version patch --no-git-tag-version
git add package.json package-lock.json
git commit -m "Bump version to 0.1.2"
git push origin main
```

### 3. タグを push してビルドを起動する

タグ名は **`v` + package.json の version** に揃えます。

```bash
git tag v0.1.2
git push origin v0.1.2
```

これで GitHub Actions が動き、Mac / Windows の成果物が **1つの Draft Release** に集まります。

### 4. Release を公開する

1. https://github.com/karin-888/civitai-downlerder/releases を開く
2. できた Draft を確認（`.dmg` / `.zip` / `.exe` / `latest.yml` / `latest-mac.yml` が入っているか）
3. **Publish release** を押す

Publish 後、利用者のアプリ内アップデートがその版を拾えるようになります。

### うまくいかないとき

| 症状 | 確認すること |
|---|---|
| Actions が動かない | タグが `v0.1.2` のように `v` で始まっているか |
| Release が2つに分かれる | 新しい `release.yml`（成果物をまとめる版）が `main` に入っているか |
| アプリが更新を見つけない | Release が Draft のままになっていないか / Publish したか |
| workflow の push が拒否される | `gh auth login ... -s workflow` で権限を付け直す |

---

## 開発起動（自分の Mac で試す）

```bash
cd /Users/hiori222/Projects/civitai-downloader
npm install
npm run dev
# または
npm start
```

開発起動では自動アップデートは動きません（設定画面にその旨が出ます）。
