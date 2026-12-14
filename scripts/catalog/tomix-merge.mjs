// TOMIXの名簿(data/catalog/tomix-products.json)をブラウザ経由で更新するための手伝い。
// 2026-12 から公式CSVはスクリプトからの直接取得に403を返すので、ブラウザで公式ページを開き、ページの中で tomix-browser.js を実行して差分だけを持ち帰る。
//
// 1) node scripts/catalog/tomix-merge.mjs --digest
//      保存済みの行の指紋(直近 MONTHS か月の行だけ)を、ページで実行する1行のJSとして出す。
//      それを公式ページ(https://www.tomytec.co.jp/tomix/products/info/?category=cat-carset)で実行してから tomix-browser.js を実行する。
// 2) tomix-browser.js の返り値({ total, since, rows })をJSONファイルに保存して
//    node scripts/catalog/tomix-merge.mjs <そのファイル>
//      rows を品番で置き換え・追加し、gone(公式から消えた「未定」の仮品番)を消す。
//      発売済みの品番が公式の一覧から消えても名簿には残す(実際に発売された製品なので)。そのぶん合計は公式より多くなってよいが、5件を超えたら書き込まずに exit 1。
import { readFileSync, writeFileSync } from "node:fs";

export const MONTHS = 14;
const FILE = new URL("../../data/catalog/tomix-products.json", import.meta.url);
// tomix-browser.js と同じ計算(変えるときは両方)
const hash = (row) => { let h = 5381; const s = row.join("\t"); for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
const isDate = (s) => /^\d{4}\/\d{1,2}/.test(s);
const norm = (s) => s.replace(/^(\d{4})\/(\d)(?!\d)/, "$1/0$2");
const sinceOf = () => { const d = new Date(); d.setMonth(d.getMonth() - MONTHS); return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}`; };
const recent = (x, since) => !isDate(x[2]) || norm(x[2]) >= since || (isDate(x[3]) && norm(x[3]) >= since);

const saved = JSON.parse(readFileSync(FILE, "utf8"));
const arg = process.argv[2];

if (arg === "--digest") {
	const since = sinceOf();
	const hs = saved.filter((x) => recent(x, since)).map(hash);
	const undated = saved.filter((x) => !isDate(x[2])).map((x) => x[0]);
	console.log(`window.__tomixKnown = new Set(${JSON.stringify(hs)}); window.__tomixUndated = ${JSON.stringify(undated)}; "known ${hs.length}"`);
} else if (arg) {
	const got = JSON.parse(readFileSync(arg, "utf8"));
	if (got.error) { console.error("ページ側のエラー:", got.error); process.exit(1); }
	const map = new Map(saved.map((x) => [x[0], x]));
	let added = 0, changed = 0;
	for (const r of got.rows) {
		if (!Array.isArray(r) || r.length !== 5 || !r[0]) { console.error("行の形がおかしい:", r); process.exit(1); }
		if (!map.has(r[0])) added++; else if (hash(map.get(r[0])) !== hash(r)) changed++;
		map.set(r[0], r);
	}
	for (const id of got.gone ?? []) map.delete(id);
	const out = [...map.values()];
	const extra = out.length - got.total;
	if (extra < 0 || extra > 5) {
		console.error(`合計が合わないので保存しない: 足した結果 ${out.length}件 / 公式 ${got.total}件。差分の取りこぼし(MONTHS を広げてやり直す)か、公式から多くの品番が消えた`);
		process.exit(1);
	}
	writeFileSync(FILE, JSON.stringify(out));
	console.log(`TOMIX Nゲージ車両 ${out.length}件(追加 ${added}・変更 ${changed}・仮品番の削除 ${(got.gone ?? []).length})。公式 ${got.total}件${extra ? `、公式から外れた発売済み品番を ${extra}件残している` : ""}`);
} else {
	console.error("使い方: --digest か、ページの返り値を保存したJSONファイル");
	process.exit(1);
}
