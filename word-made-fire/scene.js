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
  canvas.width = 1086;
  canvas.height = 362;
  const gl = canvas.getContext('webgl', { alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL unavailable; original image retained');
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const vertices = [];
  const columns = 120, rows = 60;
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
    const a = [x / columns, y / rows], b = [(x + 1) / columns, y / rows];
    const c = [x / columns, (y + 1) / rows], d = [(x + 1) / columns, (y + 1) / rows];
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
  particles.width = canvas.width; particles.height = canvas.height;
  particles.className = 'native-scene particles';
  particles.setAttribute('aria-hidden', 'true');
  canvas.after(particles);
  const ctx = particles.getContext('2d');
  const emberSources = [[.534, .294, 16], [.716, .085, 7], [.798, .162, 7], [.674, .286, 10], [.754, .279, 14]];
  const sprites = emberSources.map(([x, y, radius]) => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = radius * 2;
    const paint = sprite.getContext('2d');
    paint.drawImage(image, x * image.naturalWidth - radius, y * image.naturalHeight - radius, radius * 2, radius * 2, 0, 0, radius * 2, radius * 2);
    paint.globalCompositeOperation = 'destination-in';
    const feather = paint.createRadialGradient(radius, radius, 0, radius, radius, radius);
    feather.addColorStop(0, '#fff');
    feather.addColorStop(.4, 'rgba(255,255,255,.8)');
    feather.addColorStop(1, 'rgba(255,255,255,0)');
    paint.fillStyle = feather;
    paint.fillRect(0, 0, radius * 2, radius * 2);
    return sprite;
  });
  const render = (milliseconds, options = {}) => {
    const seconds = milliseconds / 1000;
    gl.uniform1f(time, seconds);
    gl.uniform1f(light, options.light === false ? 0 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 2);
    ctx.clearRect(0, 0, particles.width, particles.height);
    if (options.particles === false) return;
    ctx.globalCompositeOperation = 'screen';
    emberSources.forEach(([x, y, radius], i) => {
      const phase = seconds * (.09 + i * .007) + i * .18;
      const travel = phase % 1;
      const alpha = Math.sin(travel * Math.PI) * .65;
      ctx.globalAlpha = alpha;
      const size = radius * .8;
      ctx.drawImage(sprites[i],
        (.57 + i * .085 + Math.sin(seconds * .4 + i) * .012) * canvas.width,
        (.73 - travel * .65) * canvas.height, size, size);
    });
    ctx.globalAlpha = 1;
  };
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    card.motionState.error = 'Graphics context lost; reload to restore motion';
    console.error(card.motionState.error);
    card.dispatchEvent(new Event('motionerror'));
  });
  return { render, static() {}, mesh: { columns, rows, vertices: vertices.length / 2 }, emberSources };
}

function waves(card, image) {
  const canvas = card.querySelector('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const source = ctx.getImageData(0, 0, 1280, 1280);
  const { data } = source;
  const count = 1280 * 1280;
  const labels = new Int32Array(count);
  const components = [];
  const orange = pixel => data[pixel * 4] > 45 && data[pixel * 4] > data[pixel * 4 + 1] * 1.35;
  for (let pixel = 0; pixel < count; pixel++) {
    if (labels[pixel] || !orange(pixel)) continue;
    const label = components.length + 1, queue = [pixel], component = [];
    labels[pixel] = label;
    for (let index = 0; index < queue.length; index++) {
      const p = queue[index]; component.push(p);
      const x = p % 1280;
      for (const n of [x ? p - 1 : -1, x < 1279 ? p + 1 : -1, p - 1280, p + 1280]) {
        if (n >= 0 && n < count && !labels[n] && orange(n)) { labels[n] = label; queue.push(n); }
      }
    }
    components.push(component);
  }
  const large = components.map((pixels, i) => ({ pixels, label: i + 1 })).filter(c => c.pixels.length > 1000);
  if (large.length !== 5) throw new Error(`Expected flame and four waves; found ${large.length} components`);
  large.sort((a, b) => b.pixels.length - a.pixels.length);
  const flame = large[0];
  const base = document.createElement('canvas');
  base.width = base.height = 1280;
  const baseCtx = base.getContext('2d');
  const basePixels = new ImageData(new Uint8ClampedArray(data), 1280, 1280);
  const layers = large.slice(1).map(component => {
    const mask = new Set();
    for (const pixel of component.pixels) {
      const x = pixel % 1280, y = Math.floor(pixel / 1280);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (x + dx >= 0 && x + dx < 1280 && y + dy >= 0 && y + dy < 1280) mask.add(pixel + dy * 1280 + dx);
      }
    }
    const layer = document.createElement('canvas');
    layer.width = layer.height = 1280;
    const pixels = new ImageData(1280, 1280);
    for (const pixel of mask) {
      pixels.data.set(data.subarray(pixel * 4, pixel * 4 + 4), pixel * 4);
      basePixels.data[pixel * 4] = basePixels.data[pixel * 4 + 1] = basePixels.data[pixel * 4 + 2] = 0;
    }
    layer.getContext('2d').putImageData(pixels, 0, 0);
    const xs = component.pixels.map(p => p % 1280), ys = component.pixels.map(p => Math.floor(p / 1280));
    const minX = xs.reduce((a, b) => Math.min(a, b), 1280), maxX = xs.reduce((a, b) => Math.max(a, b), 0);
    return { layer, sign: (minX + maxX) / 2 < 640 ? -1 : 1, bounds: [minX, ys.reduce((a, b) => Math.min(a, b), 1280), maxX, ys.reduce((a, b) => Math.max(a, b), 0)] };
  });
  baseCtx.putImageData(basePixels, 0, 0);
  const render = milliseconds => {
    // Two 1.2s out-and-back pulses, a 0.3s gap, then 2.9s at rest.
    const phase = milliseconds % 5600;
    const pulseTime = phase < 1200 ? phase : phase >= 1500 && phase < 2700 ? phase - 1500 : null;
    const offset = pulseTime === null ? 0 : 68 * (1 - Math.cos(pulseTime * Math.PI * 2 / 1200)) / 2;
    ctx.drawImage(base, 0, 0);
    layers.forEach(({ layer, sign }) => { ctx.drawImage(layer, sign * offset, 0); });
  };
  return { render, static() {}, flamePixels: flame.pixels.length, waveBounds: layers.map(layer => layer.bounds), base };
}

window.createFireScene = async card => {
  const image = card.querySelector('img');
  await image.decode();
  if (card.dataset.effect === 'pages') return pages(card, image);
  if (card.dataset.effect === 'waves') return waves(card, image);
  throw new Error('Unknown Word Made Fire scene');
};
