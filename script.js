const body = document.body;
const navToggle = document.querySelector(".nav-toggle");
const nav = document.querySelector(".site-nav");
const navLinks = Array.from(document.querySelectorAll(".site-nav a"));
const editToggle = document.querySelector(".edit-toggle");
const editSave = document.querySelector(".edit-save");
const editReset = document.querySelector(".edit-reset");
const editStatus = document.querySelector(".edit-status");
const observedSections = navLinks
  .map((link) => document.querySelector(link.getAttribute("href")))
  .filter(Boolean);
const editableSelector = [
  ".brand span:last-child",
  ".site-nav a",
  ".hero-kicker",
  ".hero h1",
  ".hero-subtitle",
  ".button",
  ".hero-highlights span",
  ".section-heading .eyebrow",
  ".section-heading h2",
  ".section-heading p:not(.eyebrow)",
  ".insight-card h3",
  ".insight-card p",
  ".pillar-title .eyebrow",
  ".pillar-title h2",
  ".pillar-card h3",
  ".pillar-card p",
  ".pillar-card li",
  ".media-band .eyebrow",
  ".media-band h2",
  ".media-band p",
  ".phase-card span",
  ".phase-card h3",
  ".phase-card p",
  ".needs-grid span",
  ".cta-section .eyebrow",
  ".cta-section h2",
  ".next-step-grid span",
  ".next-step-grid h3",
  ".next-step-grid p",
  ".site-footer p",
].join(", ");
const editableElements = Array.from(document.querySelectorAll(editableSelector)).filter(
  (element) => !element.closest(".edit-toolbar")
);
let editPassword = "";

const setEditStatus = (message) => {
  if (editStatus) {
    editStatus.textContent = message;
  }
};

const createEditableId = (element, counters) => {
  const scopeHost = element.closest("section[id], header, footer, main");
  const scope =
    scopeHost?.id ||
    scopeHost?.classList?.[0] ||
    scopeHost?.tagName?.toLowerCase() ||
    "page";
  const tag = element.tagName.toLowerCase();
  const key = `${scope}-${tag}`;
  counters[key] = (counters[key] || 0) + 1;
  return `${key}-${counters[key]}`;
};

const assignEditableIds = () => {
  const counters = {};
  editableElements.forEach((element) => {
    element.dataset.originalText = element.textContent.trim();
    element.dataset.editableId = createEditableId(element, counters);
  });
};

const collectContent = () =>
  editableElements.reduce((content, element) => {
    content[element.dataset.editableId] = element.innerText.trim();
    return content;
  }, {});

const applySavedContent = (content) => {
  editableElements.forEach((element) => {
    const savedValue = content[element.dataset.editableId];
    if (typeof savedValue === "string") {
      element.textContent = savedValue;
    }
  });
};

const loadSavedContent = async () => {
  try {
    const response = await fetch("/api/content", { cache: "no-store" });
    if (!response.ok) {
      return;
    }

    const content = await response.json();
    applySavedContent(content);
  } catch {
    setEditStatus("Η αποθήκευση ενεργοποιείται στη live έκδοση.");
  }
};

const getEditPassword = () => {
  if (editPassword) {
    return editPassword;
  }

  const password = window.prompt("Κωδικός επεξεργασίας");
  if (!password) {
    return "";
  }

  editPassword = password;
  return editPassword;
};

const setEditMode = (isEnabled) => {
  body.classList.toggle("edit-mode", isEnabled);
  editableElements.forEach((element) => {
    if (isEnabled) {
      element.setAttribute("contenteditable", "true");
      element.setAttribute("spellcheck", "false");
    } else {
      element.removeAttribute("contenteditable");
      element.removeAttribute("spellcheck");
    }
  });

  if (editToggle) {
    editToggle.textContent = isEnabled ? "Κλείσιμο επεξεργασίας" : "Επεξεργασία κειμένων";
  }
  if (editSave) {
    editSave.hidden = !isEnabled;
  }
  if (editReset) {
    editReset.hidden = !isEnabled;
  }

  setEditStatus(isEnabled ? "Αλλάξτε τα κείμενα απευθείας στη σελίδα." : "");
};

const saveContent = async () => {
  const password = getEditPassword();
  if (!password) {
    setEditStatus("Η αποθήκευση ακυρώθηκε.");
    return;
  }

  setEditStatus("Γίνεται αποθήκευση...");
  try {
    const response = await fetch("/api/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, content: collectContent() }),
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(result.message || "Η αποθήκευση απέτυχε.");
    }

    setEditStatus("Αποθηκεύτηκε στη σελίδα.");
  } catch (error) {
    editPassword = "";
    setEditStatus(error.message || "Η αποθήκευση απέτυχε.");
  }
};

const resetSavedContent = async () => {
  if (!window.confirm("Να γίνει επαναφορά στα αρχικά κείμενα;")) {
    return;
  }

  const password = getEditPassword();
  if (!password) {
    setEditStatus("Η επαναφορά ακυρώθηκε.");
    return;
  }

  setEditStatus("Γίνεται επαναφορά...");
  try {
    const response = await fetch("/api/content", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(result.message || "Η επαναφορά απέτυχε.");
    }

    window.location.reload();
  } catch (error) {
    editPassword = "";
    setEditStatus(error.message || "Η επαναφορά απέτυχε.");
  }
};

navToggle?.addEventListener("click", () => {
  const isOpen = body.classList.toggle("nav-open");
  navToggle.setAttribute("aria-expanded", String(isOpen));
});

navLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    if (body.classList.contains("edit-mode")) {
      event.preventDefault();
      return;
    }

    body.classList.remove("nav-open");
    navToggle?.setAttribute("aria-expanded", "false");
  });
});

document.addEventListener(
  "click",
  (event) => {
    if (body.classList.contains("edit-mode") && event.target.closest("a")) {
      event.preventDefault();
    }
  },
  true
);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    body.classList.remove("nav-open");
    navToggle?.setAttribute("aria-expanded", "false");
  }
});

document.addEventListener("click", (event) => {
  if (!body.classList.contains("nav-open")) {
    return;
  }

  const target = event.target;
  if (target instanceof Node && !nav?.contains(target) && !navToggle?.contains(target)) {
    body.classList.remove("nav-open");
    navToggle?.setAttribute("aria-expanded", "false");
  }
});

if ("IntersectionObserver" in window) {
  const activeById = new Map(navLinks.map((link) => [link.getAttribute("href")?.slice(1), link]));

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

      if (!visible) {
        return;
      }

      navLinks.forEach((link) => link.classList.remove("active"));
      activeById.get(visible.target.id)?.classList.add("active");
    },
    {
      rootMargin: "-30% 0px -55% 0px",
      threshold: [0.15, 0.3, 0.6],
    }
  );

  observedSections.forEach((section) => observer.observe(section));
}

assignEditableIds();
loadSavedContent();

editToggle?.addEventListener("click", () => {
  setEditMode(!body.classList.contains("edit-mode"));
});

editSave?.addEventListener("click", saveContent);
editReset?.addEventListener("click", resetSavedContent);
