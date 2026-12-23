// The 3D worlds, one shader each. They run once per character, so they can afford to ray-march.
// `scene` returns a hue (strongest channel 1) and a tone 0..1; the renderer turns the tone into a character.

/** a street of half-timbered houses, the city wall, a castle, at sunset. P0: lamp flicker */
export const EMBERGLASS = `
vec2 map(vec3 p){
  vec2 r = vec2(p.y, 1.);
  for (int i = 0; i < 3; i++) {
    float f = float(i), z0 = 4.6 + f*5.4, w = 4.4 + f*.7;
    float id = floor(p.x/w + f*.37);
    float h = h1(id*1.7 + f*11.);
    vec3 q = vec3(p.x - (id + .5 - f*.37)*w, p.y, p.z - z0 - (h - .5)*.9);
    float hw = w*(.32 + .09*h), H = 1.9 + h*1.4 + f*1.15, D = 1.5, up = 1.25 + h*.9;
    float wall = box(q - vec3(0., H*.5, 0.), vec3(hw, H*.5, D));
    bool front = h1(id*3.1 + f) > .45;
    float a = front ? abs(q.x) : abs(q.z), b = (front ? hw : D) + .28;
    float o = front ? abs(q.z) - D - .22 : abs(q.x) - hw - .22;
    float roof = max(max((a*up + (q.y - H - up)*b)/length(vec2(up, b)), o), H - .1 - q.y);
    if (wall < r.x) r = vec2(wall, 2. + f*.1);
    if (roof < r.x) r = vec2(roof, 3.);
    float chim = box(q - vec3(hw*.5, H + up*.75, .3), vec3(.16, .5, .16));
    if (chim < r.x) r = vec2(chim, 4.);
  }
  // the wall round the city, and its towers
  float tx = floor(p.x/10.), lx = p.x - (tx + .5)*10.;
  float top = 4.2 + .35*step(.5, fract(p.x*.9));
  float w2 = box(vec3(0., p.y, p.z - 21.), vec3(9., top, .7));
  float tw = cyl(vec3(lx, p.y - 3.4, p.z - 20.6), 1.35, 3.4);
  vec3 c = vec3(lx, p.y - 6.8, p.z - 20.6);
  float cone = max((length(c.xz)*2.6 + (c.y - 2.6)*1.7)/3.1, -c.y);
  if (w2 < r.x) r = vec2(w2, 4.);
  if (tw < r.x) r = vec2(tw, 4.);
  if (cone < r.x) r = vec2(cone, 3.);
  // the castle, far enough to move slowly
  float cx = p.x - uO.x*.72 - 7.;
  float ci = clamp(floor(cx/2.6 + .5), -4., 4.);
  float hh = 8. + 6.5*exp(-ci*ci*.22) + 1.6*h1(ci + 40.);
  vec3 k = vec3(cx - ci*2.6, p.y, p.z - 40.);
  float ct = cyl(k - vec3(0., hh*.5, 0.), 1.05, hh*.5);
  float cc = max((length(k.xz)*3. + (k.y - hh - 3.)*1.35)/3.3, hh - k.y);
  if (ct < r.x) r = vec2(ct, 4.);
  if (cc < r.x) r = vec2(cc, 3.);
  float px = p.x - (floor(p.x/8.) + .5)*8.;
  float post = cap(vec3(px, p.y, p.z - 1.7), vec3(0.), vec3(0., 2.7, 0.), .06);
  if (post < r.x) r = vec2(post, 5.);
  float lamp = box(vec3(px, p.y - 2.9, p.z - 1.7), vec3(.16, .22, .16));
  if (lamp < r.x) r = vec2(lamp, 6.);
  return r;
}
vec4 scene(vec3 ro, vec3 rd){
  vec3 sun = normalize(vec3(-.62, .34, -.45));
  float cl = vn(rd.xy*vec2(5., 15.) + vec2(uT*.03 + ro.x*.01, 0.))*.65 + vn(rd.xy*vec2(12., 34.) + uT*.05)*.35;
  vec3 sky = mix(vec3(1., .45, .16), vec3(.24, .2, .5), clamp(rd.y*3.6 + .05, 0., 1.))*(.05 + .75*smoothstep(.44, .8, cl));
  float t = 4.; vec2 h = vec2(0.); bool hit = false;
  for (int i = 0; i < 72; i++) {
    h = map(ro + rd*t);
    if (h.x < .004*t) { hit = true; break; }
    t += h.x*.82;
    if (t > 62.) break;
  }
  vec3 col = sky;
  if (hit) {
    vec3 p = ro + rd*t, n = vec3(0.);
    for (int i = 0; i < 4; i++) { vec3 e = .5773*(2.*vec3(float(i == 0 || i == 3), float(i == 1 || i == 3), float(i == 2 || i == 3)) - 1.); n += e*map(p + e*.02).x; }
    n = normalize(n);
    vec3 base = vec3(.5); vec3 glow = vec3(0.);
    if (h.y < 1.5) {
      float road = smoothstep(3.1, 2.2, abs(p.z));
      float st = h2(floor(vec2(p.x*1.6 + .5*floor(mod(p.z*2.4, 2.)), p.z*2.4)));
      base = mix(vec3(.2, .3, .1)*(.5 + vn(p.xz*3.)), vec3(.42, .33, .3)*(.45 + .75*st), road);
    } else if (h.y < 2.9) {
      vec2 q = vec2(p.x + p.z*.7, p.y);
      float tim = max(step(fract(q.x*.72), .1), step(fract(q.y*.62 + .1), .12));
      base = mix(vec3(.72, .56, .4), vec3(.16, .09, .06), tim);
      vec2 g = q*vec2(1.05, .95), c = fract(g);
      float win = step(.26, c.x)*step(c.x, .7)*step(.3, c.y)*step(c.y, .74);
      float on = step(.42, h2(floor(g) + 3.));
      base = mix(base, vec3(.05), win);
      glow = vec3(1., .62, .2)*win*on*1.15;
    } else if (h.y < 3.5) {
      base = vec3(.78, .2, .1)*(.55 + .6*h2(floor(vec2((p.x + p.z)*3., p.y*3.6))));
    } else if (h.y < 4.5) base = vec3(.46, .38, .38)*(.6 + .5*h2(floor(vec2((p.x + p.z)*1.2, p.y*1.8))));
    else if (h.y < 5.5) base = vec3(.1);
    else glow = vec3(.86, .66, .32)*(.7 + .5*step(.5, fract((p.x + p.y)*4.)));
    float l = max(0., dot(n, sun));
    col = base*(vec3(1., .52, .3)*l*1.75 + vec3(.17, .17, .42)*(.5 + .5*n.y));
    float lx = (floor(p.x/8. ) + .5)*8.;
    vec3 L = vec3(lx, 2.8, 1.1) - p; float d2 = dot(L, L);
    col += base*vec3(1., .6, .25)*P[0].x*5.5*max(0., dot(n, L/sqrt(d2)) + .2)/(1. + d2*.75);
    col = mix(vec3(.55, .24, .26)*.3, col, exp(-t*.026)) + glow*exp(-t*.01);
  }
  // the halo round each lamp
  float tz = (1.7 - ro.z)/rd.z;
  if (tz > 0. && tz < t + 1.) { vec3 q = ro + rd*tz; float x = q.x - (floor(q.x/8.) + .5)*8.; float d = length(vec2(x, q.y - 2.9)); col += vec3(1., .6, .22)*P[0].x*.05/(.05 + d*d*1.2); }
  // even the lamps stay characters
  vec4 o = ink(col); o.a = min(o.a, .93); return o;
}`;

