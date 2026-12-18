import { buildMasks } from './motion-masks.js';

const vertexSource = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  v_uv = vec2((a_position.x + 1.0) * .5, (1.0 - a_position.y) * .5);
}`;

const fragmentSource = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_master;
uniform sampler2D u_cards;
uniform sampler2D u_atmosphere;
uniform sampler2D u_light;
uniform vec2 u_pixel;
uniform float u_time;

void main() {
  vec4 cards = texture2D(u_cards, v_uv);
  vec4 atmosphere = texture2D(u_atmosphere, v_uv);
  vec4 lights = texture2D(u_light, v_uv);

  vec4 cardOffsets = sin(u_time * vec4(.87, 1.08, .83, .92) + vec4(.1, 1.8, 2.9, 4.3));
  if (v_uv.y > .75) cardOffsets.r = sin(u_time * .71 + 1.1) * .67;
  float totalCardWeight = dot(cards, vec4(1.0)) + atmosphere.r;
  float cardY = (dot(cards, cardOffsets) + atmosphere.r * sin(u_time * 1.12 + .5))
    * (6.0 / max(1.0, totalCardWeight));

  float rowPhase = floor((v_uv.y / u_pixel.y - 448.0) / 126.5) * .39;
  float leftX = sin(u_time * .44 + rowPhase) * atmosphere.g;
  float rightX = sin(u_time * .43 + rowPhase + 2.1) * atmosphere.b;
  vec2 offset = vec2((leftX - rightX) * 15.0, cardY + (leftX + rightX) * 1.7);
  vec4 source = texture2D(u_master, v_uv + offset * u_pixel);

  float brightest = max(source.r, max(source.g, source.b));
  float glint = .5 + .5 * sin(u_time * 2.6 + v_uv.x * 71.0 + v_uv.y * 36.0);
  float starLight = lights.r * smoothstep(.20, .67, brightest) * (.45 * glint - .20);

  float orbit = .5 + .5 * sin(u_time * 1.62 + v_uv.y * 6.0);
  float orbLight = atmosphere.a * (.23 * orbit - .07);
  float moonLight = lights.a * (.13 * sin(u_time * 1.10 + v_uv.x * 7.0));

  float edgeDistance = abs(fract(lights.b - u_time * .115 + .5) - .5);
  float edgePulse = exp(-edgeDistance * edgeDistance * 470.0);
  float gold = smoothstep(.18, .57, source.r - source.b * .30)
    * smoothstep(.15, .53, source.g);
  float edgeLight = lights.g * edgePulse * gold * .66;

  // Multiply lighting into existing colours. Never paint over a transparent pixel.
  float gain = min(1.0 + starLight + orbLight + moonLight + edgeLight, 1.0 / max(.01, brightest));
  gl_FragColor = vec4(source.rgb * gain, source.a);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

function setup(canvas, master) {
  const gl = canvas.getContext('webgl', {
    alpha: true, premultipliedAlpha: false, antialias: false, depth: false, stencil: false,
  });
  if (!gl) return null;
  const width = canvas.width;
  const height = canvas.height;
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  gl.useProgram(program);

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.viewport(0, 0, width, height);
  const masks = buildMasks(width, height);
  const textures = [
    ['u_master', master],
    ['u_cards', masks.cardFields],
    ['u_atmosphere', masks.atmosphere],
    ['u_light', masks.light],
  ];
  for (const [unit, [name, pixels]] of textures.entries()) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (pixels === master) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    }
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  }

  const time = gl.getUniformLocation(program, 'u_time');
  gl.uniform2f(gl.getUniformLocation(program, 'u_pixel'), 1 / width, 1 / height);
  return (seconds) => {
    gl.uniform1f(time, seconds);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

export function mountMotionArt(overlay, master, canvas) {
  let draw;
  let enabled = false;
  let speed = 1;
  let frame = 0;
  let lastDraw = null;
  let seconds = 0;
  let initializing = false;
  let unavailable = false;

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastDraw = null;
    overlay.dataset.renderer = 'static';
  }

  function animate(now) {
    if (!enabled || !draw) return stop();
    if (lastDraw === null || now - lastDraw >= 30) {
      if (lastDraw !== null) seconds += Math.min((now - lastDraw) / 1000, .15) * speed;
      draw(seconds);
      lastDraw = now;
      overlay.dataset.renderer = 'animated';
    }
    frame = requestAnimationFrame(animate);
  }

  async function start() {
    if (frame || initializing || unavailable) return;
    if (!draw) {
      initializing = true;
      try {
        await master.decode();
        if (!enabled) return;
        draw = setup(canvas, master);
        if (!draw) unavailable = true;
      } catch (error) {
        unavailable = true;
        console.warn('Taro is using the static artwork:', error.message);
      } finally {
        initializing = false;
      }
    }
    if (draw && enabled && !frame) frame = requestAnimationFrame(animate);
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    draw = null;
    unavailable = true;
    stop();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    unavailable = false;
    if (enabled) start();
  });
  return {
    configure(options) {
      enabled = options.active;
      speed = options.speed;
      if (enabled) start();
      else stop();
    },
  };
}
