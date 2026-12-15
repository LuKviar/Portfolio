// ═══════════════════════════════════════════
// L'instant coiffure by Lucie — interactions
// ═══════════════════════════════════════════

// ─── Année du pied de page ───
document.getElementById("year").textContent = new Date().getFullYear();

// ─── Barre de navigation : fond au défilement ───
const nav = document.getElementById("nav");
const fabTop = document.getElementById("fab-top");

function onScroll() {
  const y = window.scrollY;
  nav.classList.toggle("nav--scrolled", y > 40);
  fabTop.classList.toggle("visible", y > document.documentElement.clientHeight * 0.8);
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

fabTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

// ─── Menu burger mobile ───
const burger = document.getElementById("burger");
const navLinks = document.getElementById("nav-links");

burger.addEventListener("click", () => {
  const open = navLinks.classList.toggle("open");
  burger.setAttribute("aria-expanded", String(open));
  burger.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
  document.body.style.overflow = open ? "hidden" : "";
});

// Ferme le menu quand on clique sur un lien
navLinks.querySelectorAll("a").forEach((link) =>
  link.addEventListener("click", () => {
    navLinks.classList.remove("open");
    burger.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
  })
);

// ─── Animations d'apparition au défilement ───
const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        revealObserver.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.12 }
);
document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

// Sécurité : si l'observateur ne s'est pas déclenché (vieux navigateur, onglet
// en arrière-plan…), révèle ce qui est déjà dans la fenêtre.
function revealFallback() {
  document.querySelectorAll(".reveal:not(.visible)").forEach((el) => {
    if (el.getBoundingClientRect().top < document.documentElement.clientHeight * 0.95) {
      el.classList.add("visible");
      revealObserver.unobserve(el);
    }
  });
}
window.addEventListener("load", revealFallback);
setTimeout(revealFallback, 1200);

// ─── Galerie : placeholder si la photo n'existe pas encore ───
document.querySelectorAll(".gallery__item img").forEach((img) => {
  img.addEventListener("error", () => {
    img.closest(".gallery__item").classList.add("gallery__item--placeholder");
  });
  // cas où l'erreur s'est produite avant l'attachement du listener
  if (img.complete && img.naturalWidth === 0) {
    img.closest(".gallery__item").classList.add("gallery__item--placeholder");
  }
});

// ─── Visionneuse photo (lightbox) ───
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxCaption = document.getElementById("lightbox-caption");
let currentIndex = 0;

// Liste recalculée à chaque ouverture : seules les photos réellement chargées
function visibleGalleryItems() {
  return Array.from(
    document.querySelectorAll(".gallery__item:not(.gallery__item--placeholder)")
  );
}

function openLightbox(index) {
  const items = visibleGalleryItems();
  if (!items.length) return;
  currentIndex = ((index % items.length) + items.length) % items.length;
  const item = items[currentIndex];
  lightboxImg.src = item.querySelector("img").src;
  lightboxImg.alt = item.querySelector("img").alt;
  lightboxCaption.textContent = item.querySelector("figcaption").textContent;
  lightbox.hidden = false;
  document.body.style.overflow = "hidden";
}

function closeLightbox() {
  lightbox.hidden = true;
  document.body.style.overflow = "";
}

document.querySelectorAll(".gallery__item").forEach((item) => {
  item.addEventListener("click", () => {
    const items = visibleGalleryItems();
    const index = items.indexOf(item);
    if (index !== -1) openLightbox(index);
  });
});

document.getElementById("lightbox-close").addEventListener("click", closeLightbox);
document.getElementById("lightbox-prev").addEventListener("click", () => openLightbox(currentIndex - 1));
document.getElementById("lightbox-next").addEventListener("click", () => openLightbox(currentIndex + 1));
lightbox.addEventListener("click", (e) => {
  if (e.target === lightbox) closeLightbox();
});
document.addEventListener("keydown", (e) => {
  if (lightbox.hidden) return;
  if (e.key === "Escape") closeLightbox();
  if (e.key === "ArrowLeft") openLightbox(currentIndex - 1);
  if (e.key === "ArrowRight") openLightbox(currentIndex + 1);
});

// Navigation tactile dans la visionneuse
let touchStartX = 0;
lightbox.addEventListener("touchstart", (e) => (touchStartX = e.touches[0].clientX), { passive: true });
lightbox.addEventListener(
  "touchend",
  (e) => {
    const delta = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(delta) > 50) openLightbox(currentIndex + (delta < 0 ? 1 : -1));
  },
  { passive: true }
);
