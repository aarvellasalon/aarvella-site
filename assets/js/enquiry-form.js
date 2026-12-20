/* ==========================================================
   Aarvella Find Us enquiry form
   File: assets/js/enquiry-form.js

   Opens WhatsApp with the enquiry filled in, using the shared number
   from site-config.js. Nothing is sent or stored by the website itself.
========================================================== */

(() => {
	const form = document.getElementById("enquiryForm");
	const number = window.AARVELLA_CONFIG?.WHATSAPP_NUMBER;

	if (!form || !number) return;

	form.addEventListener("submit", (event) => {
		event.preventDefault();

		const data = new FormData(form);
		const value = (name) => String(data.get(name) || "").trim();

		const lines = [
			"Hi Aarvella, I have an enquiry.",
			`Name: ${value("name")}`,
			`Phone: ${value("phone")}`
		];

		if (value("service")) lines.push(`Service: ${value("service")}`);
		if (value("date")) lines.push(`Preferred date: ${value("date")}`);
		if (value("message")) lines.push(`Message: ${value("message")}`);

		const url = `https://wa.me/${number}?text=${encodeURIComponent(lines.join("\n"))}`;
		window.open(url, "_blank", "noopener");
	});
})();
