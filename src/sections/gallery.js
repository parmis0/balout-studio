import { GALLERY } from '../content.js';
import { photoUrl } from '../lib/assets.js';
import { $, $$ } from '../lib/dom.js';
import { gsap, lockScroll, unlockScroll } from '../lib/motion.js';

const { photos } = GALLERY;

/** Wires the full-screen viewer and returns a function that opens it at a picture. */
function initLightbox() {
  const lightbox = $('#lightbox');
  const image = $('#lbImg');
  let index = 0;

  const show = (next) => {
    index = (next + photos.length) % photos.length;
    const { image: photo, caption } = photos[index];
    image.src = photoUrl(photo, 'large');
    image.alt = caption;
    $('#lbCap').textContent = caption;
  };

  $('#lbClose').addEventListener('click', () => lightbox.close());
  $('#lbNext').addEventListener('click', () => show(index + 1));
  $('#lbPrev').addEventListener('click', () => show(index - 1));
  lightbox.addEventListener('close', unlockScroll);
  lightbox.addEventListener('click', (event) => {
    if (event.target === lightbox) lightbox.close();
  });
  lightbox.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') show(index + 1); // right-to-left: left is forward
    if (event.key === 'ArrowRight') show(index - 1);
  });

  return (startIndex) => {
    show(startIndex);
    lightbox.showModal();
    lockScroll();
  };
}

export function initGallery() {
  const track = $('#track');
  const openLightbox = initLightbox();
  track.addEventListener('click', (event) => {
    const shot = event.target.closest('[data-index]');
    if (shot) openLightbox(Number(shot.dataset.index));
  });
}

/** Desktop: the section is pinned and the row moves sideways with the scroll. Phones swipe it. */
export function initGalleryScroll() {
  const track = $('#track');
  const distance = () => track.scrollWidth - innerWidth + 80;

  gsap.matchMedia().add('(min-width: 861px) and (prefers-reduced-motion: no-preference)', () => {
    const slide = gsap.to(track, {
      x: distance,
      ease: 'none',
      scrollTrigger: {
        trigger: '#work',
        start: 'top top',
        end: () => `+=${distance()}`,
        pin: '.work-pin',
        scrub: 1,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });
    $$('img', track).forEach((image) => {
      const scrollTrigger = {
        trigger: image.closest('.shot'),
        containerAnimation: slide,
        start: 'left right',
        end: 'right left',
        scrub: true,
      };
      gsap.fromTo(image, { xPercent: -8 }, { xPercent: 8, ease: 'none', scrollTrigger });
    });
  });
}
