/* view3d.js — 3D models in the Project section.
   assets/wasm/m3dview.wasm (Rust) decodes the mesh, drives the camera and picks points;
   this file owns the canvas, the pointer events and the WebGL2 calls.
   Opening a project shows its model twice, turned together: as a render (materials, sun, shadow) and
   as in the DWG (drawn colours, edges). Nothing is downloaded before that. One project is open at a time. */
(function () {
  'use strict';
  var WASM = 'assets/wasm/m3dview.wasm?v=2', SHADOW = 2048, open = null;
  var SKY = [0.79, 0.85, 0.91], CAD = [0.129, 0.157, 0.188];

  var MESH_VS = '#version 300 es\nprecision highp float;\n' +
    'layout(location=0) in vec3 p; layout(location=1) in vec2 o;\n' +
    'uniform mat4 mvp, sun; uniform vec3 org; uniform float k; out vec3 w, n; out vec4 s;\n' +
    'void main(){ w = p*k + org; vec3 v = vec3(o, 1.-abs(o.x)-abs(o.y));\n' +
    ' if (v.z < 0.) v.xy = (1.-abs(v.yx))*vec2(v.x<0.?-1.:1., v.y<0.?-1.:1.);\n' +
    ' n = v; s = sun*vec4(w,1.); gl_Position = mvp*vec4(w,1.); }';
  var GROUND_VS = '#version 300 es\nprecision highp float;\n' +
    'uniform mat4 mvp, sun; uniform float rad; out vec3 w, n; out vec4 s;\n' +
    'void main(){ w = vec3((vec2(gl_VertexID&1, gl_VertexID>>1)*2.-1.)*rad*7., 0.);\n' +
    ' n = vec3(0,0,1); s = sun*vec4(w,1.); gl_Position = mvp*vec4(w,1.); }';
  var FS = '#version 300 es\nprecision highp float; precision highp sampler2DShadow;\n' +
    'in vec3 w, n; in vec4 s; out vec4 c;\n' +
    'uniform vec3 rgb, eye, dir, sky; uniform float rad; uniform bool ground, cad; uniform sampler2DShadow map;\n' +
    'void main(){ vec3 v = normalize(eye-w), m = normalize(n); if (dot(m,v) < 0.) m = -m;\n' +
    ' if (cad) { c = vec4(rgb*(.42+.58*max(dot(m, normalize(v+vec3(0,0,.6))), 0.)), 1.); return; }\n' +
    ' float l = max(dot(m,dir), 0.), q = 0.; vec3 t = s.xyz*.5+.5; t.z -= .0006 + .0015*(1.-l);\n' +
    ' if (l > 0. && all(greaterThan(t.xy,vec2(0))) && all(lessThan(t.xy,vec2(1)))) { for (int i=0;i<9;i++) q += texture(map, t+vec3(vec2(i%3-1,i/3-1)/' + SHADOW + '.,0.)); q /= 9.; } else q = 1.;\n' +
    ' vec3 a = pow(rgb, vec3(2.2)), hemi = mix(vec3(.30,.28,.26), vec3(.50,.56,.64), m.z*.5+.5);\n' +
    ' vec3 h = normalize(v+dir); float g = ground ? 0. : pow(max(dot(m,h),0.), 40.)*.16;\n' +
    ' vec3 r = a*(hemi + vec3(1.02,.97,.88)*l*q) + g*q;\n' +
    ' r = pow(r/(1.+max(r-.75,0.)*.6), vec3(1./2.2));\n' +
    ' if (ground) r = mix(r, sky, smoothstep(1.2, 6., length(w.xy)/rad));\n' +
    ' c = vec4(r,1.); }';
  var LINE_FS = '#version 300 es\nprecision highp float; uniform vec3 rgb; out vec4 c; void main(){ c = vec4(rgb,1.); }';
  var DEPTH_FS = '#version 300 es\nprecision highp float; void main(){}';

  function say(vi, en) { return document.documentElement.lang === 'vi' ? vi : en; }

  function program(gl, vs, fs) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (x) {
      var s = gl.createShader(x[0]); gl.shaderSource(s, x[1]); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    var u = {};
    for (var i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      var name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name);
    }
    return { p: p, u: u };
  }

  function fetchBytes(url, unzip) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return (unzip ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))) : r).arrayBuffer();
    });
  }

  function Viewer(box) {
    var self = this, d = box.dataset, stage = box.querySelector('.v3d-stage'), msg = box.querySelector('.v3d-msg');
    var canvas = document.createElement('canvas');
    canvas.tabIndex = 0; canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', box.closest('.project').querySelector('summary').textContent + ': ' + say('mô hình 3D', '3D model'));
    stage.querySelector('.v3d-view').prepend(canvas);
    this.box = box; this.canvas = canvas; this.dead = false; this.off = new AbortController();
    msg.hidden = false; msg.textContent = say('Đang tải mô hình…', 'Loading the model…');
    stage.hidden = false;
    var gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.gl = gl;
    if (!gl || !window.WebAssembly || !window.DecompressionStream) {
      msg.textContent = say('Trình duyệt này chưa hỗ trợ xem 3D (cần WebGL 2 và WebAssembly).', 'This browser cannot show the 3D model (WebGL 2 and WebAssembly are needed).');
      return;
    }
    Promise.all([fetchBytes(WASM), fetchBytes(d.model, true)]).then(function (b) {
      return WebAssembly.instantiate(b[0]).then(function (m) {
        if (self.dead) return;
        self.start(m.instance.exports, new Uint8Array(b[1]));
        msg.hidden = true;
      });
    }).catch(function (e) {
      if (self.dead) return;
      console.error('view3d', e);
      msg.hidden = false; msg.textContent = say('Không tải được mô hình. Hãy đóng rồi mở lại dự án.', 'The model could not be loaded. Close the project and open it again.');
    });
  }

  Viewer.prototype.start = function (x, bytes) {
    var d = this.box.dataset, gl = this.gl, at = x.alloc(bytes.length);
    new Uint8Array(x.memory.buffer).set(bytes, at);
    var v = x.load(at, bytes.length, +d.ground, +d.az, +d.el);
    if (!v) throw new Error('bad model file');
    this.x = x; this.v = v;
    var mem = x.memory.buffer;
    this.mesh = program(gl, MESH_VS, FS); this.ground = program(gl, GROUND_VS, FS); this.depth = program(gl, MESH_VS, DEPTH_FS); this.line = program(gl, MESH_VS, LINE_FS);
    this.vao = gl.createVertexArray(); this.none = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(mem, x.verts(v), x.verts_len(v)), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, false, 8, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.BYTE, true, 8, 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mem, x.index(v), x.index_len(v)), gl.STATIC_DRAW);
    var vb = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
    this.wire = gl.createVertexArray(); gl.bindVertexArray(this.wire); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, false, 8, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mem, x.edges(v), x.edges_len(v)), gl.STATIC_DRAW);
    this.parts = [];
    for (var i = 0, p = new DataView(mem, x.parts(v), x.parts_len(v) * 44); i < p.byteLength; i += 44) {
      var f = [4, 8, 12, 16, 20, 24].map(function (o) { return p.getFloat32(i + o, true); }), n = [28, 32, 36, 40].map(function (o) { return p.getUint32(i + o, true); });
      // drawn colours: black would vanish on the dark CAD background; edges are darker than a light part, lighter than a dark one
      var d2 = f.slice(3).map(function (c) { return Math.max(c, 0.16); }), dark = 0.3 * d2[0] + 0.6 * d2[1] + 0.1 * d2[2] < 0.3;
      this.parts.push({ g: p.getUint32(i, true), c: f.slice(0, 3), d: d2, e: d2.map(function (c) { return dark ? c * 0.6 + 0.3 : c * 0.35; }), at: n[0] * 4, n: n[1], eat: n[2] * 4, en: n[3] });
    }
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR); });
    [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (f) { gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE); });
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.enable(gl.DEPTH_TEST);
    this.groups(); this.size(); x.home(v); this.events(); this.draw();
  };

  Viewer.prototype.groups = function () {
    var self = this;
    this.shown = {};
    this.box.querySelectorAll('[data-group]').forEach(function (c) {
      c.dataset.group.split(' ').forEach(function (g) { self.shown[g] = c.checked; self.x.show(self.v, +g, c.checked ? 1 : 0); });
    });
    this.stale = true; // shadows
  };

  Viewer.prototype.size = function () {
    var c = this.canvas, r = Math.min(window.devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    c.width = Math.round(w * r); c.height = Math.round(h * r);
    this.cols = w >= 620 || w > h * 1.3; // side by side, or one above the other
    this.box.querySelector('.v3d-view').classList.toggle('cols', this.cols);
    this.w = this.cols ? w / 2 : w; this.h = this.cols ? h : h / 2;
    this.x.resize(this.v, this.w, this.h);
  };

  Viewer.prototype.ask = function () {
    var self = this;
    if (!this.wait) this.wait = requestAnimationFrame(function () { self.wait = 0; if (!self.dead) self.draw(); });
  };

  Viewer.prototype.drawParts = function (set, look) {
    var gl = this.gl, shown = this.shown, wire = look === 'e';
    gl.bindVertexArray(wire ? this.wire : this.vao);
    this.parts.forEach(function (p) {
      if (shown[p.g] === false) return;
      if (set) gl.uniform3fv(set, p[look]);
      if (wire) gl.drawElements(gl.LINES, p.en, gl.UNSIGNED_INT, p.eat);
      else gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_INT, p.at);
    });
  };

  Viewer.prototype.draw = function () {
    var gl = this.gl, f = new Float32Array(this.x.memory.buffer, this.x.frame(this.v), 40);
    var mvp = f.subarray(0, 16), sun = f.subarray(16, 32), eye = f.subarray(32, 35), org = f.subarray(36, 39), rad = f[39];
    var len = Math.hypot(sun[2], sun[6], sun[10]), dir = [-sun[2] / len, -sun[6] / len, -sun[10] / len], u;
    if (this.stale) {
      this.stale = false;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, SHADOW, SHADOW); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.depth.p); u = this.depth.u;
      gl.uniformMatrix4fv(u.mvp, false, sun); gl.uniform3fv(u.org, org); gl.uniform1f(u.k, f[35]);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
      this.drawParts(null, 'c');
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.SCISSOR_TEST);
    var W = this.canvas.width, H = this.canvas.height, cols = this.cols, w = cols ? W >> 1 : W, h = cols ? H : H >> 1;
    function pane(x, y, back) { gl.viewport(x, y, w, h); gl.scissor(x, y, W - x, H - y); gl.clearColor(back[0], back[1], back[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
    // DWG on the right or below, render on the left or above
    if (cols) pane(0, 0, SKY); else pane(0, H - h, SKY);
    [this.mesh, this.ground].forEach(function (q) {
      gl.useProgram(q.p); u = q.u;
      gl.uniformMatrix4fv(u.mvp, false, mvp); gl.uniformMatrix4fv(u.sun, false, sun);
      gl.uniform3fv(u.eye, eye); gl.uniform3fv(u.dir, dir); gl.uniform3fv(u.sky, SKY); gl.uniform1f(u.rad, rad);
      if (q === this.mesh) { gl.uniform3fv(u.org, org); gl.uniform1f(u.k, f[35]); gl.uniform1i(u.ground, 0); gl.uniform1i(u.cad, 0); this.drawParts(u.rgb, 'c'); }
      else { gl.uniform1i(u.ground, 1); gl.uniform3f(u.rgb, 0.60, 0.585, 0.54); gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    }, this);
    if (cols) pane(w, 0, CAD); else { gl.viewport(0, 0, w, h); gl.scissor(0, 0, w, h); gl.clearColor(CAD[0], CAD[1], CAD[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
    gl.useProgram(this.mesh.p); gl.uniform1i(this.mesh.u.cad, 1);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
    this.drawParts(this.mesh.u.rgb, 'd');
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.useProgram(this.line.p); u = this.line.u;
    gl.uniformMatrix4fv(u.mvp, false, mvp); gl.uniform3fv(u.org, org); gl.uniform1f(u.k, f[35]);
    gl.enable(gl.BLEND); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); gl.blendColor(0, 0, 0, 0.5); // dense fins must not turn black
    this.drawParts(u.rgb, 'e');
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
  };

  Viewer.prototype.events = function () {
    var self = this, c = this.canvas, x = this.x, v = this.v, on = { signal: this.off.signal }, pts = new Map(), last = null, tap = null;
    function pos(e) { var r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function two() { var p = Array.from(pts.values()); return [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2, Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1])]; }
    function inPane(p) { return self.cols ? [p[0] >= self.w ? p[0] - self.w : p[0], p[1]] : [p[0], p[1] >= self.h ? p[1] - self.h : p[1]]; }
    function focusAt(p) { p = inPane(p); x.focus(v, p[0], p[1]); self.ask(); }

    c.addEventListener('pointerdown', function (e) {
      c.focus({ preventScroll: true }); try { c.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ }
      pts.set(e.pointerId, pos(e)); last = pts.size === 2 ? two() : null;
      if (e.button === 1) e.preventDefault();
    }, on);
    c.addEventListener('pointermove', function (e) {
      var a = pts.get(e.pointerId); if (!a) return;
      var b = pos(e); pts.set(e.pointerId, b);
      if (pts.size === 1) {
        if (e.buttons & 6 || e.shiftKey || e.ctrlKey) x.pan(v, b[0] - a[0], b[1] - a[1]); else x.orbit(v, b[0] - a[0], b[1] - a[1]);
      } else if (pts.size === 2 && last) {
        var m = two(); x.pan(v, m[0] - last[0], m[1] - last[1]); var q = inPane(m); x.zoom(v, last[2] / Math.max(m[2], 1), q[0], q[1]); last = m;
      }
      self.ask();
    }, on);
    ['pointerup', 'pointercancel'].forEach(function (n) {
      c.addEventListener(n, function (e) {
        var p = pts.get(e.pointerId); pts.delete(e.pointerId); last = null;
        if (e.pointerType !== 'touch' || n !== 'pointerup' || !p || pts.size) { tap = null; return; }
        var t = performance.now();
        if (tap && t - tap[2] < 320 && Math.hypot(p[0] - tap[0], p[1] - tap[1]) < 24) { focusAt(p); tap = null; } else tap = [p[0], p[1], t];
      }, on);
    });
    c.addEventListener('dblclick', function (e) { if (e.pointerType !== 'touch' && !tap) focusAt(pos(e)); }, on);
    c.addEventListener('contextmenu', function (e) { e.preventDefault(); }, on);
    c.addEventListener('wheel', function (e) { // the page keeps scrolling unless the model was clicked
      if (document.activeElement !== c) return;
      e.preventDefault(); var p = inPane(pos(e)), dy = e.deltaY * (e.deltaMode === 1 ? 32 : 1);
      x.zoom(v, Math.exp(Math.max(-240, Math.min(240, dy)) * 0.0015), p[0], p[1]); self.ask();
    }, { signal: this.off.signal, passive: false });
    c.addEventListener('keydown', function (e) {
      var k = { ArrowLeft: [30, 0], ArrowRight: [-30, 0], ArrowUp: [0, 30], ArrowDown: [0, -30] }[e.key], w = self.w / 2, h = self.h / 2;
      if (k) (e.shiftKey ? x.pan : x.orbit)(v, k[0], k[1]);
      else if (e.key === '+' || e.key === '=') x.zoom(v, 0.85, w, h);
      else if (e.key === '-') x.zoom(v, 1.18, w, h);
      else return;
      e.preventDefault(); self.ask();
    }, on);
    c.addEventListener('webglcontextlost', function () { if (!self.dead) self.box.closest('.project').open = false; }, on);
    this.box.addEventListener('change', function () { self.groups(); self.ask(); }, on);
    this.watch = new ResizeObserver(function () { self.size(); self.draw(); });
    this.watch.observe(c);
  };

  Viewer.prototype.end = function () {
    this.dead = true; this.off.abort(); cancelAnimationFrame(this.wait);
    if (this.watch) this.watch.disconnect();
    fill(this.box.querySelector('.v3d-stage'), false);
    var lose = this.gl && this.gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    this.canvas.remove(); this.x = null;
    this.box.querySelector('.v3d-stage').hidden = true;
  };

  // Fill the window. A popover sits above the whole page, and unlike requestFullscreen it also works on iPhone.
  function fill(stage, on) {
    if (on === stage.classList.contains('full')) return;
    stage.classList.toggle('full', on);
    document.documentElement.classList.toggle('v3d-lock', on);
    if (!stage.showPopover) return;
    if (on) { stage.setAttribute('popover', 'manual'); stage.showPopover(); }
    else { stage.hidePopover(); stage.removeAttribute('popover'); }
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && open) fill(open.box.querySelector('.v3d-stage'), false);
  });

  function close() { if (open) { var o = open; open = null; o.end(); } }

  document.querySelectorAll('.v3d').forEach(function (box) {
    var project = box.closest('.project');
    project.addEventListener('toggle', function () {
      if (!project.open) { if (open && open.box === box) close(); return; }
      close();
      document.querySelectorAll('.project[open]').forEach(function (p) { if (p !== project) p.open = false; });
      open = new Viewer(box);
      var top = project.getBoundingClientRect().top; // a project closed above moves this one out of sight
      if (top < 60 || top > window.innerHeight * 0.6) project.scrollIntoView();
    });
    box.querySelectorAll('[data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var a = b.dataset.act, stage = box.querySelector('.v3d-stage');
        if (a === 'full') fill(stage, !stage.classList.contains('full'));
        else if (open && open.x) { open.x[a](open.v); open.ask(); }
      });
    });
  });
})();