/** a round arena under columns. P0: phase 0..2, boss x, boss z, hurt. P1: warning ring x, z, radius, how full */
export const CINDERFALL = `
vec2 map(vec3 p){
  vec2 r = vec2(max(p.y, length(p.xz) - 13.2), 1.);
  float a = atan(p.z, p.x), s = 6.28318/16.;
  a = mod(a, s) - .5*s;
  float R = length(p.xz);
  vec3 q = vec3(R*cos(a) - 12.2, p.y, R*sin(a));
  float flute = .03*cos(atan(q.z, q.x)*8.);
  float col = cyl(q - vec3(0., 3.2, 0.), .4 + flute, 3.2);
  col = min(col, box(q - vec3(0., .15, 0.), vec3(.62, .18, .62)));
  col = min(col, box(q - vec3(0., 6.4, 0.), vec3(.66, .22, .66)));
  if (col < r.x) r = vec2(col, 2.);
  float ring = box(vec3(R - 12.2, p.y - 6.9, 0.), vec3(.5, .28, 1.));
  if (ring < r.x) r = vec2(ring, 2.);
  vec3 b = vec3(R*cos(mod(atan(p.z, p.x) + .5*s, s) - .5*s) - 12., p.y - 4.5, R*sin(mod(atan(p.z, p.x) + .5*s, s) - .5*s));
  b.x += sin(b.y*1.6 + uT*1.7)*.12;
  float ban = box(b, vec3(.04, 1.55, .62 + .2*(b.y + .9)*step(b.y, -.9)));
  if (ban < r.x) r = vec2(ban, 3.);
  return r;
}
vec4 scene(vec3 ro, vec3 rd){
  float ph = P[0].x, night = clamp(1. - abs(ph - 1.), 0., 1.), dusk = clamp(ph - 1., 0., 1.);
  vec3 air = mix(mix(vec3(.62, .68, .72), vec3(.12, .16, .5), night), vec3(.95, .4, .36), dusk);
  vec3 lit = mix(mix(vec3(1., .96, .88), vec3(.42, .55, 1.), night), vec3(1., .62, .45), dusk);
  // a great disc behind the arena, brushed clouds across it
  float az = atan(rd.x, rd.z);
  float cl = vn(vec2(az*7. + uT*.03, rd.y*26.))*.6 + vn(vec2(az*21., rd.y*70. + uT*.06))*.4;
  vec2 m = vec2(az, rd.y - .34); m.x = mod(m.x + 3.14159, 6.28318) - 3.14159;
  float disc = 1. - smoothstep(.3, .315, length(m*vec2(1., 1.05)));
  vec3 sky = air*(.05 + .26*smoothstep(.42, .75, cl)) + mix(vec3(1., .3, .2), vec3(.85, .92, 1.), night)*disc*(.5 + .4*cl);
  sky += vec3(.8, .9, 1.)*night*step(.985, h2(floor(vec2(az*60., rd.y*60.))))*.8;
  float t = .2; vec2 h = vec2(0.); bool hit = false;
  for (int i = 0; i < 64; i++) {
    h = map(ro + rd*t);
    if (h.x < .003*t) { hit = true; break; }
    t += h.x*.86;
    if (t > 40.) break;
  }
  vec3 col = sky;
  vec3 p = ro + rd*t;
  if (!hit && rd.y < 0.) {
    // the lagoon round the floor takes the sky
    float tw = (-.7 - ro.y)/rd.y; vec3 w = ro + rd*tw;
    col = air*(.05 + .3*smoothstep(.55, .85, vn(vec2(w.x*.7 + uT*.3, w.z*2.4))))*exp(-tw*.03);
  }
  if (hit) {
    vec3 n = vec3(0.);
    for (int i = 0; i < 4; i++) { vec3 e = .5773*(2.*vec3(float(i == 0 || i == 3), float(i == 1 || i == 3), float(i == 2 || i == 3)) - 1.); n += e*map(p + e*.015).x; }
    n = normalize(n);
    vec3 L = normalize(vec3(-.5, .75, -.35));
    if (h.y < 1.5) {
      float r = length(p.xz), a = atan(p.z, p.x), px = .012*t + .03;
      float rings = 0.;
      rings = max(rings, smoothstep(px, 0., abs(r - 1.5)));
      rings = max(rings, smoothstep(px, 0., abs(r - 3.2)));
      rings = max(rings, smoothstep(px, 0., abs(r - 5.4)));
      rings = max(rings, smoothstep(px, 0., abs(r - 8.4)));
      float sp = abs(fract(a/6.28318*16.) - .5)*r*6.28318/16.;
      float spoke = smoothstep(px, 0., abs(sp - r*3.14159/16.))*step(1.5, r)*step(r, 5.4);
      // broken arcs of wet crimson
      float arc = 0.;
      for (int i = 0; i < 3; i++) { float f = float(i), rr = 2.4 + f*2.2; arc = max(arc, smoothstep(px*1.7, 0., abs(r - rr))*step(.42, vn(vec2(a*2.2 + f*9. + uT*.1*(f - 1.), f*3.)))); }
      vec3 stone = lit*mix(.17, .08, max(night, dusk*.6))*(.8 + .4*vn(p.xz*2.2));
      col = stone + vec3(.85, .7, .3)*max(rings, spoke)*.38 + vec3(1., .16, .14)*arc*(.75 + .3*night);
      // where the next blow lands
      float d = length(p.xz - P[1].xy);
      if (P[1].z > 0.) col = mix(col, vec3(1., .12, .1), max(smoothstep(.1 + px, 0., abs(d - P[1].z)), step(d, P[1].z*P[1].w)*.55));
      // soft shadows under the two of them
      col *= 1. - .6*exp(-dot(p.xz - P[0].yz, p.xz - P[0].yz)*1.1);
      col *= 1. - .6*exp(-dot(p.xz - P[2].xy, p.xz - P[2].xy)*2.6);
    } else if (h.y < 2.5) col = mix(vec3(.75, .72, .66), vec3(.95, .75, .35), step(6.1, p.y)*.6)*lit*(.14 + .75*max(0., dot(n, L)));
    else col = vec3(1., .13, .12)*(.35 + .5*max(0., abs(dot(n, L)))) ;
    col = mix(air*.12, col, exp(-t*.022));
  }
  col = mix(col, vec3(1., .3, .25)*.6, P[0].w*.35);
  return ink(col);
}`;

