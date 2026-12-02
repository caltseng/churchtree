'use strict';
// Texture coordinates describe the original's page crests, not a substitute drawing.
const vertexSource = `
precision mediump float;
attribute vec2 point;
uniform float seconds;
uniform float variant;
varying vec2 uv;
varying float leaf;
void main() {
  uv = point;
  float x = point.x;
  float y = point.y;
  float right = smoothstep(.43, .62, x);
  float edge = smoothstep(0., .1, y) * (1. - smoothstep(.91, 1., y))
    * (1. - smoothstep(.95, 1., x));
  float crest = .49 - .13 * exp(-pow((x - .68) / .095, 2.))
    + .1 * exp(-pow((x - .77) / .035, 2.)) - .27 * smoothstep(.79, 1., x);
  float upper = exp(-pow((y - crest) / .1, 2.));
  float lower = exp(-pow((y - (crest + .19)) / .14, 2.));
  float turn = exp(-pow((x - .87) / .12, 2.) - pow((y - .18) / .3, 2.));
  float hinge = 1. - .95 * exp(-pow((x - .78) / .035, 2.) - pow((y - .57) / .1, 2.));
  float pulse = sin(seconds * .95);
  float ripple = sin(seconds * .8 - (x - .78) * 12.) - sin(-(x - .78) * 12.);
  float motion = mix(pulse, ripple * .7, variant);
  leaf = right * edge * hinge * (upper + lower * .55 + turn * .65);
  vec2 moved = point + vec2(.005 * motion * turn, .037 * motion * leaf);
  gl_Position = vec4(moved.x * 2. - 1., 1. - moved.y * 2., 0., 1.);
}`;
const fragmentSource = `
precision mediump float;
uniform sampler2D original;
uniform float seconds;
uniform float lightEnabled;
varying vec2 uv;
varying float leaf;
void main() {
  vec4 color = texture2D(original, uv);
  float ray = exp(-pow((uv.y - (.96 - uv.x)) / .23, 2.))
    * smoothstep(.55, .9, uv.x);
  float warmth = (sin(seconds * .75) * .055 * ray + sin(seconds * .95) * .025 * leaf) * lightEnabled;
  gl_FragColor = vec4(color.rgb * (1. + warmth), 1.);
}`;

function shader(gl, type, source) {
  const result = gl.createShader(type);
  gl.shaderSource(result, source);
  gl.compileShader(result);
  if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(result));
  return result;
}

