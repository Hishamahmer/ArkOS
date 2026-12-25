/* The studio's own kit: motion, for any subject. One paused GSAP timeline for the whole film, built from the attributes
   on the page's own elements (guides/open.md lists them). Every time is in FRAMES at 30 a second, counted from the first
   frame of the scene the element sits in. tools/open_build.py writes the boxes, the clips and the captions. */
(function () {
  "use strict";
  var FPS = 30;
  function F(n) { return n / FPS; }
  function nums(s) { return (s || "").trim().split(/\s+/); }

  gsap.registerPlugin(CustomEase);
  CustomEase.create("szIn", "0,0,0.3,1");        // an arrival: full speed at once, a long settle (AE: out 0%, in 70%)
  CustomEase.create("szPush", "0.2,0,0,1");      // the push: fastest after about an eighth, then a long settle (AE: out 20%, in 100%)
  CustomEase.create("szSwing", "0.45,0,0.55,1"); // slow, fast, slow
  CustomEase.create("szScroll", "0.60,0,0.30,1"); // a page scrolled a whole screen; use it with data-move

  function grow(r, n) {                          // the way out: each frame r times as far as the one before
    if (Math.abs(r - 1) < 0.001) return function (p) { return p; };
    var d = Math.pow(r, n) - 1;
    return function (p) { return (Math.pow(r, p * n) - 1) / d; };
  }
  function settle(r, n) {                        // a word finding its place: each frame's step r times the one before (r < 1)
    if (Math.abs(r - 1) < 0.001) return function (p) { return p; };
    var d = 1 - Math.pow(r, n);
    return function (p) { return (1 - Math.pow(r, p * n)) / d; };
  }
  var DIR = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0], none: [0, 0] };
  var TIGHT = { "O Heavy": -0.028, "O Cond": -0.03, "O Sans": -0.066, "O Serif": -0.055, "O Type": -0.045, "O Hand": -0.01 };     // em: closer than this and the kit's letters touch
  function clock(v, form) {                      // seconds as a clock writes them: "m:ss", "mm:ss", "h:mm:ss" or "h:mm"
    var s = Math.max(0, Math.round(v)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, two = function (n) { return (n < 10 ? "0" : "") + n; };
    return form === "h:mm:ss" ? h + ":" + two(m) + ":" + two(s % 60) : form === "h:mm" ? h + ":" + two(m) : (form === "m:ss" ? Math.floor(s / 60) : two(Math.floor(s / 60))) + ":" + two(s % 60);
  }

  /* A thing has ONE size, ONE place and ONE turn. Two of its moves that want the same one at once would fight, and it would jump when the first of them ends.
     The builder finds those things (data-adds): each of their moves then has a record of its own, and what the thing shows is all of them together: sizes multiply, places and turns add up. */
  var KIND = { scale: "size", scaleX: "size", scaleY: "size", x: "place", y: "place", rotation: "turn" };
  function rest(el) {                                                // how it stands in the page: the turn, the size and the place that its own style gives it
    if (!el._rest) {
      el._rest = {};
      ["rotation", "scaleX", "scaleY", "x", "y"].forEach(function (p) { el._rest[p] = parseFloat(gsap.getProperty(el, p)) || 0; });
    }
    return el._rest;
  }
  function look(el) {                                                // the filter that its own style gives it (its shadow, its brightness): a blur comes on top of that
    if (el._look === undefined) { var f = getComputedStyle(el).filter; el._look = f && f !== "none" ? " " + f : ""; }
    return el._look;
  }
  function record(el, name) {                                        // what one move does to the thing just now; GSAP moves its `hand` instead of the thing
    var all = el._adds, m;
    if (!all) {
      var r = rest(el), put = {};
      ["x", "y"].forEach(function (p) { put[p] = gsap.quickSetter(el, p, "px"); });
      put.rotation = gsap.quickSetter(el, "rotation", "deg");
      ["scaleX", "scaleY"].forEach(function (p) { put[p] = gsap.quickSetter(el, p); });
      all = el._adds = { moves: {}, write: function () {
        var sx = r.scaleX, sy = r.scaleY, x = r.x, y = r.y, turn = r.rotation, k, j, q, box, o, dx, dy, c, s;
        for (k in all.moves) { q = all.moves[k]; sx *= q.scale * q.scaleX; sy *= q.scale * q.scaleY; x += q.x; y += q.y; turn += q.rotation; }
        c = Math.cos(turn * Math.PI / 180); s = Math.sin(turn * Math.PI / 180);
        for (k in all.moves) {                                       // it swells from its foot, or grows from its end, wherever the thing's own turning point lies
          q = all.moves[k];
          if (!q.from || (q.scaleX === 1 && q.scaleY === 1)) continue;
          if (!box) {
            box = el.ownerSVGElement ? el.getBBox() : { width: el.offsetWidth, height: el.offsetHeight };
            o = el.ownerSVGElement ? [box.width / 2, box.height / 2] : getComputedStyle(el).transformOrigin.split(" ").map(parseFloat);
          }
          dx = (box.width * q.from[0] / 100 - o[0]) * (1 - q.scaleX) * r.scaleX; dy = (box.height * q.from[1] / 100 - o[1]) * (1 - q.scaleY) * r.scaleY;
          for (j in all.moves) if (j !== k) { dx *= all.moves[j].scale * all.moves[j].scaleX; dy *= all.moves[j].scale * all.moves[j].scaleY; }
          x += dx * c - dy * s; y += dx * s + dy * c;
        }
        put.x(x); put.y(y); put.rotation(turn); put.scaleX(sx); put.scaleY(sy);
      } };
    }
    m = all.moves[name];
    if (!m) {
      m = all.moves[name] = { scale: 1, scaleX: 1, scaleY: 1, x: 0, y: 0, rotation: 0, from: null };
      m.hand = { closest: function (s) { return el.closest(s); } };
      Object.keys(KIND).forEach(function (p) {
        Object.defineProperty(m.hand, p, { enumerable: true, get: function () { return m[p]; }, set: function (v) { m[p] = v; all.write(); } });
      });
    }
    return m;
  }
  function go(tl, el, name, from, to, when) {                        // one of a thing's moves: tl.fromTo (without `from`: tl.set), counted from how the thing stands in the page
    var adds = el.hasAttribute("data-adds"), r = rest(el), own = [from && {}, {}], kept = [from && {}, {}], point = null, m;
    [from, to].forEach(function (vars, i) {
      for (var k in vars || {}) {
        if (k === "transformOrigin") point = vars[k];
        else if (KIND[k] && adds) kept[i][k] = vars[k];
        else if (k === "scale") { own[i].scaleX = vars[k] * r.scaleX; own[i].scaleY = vars[k] * r.scaleY; }
        else if (KIND[k]) own[i][k] = KIND[k] === "size" ? vars[k] * r[k] : vars[k] + r[k];
        else { own[i][k] = vars[k]; if (/^(duration|ease|immediateRender)$/.test(k)) kept[i][k] = vars[k]; }
      }
    });
    if (adds) {
      m = record(el, name);
      if (point) m.from = point.split(" ").map(parseFloat);
      if (from) tl.fromTo(m.hand, kept[0], kept[1], when); else tl.set(m.hand, kept[1], when);
      return;
    }
    if (point) { own[1].transformOrigin = point; if (from) own[0].transformOrigin = point; }
    if (from) tl.fromTo(el, own[0], own[1], when); else tl.set(el, own[1], when);
  }

  function splitWords(el) {
    // every word becomes a span.sz-w; a word inside <b>, <i> or <span class> keeps that wrapper
    var out = [];
    function wrap(text, proto) {
      var frag = document.createDocumentFragment();
      text.split(/(\s+)/).forEach(function (piece) {
        if (!piece) return;
        if (/^\s+$/.test(piece)) { frag.appendChild(document.createTextNode(" ")); return; }
        var w = document.createElement("span");
        w.className = "sz-w";
        if (proto) { var inner = proto.cloneNode(false); inner.textContent = piece; w.appendChild(inner); }
        else w.textContent = piece;
        frag.appendChild(w);
        out.push(w);
      });
      return frag;
    }
    Array.prototype.slice.call(el.childNodes).forEach(function (node) {
      if (node.nodeType === 3) el.replaceChild(wrap(node.nodeValue, null), node);
      else if (node.nodeType === 1 && node.tagName !== "BR") el.replaceChild(wrap(node.textContent, node), node);
    });
    return out;
  }

  function splitLetters(el) {
    // every letter becomes a box of its own, held together word by word
    var word = null, out = [], text = el.textContent;
    el.textContent = "";
    text.split("").forEach(function (ch) {
      if (/\s/.test(ch)) { word = null; el.appendChild(document.createTextNode(ch)); return; }
      if (!word) { word = document.createElement("span"); word.style.cssText = "display:inline-block;white-space:nowrap"; el.appendChild(word); }
      var s = document.createElement("span");
      s.style.display = "inline-block";                          // HyperFrames' motion blur loses plain inline letters while anything round them moves
      s.textContent = ch;
      word.appendChild(s);
      out.push(s);
    });
    return out;
  }

  function bars(el) {
    var code = el.getAttribute("data-code") || "sz", h = 2166136261;
    for (var i = 0; i < code.length; i++) { h ^= code.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    var n = parseInt(el.getAttribute("data-bars") || "34", 10), html = "";
    for (var k = 0; k < n; k++) {
      h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
      var w = 2 + (h >>> 29) % 4 * 2, gap = 2 + (h >>> 24) % 3 * 2;
      html += '<i style="width:' + w + "px;margin-right:" + gap + 'px"></i>';
    }
    el.innerHTML = html;
  }

  function build(id) {
    var tl = gsap.timeline({ paused: true });
    var root = document.getElementById("root");
    var W = parseFloat(root.getAttribute("data-width")), H = parseFloat(root.getAttribute("data-height"));
    Array.prototype.forEach.call(document.querySelectorAll(".sz-bars"), bars);

    // data-lit="assets/art/p/wall.jpg": the light of the photograph behind it goes on over a thing. The builder has put that light into the thing's box;
    // here it is laid exactly where it falls in the photograph, however the thing is placed or turned (style rotate)
    Array.prototype.forEach.call(document.querySelectorAll("[data-lit]"), function (el) {
      var sc = el.closest(".sz-scene"), im = el.querySelector(":scope > .o-lit > img"), turn = el.style.rotate;
      if (!sc || !im) return;
      el.style.rotate = "none";
      var a = el.getBoundingClientRect(), b = sc.getBoundingClientRect(), left = b.left - a.left - W * 0.06, top = b.top - a.top - H * 0.06;
      el.style.rotate = turn;
      im.style.cssText = "left:" + left + "px;top:" + top + "px;width:" + W * 1.12 + "px;height:" + H * 1.12 + "px;" +
        (turn && turn !== "none" ? "transform-origin:" + (a.width / 2 - left) + "px " + (a.height / 2 - top) + "px;rotate:calc(-1 * " + turn + ");" : "");
    });

    // letters never run into each other. Every font has its own closest distance (in em): -.055 is right for O Sans and far too tight for O Heavy, which is
    // drawn tight already; and a smaller word inside a large line inherits the large line's distance in px
    Array.prototype.forEach.call(root.querySelectorAll(".sz-scene *, .sz-over *"), function (el) {
      if (el.namespaceURI !== "http://www.w3.org/1999/xhtml" || !Array.prototype.some.call(el.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim().length > 1; })) return;
      var cs = getComputedStyle(el), least = TIGHT[cs.fontFamily.split(",")[0].replace(/["']/g, "").trim()] || -0.05;
      if ((parseFloat(cs.letterSpacing) || 0) < (least - 0.0005) * parseFloat(cs.fontSize)) el.style.letterSpacing = least + "em";
    });

    // a photograph that travels (data-move on it or on its layer) reaches further on the side it comes from, so that its edge never enters the picture.
    // More than .4 of the frame is no travelling any more: there it leaves
    Array.prototype.forEach.call(document.querySelectorAll("img.o-photo:not(.pan)"), function (im) {
      var box = im.offsetParent, s = im.style, to = [0, 0, 0, 0];                                             // top, right, bottom, left
      if (!box || s.left || s.top || s.right || s.bottom || s.width || s.height) return;
      var bw = box.clientWidth || W, bh = box.clientHeight || H;
      for (var el = im; el && (el === im || el.classList.contains("sz-layer")); el = el.parentNode) {
        if (!el.hasAttribute("data-move")) continue;
        var go2 = nums(el.getAttribute("data-move")), x = parseFloat(go2[0]) || 0, y = parseFloat(go2[1]) || 0;
        to[y > 0 ? 0 : 2] += Math.abs(y);
        to[x > 0 ? 3 : 1] += Math.abs(x);
      }
      var reach = to.map(function (d, i) { var side = i % 2 ? bw : bh; return d > side * 0.4 ? side * 0.06 : Math.max(side * 0.06, d + side * 0.01); });
      if (reach[0] + reach[2] < bh * 0.1201 && reach[1] + reach[3] < bw * 0.1201) return;
      s.left = -reach[3] + "px"; s.top = -reach[0] + "px"; s.width = bw + reach[1] + reach[3] + "px"; s.height = bh + reach[0] + reach[2] + "px";
    });

    // centred lettering that was given a width but no place stands in the middle, not against the left edge
    Array.prototype.forEach.call(document.querySelectorAll(".sz-scene .t:not(.left)"), function (el) {
      if (!el.style.width || el.style.left || el.style.right || el.style.marginLeft || getComputedStyle(el).textAlign !== "center" || getComputedStyle(el).left !== "0px") return;
      el.style.right = "0px"; el.style.marginLeft = el.style.marginRight = "auto";
    });

    // how close the scene's camera comes while its words stand (a punch-in, a slow push). A camera that goes far into the picture means to leave the words behind
    function closest(el) {
      var sc = el.closest(".sz-scene"), most = function (v, pick) { return Math.max.apply(null, [1].concat((v || "").split(";").map(pick).filter(function (n) { return n > 1 && n <= 1.3; }))); };
      if (!sc) return 1;
      return most(sc.getAttribute("data-push"), function (one) { return Math.max.apply(null, (nums(one)[0] || "1").split("~").map(parseFloat)); }) * most(sc.getAttribute("data-punch"), function (one) { return parseFloat(nums(one)[1]); });
    }

    // lettering never runs out of the picture: a line wider than the frame less its margins is set smaller, whatever
    // the language or the length of the word. data-fit="700" gives it another width; data-bleed lets it run out on purpose
    Array.prototype.forEach.call(document.querySelectorAll(".t:not(.wrap), .lock > p, [data-fit]"), function (el) {
      if (el.hasAttribute("data-bleed")) return;
      var lock = el.parentNode.classList.contains("lock") ? el.parentNode : null, host = lock || el;
      var wide0 = host.offsetParent ? host.offsetParent.clientWidth : W;                                      // inside a card or a screen: that box
      if (!wide0 || wide0 > W) wide0 = W;
      var edge = wide0 > W * 0.9 ? 54 : 26, x0 = parseFloat(getComputedStyle(host).left) || 0, aside = lock ? parseFloat(getComputedStyle(el).marginLeft) || 0 : 0;
      var room = parseFloat(el.getAttribute("data-fit")) || (lock ? (lock.classList.contains("left") ? wide0 - x0 - aside - edge : 2 * (Math.min(x0, wide0 - x0) - edge) - Math.abs(aside)) : el.hasAttribute("data-mid") ? 2 * Math.min(x0, wide0 - x0) - edge : el.classList.contains("left") ? wide0 - x0 - edge : wide0 - 2 * edge);
      if (room < 60) room = wide0 - 2 * edge;
      if (wide0 > W * 0.9 && !el.hasAttribute("data-fit")) room = Math.min(room, (wide0 - 24) / closest(el));       // nor when the camera comes closer
      var c = el.matches("[data-count]") ? el : el.querySelector("[data-count]"), kept = c && c.textContent;
      if (c) { var q = nums(c.getAttribute("data-count")), top = Math.max(Math.abs(q[0]), Math.abs(q[1])); c.textContent = (c.getAttribute("data-prefix") || "") + (c.hasAttribute("data-format") ? clock(top, c.getAttribute("data-format")) : top.toLocaleString("en-US", { minimumFractionDigits: parseInt(c.getAttribute("data-decimals") || "0", 10) })) + (c.getAttribute("data-suffix") || ""); }
      var r = document.createRange();
      r.selectNodeContents(el);
      var wide = 0, list = r.getClientRects(), lo = 1e9, hi = -1e9, i;
      for (i = 0; i < list.length; i++) { if (list[i].width > 0.5) { lo = Math.min(lo, list[i].left); hi = Math.max(hi, list[i].right); } }
      wide = hi - lo;
      if (wide > room + 1) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * room / wide) + "px";
      if (c) c.textContent = kept;
    });

    // wrapped lettering: its lines keep their breaks and get smaller together, when the camera would push them over the edge
    Array.prototype.forEach.call(document.querySelectorAll(".sz-scene .t.wrap:not(.left):not([data-bleed]):not([data-fit])"), function (el) {
      var host = el.offsetParent, near = closest(el), r = document.createRange(), lo = 1e9, hi = -1e9;
      if (!host || host.clientWidth < W * 0.9 || near <= 1) return;
      r.selectNodeContents(el);
      Array.prototype.forEach.call(r.getClientRects(), function (b) { if (b.width > 0.5) { lo = Math.min(lo, b.left); hi = Math.max(hi, b.right); } });
      var less = (W - 24) / ((hi - lo) * near);
      if (!(less < 1) || hi <= lo) return;
      el.style.fontSize = parseFloat(getComputedStyle(el).fontSize) * less + "px";
      if (el.style.width) el.style.width = el.offsetWidth * less + "px";
    });

    // a thing that moves but has no size can't be seen: said aloud, so that the page check stops on it
    var gone = [];
    Array.prototype.forEach.call(document.querySelectorAll(".sz-scene"), function (sc, i) {
      Array.prototype.forEach.call(sc.querySelectorAll("[data-turn],[data-zoom],[data-pop],[data-enter],[data-stick],[data-slam],[data-spring],[data-move],[data-grow],[data-fade],[data-show],[data-wipe],[data-float],[data-draw],[data-drop],[data-breathe],[data-sway],[data-blink]"), function (el) {
        var b = el.getBoundingClientRect();
        if (b.width < 1.5 && b.height < 1.5 && getComputedStyle(el).display !== "none") gone.push("<" + el.tagName.toLowerCase() + (el.getAttribute("class") ? ' class="' + el.getAttribute("class") + '"' : "") + "> in scene " + (i + 1));
      });
    });
    if (gone.length) console.error("Nothing to see: " + gone.slice(0, 5).join(", ") + (gone.length > 5 ? " and " + (gone.length - 5) + " more" : "") + (gone.length > 1 ? " have" : " has") + " no size. Give it, or the box it lies in, a left, top, width and height.");

    Array.prototype.forEach.call(document.querySelectorAll(".sz-scene"), function (sc) {
      var own = sc.hasAttribute("data-t0");
      var t0 = parseFloat(sc.getAttribute(own ? "data-t0" : "data-start")), dur = parseFloat(sc.getAttribute(own ? "data-dur" : "data-duration"));
      if (own) {
        if (t0 > 0) tl.set(sc, { visibility: "hidden" }, 0);
        tl.set(sc, { visibility: "visible" }, t0);
        tl.set(sc, { visibility: "hidden" }, t0 + dur);
      }
      var frames = Math.round(dur * FPS), held = parseFloat(sc.getAttribute("data-held") || 0);
      frames -= held;                                        // it stays under the next scene's join for these frames; its own end is the cut
      var inBox = sc.querySelector(".sz-in"), pushBox = sc.querySelector(".sz-push"), outBox = sc.querySelector(".sz-out");
      var layers = sc.querySelectorAll(".sz-layer");
      var inOff = [0, 0], inFrames = 0, outOff = [0, 0], outFrames = 0, outEase = null;
      // a scene with a LIVING SHOT. Its film clip lies outside the scene, in an untimed host
      // (HyperFrames wants a <video> timed by itself, never inside a timed element), and gets every move of the
      // scene's camera too: tools/open_build.py writes the host from data-live="file.mp4" and names it here.
      var live = sc.getAttribute("data-livehost") ? document.getElementById(sc.getAttribute("data-livehost")) : null;
      function both(box, cls) { var o = live && live.querySelector(cls); return o ? [box, o] : box; }
      if (inBox) inBox = both(inBox, ".lv-in");
      if (pushBox) pushBox = both(pushBox, ".lv-push");
      if (outBox) outBox = both(outBox, ".lv-out");

      if (sc.hasAttribute("data-in") && inBox) {
        var a = nums(sc.getAttribute("data-in")), d = DIR[a[0]] || DIR.none;
        var dist = parseFloat(a[1] || 0), zoom = parseFloat(a[2] || 1), blur = parseFloat(a[4] === undefined ? 28 : a[4]);
        inFrames = parseFloat(a[3] || 40);
        inOff = [-d[0] * dist * W, -d[1] * dist * H];
        tl.fromTo(inBox, { x: inOff[0], y: inOff[1], scale: zoom }, { x: 0, y: 0, scale: 1, duration: F(inFrames), ease: "szIn" }, t0);
        if (blur > 0) tl.fromTo(inBox, { filter: "blur(" + blur + "px)" }, { filter: "blur(0px)", duration: F(9), ease: "power2.out" }, t0);
      }
      if (sc.hasAttribute("data-push") && pushBox) {
        var steps = sc.getAttribute("data-push").split(";"), p = nums(steps[0]);
        var ox = parseFloat(p[3] === undefined ? 0.5 : p[3]) * 100, oy = parseFloat(p[4] === undefined ? 0.5 : p[4]) * 100;
        var sizes = p[0].split("~").map(parseFloat);
        tl.fromTo(pushBox, { scale: sizes.length > 1 ? sizes[0] : 1, transformOrigin: ox + "% " + oy + "%" },
          { scale: sizes[sizes.length - 1], transformOrigin: ox + "% " + oy + "%", duration: F(parseFloat(p[2]) - parseFloat(p[1])),
            ease: p[5] || "none" }, t0 + F(parseFloat(p[1])));
        // it goes on from where it arrived: "size f0 f1 [ease]", about the same point
        var reached = sizes[sizes.length - 1];
        steps.slice(1).forEach(function (one) {
          var q = nums(one), to = parseFloat(q[0]);
          tl.fromTo(pushBox, { scale: reached }, { scale: to, duration: F(parseFloat(q[2]) - parseFloat(q[1])), ease: q[3] || "none", immediateRender: false }, t0 + F(parseFloat(q[1])));
          reached = to;
        });
      }
      if (sc.hasAttribute("data-punch") && inBox) {
        // a punch-in, a cut to the same picture, closer. "f scale ox oy" jumps to that size about that point
        // on frame f (after the arrival has run out); several, apart by ";". It rides on the arrival's own box.
        sc.getAttribute("data-punch").split(";").forEach(function (one) {
          var q = nums(one);
          if (q.length < 2 || !q[0]) return;
          tl.set(inBox, { scale: parseFloat(q[1]), x: 0, y: 0,
            transformOrigin: (parseFloat(q[2] === undefined ? 0.5 : q[2]) * 100) + "% " + (parseFloat(q[3] === undefined ? 0.5 : q[3]) * 100) + "%" },
            t0 + F(parseFloat(q[0])));
        });
      }
      if (sc.hasAttribute("data-out") && outBox) {
        var o = nums(sc.getAttribute("data-out")), od = DIR[o[0]] || DIR.none;
        outFrames = parseFloat(o[3] || 8);
        outOff = [od[0] * parseFloat(o[1] || 0) * W, od[1] * parseFloat(o[1] || 0) * H];
        outEase = grow(parseFloat(o[4] || 1.4), outFrames);
        // it ends on the scene's LAST frame (not on the cut), so that the last frame shown carries the largest step
        tl.fromTo(outBox, { x: 0, y: 0, scale: 1 }, { x: outOff[0], y: outOff[1], scale: parseFloat(o[2] || 1), duration: F(outFrames), ease: outEase, immediateRender: false },
          t0 + F(frames - 1 - outFrames));
        // a sixth number, px: the picture goes soft as it leaves 
        if (parseFloat(o[5] || 0) > 0) {
          tl.fromTo(outBox, { filter: "blur(0px)" }, { filter: "blur(" + parseFloat(o[5]) + "px)", duration: F(outFrames), ease: outEase, immediateRender: false },
            t0 + F(frames - 1 - outFrames));
        }
      }
      if (sc.hasAttribute("data-jolt") && outBox) {
        // a blow that the whole picture feels, the film clip under it too: "f [px] [frames]"; several by ";"
        sc.getAttribute("data-jolt").split(";").forEach(function (one) {
          var q = nums(one).map(parseFloat);
          if (isNaN(q[0])) return;
          tl.fromTo(outBox, { y: 0 }, { y: isNaN(q[1]) ? 16 : q[1], duration: F(isNaN(q[2]) ? 10 : q[2]), immediateRender: false,
            ease: function (p) { return Math.sin(p * Math.PI * 2 * 3) * (1 - p); } }, t0 + F(q[0]));
        });
      }
      Array.prototype.forEach.call(layers, function (ly) {
        var depth = parseFloat(ly.getAttribute("data-depth") || "1"), k = depth - 1;
        var drift = ly.hasAttribute("data-drift") ? nums(ly.getAttribute("data-drift")).map(parseFloat) : null;
        var box = ly;
        if (k !== 0 && inFrames) tl.fromTo(box, { x: inOff[0] * k, y: inOff[1] * k }, { x: 0, y: 0, duration: F(inFrames), ease: "szIn" }, t0);
        if (drift) {
          var inner = ly.querySelector(":scope > .sz-drift") || ly;      // a drift needs its own box when the layer already moves
          if (inner !== ly || !(k !== 0 && inFrames)) tl.fromTo(inner, { x: 0, y: 0 }, { x: drift[0], y: drift[1], duration: dur, ease: "none" }, t0);
        }
        if (k !== 0 && outFrames) {
          var ob = ly.querySelector(":scope > .sz-leave") || null;       // optional: a box for the nearer layer's extra way out
          if (ob) tl.fromTo(ob, { x: 0, y: 0 }, { x: outOff[0] * k, y: outOff[1] * k, duration: F(outFrames), ease: outEase, immediateRender: false }, t0 + F(frames - 1 - outFrames));
        }
      });

      function at(f) { return t0 + F(f); }
      Array.prototype.forEach.call(sc.querySelectorAll("svg [data-zoom], svg [data-turn], svg [data-pop], svg [data-enter], svg [data-leave], svg [data-stick], svg [data-slam], svg [data-float], svg [data-adds]"), function (el) {
        // a shape in a drawing grows and turns about its own middle, as everything else does (left to itself it would do so about its top left corner)
        if (!el.style.transformOrigin) tl.set(el, { transformOrigin: "50% 50%" }, 0);
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-words]"), function (el) {
        var w = nums(el.getAttribute("data-words")), f0, step, kind, list = null;
        if ((w[0] || "").indexOf(",") >= 0) {
          // each word's own frame (the frames the voice says them on): "0,7,14,22 pop"
          list = w[0].split(",").filter(function (s) { return s !== ""; }).map(parseFloat);   // "40," = one word, on frame 40
          kind = w[1] || "pop";
          step = list.length > 1 ? (list[list.length - 1] - list[0]) / (list.length - 1) : 6;
        } else { f0 = parseFloat(w[0] || 0); step = parseFloat(w[1] || 6); kind = w[2] || "pop"; }
        splitWords(el).forEach(function (word, i) {
          var fr = list ? (i < list.length ? list[i] : list[list.length - 1] + (i - list.length + 1) * step) : f0 + i * step;
          var t = at(Math.max(0, fr));
          if (kind === "flick") {
            // a stressed word flickers on: half, full, full, less, off, off, twice, then it stays
            var steps = [0.5, 1, 1, 0.6, 0, 0, 0.5, 1, 1, 0.6, 0, 0, 1];
            tl.set(word, { opacity: 0 }, 0);
            steps.forEach(function (v, k) { tl.set(word, { opacity: v }, t + F(k)); });
          } else if (kind === "slide" || kind === "rise") {
            // the word shows pale, soft and out of place (to the right, or below), then darkens over about
            // 14 frames and finds its place with every frame's step 0.85 of the one before
            tl.set(word, { opacity: 0 }, 0);
            tl.fromTo(word, { opacity: 0.2 }, { opacity: 1, duration: F(14), ease: "power1.out", immediateRender: false }, t);
            if (kind === "slide") tl.fromTo(word, { x: "0.6em" }, { x: "0em", duration: F(20), ease: settle(0.85, 20) }, t);
            else tl.fromTo(word, { y: "0.5em" }, { y: "0em", duration: F(20), ease: settle(0.85, 20) }, t);
            tl.fromTo(word, { filter: "blur(4px)" }, { filter: "blur(0px)", duration: F(4), ease: "power1.out", immediateRender: false }, t);
          } else if (kind === "mask") {
            // it rises out of the line's own edge (the builder gives every word a box that hides what is outside it)
            var hold = document.createElement("span");
            hold.className = "o-mask";
            word.parentNode.insertBefore(hold, word);
            hold.appendChild(word);
            if (fr > 0) { tl.set(hold, { opacity: 0 }, 0); tl.set(hold, { opacity: 1 }, t); }      // a word that waits is not there: another one may stand in its place until then
            tl.fromTo(word, { y: "1.12em" }, { y: "0em", duration: F(17), ease: "szIn" }, t);
          } else if (kind === "blur") {
            tl.set(word, { opacity: 0 }, 0);
            tl.fromTo(word, { opacity: 0 }, { opacity: 1, duration: F(9), ease: "power1.out", immediateRender: false }, t);
            tl.fromTo(word, { filter: "blur(16px)", scale: 1.12 }, { filter: "blur(0px)", scale: 1, duration: F(13), ease: "power2.out" }, t);
          } else if (kind === "snap") {
            // crisp: soft for four frames, a hair too large and low, then exactly in its place
            tl.set(word, { opacity: 0 }, 0);
            tl.set(word, { opacity: 1 }, t);
            tl.fromTo(word, { filter: "blur(7px)" }, { filter: "blur(0px)", duration: F(4), ease: "power2.out", immediateRender: false }, t);
            tl.fromTo(word, { y: 8, scale: 1.045 }, { y: 0, scale: 1, duration: F(6), ease: "power3.out" }, t);
          } else if (kind === "punch") {
            tl.set(word, { opacity: 0 }, 0);
            tl.set(word, { opacity: 1 }, t);
            tl.fromTo(word, { scale: 1.36 }, { scale: 1, duration: F(8), ease: "back.out(1.7)" }, t);
          } else {
            tl.set(word, { opacity: 0 }, 0);
            tl.fromTo(word, { opacity: 0.5 }, { opacity: 1, duration: F(4), ease: "power1.out", immediateRender: false }, t);
            tl.fromTo(word, { filter: "blur(2.5px)" }, { filter: "blur(0px)", duration: F(3), ease: "power1.out", immediateRender: false }, t);
          }
        });
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-lines]"), function (el) {
        var w = nums(el.getAttribute("data-lines")), f0 = parseFloat(w[0] || 0), step = parseFloat(w[1] || 7);
        Array.prototype.forEach.call(el.querySelectorAll(".sz-l"), function (line, i) {
          tl.set(line, { opacity: 0 }, 0);
          tl.fromTo(line, { opacity: 0.3 }, { opacity: 1, duration: F(8), ease: "power1.out", immediateRender: false }, at(f0 + i * step));
        });
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-fade]"), function (el) {
        var w = nums(el.getAttribute("data-fade"));
        tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: F(parseFloat(w[1] || 7)), ease: "power2.out" }, at(parseFloat(w[0] || 0)));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-pop]"), function (el) {
        var w = nums(el.getAttribute("data-pop")), n = parseFloat(w[1] || 12);
        tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: F(Math.min(n, 7)), ease: "power2.out" }, at(parseFloat(w[0] || 0)));
        go(tl, el, "pop", { scale: 0.92 }, { scale: 1, duration: F(n), ease: "szIn" }, at(parseFloat(w[0] || 0)));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-spring]"), function (el) {
        // a thing lands with a small spring: over its place by about an eighth of the way, back under by a
        // fiftieth, then still. "f0 dx dy frames": it comes from (dx, dy) px away.
        var w = nums(el.getAttribute("data-spring")).map(parseFloat), n = w[3] || 16;
        if (w[0] > 0) tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: F(3), ease: "none" }, at(w[0]));      // on frame 0 it is on its way already, so that the cut doesn't land on an empty picture
        go(tl, el, "spring", { x: w[1] || 0, y: w[2] || 0 }, { x: 0, y: 0, duration: F(n), immediateRender: !(w[0] > 0),
          ease: function (p) { return 1 - Math.exp(-7 * p) * Math.cos(10 * p); } }, at(w[0] || 0));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-grow]"), function (el) {
        // a bar grows to its size from its foot ("f0 frames"), or from its left end ("f0 frames x"); a last word is the pace ("none": steady)
        var w = nums(el.getAttribute("data-grow")), across = w[2] === "x", pace = (across ? w[3] : w[2]) || "szPush";
        var end = across ? "0% 50%" : "50% 100%", n = F(parseFloat(w[1] || 14));
        if (!el.hasAttribute("data-adds")) tl.set(el, { transformOrigin: end }, 0);
        go(tl, el, "grow", across ? { scaleX: 0, transformOrigin: end } : { scaleY: 0, transformOrigin: end },
          across ? { scaleX: 1, transformOrigin: end, duration: n, ease: pace } : { scaleY: 1, transformOrigin: end, duration: n, ease: pace }, at(parseFloat(w[0] || 0)));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-said]"), function (el) {
        // a line on a page is blacked over from the left while it is read: "f0 frames"
        var over = document.createElement("u");
        over.innerHTML = el.innerHTML;
        over.setAttribute("data-wipe", el.getAttribute("data-said") + " none");
        over.setAttribute("data-layout-ignore", "");
        el.classList.add("said");
        el.appendChild(over);
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-wipe]"), function (el) {
        // uncovered from the left: "f0 frames"; a third word is the pace ("none": steady, with straight corners)
        var w = nums(el.getAttribute("data-wipe")), round = w[2] ? "" : " round 18px";
        tl.fromTo(el, { clipPath: "inset(0% 100% 0% 0%" + round + ")" }, { clipPath: "inset(0% 0% 0% 0%" + round + ")", duration: F(parseFloat(w[1] || 24)), ease: w[2] || "szSwing" }, at(parseFloat(w[0] || 0)));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-move]"), function (el) {
        var w = nums(el.getAttribute("data-move"));
        go(tl, el, "move", { x: 0, y: 0 }, { x: parseFloat(w[0]), y: parseFloat(w[1]), duration: F(parseFloat(w[3]) - parseFloat(w[2])), ease: w[4] || "szSwing", immediateRender: false }, at(parseFloat(w[2])));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-turn]"), function (el) {
        // "from to frames [ease] [f0]" in degrees: a wheel, a dial, a clock's hand (class o-hand turns about its foot)
        var w = nums(el.getAttribute("data-turn"));
        go(tl, el, "turn", { rotation: parseFloat(w[0]) }, { rotation: parseFloat(w[1]), duration: F(parseFloat(w[2] || 40)), ease: w[3] || "szIn" }, at(parseFloat(w[4] || 0)));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-count]"), function (el) {
        var w = nums(el.getAttribute("data-count")).map(parseFloat), box = { v: w[0] };
        var places = parseInt(el.getAttribute("data-decimals") || "0", 10), before = el.getAttribute("data-prefix") || "", after = el.getAttribute("data-suffix") || "";
        function written(v) { return before + (el.hasAttribute("data-format") ? clock(v, el.getAttribute("data-format")) : v.toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places, useGrouping: !el.hasAttribute("data-plain") })) + after; }
        el.textContent = written(w[0]);
        tl.fromTo(box, { v: w[0] }, { v: w[1], duration: F(w[3] - w[2]), ease: nums(el.getAttribute("data-count"))[4] || "power2.out", immediateRender: false,
          onUpdate: function () { el.textContent = written(box.v); } }, at(w[2]));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-draw]"), function (el) {
        // an SVG line that draws itself at a steady speed (give the shape pathLength="1")
        var w = nums(el.getAttribute("data-draw"));
        el.style.strokeDasharray = "1";
        // hidden until it starts: a round line end would show as a dot before the line is drawn
        tl.set(el, { opacity: 0 }, 0);
        tl.set(el, { opacity: 1 }, at(parseFloat(w[0] || 0)));
        tl.fromTo(el, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: F(parseFloat(w[1] || 12)), ease: w[2] || "none", immediateRender: false }, at(parseFloat(w[0] || 0)));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-type]"), function (el) {
        // typed on, letter by letter: "f0 letters-a-frame"; with data-caret a text cursor runs along and blinks when the typing has stopped
        var w = nums(el.getAttribute("data-type")), f0 = parseFloat(w[0] || 0), rate = parseFloat(w[1] || 1);
        var text = el.textContent, k = 0, caret = el.hasAttribute("data-caret"), marks = [], word = null;
        function mark() { var i = document.createElement("i"); i.className = "o-caret"; (word || el).appendChild(i); return i; }
        el.textContent = "";
        if (caret) marks.push([mark(), 0]);
        text.split("").forEach(function (ch) {
          if (/\s/.test(ch)) { word = null; el.appendChild(document.createTextNode(ch)); return; }
          if (!word) { word = document.createElement("span"); word.style.cssText = "display:inline-block;white-space:nowrap"; el.appendChild(word); }
          var s = document.createElement("span");
          s.style.display = "inline-block";                      // HyperFrames' motion blur loses plain inline letters while anything round them moves
          s.textContent = ch;
          word.appendChild(s);
          tl.set(s, { opacity: 0 }, 0);
          tl.set(s, { opacity: 1 }, at(f0 + k / rate));
          if (caret) marks.push([mark(), f0 + k / rate]);
          k++;
        });
        marks.forEach(function (m, i) {
          var end = i + 1 < marks.length ? marks[i + 1][1] : frames, f;
          tl.set(m[0], { opacity: 0 }, 0);
          tl.set(m[0], { opacity: 1 }, at(m[1]));
          if (i + 1 < marks.length) tl.set(m[0], { opacity: 0 }, at(end));
          for (f = m[1] + 16; f < end; f += 16) tl.set(m[0], { opacity: Math.round((f - m[1]) / 16) % 2 ? 0 : 1 }, at(f));
        });
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-letters]"), function (el) {
        // a word lands letter by letter: "f0 step [drop|rise|pop]". drop: each falls, squashes on its foot and springs back; rise: up from behind something;
        // pop: grows out of nothing. A letter whose frame is before the scene's first is there already
        var w = nums(el.getAttribute("data-letters")), f0 = parseFloat(w[0] || 0), step = parseFloat(w[1] || 3), kind = w[2] || "drop";
        splitLetters(el).forEach(function (s, k) {
          var f = f0 + k * step, lean = [-13, 9, -7, 14, -10][k % 5];
          if (f < 0) return;
          tl.set(s, { opacity: 0 }, 0);
          tl.set(s, { opacity: 1 }, at(f));                    // it waits at its starting place, not at its own: the shutter is open half a frame before it shows, and would catch it there
          if (kind === "rise") tl.fromTo(s, { y: "1.25em", rotation: lean * 0.5 }, { y: "0em", rotation: 0, duration: F(15), ease: "back.out(1.5)" }, at(f));
          else if (kind === "pop") tl.fromTo(s, { scale: 0.2, rotation: lean * 2 }, { scale: 1, rotation: 0, duration: F(12), ease: "back.out(2.6)" }, at(f));
          else {
            tl.fromTo(s, { y: "-1.7em", rotation: lean }, { y: "0em", rotation: 0, duration: F(6), ease: "power2.in" }, at(f));
            tl.fromTo(s, { scaleY: 0.66, scaleX: 1.2, transformOrigin: "50% 88%" }, { scaleY: 1, scaleX: 1, transformOrigin: "50% 88%", duration: F(16), ease: "elastic.out(1.1, 0.42)", immediateRender: false }, at(f + 6));
          }
        });
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-typeclip]"), function (el) {
        // typed on, as ONE element that is uncovered from its left in steps: "f0 frames steps": for a line that has
        // to stay one element.
        var w = nums(el.getAttribute("data-typeclip")), n = parseFloat(w[1] || 30), k = parseInt(w[2] || "20", 10);
        tl.fromTo(el, { clipPath: "inset(-10% 100% -10% 0%)" }, { clipPath: "inset(-10% 0% -10% 0%)", duration: F(n), ease: "steps(" + k + ")" }, at(parseFloat(w[0] || 0)));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-shake]"), function (el) {
        // a buzz: "f0 frames px cycles" (a phone that vibrates); it dies away
        var w = nums(el.getAttribute("data-shake")).map(parseFloat), cyc = w[3] || 6;
        go(tl, el, "shake", { x: 0 }, { x: w[2] || 8, duration: F(w[1] || 14), immediateRender: false,
          ease: function (p) { return Math.sin(p * Math.PI * 2 * cyc) * (1 - p); } }, at(w[0] || 0));
      });

      /* ---- cut-outs and paper ---- */
      Array.prototype.forEach.call(sc.querySelectorAll("[data-stick]"), function (el) {
        // a cut-out is stuck onto the collage: "f0 [turn]". It is simply THERE on frame f0 (no fade), a fifth too
        // large and turned a little, and settles in 8 frames with a small overshoot 
        var w = nums(el.getAttribute("data-stick")).map(parseFloat), f0 = w[0] || 0, rot = isNaN(w[1]) ? -6 : w[1];
        tl.set(el, { opacity: 0 }, 0);
        tl.set(el, { opacity: 1 }, at(f0));
        go(tl, el, "stick", { scale: 1.22, rotation: rot }, { scale: 1, rotation: 0, duration: F(8), ease: "back.out(2.2)" }, at(f0));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-until]"), function (el) {
        // it goes on this frame: a caption that the next caption replaces . visibility, not opacity: the element's own entrance already drives its opacity
        // Never tween the style itself: a scene that isn't on yet is hidden, its things inherit that, and "hidden" would be noted as what this one goes back to.
        var gone = { get now() { return el.style.visibility === "hidden" ? 1 : 0; }, set now(v) { el.style.visibility = v > 0.5 ? "hidden" : ""; } };
        tl.set(gone, { now: 1 }, at(parseFloat(el.getAttribute("data-until"))));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-cycle]"), function (el) {
        // its children are shown one at a time, in turn: "f0 step [f1]" (a walk's four moments, a hand's two)
        var w = nums(el.getAttribute("data-cycle")).map(parseFloat), kids = el.children, n = kids.length;
        var f0 = w[0] || 0, step = w[1] || 4, f1 = isNaN(w[2]) ? frames : w[2], i, f, k;
        for (i = 0; i < n; i++) tl.set(kids[i], { opacity: i === 0 ? 1 : 0 }, 0);
        for (f = f0, k = 0; f < f1; f += step, k++) {
          for (i = 0; i < n; i++) tl.set(kids[i], { opacity: i === k % n ? 1 : 0 }, at(f));
        }
      });
      if (sc.hasAttribute("data-bump") && outBox) {
        // a beat in the picture: on frame f the whole scene is out of focus and a hair larger for an instant, sharp
        // again 4 frames later . "f [px]"; several, apart by ";"
        sc.getAttribute("data-bump").split(";").forEach(function (one) {
          var q = nums(one).map(parseFloat);
          if (isNaN(q[0])) return;
          var px = isNaN(q[1]) ? 9 : q[1];
          tl.fromTo(outBox, { filter: "blur(" + px + "px)" }, { filter: "blur(0px)", duration: F(4), ease: "power1.out", immediateRender: false }, at(q[0]));
        });
      }

      /* ---- blows, throws, drawing hands ---- */
      Array.prototype.forEach.call(sc.querySelectorAll("[data-show]"), function (el) {
        // simply there from frame f, with no move: a hand's second moment, a flash, a still
        tl.set(el, { opacity: 0 }, 0);
        tl.set(el, { opacity: 1 }, at(parseFloat(el.getAttribute("data-show")) || 0));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-slam]"), function (el) {
        // it comes DOWN onto the page: "f0 [scale] [frames] [turn]". There on f0, much too large, it falls to its
        // size faster and faster, lands, and gives a little (the squash after a hit)
        var w = nums(el.getAttribute("data-slam")).map(parseFloat), f0 = w[0] || 0, s = isNaN(w[1]) ? 2.2 : w[1];
        var n = isNaN(w[2]) ? 5 : w[2], rot = isNaN(w[3]) ? 0 : w[3];
        tl.set(el, { opacity: 0 }, 0);
        tl.set(el, { opacity: 1 }, at(f0));
        go(tl, el, "slam", { scale: s, rotation: rot }, { scale: 1, rotation: 0, duration: F(n), ease: "power3.in" }, at(f0));
        go(tl, el, "slam", { scale: 0.93 }, { scale: 1, duration: F(7), ease: "back.out(3)", immediateRender: false }, at(f0 + n));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-drop]"), function (el) {
        // something heavy comes down and stops dead: "f0 frames px [give]": from px above its place, faster and faster; on landing it squashes on its foot and springs back
        var w = nums(el.getAttribute("data-drop")).map(parseFloat), f0 = w[0] || 0, n = w[1] || 8, px = w[2] || 900, g = isNaN(w[3]) ? 0.12 : w[3];
        if (f0 > 0) { tl.set(el, { opacity: 0 }, 0); tl.set(el, { opacity: 1 }, at(f0)); }
        go(tl, el, "drop", { y: -px }, { y: 0, duration: F(n), ease: "power2.in" }, at(f0));
        go(tl, el, "drop", { scaleY: 1 - g, scaleX: 1 + g * 0.6, transformOrigin: "50% 100%" }, { scaleY: 1, scaleX: 1, transformOrigin: "50% 100%", duration: F(20), ease: "elastic.out(1, 0.4)", immediateRender: false }, at(f0 + n));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-toss]"), function (el) {
        // thrown: "f0 frames dx dy peak [turn]": from its place by (dx, dy) px, along an arc that rises `peak` px
        // above the straight way, turning as it flies (a ball of paper, a comic dealt like a card, a coin)
        var w = nums(el.getAttribute("data-toss")).map(parseFloat), f0 = w[0] || 0, n = w[1] || 14;
        var dx = w[2] || 0, dy = w[3] || 0, pk = w[4] || 0, rot = w[5] || 0;
        go(tl, el, "toss", { x: 0 }, { x: dx, duration: F(n), ease: "none", immediateRender: false }, at(f0));
        if (Math.abs(dy) >= 1) {
          go(tl, el, "toss", { y: 0 }, { y: dy, duration: F(n), immediateRender: false,
            ease: function (p) { return p - 4 * pk / dy * p * (1 - p); } }, at(f0));
        } else if (pk) {
          go(tl, el, "toss", { y: 0 }, { y: -pk, duration: F(n), immediateRender: false, ease: function (p) { return 4 * p * (1 - p); } }, at(f0));
        }
        if (rot) go(tl, el, "toss", { rotation: 0 }, { rotation: rot, duration: F(n), ease: "none", immediateRender: false }, at(f0));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-boil]"), function (el) {
        // paper moved by hand: every `step` frames it sits a hair elsewhere. "px deg step [seed]"
        var w = nums(el.getAttribute("data-boil")).map(parseFloat), px = isNaN(w[0]) ? 2 : w[0], deg = isNaN(w[1]) ? 0.5 : w[1];
        var step = w[2] || 4, h = (Math.imul((w[3] || 7) | 0, 2654435761) >>> 0) || 1, f;
        function rnd() { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296 * 2 - 1; }
        for (f = 0; f < frames; f += step) go(tl, el, "boil", null, { x: rnd() * px, y: rnd() * px, rotation: rnd() * deg }, at(f));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-zoom]"), function (el) {
        // a thing's own steady push, "s0 s1 [f0 f1]": a nearer thing grows faster than the scene does (depth)
        var raw = nums(el.getAttribute("data-zoom")), w = raw.map(parseFloat), f0 = isNaN(w[2]) ? 0 : w[2], f1 = isNaN(w[3]) ? frames : w[3];
        if (f0 > 0 && !isNaN(w[0]) && (!el.hasAttribute("data-enter") || el.hasAttribute("data-adds"))) go(tl, el, "zoom", null, { scale: w[0] }, 0);      // it waits at its first size
        go(tl, el, "zoom", { scale: isNaN(w[0]) ? 1 : w[0] }, { scale: isNaN(w[1]) ? 1 : w[1], duration: F(f1 - f0), ease: raw[4] || "none", immediateRender: false }, at(f0));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-follow]"), function (el) {
        // a hand follows a marker's line while it is drawn: "pathId f0 frames [tipx tipy]". The element and the
        // line's <svg> lie in the same box, both placed with left/top; (tipx, tipy) is the pen's tip in the element
        var w = nums(el.getAttribute("data-follow")), path = document.getElementById(w[0]);
        if (!path || !path.getTotalLength) return;
        var svg = path.ownerSVGElement, vb = svg.viewBox.baseVal, L = path.getTotalLength();
        var sx = parseFloat(svg.style.width) / vb.width, sy = parseFloat(svg.style.height) / vb.height;
        var ox = parseFloat(svg.style.left) - parseFloat(el.style.left || 0), oy = parseFloat(svg.style.top) - parseFloat(el.style.top || 0);
        var f0 = parseFloat(w[1] || 0), n = parseFloat(w[2] || 12), tx = parseFloat(w[3] || 0), ty = parseFloat(w[4] || 0);
        var N = Math.max(2, Math.round(n / 2)), k, pt;
        for (k = 0; k <= N; k++) {
          pt = path.getPointAtLength(L * k / N);
          if (k === 0) tl.set(el, { x: ox + pt.x * sx - tx, y: oy + pt.y * sy - ty }, 0);   // at the line's start from the film's first frame on: it comes in to there
          else tl.to(el, { x: ox + pt.x * sx - tx, y: oy + pt.y * sy - ty, duration: F(n / N), ease: "none" }, at(f0 + (k - 1) * n / N));
        }
      });

      /* ---- the studio's own moves ---- */
      if (sc.hasAttribute("data-join")) {
        // how this scene comes over the one before it, which stays underneath for these frames (the builder holds it there):
        // "dissolve 10", "wipe-left 14", "wipe-right 14", "wipe-up 14", "wipe-down 14", "slide-left 16", "slide-up 16", "iris 16", "flash 6"
        var j = nums(sc.getAttribute("data-join")), jn = parseFloat(j[1] || 12), jb = sc.querySelector(".o-join"), jl = live && live.querySelector(".o-join");
        var jt = jl ? [jb, jl] : jb;
        if (j[0] === "dissolve") tl.fromTo(jt, { opacity: 0 }, { opacity: 1, duration: F(jn), ease: "sine.inOut" }, t0);
        else if (j[0] === "flash") {
          var fb = sc.querySelector(".o-flash");
          if (fb) tl.fromTo(fb, { opacity: 0.92 }, { opacity: 0, duration: F(jn), ease: "power2.out", immediateRender: false }, t0);
        } else if (j[0].indexOf("wipe-") === 0) {
          var from = { "wipe-left": "inset(0% 0% 0% 100%)", "wipe-right": "inset(0% 100% 0% 0%)", "wipe-up": "inset(100% 0% 0% 0%)", "wipe-down": "inset(0% 0% 100% 0%)" }[j[0]];
          tl.fromTo(jt, { clipPath: from }, { clipPath: "inset(0% 0% 0% 0%)", duration: F(jn), ease: "szSwing" }, t0);
        } else if (j[0] === "iris") {
          var ix = j[2] === undefined ? 50 : parseFloat(j[2]) * 100, iy = j[3] === undefined ? 50 : parseFloat(j[3]) * 100;
          // exactly as wide as the farthest corner needs: a larger circle would be past the frame after a few frames, and nobody would see it open
          var ir = Math.ceil(Math.sqrt(Math.pow(Math.max(ix, 100 - ix) / 100 * W, 2) + Math.pow(Math.max(iy, 100 - iy) / 100 * H, 2))) + 4;
          tl.fromTo(jt, { clipPath: "circle(0px at " + ix + "% " + iy + "%)" }, { clipPath: "circle(" + ir + "px at " + ix + "% " + iy + "%)", duration: F(jn), ease: "sine.inOut" }, t0);
        } else if (j[0] === "puff") {
          // a burst of drawn clouds fills the frame over the picture before; behind it the pictures change, and it lets go
          var half = Math.round(jn / 2), pf = sc.querySelector(".o-puffs"), each = half * 0.7;
          tl.set(jt, { opacity: 0 }, 0);
          tl.set(jt, { opacity: 1 }, t0 + F(half));
          if (pf) Array.prototype.forEach.call(pf.children, function (p) {
            var late = parseFloat(p.getAttribute("data-late") || 0) * half * 0.3, dx = parseFloat(p.getAttribute("data-dx") || 0), dy = parseFloat(p.getAttribute("data-dy") || 0);
            if (p.tagName === "B") {                             // behind the clouds a plain sheet, for the frame in which the pictures change
              tl.set(p, { opacity: 0 }, 0); tl.set(p, { opacity: 1 }, t0 + F(half - 1)); tl.set(p, { opacity: 0 }, t0 + F(half + 1));
              return;
            }
            tl.fromTo(p, { scale: 0 }, { scale: 1, duration: F(each), ease: "back.out(1.25)" }, t0 + F(late));
            tl.fromTo(p, { scale: 1, x: 0, y: 0 }, { scale: 0, x: dx, y: dy, duration: F(each), ease: "power2.in", immediateRender: false }, t0 + F(half + 1 + late));
          });
        } else if (j[0].indexOf("slide-") === 0) {
          var sd = DIR[j[0].slice(6)] || DIR.left;
          tl.fromTo(jt, { x: -sd[0] * W, y: -sd[1] * H }, { x: 0, y: 0, duration: F(jn), ease: "szIn" }, t0);
        }
      }
      Array.prototype.forEach.call(sc.querySelectorAll("[data-enter]"), function (el) {
        // a thing comes in and stays: "f0 frames dx dy [scale] [turn] [blur]": from (dx, dy) px away, at that size, turned, out of focus.
        // On frame 0 it is already there and only finds its place: a cut never lands on an empty ground
        var w = nums(el.getAttribute("data-enter")).map(parseFloat), n = w[1] || 20, s = isNaN(w[4]) ? 1 : w[4], r = w[5] || 0, b = w[6] || 0;
        if (w[0] > 0) tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: F(Math.min(6, n)), ease: "power1.out" }, at(w[0]));
        go(tl, el, "enter", { x: w[2] || 0, y: w[3] || 0, scale: s, rotation: r }, { x: 0, y: 0, scale: 1, rotation: 0, duration: F(n), ease: "szIn" }, at(w[0] || 0));
        if (b) tl.fromTo(el, { filter: "blur(" + b + "px)" + look(el) }, { filter: "blur(0px)" + look(el), duration: F(n * 0.6), ease: "power2.out" }, at(w[0] || 0));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-leave]"), function (el) {
        // and goes: "f0 frames dx dy [scale] [turn]", faster and faster
        var w = nums(el.getAttribute("data-leave")).map(parseFloat), n = w[1] || 9;
        go(tl, el, "leave", { x: 0, y: 0, scale: 1, rotation: 0 }, { x: w[2] || 0, y: w[3] || 0, scale: isNaN(w[4]) ? 1 : w[4], rotation: w[5] || 0, duration: F(n), ease: "power3.in", immediateRender: false }, at(w[0] || 0));
        tl.fromTo(el, { opacity: 1 }, { opacity: 0, duration: F(4), ease: "none", immediateRender: false }, at((w[0] || 0) + n - 4));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-float]"), function (el) {
        // never quite still: "px deg seconds [phase]": it rides up and down and rocks, once every so many seconds
        var w = nums(el.getAttribute("data-float")).map(parseFloat), px = isNaN(w[0]) ? 10 : w[0], dg = isNaN(w[1]) ? 0.8 : w[1], per = w[2] || 3.4, ph = w[3] || 0;
        // written as a share of its height and as two skews that make a turn: so it adds to an entrance or a move of the same thing instead of fighting it
        var tall = el.getBBox && el.ownerSVGElement ? el.getBBox().height : el.offsetHeight || el.getBoundingClientRect().height;
        var ride = function (p) { return Math.sin(ph + p * dur / per * Math.PI * 2); };
        if (tall > 1) tl.fromTo(el, { yPercent: 0 }, { yPercent: px / tall * 100, duration: dur, ease: ride }, t0);
        else tl.fromTo(el, { y: 0 }, { y: px, duration: dur, ease: ride }, t0);
        tl.fromTo(el, { skewX: 0, skewY: 0 }, { skewX: -dg, skewY: dg, duration: dur, ease: function (p) { return Math.sin(0.7 + (ph + p * dur / per * Math.PI * 2) * 0.62); } }, t0);
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-breathe]"), function (el) {
        // it lives: it swells and sinks from its foot, "amount seconds [phase]" (0.02 is a sleeper's breath, 0.012 somebody waiting)
        var w = nums(el.getAttribute("data-breathe")).map(parseFloat), a = isNaN(w[0]) ? 0.018 : w[0], per = w[1] || 3.2, ph = w[2] || 0;
        // a thing that grows or lands first breathes from then on: two moves of its size at once would fight
        var late = 0;
        [["data-enter", 20, 0], ["data-pop", 12, 0], ["data-stick", 0, 8], ["data-drop", 8, 20], ["data-slam", 0, 14]].forEach(function (e) {
          if (!el.hasAttribute(e[0])) return;
          var q = nums(el.getAttribute(e[0])).map(parseFloat);
          late = Math.max(late, (q[0] || 0) + (e[1] ? q[1] || e[1] : 0) + e[2]);
        });
        if (el.hasAttribute("data-adds")) late = 0;             // its moves add up: it breathes from the first frame on
        if (late >= frames) return;
        var left = dur - F(late);
        if (late) ph = 0;
        go(tl, el, "breathe", { scaleX: 1, scaleY: 1, transformOrigin: "50% 100%" }, { scaleX: 1 - a * 0.45, scaleY: 1 + a, transformOrigin: "50% 100%", duration: left, immediateRender: !late,
          ease: function (p) { return 0.5 - 0.5 * Math.cos(ph + p * left / per * Math.PI * 2); } }, at(late));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-sway]"), function (el) {
        // it rocks on its foot: "deg seconds [phase]"
        var w = nums(el.getAttribute("data-sway")).map(parseFloat), dg = isNaN(w[0]) ? 1.2 : w[0], per = w[1] || 2.8, ph = w[2] || 0;
        tl.fromTo(el, { skewX: 0, skewY: 0, transformOrigin: "50% 100%" }, { skewX: -dg, skewY: dg, transformOrigin: "50% 100%", duration: dur, ease: function (p) { return Math.sin(ph + p * dur / per * Math.PI * 2); } }, t0);      // two skews that make a turn: it adds to an entrance's own
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-blink]"), function (el) {
        // an eyelid (class lid, one over each eye) is shut for four frames, at each of these frames: "18 70 74".
        // "every 30" is a lamp, a recording light, a colon between hours: on, and off again, every 30 frames
        var said = nums(el.getAttribute("data-blink"));
        if (said[0] === "every") {
          for (var n = Math.max(4, parseFloat(said[1]) || 30), f0 = 0; f0 < frames; f0 += n) {
            tl.set(el, { opacity: 1 }, at(f0));
            tl.set(el, { opacity: 0 }, at(f0 + Math.round(n * 0.6)));
          }
          return;
        }
        tl.set(el, { opacity: 0 }, 0);
        nums(el.getAttribute("data-blink")).map(parseFloat).forEach(function (f) {
          if (isNaN(f)) return;
          tl.set(el, { opacity: 1 }, at(f));
          tl.set(el, { opacity: 0 }, at(f + 4));
        });
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-tilt]"), function (el) {
        // turned in space: "rx0 ry0 rx1 ry1 f0 f1 [ease]" in degrees (its parent gets class o-space)
        var raw = nums(el.getAttribute("data-tilt")), w = raw.map(parseFloat), f0 = w[4] || 0, f1 = isNaN(w[5]) ? frames : w[5];
        tl.fromTo(el, { rotationX: w[0] || 0, rotationY: w[1] || 0 }, { rotationX: w[2] || 0, rotationY: w[3] || 0, duration: F(f1 - f0), ease: raw[6] || "power2.out" }, at(f0));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-sheen]"), function (el) {
        // light passes over it once: "f0 frames"
        var w = nums(el.getAttribute("data-sheen")).map(parseFloat), g = document.createElement("i");
        g.className = "o-sheen";
        el.appendChild(g);
        tl.fromTo(g, { xPercent: -160 }, { xPercent: 260, duration: F(w[1] || 26), ease: "sine.inOut" }, at(w[0] || 0));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-swap]"), function (el) {
        // its children take turns, each from its own frame on: "0,14,28"
        var fs = el.getAttribute("data-swap").split(",").map(parseFloat), kids = el.children;
        Array.prototype.forEach.call(kids, function (kid, i) {
          tl.set(kid, { opacity: i === 0 && !(fs[0] > 0) ? 1 : 0 }, 0);
          if (fs[i] > 0) tl.set(kid, { opacity: 1 }, at(fs[i]));
          if (i + 1 < fs.length) tl.set(kid, { opacity: 0 }, at(fs[i + 1]));
        });
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-scroll]"), function (el) {
        // an app's page scrolled by a thumb: "px f0 f1"; several flicks apart by ";" (each from where the last one stopped)
        var y = 0;
        el.getAttribute("data-scroll").split(";").forEach(function (one) {
          var w = nums(one).map(parseFloat);
          if (w.length < 3) return;
          go(tl, el, "scroll", { y: -y }, { y: -(y + w[0]), duration: F(w[2] - w[1]), ease: "szScroll", immediateRender: false }, at(w[1]));
          y += w[0];
        });
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-tap]"), function (el) {
        // a finger's touch, a ring that spreads: the element is <i class="o-tap" style="left:..;top:.."> and this is its frame
        var f0 = parseFloat(el.getAttribute("data-tap")) || 0;
        tl.set(el, { opacity: 0 }, 0);
        tl.fromTo(el, { opacity: 0, scale: 1.5 }, { opacity: 0.95, scale: 1, duration: F(5), ease: "power2.out", immediateRender: false }, at(f0 - 5));
        tl.fromTo(el, { scale: 1 }, { scale: 0.78, duration: F(3), ease: "power1.inOut", immediateRender: false }, at(f0));
        tl.fromTo(el, { scale: 0.78, opacity: 0.95 }, { scale: 1.9, opacity: 0, duration: F(12), ease: "power2.out", immediateRender: false }, at(f0 + 3));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-press]"), function (el) {
        // what the finger touches gives: "f0"
        var f0 = parseFloat(el.getAttribute("data-press")) || 0;
        go(tl, el, "press", { scale: 1 }, { scale: 0.955, duration: F(3), ease: "power2.out", immediateRender: false }, at(f0));
        go(tl, el, "press", { scale: 0.955 }, { scale: 1, duration: F(9), ease: "back.out(2.4)", immediateRender: false }, at(f0 + 3));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-path]"), function (el) {
        // a cursor or a thing goes from point to point: "f0 x0 y0 | f1 x1 y1 | ..." in px from its own place
        var pts = el.getAttribute("data-path").split("|").map(function (one) { return nums(one).map(parseFloat); });
        go(tl, el, "path", null, { x: pts[0][1] || 0, y: pts[0][2] || 0 }, 0);
        for (var i = 1; i < pts.length; i++) {
          go(tl, el, "path", { x: pts[i - 1][1], y: pts[i - 1][2] }, { x: pts[i][1], y: pts[i][2], duration: F(Math.max(1, pts[i][0] - pts[i - 1][0])), ease: "power2.inOut", immediateRender: false }, at(pts[i - 1][0]));
        }
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-dim]"), function (el) {
        // it steps back while something else matters: "f0 frames opacity"
        var w = nums(el.getAttribute("data-dim")).map(parseFloat);
        tl.fromTo(el, { opacity: 1 }, { opacity: isNaN(w[2]) ? 0.3 : w[2], duration: F(w[1] || 10), ease: "power1.inOut", immediateRender: false }, at(w[0] || 0));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-focus]"), function (el) {
        // the lens finds it, or lets it go: "f0 frames px0 px1"
        var w = nums(el.getAttribute("data-focus")).map(parseFloat);
        tl.fromTo(el, { filter: "blur(" + (w[2] || 0) + "px)" + look(el) }, { filter: "blur(" + (w[3] || 0) + "px)" + look(el), duration: F(w[1] || 14), ease: "sine.inOut" }, at(w[0] || 0));
      });
    });

    // the spoken words, a few at a time (tools/open_build.py writes them from voice/lines.json)
    var caps = document.getElementById("o-caps");
    if (caps) Array.prototype.forEach.call(caps.children, function (c) {
      var a = parseFloat(c.getAttribute("data-a")), b = parseFloat(c.getAttribute("data-b"));
      tl.set(c, { visibility: "hidden" }, 0);
      tl.set(c, { visibility: "visible" }, F(a));
      tl.set(c, { visibility: "hidden" }, F(b));
      if (caps.classList.contains("c-pop")) tl.fromTo(c, { scale: 0.9 }, { scale: 1, duration: F(5), ease: "back.out(2)", immediateRender: false }, F(a));
      // the word being said has its own colour, the ones before it another: read from the style's .now and .said
      var look = function (cls) { var s = document.createElement("span"); s.className = cls; c.appendChild(s); var v = getComputedStyle(s).color; c.removeChild(s); return v; };
      var wait = look(""), now = look("now"), said = look("said");
      Array.prototype.forEach.call(c.querySelectorAll("span"), function (w) {
        tl.set(w, { color: wait }, 0);
        tl.set(w, { color: now }, F(parseFloat(w.getAttribute("data-w"))));
        tl.set(w, { color: said }, F(parseFloat(w.getAttribute("data-e"))));
      });
    });

    // over the whole film (tools/open_build.py writes these boxes from <film flicker="0.05" dust="0.5" />): an old
    // projector's lamp is never steady, and specks of dust jump from picture to picture
    var total = Math.round(parseFloat(root.getAttribute("data-duration")) * FPS), g = 20261202, ff;
    function rnd01() { g = (Math.imul(g, 1664525) + 1013904223) >>> 0; return g / 4294967296; }
    var fl = document.getElementById("over-flicker"), du = document.getElementById("over-dust");
    if (fl) {
      var amp = parseFloat(fl.getAttribute("data-amp") || "0.05");
      for (ff = 0; ff < total; ff += 2) tl.set(fl, { opacity: rnd01() < 0.82 ? rnd01() * amp * 0.5 : amp * (0.6 + 0.4 * rnd01()) }, F(ff));
    }
    if (du) {
      for (ff = 0; ff < total; ff += 2) {
        tl.set(du, { backgroundPosition: Math.round(rnd01() * 1400) + "px " + Math.round(rnd01() * 1800) + "px",
          rotation: rnd01() < 0.5 ? 0 : 180 }, F(ff));
      }
    }

    // a cut on a shape: data-match="#from #to [frames] [camera] [ease]". On the scene's first frame its own thing (#to) lies where a thing of
    // the picture before (#from) lay on its last one, as large as it; then it goes to its own place. "camera": the whole picture goes with it
    Array.prototype.forEach.call(document.querySelectorAll(".sz-scene[data-match]"), function (sc) {
      var q = nums(sc.getAttribute("data-match")), from = document.querySelector(q[0]), to = document.querySelector(q[1]), camera = q.indexOf("camera") > 0;
      if (!from || !to) return;
      var t0 = parseFloat(sc.getAttribute(sc.hasAttribute("data-t0") ? "data-t0" : "data-start")), n = parseFloat(q[2]) || 16, box, host = null;
      var css = getComputedStyle(to), own = Array.prototype.some.call(to.attributes, function (x) { return /^data-(turn|zoom|pop|enter|stick|slam|spring|move|grow|float|sway|breathe|boil|toss|drop|path|tilt|scroll|shake|leave)$/.test(x.name); });
      // a thing in a row, a list or a card stays where it is in the page (a box round it would take it out of its row, and out of its style's reach)
      var inPlace = !camera && !own && [css.transform, css.translate, css.rotate, css.scale].every(function (v) { return !v || v === "none"; });
      if (inPlace) box = to;
      else if (camera) {
        box = sc.querySelector(".sz-in");
        host = sc.getAttribute("data-livehost") ? document.querySelector("#" + sc.getAttribute("data-livehost") + " .lv-in") : null;
      } else {
        box = document.createElement("div");
        box.className = "o-carry";
        if (getComputedStyle(to).zIndex !== "auto") box.style.zIndex = getComputedStyle(to).zIndex;
        to.parentNode.insertBefore(box, to);
        box.appendChild(to);
      }
      tl.seek(Math.max(0, t0 - F(1) + 0.0005));
      var a = from.getBoundingClientRect();
      tl.seek(t0 + 0.0005);
      var b = to.getBoundingClientRect(), o = box.getBoundingClientRect(), k = o.width / box.offsetWidth || 1;
      if (!a.width || !b.width) return;
      var s = Math.sqrt(a.width * a.height / (b.width * b.height));
      if (Math.abs(a.width / a.height / (b.width / b.height) - 1) > 0.35) s = Math.min(a.width / b.width, a.height / b.height) * 0.5 + s * 0.5;      // two shapes: between "fits inside" and "as large"
      var x = (a.left + a.width / 2 - o.left) / k - s * (b.left + b.width / 2 - o.left) / k, y = (a.top + a.height / 2 - o.top) / k - s * (b.top + b.height / 2 - o.top) / k;
      tl.fromTo(host ? [box, host] : box, { x: x, y: y, scale: s, transformOrigin: "0 0" }, { x: 0, y: 0, scale: 1, transformOrigin: "0 0", duration: F(n), ease: /^(sz|power|sine|expo|back|none)/.test(q[q.length - 1]) ? q[q.length - 1] : "szPush", immediateRender: false }, t0);
      if (inPlace) tl.set(box, { transformOrigin: "50% 50%" }, t0 + F(n) + 0.0005);      // from here on it can be pressed or grow from its middle again
    });

    // drawings move as drawings do: whatever lies in a box of class "drawn" changes 15 times a second, while the camera over it runs smoothly
    var end = parseFloat(root.getAttribute("data-duration")), steps = Math.max(1, Math.round(end * 15));
    if (document.querySelector(".drawn")) {
      Array.prototype.forEach.call(document.querySelectorAll(".drawn"), function (el) { el.setAttribute("data-motion-blur", "off"); });      // a drawing is held for two frames and sharp in both
      var slow = gsap.timeline({ paused: true });
      tl.getChildren(false, true, false).forEach(function (tw) {
        var own = tw.targets(), s = tw.startTime();
        if (!own.length || !own.every(function (x) { return x.closest && x.closest(".drawn"); })) return;
        tl.remove(tw);
        slow.add(tw, s);
      });
      tl.fromTo(slow, { time: 0.0005 }, { time: end + 0.0005, duration: end, ease: function (p) { return Math.min(1, Math.floor(p * steps + 0.001) / steps); } }, 0);
      slow.time(0.0005);
    }

    window.__timelines = window.__timelines || {};
    window.__timelines[id] = tl;
    tl.seek(0);
    return tl;
  }

  window.SZ = { build: build, F: F, FPS: FPS };
})();
