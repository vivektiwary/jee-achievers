// Carry only short campaign labels between public pages, never form data.
const query = new URLSearchParams(location.search);
const campaign = new URLSearchParams();
for (const key of ["utm_source", "utm_campaign", "utm_medium"]) {
  const value = query.get(key);
  if (/^[a-z0-9_-]{1,48}$/i.test(value || "")) campaign.set(key, value);
}
const course = {
  "iit-jee-maths-coaching-marathahalli": "JEE Maths",
  "class-12-maths-tuition": "Class 12 Maths",
  "class-12-physics-tuition": "Class 12 Physics",
  "international-maths-tuition": "International Maths",
};
const slug = location.pathname.split("/")[1] || query.get("subject");
const subject = Object.hasOwn(course, slug) ? course[slug] : "";
const subjectInput = document.querySelector('select[name="subject"]');
if (subjectInput && subject) subjectInput.value = subject;
const source = campaign.get("utm_source") || "direct";
for (const link of document.links) {
  const url = new URL(link.href);
  if (url.origin === location.origin && !link.getAttribute("href").startsWith("#")) {
    if (subject && url.hash === "#demo-form") url.searchParams.set("subject", slug);
    for (const [key, value] of campaign) url.searchParams.set(key, value);
    link.href = url.href;
  } else if (url.hostname === "wa.me" && source !== "direct") {
    const message = url.searchParams.get("text") || "Hi Gunjan Sir, could we arrange a free demo?";
    url.searchParams.set("text", message + " (Via " + source + ")");
    link.href = url.href;
  }
}

const hints = {
  left: "Before x = 2 the curve is falling. Look at the slope just after the lowest point.",
  right: "Correct. The slope turns positive just after x = 2. The curve can rise even below the x-axis.",
  root: "It is rising there, but it starts earlier. x = 3 is where the height becomes zero. Where is the slope zero?",
};
const choices = document.querySelectorAll("[data-answer]");
for (const choice of choices) {
  choice.addEventListener("click", () => {
    for (const other of choices) other.setAttribute("aria-pressed", String(other === choice));
    const result = document.querySelector(".feedback");
    result.textContent = hints[choice.dataset.answer];
    result.hidden = false;
    choice.dataset.correct = String(choice.dataset.answer === "right");
  });
}

for (const form of document.querySelectorAll(".contact-form,.newsletter-form")) {
  const contact = form.classList.contains("contact-form");
  const button = form.querySelector("button");
  const status = form.querySelector('[role="status"]');
  button.disabled = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    const payload = Object.fromEntries(new FormData(form));
    if (contact) payload.campaign = campaign.get("utm_campaign") || "";
    button.disabled = true;
    status.className = "";
    status.textContent = "Saving…";
    try {
      const response = await fetch("/api/inquiries", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: contact ? "contact" : "newsletter", payload,
          consent: payload.consent === "on", source,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok || result.saved !== true) {
        if (response.status === 400 && result.error) {
          status.className = "error";
          status.textContent = result.error;
          return;
        }
        throw new Error("No confirmation");
      }
      status.textContent = contact
        ? "Request saved. Gunjan will contact you to agree on a demo time."
        : "Thank you. Your subscription was saved.";
      form.reset();
    } catch {
      status.className = "error";
      status.textContent = "We couldn’t confirm your request. Please retry or call Gunjan on +91 83109 06345.";
    } finally {
      button.disabled = false;
    }
  });
}

// The two neighbourhood pages use a collapsible navigation.
const toggle = document.querySelector(".nav-toggle");
const menu = document.getElementById("site-nav");
if (toggle && menu) {
  const expand = (open) => {
    toggle.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("is-open", open);
  };
  toggle.addEventListener("click", () => expand(toggle.getAttribute("aria-expanded") !== "true"));
  menu.addEventListener("click", () => expand(false));
  document.addEventListener("keydown", event => { if (event.key === "Escape") expand(false); });
}
