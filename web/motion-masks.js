// Coordinates are traced against the original 1131 × 1391 artwork.
// These shapes are effect masks only. All visible pixels come from the master PNG.
const cards = [
  // Rear left star card.
  'M219 126 Q227 113 249 106 L325 76 L381 216 L347 240 L291 228 L264 202 L236 175 Z',
  // Left moon card.
  'M286 81 Q284 69 300 64 L431 21 Q449 17 461 34 L511 207 L474 233 L391 247 L350 226 Z',
  // Centre sun card.
  'M447 27 Q447 4 471 3 L648 3 Q673 6 678 23 L662 192 L631 213 L503 211 L479 194 Z',
  // Right star card.
  'M667 38 Q673 19 691 23 L821 62 Q838 66 838 84 L775 233 L725 244 L667 226 L622 209 Z',
  // Rear right star card.
  'M812 82 L886 109 Q907 115 902 133 L871 194 L837 226 L779 237 L747 216 Z',
];
const foreground = new Path2D(
  'M129 197 Q158 174 182 160 Q205 146 229 154 Q249 160 264 187 Q287 187 316 209 Q326 219 335 238'
  + ' Q363 220 398 229 Q424 224 451 223 C450 169 494 122 561 121 C622 118 669 160 670 222'
  + ' Q713 222 732 231 Q769 218 801 229 Q808 207 824 201 Q853 184 881 189'
  + ' Q889 162 908 154 Q936 146 956 162 Q981 173 1004 197 L1032 273 L97 273 Z',
);
const lowerDeck = new Path2D(
  'M4 1091 Q35 1068 89 1049 Q110 1043 119 1066 L131 1087 L180 1080 Q200 1080 207 1108'
  + ' L228 1208 L221 1276 L177 1299 L111 1307 L52 1302 L19 1248 L0 1199 Z',
);
const lowerForeground = new Path2D(
  'M225 1135 Q218 1162 214 1192 Q208 1216 216 1245 L257 1275 L257 1370'
  + ' L32 1370 L54 1282 L80 1260 L83 1242 L106 1218 L135 1256 L155 1255 L182 1286'
  + ' L206 1283 L194 1212 Q199 1154 225 1135 Z',
);

const cloudLeft = new Path2D(
  'M204 514 C209 491 225 474 249 472 C268 471 288 483 300 501'
  + ' C316 513 332 512 351 522 C374 531 395 539 422 545'
  + ' C391 554 297 553 216 551 Q199 541 204 514 Z',
);
const rows = [0, 126.5, 253, 379.5, 506];

const stars = [
  [172, 63, 14], [294, 49, 21], [842, 52, 21], [962, 65, 13],
  [145, 331, 13], [986, 331, 13], [262, 396, 15], [868, 396, 15],
  [108, 801, 24], [1028, 801, 24], [76, 481, 13], [1056, 481, 13],
  [31, 650, 12], [1099, 649, 12], [266, 1327, 13], [328, 1330, 22],
  [465, 1351, 11], [563, 1340, 23], [711, 1355, 13], [763, 1348, 21],
  [306, 1204, 18], [824, 1206, 18], [253, 403, 11], [875, 407, 11],
];
const orbs = [[563, 218, 110], [950, 1268, 52]];
const moons = [[123, 336, 45], [1008, 336, 45], [496, 1293, 24], [632, 1293, 24]];

const edgeLeft = 'M150 238 C105 213 53 204 31 244 C5 285 15 359 33 416'
  + ' C46 468 36 540 39 612 L39 959 C39 1013 11 1060 12 1106'
  + ' C8 1160 7 1231 18 1282 C25 1319 42 1350 76 1356 Q110 1364 149 1355 Q196 1348 238 1363';
const edgeRight = 'M981 238 C1026 213 1078 204 1100 244 C1126 285 1116 359 1098 416'
  + ' C1085 468 1095 540 1092 612 L1092 959 C1092 1013 1120 1060 1119 1106'
  + ' C1123 1160 1124 1231 1113 1282 C1106 1319 1089 1350 1055 1356 Q1021 1364 982 1355 Q935 1348 893 1363';
