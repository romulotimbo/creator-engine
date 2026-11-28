"""Resume radar-analise-keyword-plan.resultado.json no terminal e em CSV."""

import csv
import json
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
AQUI = Path(__file__).parent
d = json.loads((AQUI / "radar-analise-keyword-plan.resultado.json").read_text(encoding="utf-8"))

linhas = []
print("moeda", d["moeda"], "| chamadas", len(d["resultados"]))
for r in d["resultados"]:
    if r["status"] != "OK":
        print("ERRO", r["nome"], r["geo"], r["erro"][:200])
        continue
    agg = r.get("previsaoAgregada30d") or {}
    print(f"\n## {r['nome'][:45]} [{r['geo']}] brand={r['brandBiddingPermitido']}")
    print(f"   sementes: {r['volumeSemente']}")
    if agg:
        print(f"   agregado 30d: cliques={agg.get('cliques')} custo={agg.get('custo')} cpc={agg.get('cpcMedio')}")
    for t in r["termosSelecionados"]:
        p = t.get("previsao30d") or {}
        print(
            f"   {t['keyword'][:40]:<40} vol={t['volumeMensal']:<7} {t['concorrencia']:<7} "
            f"topo={t['cpcTopoMin']}-{t['cpcTopoMax']}  30d: cliques={p.get('cliques')} "
            f"custo={p.get('custo')} cpc={p.get('cpcMedio')}"
        )
        linhas.append({
            "ofertaDecisaoId": r["ofertaDecisaoId"], "oferta": r["nome"], "geo": r["geo"],
            "brandBiddingPermitido": r["brandBiddingPermitido"], "keyword": t["keyword"],
            "contemMarca": t["contemMarca"], "volumeMensal": t["volumeMensal"],
            "concorrencia": t["concorrencia"], "cpcTopoMin": t["cpcTopoMin"],
            "cpcTopoMax": t["cpcTopoMax"], "cliques30d": p.get("cliques"),
            "custo30d": p.get("custo"), "cpcMedio30d": p.get("cpcMedio"),
        })

with open(AQUI / "radar-analise-keyword-plan.resultado.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=list(linhas[0].keys()) if linhas else ["keyword"])
    w.writeheader()
    w.writerows(linhas)