function pages(card, image) {
  const canvas = card.querySelector('canvas');
  function resolution() {
    const box = card.getBoundingClientRect();
    const height = Math.min(
      image.naturalHeight,
      Math.max(256, Math.ceil(Math.max(box.height, box.width / 3) * Math.min(devicePixelRatio || 1, 2))),
    );
    return { width: height * 3, height };
  }
  const initial = resolution();
  canvas.width = initial.width;
  canvas.height = initial.height;
  const gl = canvas.getContext('webgl', { alpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
  if (!gl) throw new Error('WebGL unavailable; original image retained');
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const vertices = [];
  const columns = 60,
    rows = 30;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < columns; x++) {
      const a = [x / columns, y / rows],
        b = [(x + 1) / columns, y / rows];
      const c = [x / columns, (y + 1) / rows],
        d = [(x + 1) / columns, (y + 1) / rows];
      vertices.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  const location = gl.getAttribLocation(program, 'point');
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.viewport(0, 0, canvas.width, canvas.height);
  const time = gl.getUniformLocation(program, 'seconds');
  gl.uniform1f(gl.getUniformLocation(program, 'variant'), 1);
  const light = gl.getUniformLocation(program, 'lightEnabled');
  // Each airborne sprite is a crop from an actual bright ember in the supplied image.
  const particles = document.createElement('canvas');
  particles.width = canvas.width;
  particles.height = canvas.height;
  particles.className = 'native-scene particles';
  particles.setAttribute('aria-hidden', 'true');
  canvas.after(particles);
  const ctx = particles.getContext('2d');
  const sourceScale = image.naturalWidth / 2172;
  const emberSources = [
    [0.534, 0.294, 16],
    [0.716, 0.085, 7],
    [0.798, 0.162, 7],
    [0.674, 0.286, 10],
    [0.754, 0.279, 14],
  ];
  const sprites = emberSources.map(([x, y, radius]) => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = radius * 2;
    const paint = sprite.getContext('2d');
    paint.drawImage(
      image,
      x * image.naturalWidth - radius * sourceScale,
      y * image.naturalHeight - radius * sourceScale,
      radius * 2 * sourceScale,
      radius * 2 * sourceScale,
      0,
      0,
      radius * 2,
      radius * 2,
    );
    paint.globalCompositeOperation = 'destination-in';
    const feather = paint.createRadialGradient(radius, radius, 0, radius, radius, radius);
    feather.addColorStop(0, '#fff');
    feather.addColorStop(0.4, 'rgba(255,255,255,.8)');
    feather.addColorStop(1, 'rgba(255,255,255,0)');
    paint.fillStyle = feather;
    paint.fillRect(0, 0, radius * 2, radius * 2);
    return sprite;
  });
  const render = (milliseconds) => {
    const seconds = milliseconds / 1000;
    gl.uniform1f(time, seconds);
    gl.uniform1f(light, 1);
    gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 2);
    ctx.clearRect(0, 0, particles.width, particles.height);
    ctx.globalCompositeOperation = 'screen';
    emberSources.forEach(([x, y, radius], i) => {
      const phase = seconds * (0.09 + i * 0.007) + i * 0.18;
      const travel = phase % 1;
      const alpha = Math.sin(travel * Math.PI) * 0.65;
      ctx.globalAlpha = alpha;
      const size = (radius * 0.8 * canvas.width) / 1086;
      ctx.drawImage(
        sprites[i],
        (0.57 + i * 0.085 + Math.sin(seconds * 0.4 + i) * 0.012) * canvas.width,
        (0.73 - travel * 0.65) * canvas.height,
        size,
        size,
      );
    });
    ctx.globalAlpha = 1;
  };
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    card.motionState.error = 'Graphics context lost; reload to restore motion';
    console.error(card.motionState.error);
    card.dispatchEvent(new Event('motionerror'));
  });
  const observer = new ResizeObserver(() => {
    const next = resolution();
    if (canvas.width === next.width && canvas.height === next.height) return;
    canvas.width = particles.width = next.width;
    canvas.height = particles.height = next.height;
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (!card.motionState.error) render(card.motionState.time);
  });
  observer.observe(card);
  return { render };
}

async function waves(card, image) {
  const canvas = card.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const response = await fetch(card.dataset.layers);
  if (!response.ok) throw new Error('Logo layers unavailable: HTTP ' + response.status);
  const { logo } = await response.json();
  async function load(file) {
    const layer = new Image();
    layer.src = '../' + file.file + '?v=' + file.sha256;
    await layer.decode();
    return layer;
  }
  const [base, ...layers] = await Promise.all([
    load(logo.files.base),
    ...logo.metadata.map((metadata, i) => load(logo.files['wave-' + i])),
  ]);
  const displayBase = document.createElement('canvas');
  let displayLayers = [],
    scale = 1;
  function resize() {
    const side = Math.min(
      256,
      Math.max(1, Math.ceil(card.getBoundingClientRect().width * Math.min(devicePixelRatio || 1, 2))),
    );
    if (canvas.width === side && canvas.height === side) return;
    canvas.width = canvas.height = side;
    scale = side / 1280;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    displayBase.width = displayBase.height = side;
    const basePaint = displayBase.getContext('2d');
    basePaint.imageSmoothingQuality = 'high';
    basePaint.drawImage(base, 0, 0, side, side);
    displayLayers = layers.map((image, index) => {
      const layer = document.createElement('canvas');
      layer.width = layer.height = side;
      const paint = layer.getContext('2d');
      paint.imageSmoothingQuality = 'high';
      paint.drawImage(image, 0, 0, side, side);
      return { layer, sign: logo.metadata[index].sign };
    });
  }
  resize();
  const render = (milliseconds) => {
    // Two 1.2s out-and-back pulses, a 0.3s gap, then 2.9s at rest.
    const phase = milliseconds % 5600;
    const pulseTime = phase < 1200 ? phase : phase >= 1500 && phase < 2700 ? phase - 1500 : null;
    const offset = pulseTime === null ? 0 : (68 * (1 - Math.cos((pulseTime * Math.PI * 2) / 1200))) / 2;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (offset === 0) {
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      return;
    }
    ctx.drawImage(displayBase, 0, 0);
    displayLayers.forEach(({ layer, sign }) => {
      ctx.drawImage(layer, sign * offset * scale, 0);
    });
  };
  const observer = new ResizeObserver(() => {
    resize();
    if (!card.motionState.error) render(card.motionState.time);
  });
  observer.observe(card);
  return { render };
}

