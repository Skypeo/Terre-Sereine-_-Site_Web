// Terre Sereine — interactions globales
// Toutes les manipulations sont null-safe pour fonctionner sur n'importe quelle page.

(function () {
  'use strict';

  // === LOADER : l'effacement est en CSS (site-loader-sortie), sans attendre images ni script ===
  const loader = document.getElementById('siteLoader');
  document.body.classList.remove('is-loading');
  if (loader) {
    const retirer = () => loader.remove();
    loader.addEventListener('animationend', (e) => { if (e.target === loader) retirer(); });
    setTimeout(retirer, 1500);
  }

  const header = document.getElementById('header');
  const burger = document.getElementById('burger');
  const mobileMenu = document.getElementById('mobileMenu');
  const mobileClose = document.getElementById('mobileClose');
  const agate = document.getElementById('agate');
  const agateRings = agate ? agate.querySelectorAll('circle') : [];

  // Scroll : scrolled state header + visibilité agate + remplissage anneaux
  if (header || agate) {
    window.addEventListener('scroll', () => {
      const y = window.scrollY;

      if (header) header.classList.toggle('scrolled', y > 40);

      if (agate) {
        agate.classList.toggle('visible', y > 320);

        if (agateRings.length) {
          const maxScroll = document.body.scrollHeight - window.innerHeight;
          const pct = maxScroll > 0 ? Math.min(1, y / maxScroll) : 0;
          agateRings.forEach((c, i) => {
            const step = i / agateRings.length;
            c.style.opacity = pct > step ? '.9' : '0';
          });
        }
      }
    }, { passive: true });
  }

  // Click agate : retour en haut
  if (agate) {
    agate.addEventListener('click', () => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  // Burger mobile
  if (burger && mobileMenu) {
    const mobileSublist = document.getElementById('mobile-services-sublist');
    const mobileToggle = document.querySelector('.mobile-section-toggle');

    const collapseSublist = () => {
      if (mobileSublist) mobileSublist.classList.remove('is-open');
      if (mobileToggle) mobileToggle.setAttribute('aria-expanded', 'false');
    };

    const closeMenu = () => {
      burger.classList.remove('active');
      mobileMenu.classList.remove('open');
      document.body.style.overflow = '';
      collapseSublist();
    };

    burger.addEventListener('click', () => {
      const opening = !mobileMenu.classList.contains('open');
      burger.classList.toggle('active', opening);
      mobileMenu.classList.toggle('open', opening);
      document.body.style.overflow = opening ? 'hidden' : '';
      if (!opening) collapseSublist();
    });

    if (mobileClose) mobileClose.addEventListener('click', closeMenu);
    mobileMenu.querySelectorAll('a').forEach(a => a.addEventListener('click', closeMenu));

    if (mobileToggle && mobileSublist) {
      mobileToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = mobileSublist.classList.toggle('is-open');
        mobileToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
  }

  // Galerie : filtres
  const gallery = document.querySelector('.gallery-grid');
  const filters = document.querySelectorAll('.gallery-filter');
  if (gallery && filters.length) {
    filters.forEach(btn => {
      btn.addEventListener('click', () => {
        filters.forEach(b => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        const cat = btn.dataset.filter;
        gallery.querySelectorAll('figure').forEach(fig => {
          const cats = (fig.dataset.cat || '').split(' ');
          fig.style.display = (cat === 'all' || cats.includes(cat)) ? '' : 'none';
        });
      });
    });
  }

  // Formulaire de contact : envoi par la fonction Vercel /api/contact (Resend)
  const contactForm = document.getElementById('contact-form');
  if (contactForm) {
    const successBox = document.getElementById('form-success');
    const errorBox = document.getElementById('form-error');
    const submitBtn = contactForm.querySelector('button[type="submit"]');

    contactForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (errorBox) errorBox.hidden = true;
      if (successBox) successBox.classList.remove('show');

      const originalLabel = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = 'Envoi en cours…';
      }

      try {
        const formData = new FormData(contactForm);
        const res = await fetch(contactForm.action, {
          method: 'POST',
          body: formData,
          headers: { Accept: 'application/json' }
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok && data.success) {
          if (successBox) {
            successBox.classList.add('show');
            successBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          contactForm.reset();
        } else {
          throw new Error(data.message || 'Submission failed');
        }
      } catch (err) {
        if (errorBox) {
          errorBox.hidden = false;
          errorBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalLabel;
        }
      }
    });
  }

  // === REVEAL ON SCROLL : apparition en cascade des éléments de section ===
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce && 'IntersectionObserver' in window) {
    // Sélecteurs ciblant des "feuilles" (pas de nesting parent/enfant entre eux)
    // pour éviter qu'un parent caché bloque l'apparition de ses enfants.
    const revealSelectors = [
      '.hero-text > *', '.hero-photo',
      '.maison-text > *', '.maison-photos',
      '.rituels-head > *', '.rituels-grid > .rituel',
      '.marques-eyebrow', '.marques h2', '.marques-intro',
      '.marques-grid > .marque',
      '.rdv-text > *', '.rdv-photo',
      '.service-detail-photo',
      '.service-detail-meta', '.service-detail h2', '.service-detail-lede',
      '.service-bullets', '.service-cta',
      '.service-info > *',
      '.page-section > *',
      '.related-services h2', '.related-grid > .related-card',
      '.gallery-head > *', '.gallery-grid > figure',
      '.contact-inner > *',
      '.page-header > *',
      '.final-cta-inner > *',
      '.legal-content > *',
      '.about-values-grid > *',
    ].join(',');

    const items = Array.from(document.querySelectorAll(revealSelectors));
    items.forEach(el => el.classList.add('reveal'));

    // Stagger : index de l'élément parmi ses voisins .reveal du même parent
    items.forEach(el => {
      const siblings = Array.from(el.parentElement.children).filter(c => c.classList.contains('reveal'));
      const idx = siblings.indexOf(el);
      if (idx > 0) {
        const delay = Math.min(idx * 0.08, 0.5);
        el.style.setProperty('--reveal-delay', delay + 's');
      }
    });

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });

    items.forEach(el => observer.observe(el));
  }

  // === AVIS : pile de cartes (sans JS, une simple liste) ===
  document.querySelectorAll('[data-avis-pile]').forEach((pile) => {
    const cartes = [...pile.querySelectorAll('.avis-carte')];
    const points = [...pile.querySelectorAll('[data-aller]')];
    const n = cartes.length;
    if (n < 2) return;
    pile.classList.add('est-pile');
    let actif = 0, pause = false, visible = false, x0 = null;
    const peindre = () => {
      cartes.forEach((c, i) => {
        const d = (i - actif + n) % n;
        c.dataset.pos = d === 0 ? '0' : d === n - 1 && n > 2 ? 'passe' : d > 3 ? 'loin' : String(d);
        c.style.zIndex = String(n - d);
        c.toggleAttribute('inert', d !== 0);
      });
      points.forEach((p, i) => p.setAttribute('aria-current', String(i === actif)));
    };
    const aller = (i) => { actif = (i + n) % n; peindre(); };
    pile.querySelector('[data-prec]').addEventListener('click', () => aller(actif - 1));
    pile.querySelector('[data-suiv]').addEventListener('click', () => aller(actif + 1));
    points.forEach((p) => p.addEventListener('click', () => aller(Number(p.dataset.aller))));
    pile.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') aller(actif - 1);
      if (e.key === 'ArrowRight') aller(actif + 1);
    });
    pile.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
    pile.addEventListener('pointercancel', () => { x0 = null; });
    pile.addEventListener('pointerup', (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 40) aller(actif + (dx < 0 ? 1 : -1));
    });
    pile.addEventListener('mouseenter', () => { pause = true; });
    pile.addEventListener('mouseleave', () => { pause = false; });
    pile.addEventListener('focusin', () => { pause = true; });
    pile.addEventListener('focusout', () => { pause = false; });
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.3 }).observe(pile);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setInterval(() => { if (!pause && visible && !document.hidden) aller(actif + 1); }, 7000);
    }
    peindre();
  });
})();