const edgeCrest = 'M307 280 C252 269 193 296 187 329 C176 362 191 393 230 408'
  + ' Q254 413 296 413 L813 413 Q864 416 900 396 C929 379 945 350 939 326 Q929 282 865 278';
const edgeFooter = 'M310 1122 C261 1119 224 1157 221 1198 C221 1239 245 1261 289 1264'
  + ' L838 1264 C883 1262 909 1234 910 1198 C908 1156 878 1128 825 1122';
const traces = [
  { path: edgeLeft, offset: 0, range: .62 },
  { path: edgeRight, offset: .46, range: -.61 },
  { path: edgeCrest, offset: .09, range: .55 },
  { path: edgeFooter, offset: .51, range: .53 },
];

function cloudMask(ctx, side, width) {
  for (const y of rows) {
    ctx.save();
    ctx.translate(side === 'left' ? 0 : width, y);
    if (side === 'right') ctx.scale(-1, 1);
    ctx.filter = 'blur(8px)';
    ctx.fill(cloudLeft);
    ctx.restore();
  }
}

function radialMask(ctx, centers, stop = .34) {
  for (const [x, y, radius] of centers) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'white');
    gradient.addColorStop(stop, 'rgba(255,255,255,.75)');
    gradient.addColorStop(1, 'transparent');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
}

function edgeEnvelope(ctx) {
  ctx.filter = 'blur(6px)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 11;
  for (const { path } of traces) ctx.stroke(new Path2D(path));
}

function edgePhase(ctx) {
  for (const { path, offset, range } of traces) {
    const geometry = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    geometry.setAttribute('d', path);
    const length = geometry.getTotalLength();
    const steps = Math.ceil(length / 3);
    for (let step = 0; step <= steps; step++) {
      const progress = step / steps;
      const { x, y } = geometry.getPointAtLength(progress * length);
      const phase = ((offset + progress * range) % 1 + 1) % 1;
      const grey = Math.round(phase * 255);
      ctx.fillStyle = 'rgb(' + grey + ',' + grey + ',' + grey + ')';
      ctx.beginPath();
      ctx.arc(x, y, 19, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function buildMasks(width, height) {
  const raster = document.createElement('canvas');
  raster.width = width;
  raster.height = height;
  const ctx = raster.getContext('2d', { willReadFrequently: true });
  const cardFields = new Uint8Array(width * height * 4);
  const atmosphere = new Uint8Array(width * height * 4);
  const light = new Uint8Array(width * height * 4);

  function write(target, channel, draw, sourceChannel = 3) {
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.fillStyle = 'white';
    ctx.strokeStyle = 'white';
    draw(ctx);
    ctx.restore();
    const pixels = ctx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < target.length; i += 4) target[i + channel] = pixels[i + sourceChannel];
  }

  for (const [index, card] of cards.entries()) {
    write(index < 4 ? cardFields : atmosphere, index % 4, (ctx) => {
      ctx.filter = 'blur(7px)';
      ctx.fill(new Path2D(card));
      if (index === 0) ctx.fill(lowerDeck);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.filter = 'blur(5px)';
      ctx.fill(foreground);
      if (index === 0) ctx.fill(lowerForeground);
    });
  }
  write(atmosphere, 1, (ctx) => cloudMask(ctx, 'left', width));
  write(atmosphere, 2, (ctx) => cloudMask(ctx, 'right', width));
  write(atmosphere, 3, (ctx) => radialMask(ctx, orbs, .6));
  write(light, 0, (ctx) => radialMask(ctx, stars));
  write(light, 1, edgeEnvelope);
  write(light, 2, edgePhase, 0);
  write(light, 3, (ctx) => radialMask(ctx, moons, .55));
  return { cardFields, atmosphere, light };
}