function emberline(card) {
  const canvas = card.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable; static Emberline retained');
  const points = Array.from({ length: 110 }, (_, index) => ({
    x: (index * 0.61803398875) % 1,
    phase: (index * index * 0.41421356237) % 1,
    radius: 0.55 + (index % 4) * 0.22,
    speed: 5 + (index % 5) * 1.3,
  }));
  let width = 0,
    height = 0,
    scale = 1,
    count = 0,
    lastTime = 0;
  function render(milliseconds) {
    lastTime = milliseconds;
    if (!width || !height) return;
    const time = milliseconds / 1000;
    ctx.clearRect(0, 0, width, height);
    const edge = 20;
    const glow = ctx.createLinearGradient(0, edge - 20, 0, edge + 48);
    glow.addColorStop(0, '#ff560c00');
    glow.addColorStop(0.32, '#ff65153d');
    glow.addColorStop(1, '#ff4b0a00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, edge - 20, width, 68);
    // Original A's fine, phase-offset strands cross the dock edge; they are not a flat border.
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      const phase = time + layer * 0.8;
      for (let x = 0; x <= width + 3; x += 3) {
        const noise =
          Math.sin(x * 0.027 + phase * 1.7) * 0.5 +
          Math.sin(x * 0.061 - phase * 2.15) * 0.27 +
          Math.sin(x * 0.103 + phase * 0.8) * 0.16;
        const y = edge - 3 - noise * (3 + layer * 2) - Math.sin(x * 0.009 - time) * 3;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineWidth = [3, 1.6, 0.7][layer];
      ctx.strokeStyle = ['#a43d13', '#ff8a36', '#ffd08b'][layer];
      ctx.shadowColor = '#ff6b15';
      ctx.shadowBlur = layer === 1 ? 10 : 4;
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    for (let index = 0; index < count; index++) {
      const point = points[index];
      const above = index % 13 === 0;
      const range = above ? edge - 1 : Math.max(1, height - edge - 6);
      const progress = (point.phase + (time * point.speed) / range) % 1;
      const y = (above ? edge : height) - progress * range;
      const x = (point.x * width + Math.sin(time * 0.35 + index) * 7 + time * (1 + (index % 3))) % width;
      ctx.globalAlpha = (0.35 + Math.sin(progress * Math.PI) * 0.5) * (above ? 0.65 : 1);
      ctx.fillStyle = index % 3 ? '#ffac57' : '#f8cd76';
      ctx.beginPath();
      ctx.ellipse(x, y, point.radius, point.radius * 1.35, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function resize() {
    const box = card.getBoundingClientRect();
    if (box.width === width && box.height === height) return;
    width = box.width;
    height = box.height;
    scale = Math.min(devicePixelRatio || 1, 1.5, 1920 / Math.max(1, width), 512 / Math.max(1, height));
    canvas.width = Math.max(1, Math.floor(width * scale));
    canvas.height = Math.max(1, Math.floor(height * scale));
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    count = Math.min(points.length, Math.max(32, Math.round(width / 16 + height / 12)));
    render(lastTime);
  }
  resize();
  new ResizeObserver(resize).observe(card);
  return { render };
}

window.createFireScene = async (card) => {
  if (card.dataset.effect === 'emberline') return emberline(card);
  const image = card.querySelector('img');
  await image.decode();
  if (card.dataset.effect === 'pages') return pages(card, image);
  if (card.dataset.effect === 'waves') return waves(card, image);
  throw new Error('Unknown Word Made Fire scene');
};
