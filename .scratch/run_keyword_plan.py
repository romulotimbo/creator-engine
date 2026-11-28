"""Executa o radar-analise-keyword-plan.json no Google Ads Keyword Planner.

Para cada chamada:
  1. generateKeywordIdeas (1 página, pageSize da chamada) -> volume, concorrência,
     lance topo de página (low/high) por termo.
  2. Aplica filtros (volumeMinimo, excluirMarca, maxTermos). Sementes sempre
     entram no resultado bruto, mesmo abaixo do volume mínimo.
  3. generateKeywordForecastMetrics por termo selecionado (EXACT, 30 dias,
     CPC máx = lance alto de topo de página) -> cliques, custo, CPC médio previstos.
  4. Uma previsão agregada por chamada com todos os termos selecionados.

Uso (a partir de qualquer pasta):
  uv run --project d:\\projetos\\adloop python run_keyword_plan.py [--sem-forecast] [--limite N]

Retoma automaticamente: chamadas já concluídas no arquivo de saída são puladas.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import date, timedelta
from pathlib import Path

import requests
from google.auth.transport.requests import AuthorizedSession

from adloop.ads.client import GOOGLE_ADS_API_VERSION, normalize_customer_id
from adloop.auth import get_ads_credentials
from adloop.config import load_config

AQUI = Path(__file__).parent
ENTRADA = AQUI / "radar-analise-keyword-plan.json"
SAIDA = AQUI / "radar-analise-keyword-plan.resultado.json"
BASE = f"https://googleads.googleapis.com/{GOOGLE_ADS_API_VERSION}/customers/{{cid}}"
PAUSA_ENTRE_CHAMADAS = 1.2
DIAS_FORECAST = 30
CPC_PADRAO_MICROS = 1_000_000


class BloqueioRede(RuntimeError):
    pass


def micros(v) -> float | None:
    if v is None or v == "":
        return None
    return round(int(v) / 1_000_000, 2)


def inteiro(v) -> int | None:
    if v is None or v == "":
        return None
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


class Ads:
    def __init__(self) -> None:
        cfg = load_config()
        self.cid = normalize_customer_id(cfg.ads.customer_id)
        self.session = AuthorizedSession(get_ads_credentials(cfg))
        self.headers = {
            "developer-token": cfg.ads.developer_token,
            "Content-Type": "application/json",
        }
        if cfg.ads.login_customer_id:
            self.headers["login-customer-id"] = normalize_customer_id(cfg.ads.login_customer_id)

    def post(self, metodo: str, body: dict, tentativas: int = 5) -> dict:
        url = BASE.format(cid=self.cid) + metodo
        for i in range(tentativas):
            r = self.session.post(url, json=body, headers=self.headers, timeout=90)
            if r.status_code == 429 or r.status_code >= 500:
                time.sleep(2 ** i * 2)
                continue
            if r.status_code == 403 and r.text.lstrip().startswith("<"):
                raise BloqueioRede(
                    "Google bloqueou o IP de saída (403 HTML do front-end). "
                    "Desative VPN/proxy/DNS seguro ou troque de rede e rode de novo."
                )
            if not r.ok:
                raise RuntimeError(f"HTTP {r.status_code}: {r.text[:800]}")
            return r.json()
        raise RuntimeError(f"Esgotou tentativas em {metodo} (429/5xx)")

    def moeda(self) -> str | None:
        data = self.post("/googleAds:search", {"query": "SELECT customer.currency_code FROM customer"})
        rows = data.get("results") or []
        return rows[0]["customer"]["currencyCode"] if rows else None

    def ideias(self, kp: dict) -> list[dict]:
        geos = kp.get("geoTargetConstants")
        if geos is None:
            geos = [kp["geoTargetConstant"]] if kp.get("geoTargetConstant") else []
        body = {
            "language": kp["languageConstant"],
            "geoTargetConstants": geos,
            "keywordPlanNetwork": kp.get("keywordPlanNetwork", "GOOGLE_SEARCH"),
            "pageSize": kp.get("pageSize", 80),
            "keywordSeed": {"keywords": kp["keywordSeed"]},
        }
        out = []
        for idea in self.post(":generateKeywordIdeas", body).get("results", []):
            m = idea.get("keywordIdeaMetrics") or {}
            out.append({
                "keyword": idea.get("text", ""),
                "volumeMensal": inteiro(m.get("avgMonthlySearches")),
                "concorrencia": m.get("competition") or "UNSPECIFIED",
                "indiceConcorrencia": inteiro(m.get("competitionIndex")),
                "cpcTopoMin": micros(m.get("lowTopOfPageBidMicros")),
                "cpcTopoMax": micros(m.get("highTopOfPageBidMicros")),
            })
        out.sort(key=lambda x: x["volumeMensal"] or 0, reverse=True)
        return out

    def forecast(self, kp: dict, termos: list[dict]) -> dict:
        geo = kp.get("geoTargetConstant")
        max_cpc = max(
            (int((t.get("cpcTopoMax") or 0) * 1_000_000) for t in termos),
            default=0,
        ) or CPC_PADRAO_MICROS
        inicio = date.today() + timedelta(days=1)
        body = {
            "campaign": {
                "languageConstants": [kp["languageConstant"]],
                "geoTargetConstants": [geo] if geo else [],
                "biddingStrategy": {
                    "manualCpcBiddingStrategy": {"maxCpcBidMicros": str(max_cpc)}
                },
                "adGroups": [{
                    "keywords": [{"text": t["keyword"], "matchType": "EXACT"} for t in termos]
                }],
            },
            "forecastPeriod": {
                "startDate": inicio.isoformat(),
                "endDate": (inicio + timedelta(days=DIAS_FORECAST - 1)).isoformat(),
            },
        }
        m = self.post(":generateKeywordForecastMetrics", body).get("campaignForecastMetrics") or {}
        return {
            "dias": DIAS_FORECAST,
            "cpcMaxUsado": round(max_cpc / 1_000_000, 2),
            "cliques": m.get("clicks"),
            "custo": micros(m.get("costMicros")),
            "cpcMedio": micros(m.get("averageCpcMicros")),
            "conversoes": m.get("conversions"),
            "cpaMedio": micros(m.get("averageCpaMicros")),
        }


def selecionar(ideias: list[dict], seeds: list[str], filtros: dict) -> list[dict]:
    marca = (filtros.get("marca") or "").lower()
    seeds_l = {s.lower() for s in seeds}
    sel = []
    for i in ideias:
        kw = i["keyword"].lower()
        i["contemMarca"] = bool(marca) and marca in kw
        i["semente"] = kw in seeds_l
        if filtros.get("excluirMarca") and i["contemMarca"]:
            continue
        if (i["volumeMensal"] or 0) < filtros.get("volumeMinimo", 0):
            continue
        sel.append(i)
    return sel[: filtros.get("maxTermos", 12)]


def chave(c: dict) -> str:
    return f'{c["ofertaDecisaoId"]}|{c["geo"]}'


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--sem-forecast", action="store_true", help="só ideias, sem previsão de custo")
    ap.add_argument("--limite", type=int, default=0, help="processar no máximo N chamadas novas")
    args = ap.parse_args()

    plano = json.loads(ENTRADA.read_text(encoding="utf-8"))
    saida = json.loads(SAIDA.read_text(encoding="utf-8")) if SAIDA.exists() else {
        "geradoEm": date.today().isoformat(),
        "fonte": "GOOGLE_KEYWORD_PLANNER",
        "apiVersion": GOOGLE_ADS_API_VERSION,
        "moeda": None,
        "resultados": [],
    }
    feitos = {chave(r): r for r in saida["resultados"] if r.get("status") == "OK"}
    saida["resultados"] = list(feitos.values())

    ads = Ads()
    try:
        saida["moeda"] = saida.get("moeda") or ads.moeda()
    except BloqueioRede as e:
        print(f"ABORTADO: {e}")
        return 2
    print(f"Conta {ads.cid} | moeda {saida['moeda']} | já concluídas: {len(feitos)}")

    novos = 0
    for c in plano["chamadas"]:
        if chave(c) in feitos:
            continue
        if args.limite and novos >= args.limite:
            break
        novos += 1
        kp, filtros = c["keywordPlan"], c["filtros"]
        reg = {
            "ofertaDecisaoId": c["ofertaDecisaoId"],
            "nome": c["nome"],
            "geo": c["geo"],
            "geoTargetConstant": kp.get("geoTargetConstant"),
            "languageConstant": kp["languageConstant"],
            "brandBiddingPermitido": c["brandBiddingPermitido"],
            "filtros": filtros,
        }
        try:
            ideias = ads.ideias(kp)
            time.sleep(PAUSA_ENTRE_CHAMADAS)
            sel = selecionar(ideias, kp["keywordSeed"], filtros)
            if not args.sem_forecast:
                for t in sel:
                    t["previsao30d"] = ads.forecast(kp, [t])
                    time.sleep(PAUSA_ENTRE_CHAMADAS)
                if sel:
                    reg["previsaoAgregada30d"] = ads.forecast(kp, sel)
                    time.sleep(PAUSA_ENTRE_CHAMADAS)
            reg.update({
                "status": "OK",
                "totalIdeias": len(ideias),
                "volumeSemente": {
                    i["keyword"]: i["volumeMensal"] for i in ideias if i.get("semente")
                },
                "termosSelecionados": sel,
                "ideiasBrutas": ideias,
            })
            print(f"OK   {c['nomeSemente']:<35} {c['geo']:<6} ideias={len(ideias):<3} selecionados={len(sel)}")
        except BloqueioRede as e:
            print(f"ABORTADO: {e}")
            break
        except Exception as e:  # noqa: BLE001 — registra e segue para a próxima chamada
            reg.update({"status": "ERRO", "erro": str(e)[:800]})
            print(f"ERRO {c['nomeSemente']:<35} {c['geo']:<6} {str(e)[:160]}")
        saida["resultados"] = [r for r in saida["resultados"] if chave(r) != chave(c)] + [reg]
        SAIDA.write_text(json.dumps(saida, ensure_ascii=False, indent=2), encoding="utf-8")

    ok = sum(r.get("status") == "OK" for r in saida["resultados"])
    print(f"Concluídas {ok}/{len(plano['chamadas'])} -> {SAIDA}")
    return 0 if ok == len(plano["chamadas"]) else 1


if __name__ == "__main__":
    sys.exit(main())
