/* ==========================================================
   Aarvella content pages: scroll reveal
   File: assets/js/aarvella-pages.js

   Used by about, blog, find-us and stylists. The menu and header live in
   navigation.js, and button ripples in buttons.js.
========================================================== */

document.addEventListener("DOMContentLoaded", () => {
	const elements = document.querySelectorAll(
		".glass-card, .image-split, .team-grid, .blog-grid, .location-wrap, .contact-grid"
	);

	/* Once shown, drop the reveal styles so they don't override card hover effects. */
	const finish = (event) => {
		const element = event.currentTarget;
		if (event.target !== element || event.propertyName !== "transform") return;
		/* Hiding the element at load also ends in a transition; ignore that one. */
		if (!element.classList.contains("visible")) return;

		element.removeEventListener("transitionend", finish);
		element.classList.remove("reveal", "visible");
		element.style.transitionDelay = "";
	};

	/* Triggers on position, not on a share of the element's height: a tall
	   grid on a small phone may never have 15% of itself on screen. */
	const observer = new IntersectionObserver(
		(entries) => {
			entries.forEach((entry) => {
				if (!entry.isIntersecting) return;

				entry.target.classList.add("visible");
				observer.unobserve(entry.target);
			});
		},
		{ rootMargin: "0px 0px -8% 0px" }
	);

	elements.forEach((element, index) => {
		element.classList.add("reveal");
		element.style.transitionDelay = `${Math.min(index * 60, 300)}ms`;
		element.addEventListener("transitionend", finish);
		observer.observe(element);
	});
});
