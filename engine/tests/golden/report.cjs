const fs = require("node:fs");
const path = require("node:path");

const escape = text => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function report(dir, rows, revision) {
    fs.writeFileSync(path.join(dir, "results.json"), JSON.stringify({ revision, rows }, null, 2) + "\n");
    const failures = rows.filter(row => row.error).length;
    const cards = rows.slice().sort((a, b) => Number(!!b.error) - Number(!!a.error)).map(row => {
        const figures = [["Entrada", row.source], ["Referencia", row.expected],
            ["Resultado", row.actual], ["Diferencias", row.diff]].filter(([, file]) => file)
            .map(([label, file]) => `<figure><figcaption>${label}</figcaption><a href="${file}">
                <img loading="lazy" src="${file}" alt="${label}"></a></figure>`).join("");
        const stats = row.metrics;
        return `<article class="${row.error ? "fail" : "pass"}">
            <header><b>${row.error ? "FALLO" : "OK"}</b> ${escape(row.id)} · ${row.target}</header>
            <small>${escape(row.input)} · ${row.size || ""}</small>
            ${row.error ? "<p>" + escape(row.error) + "</p>" : ""}
            ${stats ? `<p>${stats.changed} píxeles (${stats.percent.toFixed(5)} %) ·
                Alfa alterado en ${stats.alpha} · Error máximo RGBA [${stats.max.join(", ")}]</p>` : ""}
            <div>${figures}</div>
            <details><summary>Receta y hash RGBA</summary><pre>${escape(JSON.stringify(row.recipe, null, 2))}
${row.hash || ""}</pre></details></article>`;
    }).join("\n");
    fs.writeFileSync(path.join(dir, "index.html"), `<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Batchpix · Regresión visual</title><style>
body{margin:3vw auto;padding:0 3vw;max-width:1250px;background:#151817;color:#eee;font:16px/1.5 system-ui}
article{margin:20px 0;background:#232725;padding:18px;border-radius:12px}
header{font-weight:600}b{color:#9fdeba;margin-right:10px}.fail b,.fail p{color:#ffad99}
div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr));gap:10px}
figure{margin:12px 0}img{width:100%;height:230px;object-fit:contain;background:repeating-conic-gradient(#111 0 25%,#333 0 50%) 0/16px 16px}
small,figcaption{color:#c4c8c5}summary,label{cursor:pointer}pre{overflow:auto}body:has(input:checked) .pass{display:none}
</style><body><small>BATCHPIX / GOLDEN IMAGES · ${escape(revision)}</small>
<h1>${rows.length - failures} de ${rows.length} comparaciones correctas</h1>
<p>Rojo indica cambios RGB, cian indica cambios de alfa y magenta indica diferencias de tamaño.
Los cambios se amplifican para verlos. Abrí una imagen para verla a escala completa.</p>
<label><input type="checkbox" ${failures ? "checked" : ""}> Solo fallos (${failures})</label>
${cards}</body></html>`);
}
module.exports = report;
