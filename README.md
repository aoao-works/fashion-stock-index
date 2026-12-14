# ファッション指数

流行の服を株の銘柄のように並べ、国ごとに「どれだけ流行っているか（人気指数）」と「どれだけ量販店で探されているか（量産化率）」を毎週更新する静的サイト。今それを買うと人とかぶるか、まだ先取りできるかを判断するためのもの。

いまの範囲：日本の30銘柄、日本語のみ。設定は国と言語を足せる作りのまま（アメリカと英語は 2026-12-14 にいったん外した）。

## 使い方

必要なのは Node 20 以上だけ（外部のパッケージは使わない）。

```
node scripts/fetch.mjs [国ID...]   # 取得 → data/raw/{国}.json（公式 API の鍵が要る）
node scripts/compute.mjs           # 計算 → data/public/{国}.json
node scripts/build.mjs             # サイト → dist/（--public で開発用データの国を外す）
node --test test/*.test.mjs        # 計算のテスト
node scripts/calibrate.mjs         # 判定の線の計算（--write で config/thresholds.json に書く）
```

開発中は、日本だけの試作が取ったデータを読み込んで使う（試作のファイルは読むだけ）：

```
node scripts/import-prototype.mjs ../fashion/data/trends.json
```

このデータには しまむら が無く、ページに「開発用のデータ」と出る。`build.mjs --public`（自動更新）では公開されない。

公式 API の許可が出るまでは、Google トレンドのウェブ画面の内部の取り方（非公式）で取ったデータを、注記を付けて公開している。取り直しは手元で手動：

断られたら（429）間を空けて数回やり直し、だめなら止まる。再実行すると、その日に取り終えた銘柄は飛ばして続きから取る。取り直したら `data/raw/jp.json` をコミットして push すると、自動更新でページが作り直される。

```
TRENDS_SOURCE=google-trends-web node scripts/fetch.mjs jp
```

## フォルダ

| 場所 | 中身 |
|---|---|
| `config/concepts.json` | 銘柄の「概念」（国をまたいで共通）。分類、男女の目印、表示名（日本語・英語） |
| `config/markets/{国}.json` | その国の検索語（概念ID→語）、量産化の目印にする量販店（最大4つ、年1回見直し）、線を確かめる目印の銘柄 |
| `config/thresholds.json` | 国ごとの判定の線 |
| `scripts/sources/` | 取得元ごとの部分。公式 API（許可が出たら実装）と、試し用の非公式な取り方 |
| `scripts/lib/stats.mjs` | 指数と判定の計算（入出力は配列だけ） |
| `site/` | ページの見た目（style.css）、グラフ（app.js）、表示の言葉（i18n.json） |
| `.github/workflows/weekly.yml` | 毎週月曜と push のたびに 計算→ページ作成→GitHub Pages へ公開（公式 API の鍵があれば取得も） |

## 銘柄・国・店を増やすとき

- 銘柄：`concepts.json` に概念を足し、各国の `queries` にその国の検索語を書く。直訳ではなく、その国で実際に使われる呼び方にする（例：バルーンパンツ → barrel jeans）。
- 国：`config/markets/` に1ファイル足し、`thresholds.json` に `"method": "percentile"` で足す。データが取れたら `calibrate.mjs --write`。
- 店：1回で取れるのが5語までなので、銘柄の語と合わせて店は4つまで。

## 判定の線

日本（基準国）の線は、試作の17銘柄を見て人が決めた仮のもの（量産化10%、しかけ5%、増加3ポイント、先取りは前年比+20%）。ほかの国は、日本の線が日本の量産化率の分布で何パーセントの位置にあるかを求め、その国の分布で同じ位置の値を使う。店の数や買い物の習慣が違っても、比べ方がそろう。年1回見直し、`compute.mjs` が目印の銘柄の判定がずれたら注意を出す。

しまむらを加えたので、日本の量産化率は試作より高めに出るはず。本番のデータが取れたら日本の線も見直す。

## データ源

Google トレンド公式 API（アルファ版）に 2026-12-14 に申し込み済み。許可が出たら `scripts/sources/google-trends-api.mjs` を実装して切り替える。それまでは非公式に取ったデータを注記付きで載せる。有料の取得代行は使わない。表示には「Data source: Google Trends」と書く。
