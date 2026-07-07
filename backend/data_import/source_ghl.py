"""GoHighLevel (GHL) API v2 → normalized Account/Deal rows. [STUB]

GHL is opportunity/contact-centric with no first-class Account object, so
accounts are derived from each contact's ``companyName``. This module documents
the real v2 (LeadConnector) endpoints and the field mapping; the network calls
are intentionally left unimplemented until you wire credentials.

To enable, set:
    GHL_API_TOKEN      Private Integration token (or OAuth access token)
    GHL_LOCATION_ID    the sub-account (location) to pull from
    GHL_API_BASE       optional, defaults to https://services.leadconnectorhq.com

Field mapping (GHL → this project):
    deals.name              Opportunity.name
    deals.amount            Opportunity.monetaryValue
    deals.stage             Opportunity.pipelineStageId → name (Pipelines endpoint)
    deals.type              'expansion' if contact.companyName else 'new_business'
    deals.owner             Opportunity.assignedTo → User name
    deals.account           Contact.companyName (via Opportunity.contactId)
    deals.age_days          today − Opportunity.createdAt
    deals.last_activity_days today − Opportunity.updatedAt
    deals.days_to_close     custom field (GHL has no native close date)
    accounts.name           Contact.companyName
    accounts.* (signals)    custom fields, else synthesized (see synth.py)

Endpoints used:
    GET  /opportunities/pipelines?locationId=...      stage-id → name map
    POST /opportunities/search    (paginated)          the deals
    GET  /contacts/{id}                                company + owner context
    GET  /users/?locationId=...                        owner names
"""
from __future__ import annotations

import os
from datetime import date


class GHLNotConfigured(RuntimeError):
    pass


def _config() -> dict:
    token = os.getenv("GHL_API_TOKEN")
    location = os.getenv("GHL_LOCATION_ID")
    if not token or not location:
        raise GHLNotConfigured(
            "GHL import needs GHL_API_TOKEN and GHL_LOCATION_ID set in the environment."
        )
    return {
        "token": token,
        "location": location,
        "base": os.getenv("GHL_API_BASE", "https://services.leadconnectorhq.com"),
    }


def load(today: date, deals_limit: int = 60) -> tuple[list[dict], list[dict], dict]:
    """Pull opportunities + contacts from GHL and normalize them.

    NOT YET IMPLEMENTED. The shape mirrors ``source_maven.load`` so ``run.py`` can
    call it identically once the HTTP calls below are filled in.
    """
    cfg = _config()  # raises GHLNotConfigured until creds are present

    # Implementation outline (uncomment + add an httpx client to complete):
    #
    # headers = {"Authorization": f"Bearer {cfg['token']}", "Version": "2021-07-28"}
    # 1. GET  {base}/opportunities/pipelines?locationId=...  -> {stageId: stageName}
    # 2. POST {base}/opportunities/search  (page through) -> raw opportunities
    # 3. For each, resolve contact.companyName and assignedTo → owner
    # 4. Map fields per the module docstring; synthesize missing account signals
    #    via synth.account_signals / account_dates / deal_hygiene
    # 5. Roll contacts up into unique accounts by companyName
    #
    raise NotImplementedError(
        "source_ghl is a stub. Fill in the GHL API v2 calls in load() to enable it."
    )