/** a field that remembers where it was cut. P0: machine x, z, cos, sin. P1: reel turn, hopper, speed, dust */
export const HARVEST = `
float crop(vec2 p){ vec2 u = p/48. + .5; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) return 0.; return texture2D(uMap, u).r; }
vec3 loc(vec3 p){ vec2 d = p.xz - P[0].xy; return vec3(d.x*P[0].z - d.y*P[0].w, p.y, d.x*P[0].w + d.y*P[0].z); }
vec2 mach(vec3 q){
  float hull = box(q - vec3(0., 1.55, -.5), vec3(1.05, .75, 1.9));
  hull = min(hull, box(q - vec3(0., 2.45, -1.1), vec3(.95, .3, 1.1)));
  vec2 r = vec2(hull, 3.);
  float cab = box(q - vec3(0., 2.7, .95), vec3(.75, .72, .62));
  if (cab < r.x) r = vec2(cab, 4.);
  vec3 w = vec3(abs(q.x) - 1.25, q.y - .85, q.z - .8);
  float wh = max(length(w.yz) - .85, abs(w.x) - .28);
  w = vec3(abs(q.x) - 1.1, q.y - .5, q.z + 1.9);
  wh = min(wh, max(length(w.yz) - .5, abs(w.x) - .2));
  if (wh < r.x) r = vec2(wh, 5.);
  float hd = box(q - vec3(0., .5, 2.6), vec3(2.9, .3, .4));
  float reel = max(length(vec2(q.y - 1.05, q.z - 3.05)) - .55, abs(q.x) - 2.8);
  if (hd < r.x) r = vec2(hd, 3.);
  if (reel < r.x) r = vec2(reel, 6.);
  float ch = cap(q, vec3(-1., 2.7, -.6), vec3(-3.1, 3.3, -.9), .17);
  if (ch < r.x) r = vec2(ch, 3.);
  return r;
}
vec2 map(vec3 p){
  float c = crop(p.xz), e = max(abs(p.x), abs(p.z));
  float sway = vn(p.xz*.35 + vec2(uT*1.1, uT*.4));
  float hh = c*(1.05 + .35*sway) + (e > 24. ? .12*vn(p.xz*2.) : .06);
  vec2 r = vec2((p.y - hh)*.62, 1.);
  vec3 q = loc(p);
  float bb = box(q - vec3(0., 1.6, .4), vec3(3.3, 2., 3.6));
  if (bb < .4) { vec2 m = mach(q); if (m.x < r.x) r = m; } else if (bb < r.x) r = vec2(bb, 0.);
  // a fence, a barn, two silos
  vec2 f = abs(p.xz);
  vec2 g = f.x > f.y ? vec2(f.x - 26., p.z) : vec2(f.y - 26., p.x);
  float fen = min(box(vec3(g.x, p.y - .7, mod(g.y, 3.) - 1.5), vec3(.12, .75, .12)), box(vec3(g.x, abs(p.y - .85) - .28, 0.), vec3(.06, .07, 1.)));
  if (fen < r.x) r = vec2(fen, 7.);
  vec3 b = p - vec3(-10., 0., 38.);
  float barn = box(b - vec3(0., 2.6, 0.), vec3(5., 2.6, 4.));
  float roof = max((abs(b.x)*3. + (b.y - 8.2)*5.4)/6.2, max(abs(b.z) - 4.3, 5.1 - b.y));
  if (barn < r.x) r = vec2(barn, 8.);
  if (roof < r.x) r = vec2(roof, 9.);
  vec3 s = vec3(abs(p.x - 4.) - 2.3, p.y - 4., p.z - 39.);
  float silo = min(cyl(s, 1.8, 4.), length(s - vec3(0., 4., 0.)) - 1.8);
  if (silo < r.x) r = vec2(silo, 9.);
  return r;
}
vec4 scene(vec3 ro, vec3 rd){
  vec3 L = normalize(vec3(.55, .5, -.35));
  float cl = vn(vec2(atan(rd.x, rd.z)*4. + uT*.015, rd.y*22.));
  vec3 sky = mix(vec3(.62, .75, .8), vec3(.3, .5, .9), clamp(rd.y*3., 0., 1.))*(.06 + .4*smoothstep(.5, .85, cl));
  float hill = .035 + .03*vn(vec2(atan(rd.x, rd.z)*6., 3.)) + .012*vn(vec2(atan(rd.x, rd.z)*40., 1.));
  if (rd.y < hill) sky = vec3(.2, .4, .16)*.4;
  float t = 1.; vec2 h = vec2(0.); bool hit = false;
  for (int i = 0; i < 84; i++) {
    h = map(ro + rd*t);
    if (h.x < .003*t) { hit = true; break; }
    t += h.x*.85;
    if (t > 90.) break;
  }
  vec3 col = sky;
  if (hit) {
    vec3 p = ro + rd*t, n = vec3(0.);
    for (int i = 0; i < 4; i++) { vec3 e = .5773*(2.*vec3(float(i == 0 || i == 3), float(i == 1 || i == 3), float(i == 2 || i == 3)) - 1.); n += e*map(p + e*.05).x; }
    n = normalize(n);
    float l = max(0., dot(n, L));
    vec3 q = loc(p);
    if (h.y < 1.5) {
      float c = crop(p.xz), e = max(abs(p.x), abs(p.z));
      if (e > 24.1) col = vec3(.3, .62, .2)*(.22 + .5*vn(p.xz*1.7))*(.5 + .5*l);
      else {
        float wave = vn(p.xz*.35 + vec2(uT*1.1, uT*.4));
        float ear = h2(floor(p.xz*vec2(3.1, 3.1)));
        vec3 ripe = vec3(1., .72, .2)*(.2 + .5*wave*wave + .5*ear*clamp(p.y, 0., 1.));
        float row = step(.5, fract(p.x*1.1))*.5 + .5;
        vec3 cut = vec3(.55, .36, .2)*(.12 + .24*row*(.5 + .5*h2(floor(p.xz*4.))));
        col = mix(cut, ripe, smoothstep(.15, .5, c));
      }
      vec2 m = p.xz - P[0].xy - vec2(-.9, .6);
      col *= 1. - .55*exp(-dot(m, m)*.16);
    } else if (h.y < 3.5) col = vec3(1., .2, .13)*(.3 + 1.5*l + .5*step(.86, fract(q.y*1.4)));
    else if (h.y < 4.5) col = vec3(.4, .85, 1.)*(.3 + .6*l);
    else if (h.y < 5.5) col = vec3(.5, .5, .46)*(.12 + .3*l + .35*step(.62, fract(atan(p.y, q.z)*2.)));
    else if (h.y < 6.5) { float a = atan(q.y - 1.05, q.z - 3.05) + P[1].x; col = vec3(1., .85, .3)*(.15 + .95*step(.6, fract(a/6.28318*6.))); }
    else if (h.y < 7.5) col = vec3(.7, .5, .32)*(.3 + .5*l);
    else if (h.y < 8.5) { col = vec3(.8, .2, .15)*(.2 + .6*l); col += vec3(.7)*step(abs(abs(p.x + 10.) - abs(p.y - 1.9)), .16)*step(abs(p.x + 10.), 1.9)*step(p.y, 3.8)*.6; }
    else col = vec3(.7, .72, .74)*(.2 + .6*l);
    col = mix(vec3(.6, .7, .68)*.24, col, exp(-t*.013));
  }
  return ink(col);
}`;

