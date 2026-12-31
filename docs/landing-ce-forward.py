"""Encaminha a venda confirmada ao Creator Engine. Nunca altera o HTTP da rede.

Copiar para o diretório do *-postback da landing junto com app.py.
Env: CREATOR_ENGINE_POSTBACK_URL, CREATOR_ENGINE_POSTBACK_TOKEN, CREATOR_ENGINE_PRODUTO_SLUG.
Não logar a URL nem o query param key.
`campaign` entra no payload, fica no JSON de `ce_pending` e o retry reenvia o mesmo valor.
"""

from __future__ import annotations

import json
import logging
import os
import threading
import time
from datetime import datetime, timezone

import requests

log = logging.getLogger("postback")

CE_URL = os.environ.get("CREATOR_ENGINE_POSTBACK_URL", "").strip()
CE_TOKEN = os.environ.get("CREATOR_ENGINE_POSTBACK_TOKEN", "").strip()
CE_SLUG = os.environ.get("CREATOR_ENGINE_PRODUTO_SLUG", "").strip()
TIMEOUT = float(os.environ.get("CREATOR_ENGINE_POSTBACK_TIMEOUT", "4"))
RETRY_SECONDS = float(os.environ.get("CREATOR_ENGINE_POSTBACK_RETRY_SECONDS", "30"))

_retry_started = False
_retry_lock = threading.Lock()


def ensure_pending_table(db) -> None:
    db.execute(
        "CREATE TABLE IF NOT EXISTS ce_pending ("
        "txid TEXT PRIMARY KEY, payload TEXT NOT NULL, last_error TEXT, updated_at TEXT)"
    )
    db.commit()


def _configured(slug: str) -> bool:
    return bool(CE_URL and CE_TOKEN and slug)


def _payload(
    *,
    slug: str,
    txid: str,
    payout: str,
    currency: str,
    gclid: str,
    idtype: str,
    cta: str,
    campaign: str,
    data: str | None,
) -> dict:
    body = {
        "produto": slug,
        "txid": txid,
        "payout": payout,
        "currency": currency or "USD",
        "key": CE_TOKEN,
    }
    if gclid:
        body["gclid"] = gclid
    if idtype:
        body["idtype"] = idtype
    if cta:
        body["cta"] = cta
    if campaign:
        # Retry relê este JSON: sem persistir campaign a atribuição tardia se perde.
        body["campaign"] = campaign
    if data:
        body["data"] = data
    return body


def _get(payload: dict) -> tuple[bool, str]:
    # Não logar a URL: ela carrega `key`.
    try:
        response = requests.get(CE_URL, params=payload, timeout=TIMEOUT)
    except Exception as exc:
        return False, type(exc).__name__
    if response.status_code == 200:
        return True, "ok"
    return False, f"http_{response.status_code}"


def _save_pending(db, txid: str, payload: dict, error: str) -> None:
    safe = dict(payload)
    safe.pop("key", None)
    db.execute(
        "INSERT OR REPLACE INTO ce_pending (txid, payload, last_error, updated_at) VALUES (?, ?, ?, ?)",
        (txid, json.dumps(safe), error, datetime.now(timezone.utc).isoformat()),
    )
    db.commit()


def _clear_pending(db, txid: str) -> None:
    db.execute("DELETE FROM ce_pending WHERE txid = ?", (txid,))
    db.commit()


def forward_sale(
    db,
    *,
    txid: str,
    payout: str,
    currency: str = "USD",
    gclid: str = "",
    idtype: str = "gclid",
    cta: str = "",
    campaign: str = "",
    data: str | None = None,
    produto: str | None = None,
) -> None:
    slug = (produto or CE_SLUG).strip()
    if not _configured(slug):
        log.info("CE forward skipped: env incomplete txid=%s", txid)
        return
    try:
        payout_value = float(str(payout).replace(",", "."))
    except ValueError:
        payout_value = 0.0
    if payout_value <= 0:
        log.info("CE forward skipped: non-positive payout txid=%s", txid)
        return
    ensure_pending_table(db)
    payload = _payload(
        slug=slug,
        txid=txid,
        payout=str(payout),
        currency=currency or "USD",
        gclid=gclid or "",
        idtype=idtype or "gclid",
        cta=cta or "",
        campaign=campaign or "",
        data=data,
    )
    ok, detail = _get(payload)
    if ok:
        _clear_pending(db, txid)
        log.info("CE forward ok txid=%s produto=%s", txid, slug)
        return
    _save_pending(db, txid, payload, detail)
    log.warning("CE forward failed txid=%s produto=%s detail=%s", txid, slug, detail)


def retry_pending(db) -> None:
    if not CE_URL or not CE_TOKEN:
        return
    ensure_pending_table(db)
    rows = db.execute("SELECT txid, payload FROM ce_pending").fetchall()
    for txid, raw in rows:
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            continue
        payload["key"] = CE_TOKEN
        ok, detail = _get(payload)
        if ok:
            _clear_pending(db, txid)
            log.info("CE retry ok txid=%s", txid)
        else:
            _save_pending(db, txid, payload, detail)


def start_retry_loop(db) -> None:
    global _retry_started
    with _retry_lock:
        if _retry_started:
            return
        _retry_started = True

    def _loop() -> None:
        while True:
            time.sleep(RETRY_SECONDS)
            try:
                retry_pending(db)
            except Exception:
                log.exception("CE retry loop failed")

    thread = threading.Thread(target=_loop, name="ce-forward-retry", daemon=True)
    thread.start()
