// TOMIX公式の製品検索ページ(https://www.tomytec.co.jp/tomix/products/info/?category=cat-carset)をブラウザで開いた状態で、
// そのページの中でこのファイルの中身をそのまま実行する(ブラウザツールの javascript_tool に貼る)。
// 2026-12 から公式CSVはスクリプトからの直接取得に403を返すため、ページ自身が読み込むのと同じCSVをページの中で読む。
// 先に node scripts/catalog/tomix-merge.mjs --digest が出す1行を同じページで実行しておくと、保存済みと同じ行を除いた差分だけを返す。
// 返り値 { total, since, gone, rows } の gone は、保存済みの「未定」の仮品番のうち公式から消えたもの。rows は、発売月か再生産日が直近 MONTHS か月以降の行と、発売月が日付でない行(未定など)のうち、保存済みと違うものだけ。
// 行の形は tomix-products.json と同じ [品番, 商品名, 発売月, 再生産日, 小カテゴリ]。
// 返り値を JSON でファイルに保存し、node scripts/catalog/tomix-merge.mjs <そのファイル> で名簿に足す。MONTHS と hash は tomix-merge.mjs と同じにする。
(async () => {
	const MONTHS = 14;
	const r = await fetch("/tomix/common/csv/products_list.csv?_=" + Date.now());
	if (!r.ok) return { error: "HTTP " + r.status };
	const t = (await r.text()).replace(/^﻿/, "");
	const rows = [];
	let row = [], f = "", q = false;
	for (let i = 0; i < t.length; i++) {
		const c = t[i];
		if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
		else if (c === '"') q = true;
		else if (c === ",") { row.push(f); f = ""; }
		else if (c === "\n") { row.push(f.replace(/\r$/, "")); rows.push(row); row = []; f = ""; }
		else f += c;
	}
	const [head, ...data] = rows;
	const col = (name) => head.findIndex((h) => h.replace(/\s|　/g, "") === name);
	const [I, N, D, R, NH, BIG, SMALL] = ["品番", "商品名", "発売月", "再生産日", "N/HO", "大カテゴリ", "小カテゴリ"].map(col);
	if ([I, N, D, R, NH, BIG, SMALL].includes(-1)) return { error: "列が見つからない", head };
	const all = data
		.filter((r) => r[I] && r[BIG] === "cat-carset" && r[NH].split(",").map((s) => s.trim()).includes("N"))
		.map((r) => [r[I].trim(), r[N].trim(), r[D].trim(), r[R].trim(), r[SMALL].trim()]);
	const d = new Date();
	d.setMonth(d.getMonth() - MONTHS);
	const since = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}`;
	const isDate = (s) => /^\d{4}\/\d{1,2}/.test(s);
	const norm = (s) => s.replace(/^(\d{4})\/(\d)(?!\d)/, "$1/0$2");
	const hash = (row) => { let h = 5381; const s = row.join("\t"); for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
	const known = window.__tomixKnown || new Set();
	const recent = all.filter((x) => !isDate(x[2]) || norm(x[2]) >= since || (isDate(x[3]) && norm(x[3]) >= since));
	const ids = new Set(all.map((x) => x[0]));
	const gone = (window.__tomixUndated || []).filter((id) => !ids.has(id));
	return { total: all.length, since, known: known.size, gone, rows: recent.filter((x) => !known.has(hash(x))) };
})();