/** a lane in Kashi at night. P0: light of the last shot, hop, -, -. The lane has no end */
export const KASHI = `
float hz(float id, float s, float k){ return h1(id*2.31 + s*17.7 + k*5.1); }
vec2 map(vec3 p){
  vec2 r = vec2(p.y, 1.);
  float id = floor(p.z/8.), z = p.z - (id + .5)*8., s = sign(p.x), x = abs(p.x);
  float h = hz(id, s, 0.), back = 4.7 + 1.5*hz(id, s, 1.), H = 5. + 7.*h;
  float b = box(vec3(x - back - 3., p.y - H*.5, z), vec3(3., H*.5, 3.72));
  // floors stand out a little
  float led = box(vec3(x - back - 2.9, mod(p.y, 2.7) - 2.5, z), vec3(3.12, .09, 3.8));
  led = max(led, p.y - H);
  b = min(b, led);
  if (b < r.x) r = vec2(b, 2.);
  float k = hz(id, s, 2.);
  if (k > .52) {
    vec3 q = vec3(x - back + 1.05, p.y - 2.65 - (x - back + 1.05)*.32, z);
    float aw = max(box(q, vec3(1.15, .05, 2.7)), -1.);
    aw = min(aw, box(vec3(x - back + .8, p.y - .5, z), vec3(.6, .5, 2.4)));
    aw = min(aw, box(vec3(x - back + 2.05, p.y - 1.15, abs(z) - 2.6), vec3(.05, 1.15, .05)));
    if (aw < r.x) r = vec2(aw, 3.);
  } else {
    float sg = box(vec3(x - back + .5, p.y - 3.9, z - 1.4), vec3(.42, .95, .08));
    if (sg < r.x) r = vec2(sg, 4.);
  }
  float tr = mod(id, 5.);
  if (tr > 1.5 && tr < 2.5 && s > 0.) {
    vec3 q = vec3(p.x - 3.6, p.y, z);
    float w = cap(q, vec3(0.), vec3(.35, 3.9, .2), .34);
    w = min(w, cap(q, vec3(.35, 3.6, .2), vec3(-1.6, 5.6, 0.), .17));
    if (w < r.x) r = vec2(w, 5.);
    float lf = length(q - vec3(-.2, 6.4, 0.)) - 2.5 - .55*sin(q.x*2.6)*sin(q.y*2.9)*sin(q.z*2.7);
    if (lf*.7 < r.x) r = vec2(lf*.7, 6.);
  }
  return r;
}
vec3 neon(float k){ return k < .3 ? vec3(.2, .95, 1.) : k < .58 ? vec3(1., .55, .12) : k < .8 ? vec3(1., .22, .12) : vec3(.45, 1., .4); }
vec3 sky(vec3 rd){
  vec3 c = mix(vec3(.14, .16, .42), vec3(.05, .07, .22), clamp(rd.y*2.2, 0., 1.))*.75;
  float a = rd.x/max(.05, rd.z);
  c += vec3(.8, .85, 1.)*step(.988, h2(floor(vec2(a*70., rd.y*80.))))*.5;
  // temple spires at the end of the lane, a lamp on each
  float y = rd.y/max(.05, rd.z);
  for (int i = 0; i < 5; i++) {
    float f = float(i), cx = (f - 2.)*.115 + .02*sin(f*4.), top = .33 - .05*abs(f - 2.) + .03*sin(f*7.), w = .05 - .006*abs(f - 2.);
    float hh = clamp(1. - y/top, 0., 1.);
    float in1 = step(abs(a - cx), w*pow(hh, .55));
    if (in1 > .5) c = vec3(.95, .5, .2)*(.07 + .2*step(.55, fract(y*46.))*(1. - abs(a - cx)/w*.7));
    c += vec3(1., .62, .25)*.0009/(.0004 + (a - cx)*(a - cx) + (y - top)*(y - top));
  }
  return c;
}
vec4 scene(vec3 ro, vec3 rd){
  vec3 col = vec3(0.), mul = vec3(1.);
  float t = .05, far = 0.; vec2 h = vec2(0.);
  vec3 o = ro, d = rd; bool open = true; bool wet = false; float t0 = -1.;
  for (int i = 0; i < 118; i++) {
    h = map(o + d*t);
    bool hit = h.x < .0032*(t + far);
    bool gone = t > 70.;
    if (!hit && !gone) { t += h.x*.85; continue; }
    if (gone) { col += mul*sky(d); break; }
    vec3 p = o + d*t;
    if (t0 < 0.) t0 = t;
    float id = floor(p.z/8.), z = p.z - (id + .5)*8., s = sign(p.x), x = abs(p.x);
    float back = 4.7 + 1.5*hz(id, s, 1.), k = hz(id, s, 2.);
    float dist = far + t;
    float fog = exp(-dist*.026);
    vec3 flash = vec3(1., .75, .4)*P[0].x*2.2/(1. + dist*dist*.05);
    if (h.y < 1.5) {
      // wet stones: what they are, then what they mirror
      vec2 g = p.xz*vec2(1.05, .8); g.x += .5*floor(mod(g.y, 2.));
      vec2 c = fract(g); float gap = step(c.x, .06) + step(c.y, .07);
      float st = h2(floor(g));
      vec3 base = vec3(.34, .33, .4)*(.4 + .7*st)*(1. - .8*min(1., gap));
      vec3 l = vec3(.16, .18, .34) + flash;
      vec3 lamp = k > .52 ? vec3(1., .62, .25) : neon(hz(id, s, 3.));
      float w = back - x;
      l += lamp*1.5/(1. + w*w*.7 + z*z*.16);
      // clay lamps along both sides
      float dy = length(vec2(x - 3.5, mod(p.z, 2.6) - 1.3));
      l += vec3(1., .55, .15)*.12/(.02 + dy*dy);
      col += mul*mix(vec3(.1, .11, .26)*.5, base*l, fog);
      if (wet) break;
      wet = true;
      mul *= .4*(1. - .5*st)*pow(1. - max(0., -d.y), 2.)*fog;
      far = t; o = p + vec3(0., .02, 0.); d = reflect(d, normalize(vec3((st - .5)*.05, 1., (h2(floor(g) + 9.) - .5)*.05))); t = .06;
      continue;
    }
    if (h.y < 2.5) {
      bool side = abs(abs(z) - 3.72) < .12;
      vec2 g = vec2((side ? x : p.z)*.62, p.y/2.7), c = fract(g);
      float hc = hz(id, s, 4.);
      vec3 wall = hc < .3 ? vec3(.2, .55, .6) : hc < .55 ? vec3(.75, .28, .18) : hc < .8 ? vec3(.8, .68, .5) : vec3(.35, .38, .7);
      wall *= .55 + .5*vn(vec2(p.z + x, p.y)*1.7);
      float win = step(.24, c.x)*step(c.x, .74)*step(.3, c.y)*step(c.y, .78);
      float on = step(.5, h2(floor(g) + id*3. + s));
      vec3 l = vec3(.17, .19, .36) + flash + vec3(1., .55, .2)*.55*exp(-p.y*.55);
      if (k <= .52) { vec3 q = vec3(x - back + .5, p.y - 3.9, z - 1.4); l += neon(hz(id, s, 3.))*1.5/(1. + dot(q, q)*.6); }
      vec3 e = wall*l*(side ? .6 : 1.);
      e = mix(e, mix(vec3(.02), vec3(1., .74, .3)*.95, on), win);
      col += mul*mix(vec3(.1, .11, .26)*.6, e, fog);
    } else if (h.y < 3.5) {
      float str = step(.5, fract(z*1.1));
      vec3 cl = p.y > 1.8 ? mix(vec3(.9, .5, .15), vec3(.85, .8, .7), str)*.62 : vec3(1., .6, .2)*(.25 + .7*h2(floor(vec2(z*3., p.y*4.))));
      col += mul*mix(vec3(.1, .11, .26)*.5, cl + flash*.3, fog);
    } else if (h.y < 4.5) {
      vec2 g = vec2(x*7., p.y*4.);
      col += mul*neon(hz(id, s, 3.))*(.35 + .95*step(.42, h2(floor(g) + id)))*(.3 + fog)*(.82 + .18*sin(uT*31. + id*9.)*step(.8, hz(id, s, 6.)));
    } else if (h.y < 5.5) col += mul*mix(vec3(.1, .11, .26)*.5, vec3(.34, .22, .14)*(.6 + flash), fog);
    else col += mul*mix(vec3(.1, .11, .26)*.5, vec3(.16, .42, .16)*(.35 + .6*vn(p.xy*3. + p.z) + flash), fog);
    break;
  }
  // strings of bulbs from roof to roof
  for (int i = 0; i < 4; i++) {
    float zz = (floor(ro.z/8.) + 1. + float(i))*8., tz = (zz - ro.z)/rd.z;
    if (tz < 0. || (t0 > 0. && tz > t0)) continue;
    vec3 q = ro + rd*tz;
    if (abs(q.x) > 5.) continue;
    float y = 4.4 + .05*q.x*q.x, c = fract(q.x*1.1 + .5) - .5;
    float e = c*c/1.21 + (q.y - y)*(q.y - y);
    col += vec3(1., .72, .3)*.016/(.006 + e)*exp(-tz*.03);
  }
  return ink(col);
}`;

