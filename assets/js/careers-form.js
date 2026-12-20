/* ==========================================================
   Aarvella careers application form
   File: assets/js/careers-form.js

   Posts to /api/careers/apply.php, which emails the salon.
========================================================== */

(() => {
	const form = document.getElementById("careerForm");
	const message = document.getElementById("careerFormMessage");

	if (!form || !message) return;

	const button = form.querySelector('button[type="submit"]');
	const buttonText = button.querySelector(".btn-text");
	const defaultText = buttonText.textContent;

	const showMessage = (text, success) => {
		message.textContent = text;
		message.className = `career-message full ${success ? "success" : "error"}`;
	};

	form.addEventListener("submit", async (event) => {
		event.preventDefault();

		button.disabled = true;
		buttonText.textContent = "Sending...";

		try {
			const response = await fetch("/api/careers/apply.php", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(Object.fromEntries(new FormData(form)))
			});
			const result = await response.json();

			showMessage(result.message, result.success);
			if (result.success) form.reset();
		} catch (error) {
			console.error("Careers form error:", error);
			showMessage("We could not send your application. Please WhatsApp or call us on +91 9142351661.", false);
		} finally {
			button.disabled = false;
			buttonText.textContent = defaultText;
		}
	});
})();
