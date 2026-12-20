/* ==========================================================
   Aarvella price menu
   File: assets/js/price-menu.js

   Brings price-menu.html in line with the CRM on every visit, using
   the same public API as the booking popup: names and prices are
   updated, services no longer in the CRM are removed, and new
   services and categories are added. The list in the HTML is what
   search engines read, and what shows if the CRM is unreachable.

   Markup contract:
     section[data-category-id]   one CRM category
     .price-menu-column          optional; stacks groups in one column
     [data-name-suffix]          a group inside a category; takes the
     [data-name-prefix]          services whose CRM name ends (suffix)
                                 or starts (prefix) with it
     li[data-service-id]         one CRM service; a trailing "+" on its
                                 price ("from" price) is kept
========================================================== */

(function () {
	"use strict";

	const API_URL = "https://os.aarvella.com/api/v1/branches/1/services";
	const REQUEST_TIMEOUT_MS = 8000;

	/* Detail pages for categories that may be added in the CRM later. */
	const DETAIL_PAGES = [
		[/bridal/i, "bridal.html"],
		[/make-?\s?up/i, "makeup.html"]
	];

	const grid = document.querySelector("[data-price-menu]");
	const jump = document.querySelector("[data-price-menu-jump]");
	const printButton = document.querySelector("[data-print-menu]");

	if (!grid) {
		return;
	}

	document.querySelectorAll("[data-print-date]").forEach((element) => {
		element.textContent = new Date().toLocaleDateString("en-IN", {
			day: "numeric",
			month: "long",
			year: "numeric"
		});
	});

	if (printButton && typeof window.print === "function") {
		printButton.hidden = false;
		printButton.addEventListener("click", () => window.print());
	}

	function create(tag, className, text) {
		const element = document.createElement(tag);

		if (className) element.className = className;
		if (text) element.textContent = text;

		return element;
	}

	function formatPrice(price, isStartingPrice) {
		return `₹ ${price.toLocaleString("en-IN", {
			minimumFractionDigits: Number.isInteger(price) ? 0 : 2,
			maximumFractionDigits: 2
		})}${isStartingPrice ? "+" : ""}`;
	}

	function addSection(category) {
		const id = `category-${category.id}`;
		const section = create("section", "price-menu-section");
		const head = create("div", "price-menu-section-head");
		const titles = create("div");
		const button = create("button", "av-btn av-btn--secondary av-btn--sm js-book");
		const groups = create("div", "price-menu-groups");
		const group = create("div", "price-menu-group");
		const page = DETAIL_PAGES.find(([pattern]) => pattern.test(category.name));

		section.id = id;
		section.dataset.categoryId = category.id;
		titles.append(create("h2", "", category.name));

		if (page) {
			const link = create("a", "price-menu-details", "View details");
			link.href = page[1];
			titles.append(link);
		}

		button.type = "button";
		button.dataset.book = category.name;
		button.setAttribute("aria-label", `Book ${category.name}`);
		button.append(create("span", "av-btn__label", "Book"));

		group.append(create("ul", "price-menu-list"));
		groups.append(group);
		head.append(titles, button);
		section.append(head, groups);
		grid.append(section);

		if (jump) {
			const link = create("a", "", category.name);
			link.href = `#${id}`;
			jump.append(link);
		}

		return section;
	}

	/* The name without the word its group heading already says, or null
	   when the service does not belong to the group. */
	function shortName(group, name) {
		const { nameSuffix, namePrefix } = group.dataset;

		if (nameSuffix && name.endsWith(` ${nameSuffix}`)) {
			return name.slice(0, -(nameSuffix.length + 1));
		}

		if (namePrefix && name.startsWith(`${namePrefix} `)) {
			return name.slice(namePrefix.length + 1);
		}

		return null;
	}

	function findGroup(section, name) {
		const groups = [...section.querySelectorAll(".price-menu-group")];
		const matching = groups.find((group) => shortName(group, name) !== null);

		if (matching) {
			return matching;
		}

		let plain = groups.find((group) => !group.dataset.nameSuffix && !group.dataset.namePrefix);

		if (!plain) {
			plain = create("div", "price-menu-group");
			plain.append(create("h3", "", "More services"), create("ul", "price-menu-list"));
			(section.querySelector(".price-menu-column") || section.querySelector(".price-menu-groups")).append(plain);
		}

		return plain;
	}

	function applyServices(services) {
		const seen = new Set();

		services.forEach((service) => {
			const price = Number(service.price);
			const name = (service.display_name || service.name || "").trim();

			if (service.id == null || !service.category || !name || service.price == null || !Number.isFinite(price)) {
				return;
			}

			const section = grid.querySelector(`[data-category-id="${Number(service.category.id)}"]`) || addSection(service.category);
			const group = findGroup(section, name);
			const list = group.querySelector(".price-menu-list");
			let row = grid.querySelector(`li[data-service-id="${Number(service.id)}"]`);

			if (!row) {
				row = create("li");
				row.dataset.serviceId = service.id;
				row.append(create("span"), create("span"));
			}

			if (row.parentElement !== list) {
				list.append(row);
			}

			const isStartingPrice = row.lastElementChild.textContent.trim().endsWith("+");

			row.firstElementChild.textContent = shortName(group, name) ?? name;
			row.lastElementChild.textContent = formatPrice(price, isStartingPrice);
			seen.add(String(service.id));
		});

		/* Never blank the menu because of an unexpected response. */
		if (!seen.size) {
			throw new Error("No usable services in the response");
		}

		grid.querySelectorAll("li[data-service-id]").forEach((row) => {
			if (!seen.has(row.dataset.serviceId)) row.remove();
		});

		grid.querySelectorAll(".price-menu-group").forEach((group) => {
			if (!group.querySelector("li")) group.remove();
		});

		grid.querySelectorAll(".price-menu-section").forEach((section) => {
			if (section.querySelector("li")) return;

			jump?.querySelector(`a[href="#${section.id}"]`)?.remove();
			section.remove();
		});
	}

	async function loadServices() {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

		try {
			const response = await fetch(API_URL, {
				headers: { "Accept": "application/json" },
				signal: controller.signal
			});

			if (!response.ok) {
				throw new Error(`Request failed (${response.status})`);
			}

			const body = await response.json();

			return Array.isArray(body?.data) ? body.data : [];
		} finally {
			clearTimeout(timer);
		}
	}

	loadServices()
		.then((services) => {
			applyServices(services);
			grid.dataset.priceMenuLive = "true";

			/* A link such as #skin-care can move when rows are added above it. */
			if (window.location.hash.length > 1 && window.scrollY > 0) {
				document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
			}
		})
		.catch((error) => {
			console.warn("[price-menu] Could not load live prices; showing built-in prices.", error);
		});
})();