/** a yard in a gold wood. P0..P2: the dummies (x, z, tilt, flash). P3: ring of the last blow (x, z, radius, strength). P4: heroine x, z */
export const YARD = `
float dummy(vec3 p, vec4 d){
  vec3 q = p - vec3(d.x, 0., d.y);
  if (length(q.xz) > 1.7) return length(q.xz) - 1.4;
  float base = cyl(q - vec3(0., .1, 0.), .62, .1);
  float c = cos(d.z), s = sin(d.z);
  q.xy = vec2(c*q.x + s*q.y, -s*q.x + c*q.y);
  float b = cap(q, vec3(0., .2, 0.), vec3(0., .7, 0.), .12);
  b = min(b, cap(q, vec3(0., .85, 0.), vec3(0., 1.5, 0.), .33));
  b = min(b, length(q - vec3(0., 2.1, 0.)) - .27);
  b = min(b, cap(q, vec3(-.75, 1.45, 0.), vec3(.75, 1.45, 0.), .09));
  return min(b, base);
}
float grass(vec2 p){ float r = length(p); return smoothstep(7.4, 9.4, r)*(.25 + .75*vn(p*1.6)); }
vec2 map(vec3 p){
  float r = length(p.xz);
  vec2 m = vec2((p.y - grass(p.xz)*(.75 + .3*vn(p.xz*5. + uT*.8)))*.6, 1.);
  float kerb = length(vec2(r - 7.3, p.y)) - .2;
  if (kerb < m.x) m = vec2(kerb, 2.);
  for (int i = 0; i < 3; i++) { float d = dummy(p, P[i]); if (d < m.x) m = vec2(d, 3. + float(i)); }
  // trunks on the far side only, so nothing stands in the way
  for (int i = 0; i < 7; i++) {
    float f = float(i), a = -.62 + f*.47 + .1*sin(f*5.), R = 10.6 + 2.3*h1(f + 3.);
    vec2 c = vec2(cos(a), sin(a))*R;
    float w = .42 + .4*h1(f + 8.);
    vec3 q = p - vec3(c.x + .25*sin(p.y*.4 + f), 0., c.y);
    float tr = length(q.xz) - w - .5*exp(-p.y*1.5) - .06*sin(atan(q.z, q.x)*7. + p.y);
    if (tr*.8 < m.x) m = vec2(tr*.8, 6.);
  }
  return m;
}
vec4 scene(vec3 ro, vec3 rd){
  float t = 5.; vec2 h = vec2(0.); bool hit = false;
  for (int i = 0; i < 78; i++) {
    h = map(ro + rd*t);
    if (h.x < .0025*t) { hit = true; break; }
    t += h.x*.88;
    if (t > 42.) break;
  }
  vec3 col = vec3(.05, .16, .17)*.35;
  vec3 L = normalize(vec3(-.35, .8, .42));
  if (hit) {
    vec3 p = ro + rd*t, n = vec3(0.);
    for (int i = 0; i < 4; i++) { vec3 e = .5773*(2.*vec3(float(i == 0 || i == 3), float(i == 1 || i == 3), float(i == 2 || i == 3)) - 1.); n += e*map(p + e*.02).x; }
    n = normalize(n);
    float r = length(p.xz);
    float pool = exp(-dot(p.xz - vec2(-.6, .8), p.xz - vec2(-.6, .8))*.045);
    float l = max(0., dot(n, L));
    vec3 light = vec3(1., .68, .32)*(l*(.18 + 1.5*pool)) + vec3(.1, .2, .26)*.5;
    vec3 base;
    if (h.y < 1.5) {
      if (r < 7.2) {
        // stones laid in rings
        float ri = floor(r/1.15), nS = max(1., floor(ri*6.) + 1.);
        float a = atan(p.z, p.x)/6.28318 + h1(ri)*1.;
        float s = fract(a*nS), rr = fract(r/1.15);
        float gw = .05/max(.3, r)*nS*.45;
        float gap = 1. - step(.07, rr)*step(rr, .95)*step(gw, s);
        float st = h2(vec2(floor(a*nS), ri));
        base = vec3(.75, .56, .36)*(.45 + .75*st)*(.75 + .5*vn(p.xz*5.))*(1. - .82*gap);
        base = mix(base, vec3(1., .6, .15), step(.86, vn(p.xz*3.3 + 7.))*.6);
      } else base = mix(vec3(.4, .24, .08), vec3(1., .7, .25), clamp(p.y*1.3, 0., 1.))*(.4 + .8*vn(p.xz*vec2(7., 7.)));
      for (int i = 0; i < 3; i++) base *= 1. - .6*exp(-dot(p.xz - P[i].xy - vec2(.35, -.3), p.xz - P[i].xy - vec2(.35, -.3))*2.);
      base *= 1. - .6*exp(-dot(p.xz - P[4].xy, p.xz - P[4].xy)*3.);
      float w = abs(length(p.xz - P[3].xy) - P[3].z);
      light += vec3(1., .75, .35)*P[3].w*2.6*exp(-w*w*9.);
    } else if (h.y < 2.5) base = vec3(.6, .46, .32);
    else if (h.y < 5.5) { vec4 d = h.y < 3.5 ? P[0] : h.y < 4.5 ? P[1] : P[2]; base = mix(vec3(.95, .42, .2), vec3(1., .92, .78), step(.5, fract(p.y*2.6))) + d.w*1.4; light = light*.95 + .12; }
    else { base = vec3(.3, .18, .1)*(.6 + .8*step(.5, fract(atan(p.z, p.x)*24. + p.y*.4))); light *= exp(-max(0., p.y - 3.)*.25); light += vec3(.5, .75, .7)*pow(1. - abs(dot(n, rd)), 2.); }
    col = base*light;
    col = mix(vec3(.06, .2, .2)*.3, col, exp(-max(0., t - 9.)*.06));
  }
  // one soft beam through the canopy
  vec3 A = vec3(-.6, 0., .8), D = normalize(vec3(-.3, 1., .5)), w0 = ro - A;
  float b = dot(rd, D), d0 = dot(rd, w0), e0 = dot(D, w0), den = 1. - b*b;
  float s1 = (b*e0 - d0)/den, s2 = (e0 - b*d0)/den;
  if (s2 > 0. && s1 < t + 2.) { float dd = length(w0 + rd*s1 - D*s2); col += vec3(1., .72, .36)*.24*exp(-dd*dd*.42)*(.75 + .4*vn(vec2(dd*4., s2*.6 - uT*.25)))*smoothstep(0., 1.5, s2); }
  return ink(col);
}`;
