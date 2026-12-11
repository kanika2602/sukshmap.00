(function () {
  'use strict';

  /* ----------------------------------------------------------
     Hero counters
  ---------------------------------------------------------- */
  document.querySelectorAll('.readout-value[data-count]').forEach((el) => {
    const target = parseFloat(el.dataset.count);
    let cur = 0;
    const steps = 30;
    const inc = target / steps || 1;
    const timer = setInterval(() => {
      cur += inc;
      if (cur >= target) { cur = target; clearInterval(timer); }
      el.textContent = Math.round(cur);
    }, 30);
  });

  /* ----------------------------------------------------------
     Orbit pipeline
  ---------------------------------------------------------- */
  const stations = [
    { angle: -90, title: 'Cloud & atmospheric pre-processing', body: 'Sentinel-2 L2A tiles are cloud-masked and atmospherically corrected before anything touches the network, so the model never learns from haze or shadow artifacts.' },
    { angle: -18, title: 'Swin-Transformer encoder', body: 'A windowed self-attention encoder builds a multi-scale feature representation of the 10m tile, capturing both local texture and broader spatial context.' },
    { angle: 54,  title: 'GAN decoder', body: 'A lightweight generative decoder reconstructs fine spatial detail from the encoded features, trained against paired high-resolution references to stay realistic rather than invented.' },
    { angle: 126, title: 'Validation — PSNR · SSIM · SAM', body: 'Every output is benchmarked against held-out high-resolution reference data on peak signal-to-noise ratio, structural similarity, and spectral angle mapper before it ships.' },
    { angle: 198, title: 'Serve via Web-GIS viewer', body: 'The sub-4m output, together with its pixel-wise confidence map, is served through a FastAPI backend into a web-based GIS viewer for agencies to consume directly.' }
  ];

  const stage = document.getElementById('orbitStage');
  const detailTitle = document.getElementById('orbitDetailTitle');
  const detailBody = document.getElementById('orbitDetailBody');
  const RADIUS_PCT = 0.42;

  function placeStations() {
    document.querySelectorAll('.station-btn').forEach((b) => b.remove());
    const size = stage.clientWidth;
    stations.forEach((s, i) => {
      const btn = document.createElement('button');
      btn.className = 'station-btn';
      btn.type = 'button';
      btn.textContent = s.title.split(' — ')[0].split(' ').slice(0, 3).join(' ');
      btn.setAttribute('aria-label', s.title);
      const rad = (s.angle * Math.PI) / 180;
      const cx = 50 + Math.cos(rad) * RADIUS_PCT * 100;
      const cy = 50 + Math.sin(rad) * RADIUS_PCT * 100;
      btn.style.left = cx + '%';
      btn.style.top = cy + '%';
      btn.addEventListener('click', () => selectStation(i, btn));
      stage.appendChild(btn);
      s._el = btn;
    });
    selectStation(0, stations[0]._el, true);
  }

  function selectStation(i, el, silent) {
    document.querySelectorAll('.station-btn').forEach((b) => b.classList.remove('active'));
    if (el) el.classList.add('active');
    detailTitle.textContent = stations[i].title;
    detailBody.textContent = stations[i].body;
  }

  window.addEventListener('resize', placeStations);
  placeStations();

  // Flow dot animation along the orbit ring
  const flowDot = document.getElementById('flowDot');
  let flowT = 0;
  function animateFlow(ts) {
    flowT = (ts || 0) / 4000;
    const angle = (flowT % 1) * Math.PI * 2 - Math.PI / 2;
    const cx = 400 + Math.cos(angle) * 300;
    const cy = 400 + Math.sin(angle) * 300;
    flowDot.setAttribute('cx', cx);
    flowDot.setAttribute('cy', cy);
    requestAnimationFrame(animateFlow);
  }
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    requestAnimationFrame(animateFlow);
  }

  /* ----------------------------------------------------------
     Demo simulator
  ---------------------------------------------------------- */
  const terrainPalettes = {
    agri: { base: [90, 120, 60], variants: [[110, 140, 70], [70, 100, 45], [140, 150, 90], [60, 90, 50]], grid: 14, edgeColor: [200, 190, 120] },
    urban: { base: [110, 110, 118], variants: [[150, 150, 160], [70, 70, 78], [190, 180, 160], [90, 95, 105]], grid: 18, edgeColor: [230, 220, 200] },
    coastal: { base: [50, 90, 110], variants: [[30, 60, 90], [80, 130, 130], [150, 170, 140], [20, 45, 70]], grid: 12, edgeColor: [210, 220, 200] },
    forest: { base: [30, 70, 40], variants: [[20, 55, 30], [45, 90, 50], [60, 100, 55], [15, 40, 25]], grid: 16, edgeColor: [120, 140, 90] }
  };

  const terrainSelect = document.getElementById('terrainSelect');
  const cloudRange = document.getElementById('cloudRange');
  const cloudVal = document.getElementById('cloudVal');
  const runBtn = document.getElementById('runBtn');
  const resetBtn = document.getElementById('resetBtn');
  const canvasHR = document.getElementById('canvasHR');
  const canvasLR = document.getElementById('canvasLR');
  const canvasConf = document.getElementById('canvasConf');
  const viewportStatus = document.getElementById('viewportStatus');
  const mPSNR = document.getElementById('mPSNR');
  const mSSIM = document.getElementById('mSSIM');
  const mSAM = document.getElementById('mSAM');

  cloudRange.addEventListener('input', () => { cloudVal.textContent = cloudRange.value + '%'; });

  function seededRandom(seed) {
    let s = seed;
    return function () {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
  }

  function paintClouds(ctx, size, fraction, rng) {
    if (fraction <= 0) return;
    const blobs = Math.round((fraction / 100) * 14);
    for (let i = 0; i < blobs; i++) {
      const x = rng() * size, y = rng() * size, r = 18 + rng() * 46;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(255,255,255,0.85)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawLowRes(ctx, size, palette, rng) {
    const cells = palette.grid;
    const cellSize = size / cells;
    ctx.clearRect(0, 0, size, size);
    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        const pick = rng() < 0.55 ? palette.base : palette.variants[Math.floor(rng() * palette.variants.length)];
        const jitter = () => Math.floor((rng() - 0.5) * 18);
        const [r, g, b] = pick.map((c) => Math.max(0, Math.min(255, c + jitter())));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(gx * cellSize, gy * cellSize, cellSize + 1, cellSize + 1);
      }
    }
  }

  function drawHighRes(ctx, size, palette, rng) {
    // Finer grid to simulate recovered sub-4m detail, plus crisp edge lines
    const cells = palette.grid * 4;
    const cellSize = size / cells;
    ctx.clearRect(0, 0, size, size);
    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        const pick = rng() < 0.55 ? palette.base : palette.variants[Math.floor(rng() * palette.variants.length)];
        const jitter = () => Math.floor((rng() - 0.5) * 26);
        const [r, g, b] = pick.map((c) => Math.max(0, Math.min(255, c + jitter())));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(gx * cellSize, gy * cellSize, cellSize + 1, cellSize + 1);
      }
    }
    // sprinkle sharp field/road boundary lines using edgeColor
    ctx.strokeStyle = `rgba(${palette.edgeColor.join(',')},0.35)`;
    ctx.lineWidth = 1;
    const lines = 10;
    for (let i = 0; i < lines; i++) {
      ctx.beginPath();
      if (rng() < 0.5) {
        const y = rng() * size;
        ctx.moveTo(0, y);
        ctx.lineTo(size, y + (rng() - 0.5) * 40);
      } else {
        const x = rng() * size;
        ctx.moveTo(x, 0);
        ctx.lineTo(x + (rng() - 0.5) * 40, size);
      }
      ctx.stroke();
    }
  }

  function drawConfidence(ctx, size, rng) {
    const cells = 24;
    const cellSize = size / cells;
    ctx.clearRect(0, 0, size, size);
    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        // higher confidence (green) toward center-ish structured areas, lower (red) at random noisy spots
        const dx = gx / cells - 0.5, dy = gy / cells - 0.5;
        const structural = 1 - Math.min(1, Math.sqrt(dx * dx + dy * dy) * 1.6);
        const noise = rng();
        const conf = Math.max(0, Math.min(1, structural * 0.65 + noise * 0.35));
        const r = Math.round(255 * (1 - conf));
        const g = Math.round(180 + 60 * conf);
        const b = 60;
        ctx.fillStyle = `rgba(${r},${g},${b},0.85)`;
        ctx.fillRect(gx * cellSize, gy * cellSize, cellSize + 1, cellSize + 1);
      }
    }
  }

  function runPass() {
    const terrain = terrainSelect.value;
    const cloud = parseFloat(cloudRange.value);
    const palette = terrainPalettes[terrain];
    const seed = Math.floor(Math.random() * 100000) + terrain.length;
    const rngLR = seededRandom(seed);
    const rngHR = seededRandom(seed + 1);
    const rngCloud = seededRandom(seed + 2);
    const rngConf = seededRandom(seed + 3);

    runBtn.disabled = true;
    viewportStatus.textContent = 'Running cloud-mask, encoder & decoder…';

    setTimeout(() => {
      const ctxHR = canvasHR.getContext('2d');
      const ctxLR = canvasLR.getContext('2d');
      const ctxConf = canvasConf.getContext('2d');
      const size = canvasHR.width;

      drawHighRes(ctxHR, size, palette, rngHR);
      drawLowRes(ctxLR, size, palette, rngLR);
      paintClouds(ctxLR, size, cloud, rngCloud);
      paintClouds(ctxHR, size, cloud * 0.15, rngCloud); // clouds mostly removed in output
      drawConfidence(ctxConf, size, rngConf);

      // metrics, sampled around realistic published SR ranges, penalised slightly by cloud fraction
      const cloudPenalty = cloud / 100;
      const psnr = (30 + Math.random() * 6 - cloudPenalty * 3).toFixed(2);
      const ssim = (0.86 + Math.random() * 0.09 - cloudPenalty * 0.08).toFixed(3);
      const sam = (2.1 + Math.random() * 1.4 + cloudPenalty * 1.2).toFixed(2);
      mPSNR.textContent = psnr + ' dB';
      mSSIM.textContent = ssim;
      mSAM.textContent = sam + '°';

      viewportStatus.textContent = `Pass complete — ${terrainLabel(terrain)}, ${cloud}% simulated cloud cover.`;
      runBtn.disabled = false;
    }, 650);
  }

  function terrainLabel(key) {
    return { agri: 'agricultural fields', urban: 'urban block', coastal: 'coastal wetland', forest: 'forest canopy' }[key] || key;
  }

  function resetConsole() {
    [canvasHR, canvasLR, canvasConf].forEach((c) => c.getContext('2d').clearRect(0, 0, c.width, c.height));
    mPSNR.textContent = '—';
    mSSIM.textContent = '—';
    mSAM.textContent = '—';
    viewportStatus.textContent = 'Idle — press "Run SRM-Net pass" to generate a tile.';
  }

  runBtn.addEventListener('click', runPass);
  resetBtn.addEventListener('click', resetConsole);

  // viewport tabs
  const vtabs = document.querySelectorAll('.vtab');
  const compareWrap = document.getElementById('compareWrap');
  const confidenceWrap = document.getElementById('confidenceWrap');
  vtabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      vtabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      const mode = tab.dataset.mode;
      compareWrap.hidden = mode !== 'compare';
      confidenceWrap.hidden = mode !== 'confidence';
    });
  });

  // compare slider drag
  const handle = document.getElementById('compareHandle');
  let dragging = false;
  function setSplit(clientX) {
    const rect = compareWrap.getBoundingClientRect();
    let pct = ((clientX - rect.left) / rect.width) * 100;
    pct = Math.max(2, Math.min(98, pct));
    canvasLR.style.clipPath = `inset(0 0 0 ${pct}%)`;
    handle.style.left = pct + '%';
  }
  handle.addEventListener('mousedown', () => { dragging = true; });
  window.addEventListener('mouseup', () => { dragging = false; });
  window.addEventListener('mousemove', (e) => { if (dragging) setSplit(e.clientX); });
  handle.addEventListener('touchstart', () => { dragging = true; }, { passive: true });
  window.addEventListener('touchend', () => { dragging = false; });
  window.addEventListener('touchmove', (e) => { if (dragging && e.touches[0]) setSplit(e.touches[0].clientX); }, { passive: true });
  compareWrap.addEventListener('click', (e) => setSplit(e.clientX));

  /* ----------------------------------------------------------
     Impact tabs
  ---------------------------------------------------------- */
  const impactText = {
    ntro: 'Strategic monitoring: a sovereign, software-only resolution upgrade for security-sensitive Earth observation, without new satellite hardware.',
    agri: 'Crop-health mapping: sharper field boundaries and vegetation indices support timely, parcel-level farmer advisories.',
    urban: 'Infrastructure planning: finer-grained land-use detail helps urban local bodies track sprawl and plan services block by block.',
    ndma: 'Disaster response: fast post-disaster awareness from freshly revisited Sentinel-2 tiles, upscaled for damage assessment within hours, not weeks.'
  };
  const itabs = document.querySelectorAll('.itab');
  const impactPanelText = document.getElementById('impactPanelText');
  itabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      itabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      impactPanelText.textContent = impactText[tab.dataset.tab];
    });
  });

})();
