// Google トレンド公式 API（アルファ版）からの取得。
// アルファ版は申し込み制で、仕様は許可を受けた人にだけ公開される。許可が出たら、ここに実装する。
// 申し込み: https://developers.google.com/search/apis/trends
//
// 守ること（fetch.mjs はこの形を前提にしている）
//   入力: { geo: "JP", terms: ["バルーンパンツ", "GU バルーンパンツ", ...] }
//   出力: { weeks: ["2021-12-12", ...], values: [[...], [...], ...] }  ※ values[k] は terms[k] の週ごとの値
//   - 週は日曜始まりの日付（YYYY-MM-DD）。集計途中の今週は含めない
//   - 同じ呼び出しの terms どうしは同じ物差しであること（公式 API は呼び出しをまたいでも同じ物差しになる）
//   - 期間は過去5年
//   - 鍵は環境変数 GOOGLE_TRENDS_API_KEY から読む（GitHub では Secrets に置く）
export async function fetchItem({ geo, terms }) {
  if (!process.env.GOOGLE_TRENDS_API_KEY) throw new Error("GOOGLE_TRENDS_API_KEY がありません。公式 API の利用許可が出るまでは取得できません");
  throw new Error(`公式 API の取得はまだ実装していません（${geo}: ${terms[0]}）`);
}
