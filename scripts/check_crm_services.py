"""Compare the services and prices on the website with the CRM.

Usage (from the repository root):  python scripts/check_crm_services.py

Checks the service pages, and the list built into price-menu.html (that page
also updates itself from the CRM for visitors).

Read-only. Uses the same public CRM API as assets/js/service-prices.js, so it
sees services that are active and bookable online. Exits with 1 if anything
differs. Names are not compared: the pages use short labels ("Half Arms"
under "Detan") where the CRM uses full names ("Half Arms Detan").
"""

import json
import re
import sys
import urllib.request
from pathlib import Path

API = "https://os.aarvella.com/api/v1/branches/1/services"
ROOT = Path(__file__).resolve().parent.parent
SKIP = {"gift-cards.html"}  # amounts there are gift card values, not services

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

request = urllib.request.Request(
    API, headers={"Accept": "application/json", "User-Agent": "Mozilla/5.0"}
)
with urllib.request.urlopen(request, timeout=20) as response:
    crm = {service["id"]: service for service in json.load(response)["data"]}

if not crm:
    sys.exit("The CRM returned no services; nothing was compared.")

problems = []
listed = {}
menu_ids = {}
display_names = {}

for page in sorted(ROOT.glob("*.html")):
    if page.name in SKIP:
        continue

    text = page.read_text(encoding="utf-8")

    menu = page.name == "price-menu.html"
    pattern = r'data-service-id="([^"]+)"[^>]*>([^<]*)<'
    if menu:
        pattern = r'data-service-id="([^"]+)"><span>[^<]*</span><span>([^<]*)<'

    for ids, label in re.findall(pattern, text):
        service_ids = [int(value) for value in ids.split(",")]
        prices = [float(p.replace(",", "")) for p in re.findall(r"\d[\d,]*(?:\.\d+)?", label)]

        for index, service_id in enumerate(service_ids):
            (menu_ids if menu else listed).setdefault(service_id, []).append(page.name)

            if service_id not in crm:
                problems.append(f"{page.name}: service {service_id} ({label.strip()}) is not in the CRM")
            elif index >= len(prices) or prices[index] != float(crm[service_id]["price"]):
                problems.append(
                    f"{page.name}: {crm[service_id]['name']} shows {label.strip()}, "
                    f"CRM price is ₹ {float(crm[service_id]['price']):,.0f}"
                )

    for line_number, line in enumerate(text.splitlines(), 1):
        if re.search(r"₹\s*\d", line) and "data-service-id" not in line:
            problems.append(f"{page.name}:{line_number}: price not linked to a CRM service")

for service_id, service in crm.items():
    if service_id not in listed:
        category = (service.get("category") or {}).get("name", "no category")
        problems.append(f"Missing from the website: {service['name']} ({category}), id {service_id}")
    elif len(listed[service_id]) > 1:
        problems.append(f"Listed more than once: {service['name']} ({', '.join(listed[service_id])})")

    if service_id not in menu_ids:
        problems.append(f"Missing from the built-in list in price-menu.html: {service['name']}, id {service_id}")

    display_names.setdefault(service["display_name"] or service["name"], []).append(service["name"])

for display_name, names in display_names.items():
    if len(names) > 1:
        problems.append(f'In the CRM, {" and ".join(names)} share the display name "{display_name}"')

print(f"CRM: {len(crm)} services. Service pages: {len(listed)}. Price menu: {len(menu_ids)}.")
print("\n".join(f"- {problem}" for problem in problems) or "Everything matches.")
sys.exit(1 if problems else 0)
