/* ==========================================================
   Aarvella live service prices
   File: assets/js/service-prices.js

   Replaces the hardcoded prices on the service pages with the
   current prices from the CRM (the same public API the booking
   popup uses), so a price edited in the CRM shows on the website
   without touching any HTML.

   Markup contract: any element whose text is a price gets
   data-service-id="<CRM service id>" (comma-separated ids for a
   combined row such as "₹ 400 / 500"). The price already in the
   HTML stays as the fallback shown when the API is unreachable or
   JavaScript is off. Formatting follows that fallback text: ".00"
   decimals and a trailing "+" ("from" price) are kept if present.
========================================================== */

(function () {
	"use strict";

	const API_BASE = "https://os.aarvella.com/api/v1";
	const BRANCH_ID = 1;
	const CACHE_KEY = "aarvella:service-prices:v1";
	const CACHE_TTL_MS = 10 * 60 * 1000;
	const REQUEST_TIMEOUT_MS = 8000;

	const priceElements = document.querySelectorAll("[data-service-id]");

	if (!priceElements.length) {
		return;
	}

	function readCache() {
		try {
			const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY));

			if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS && cached.prices) {
				return cached.prices;
			}
		} catch (error) {
			/* Storage unavailable or corrupt — fall through to the API. */
		}

		return null;
	}

	function writeCache(prices) {
		try {
			sessionStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), prices }));
		} catch (error) {
			/* Non-essential — prices are simply refetched next page. */
		}
	}

	async function fetchPrices() {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

		try {
			const response = await fetch(`${API_BASE}/branches/${BRANCH_ID}/services`, {
				headers: { "Accept": "application/json" },
				signal: controller.signal
			});

			if (!response.ok) {
				throw new Error(`Request failed (${response.status})`);
			}

			const body = await response.json();
			const prices = {};

			(body?.data || []).forEach((service) => {
				const price = Number(service.price);

				if (service.id != null && Number.isFinite(price)) {
					prices[service.id] = price;
				}
			});

			return prices;
		} finally {
			clearTimeout(timer);
		}
	}

	function formatPrice(amount, withDecimals) {
		const digits = withDecimals ? 2 : 0;

		return amount.toLocaleString("en-IN", {
			minimumFractionDigits: digits,
			maximumFractionDigits: digits
		});
	}

	function applyPrices(prices) {
		priceElements.forEach((element) => {
			const fallback = element.textContent.trim();
			const ids = element.dataset.serviceId.split(",").map((id) => id.trim());
			const amounts = ids.map((id) => prices[id]);

			if (amounts.some((amount) => amount === undefined)) {
				console.warn(`[service-prices] No CRM price for service id(s) ${element.dataset.serviceId}; keeping "${fallback}".`);
				return;
			}

			const withDecimals = /\.\d{2}\b/.test(fallback);
			const suffix = /\+\s*$/.test(fallback) ? "+" : "";
			const text = `₹ ${amounts.map((amount) => formatPrice(amount, withDecimals)).join(" / ")}${suffix}`;

			if (text !== fallback) {
				element.textContent = text;
			}

			element.dataset.priceLive = "true";
		});
	}

	const cachedPrices = readCache();

	if (cachedPrices) {
		applyPrices(cachedPrices);
		return;
	}

	fetchPrices()
		.then((prices) => {
			writeCache(prices);
			applyPrices(prices);
		})
		.catch((error) => {
			console.warn("[service-prices] Could not load live prices; showing built-in prices.", error);
		});
})();
