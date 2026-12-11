(function () {
  'use strict';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ----------------------------------------------------------
     Mouse-driven parallax tilt for the hero solar scene
  ---------------------------------------------------------- */
  const solarOuter = document.getElementById('solarOuter');
  const solarTilt = document.getElementById('solarTilt');
  const BASE_TILT = 58;

  if (solarOuter && solarTilt && !reduced) {
    solarOuter.addEventListener('mousemove', (e) => {
      const rect = solarOuter.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width - 0.5;
      const py = (e.clientY - rect.top) / rect.height - 0.5;
      const tiltX = BASE_TILT + py * -18;
      const tiltY = px * 22;
      solarTilt.style.transform = `rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
    });
    solarOuter.addEventListener('mouseleave', () => {
      solarTilt.style.transform = `rotateX(${BASE_TILT}deg)`;
    });
  }

  /* ----------------------------------------------------------
     Mouse-driven parallax tilt for the pipeline orbit ring
  ---------------------------------------------------------- */
  const orbitPersp = document.querySelector('.orbit-perspective');
  const orbitStageEl = document.getElementById('orbitStage');
  const BASE_ORBIT_TILT = window.innerWidth <= 640 ? 14 : 28;

  if (orbitPersp && orbitStageEl && !reduced) {
    orbitPersp.addEventListener('mousemove', (e) => {
      const rect = orbitPersp.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width - 0.5;
      const py = (e.clientY - rect.top) / rect.height - 0.5;
      const tiltX = BASE_ORBIT_TILT + py * -10;
      const rotY = px * 10;
      orbitStageEl.style.transform = `rotateX(${tiltX}deg) rotateY(${rotY}deg)`;
    });
    orbitPersp.addEventListener('mouseleave', () => {
      orbitStageEl.style.transform = `rotateX(${BASE_ORBIT_TILT}deg)`;
    });
  }

  /* ----------------------------------------------------------
     Ambient shooting stars
  ---------------------------------------------------------- */
  const field = document.getElementById('shootingStars');
  if (field && !reduced) {
    function spawn() {
      const star = document.createElement('div');
      star.className = 'shooting-star';
      const startX = Math.random() * window.innerWidth * 0.7 + window.innerWidth * 0.15;
      const startY = Math.random() * window.innerHeight * 0.4;
      star.style.left = startX + 'px';
      star.style.top = startY + 'px';
      const duration = 900 + Math.random() * 500;
      star.style.animation = `shoot ${duration}ms linear forwards`;
      field.appendChild(star);
      setTimeout(() => star.remove(), duration + 100);
    }
    function loop() {
      spawn();
      setTimeout(loop, 2600 + Math.random() * 4200);
    }
    setTimeout(loop, 1500);
  }
})();
