/* The studio editorial kit: motion. One paused GSAP timeline for the whole film, built from the attributes written
   on the page's own elements. Every time below is in FRAMES at 30 a second, counted from the first frame of the
   scene the element sits in (the references' own clock). Where each number was measured: study/STYLE_GUIDE.md.

   A scene (class "sz-scene clip") holds three nested boxes, .sz-in > .sz-push > .sz-out, one for each move of the
   camera, and its content inside .sz-out, in .sz-layer boxes.

   On a scene:
     data-in="down 0.19 1.38 40 28"    the new picture arrives already moving: here it slides DOWN into place from
                                       0.19 of the frame's height above, shrinks from 1.38x to 1, takes 40 frames
                                       to settle (a long tail) and starts 28 px out of focus (clear after 9 frames)
     data-push="1.9 26 85 0.5 0.32"    a push while the words are read: to 1.9x between its frames 26 and 85, about
                                       the point (0.5, 0.32) of the frame; fast after 8 frames, then a long settle
     data-out="down 0.087 0.84 8 1.45" the way out: in its last 8 frames it moves 0.087 of the height down and
                                       shrinks to 0.84x, every frame 1.45 times as far as the frame before; the cut
                                       falls on the fastest frame
   On a layer:   data-depth="1.8"      nearer than the subject (it moves 1.8 times as far on the way in and out);
                 data-drift="-60 20"   and/or it drifts this many px over the scene, steadily
   On an element inside a scene:
     data-words="6 7 slide"            its words come one by one from frame 6, 7 frames apart; kind "pop" (in place,
                                       pale then dark in 4 frames: R6), "slide" (from the right) or "rise" (from
                                       below): pale, soft and out of place, dark after 14 frames (R8, R9), or
                                       "flick" (R4: a stressed word flickers on twice, then stays)
     data-words="0,7,14,22 pop"        the same, each word on its own frame (the frames the voice says them on;
                                       tools/hf_build.py writes this from  data-words="@hook:0-4 pop")
     data-draw="10 12"                 an SVG line (pathLength="1") draws itself from frame 10 over 12 frames
     data-type="8 1"                   typed on from frame 8, one letter a frame
     data-shake="20 14 8 6"            a buzz from frame 20: 14 frames, 8 px, 6 swings, dying away
     data-lines="30 7"                 its .sz-l lines come one by one from frame 30, 7 frames apart
     data-fade="7 7"                   fades in from frame 7 over 7 frames (fast start)
     data-pop="10 12"                  fades in and settles from 0.92x over 12 frames
     data-wipe="20 24"                 uncovers from its left edge to the right over 24 frames (slow, fast, slow)
     data-move="-40 0 10 50 szSwing"   moves by (-40, 0) px between frames 10 and 50 with that ease
     data-turn="-6 0 40"               turns from -6 degrees to 0 over its first 40 frames (long tail)
     data-count="4900 173 30 93"       counts from 4900 to 173 between frames 30 and 93 (slow, fast, slow);
                                       with data-comma the number is written 2,500
     data-spring="12 0 140 16"         lands with a small spring from (0, 140) px away over 16 frames from frame 12 (R9)
     data-grow="20 14"                 a bar grows from its foot over 14 frames ("20 14 x": from its left end)
     data-move="0 -1300 40 74 szScroll"  with the ease szScroll: a page scrolled a whole screen (R5, R7)
   On a scene, also:
     data-punch="45 1.3 0.5 0.4"       a punch-in on frame 45: the same picture 1.3 times as large about that point,
                                       from one frame to the next (R2, R3); several, apart by ";"
   .sz-bars[data-code]                 is filled with the bars of a barcode (the same code gives the same bars)
*/
(function () {
  "use strict";
  var FPS = 30;
  function F(n) { return n / FPS; }
  function nums(s) { return (s || "").trim().split(/\s+/); }

  gsap.registerPlugin(CustomEase);
  CustomEase.create("szIn", "0,0,0.3,1");        // an arrival: full speed at once, a long settle (AE: out 0%, in 70%)
  CustomEase.create("szPush", "0.2,0,0,1");      // the push: fastest after about an eighth, then a long settle (AE: out 20%, in 100%)
  CustomEase.create("szSwing", "0.45,0,0.55,1"); // slow, fast, slow
  CustomEase.create("szScroll", "0.60,0,0.30,1"); // a page scrolled a whole screen (R7: 1209 px in 34 frames); use it with data-move

  function grow(r, n) {                          // the way out: each frame r times as far as the one before
    var d = Math.pow(r, n) - 1;
    return function (p) { return (Math.pow(r, p * n) - 1) / d; };
  }
  function settle(r, n) {                        // a word finding its place: each frame's step r times the one before (r < 1)
    var d = 1 - Math.pow(r, n);
    return function (p) { return (1 - Math.pow(r, p * n)) / d; };
  }
  var DIR = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0], none: [0, 0] };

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

    Array.prototype.forEach.call(document.querySelectorAll(".sz-scene"), function (sc) {
      var t0 = parseFloat(sc.getAttribute("data-start")), dur = parseFloat(sc.getAttribute("data-duration"));
      var frames = Math.round(dur * FPS);
      var inBox = sc.querySelector(".sz-in"), pushBox = sc.querySelector(".sz-push"), outBox = sc.querySelector(".sz-out");
      var layers = sc.querySelectorAll(".sz-layer");
      var inOff = [0, 0], inFrames = 0, outOff = [0, 0], outFrames = 0, outEase = null;

      if (sc.hasAttribute("data-in") && inBox) {
        var a = nums(sc.getAttribute("data-in")), d = DIR[a[0]] || DIR.none;
        var dist = parseFloat(a[1] || 0), zoom = parseFloat(a[2] || 1), blur = parseFloat(a[4] === undefined ? 28 : a[4]);
        inFrames = parseFloat(a[3] || 40);
        inOff = [-d[0] * dist * W, -d[1] * dist * H];
        tl.fromTo(inBox, { x: inOff[0], y: inOff[1], scale: zoom }, { x: 0, y: 0, scale: 1, duration: F(inFrames), ease: "szIn" }, t0);
        if (blur > 0) tl.fromTo(inBox, { filter: "blur(" + blur + "px)" }, { filter: "blur(0px)", duration: F(9), ease: "power2.out" }, t0);
      }
      if (sc.hasAttribute("data-push") && pushBox) {
        var p = nums(sc.getAttribute("data-push"));
        var ox = parseFloat(p[3] === undefined ? 0.5 : p[3]) * 100, oy = parseFloat(p[4] === undefined ? 0.5 : p[4]) * 100;
        tl.fromTo(pushBox, { scale: 1, transformOrigin: ox + "% " + oy + "%" },
          { scale: parseFloat(p[0]), transformOrigin: ox + "% " + oy + "%", duration: F(parseFloat(p[2]) - parseFloat(p[1])), ease: "szPush" }, t0 + F(parseFloat(p[1])));
      }
      if (sc.hasAttribute("data-punch") && inBox) {
        // R2, R3: a punch-in, a cut to the same picture, closer. "f scale ox oy" jumps to that size about that point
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
            // R4: a stressed word flickers on: half, full, full, less, off, off, twice, then it stays
            var steps = [0.5, 1, 1, 0.6, 0, 0, 0.5, 1, 1, 0.6, 0, 0, 1];
            tl.set(word, { opacity: 0 }, 0);
            steps.forEach(function (v, k) { tl.set(word, { opacity: v }, t + F(k)); });
          } else if (kind === "slide" || kind === "rise") {
            // R8, R9: the word shows pale, soft and out of place (to the right, or below), then darkens over about
            // 14 frames and finds its place with every frame's step 0.85 of the one before
            tl.set(word, { opacity: 0 }, 0);
            tl.fromTo(word, { opacity: 0.2 }, { opacity: 1, duration: F(14), ease: "power1.out", immediateRender: false }, t);
            if (kind === "slide") tl.fromTo(word, { x: "0.6em" }, { x: "0em", duration: F(20), ease: settle(0.85, 20), immediateRender: false }, t);
            else tl.fromTo(word, { y: "0.5em" }, { y: "0em", duration: F(20), ease: settle(0.85, 20), immediateRender: false }, t);
            tl.fromTo(word, { filter: "blur(4px)" }, { filter: "blur(0px)", duration: F(4), ease: "power1.out", immediateRender: false }, t);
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
        tl.fromTo(el, { scale: 0.92 }, { scale: 1, duration: F(n), ease: "szIn" }, at(parseFloat(w[0] || 0)));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-spring]"), function (el) {
        // R9: a thing lands with a small spring: over its place by about an eighth of the way, back under by a
        // fiftieth, then still. "f0 dx dy frames": it comes from (dx, dy) px away.
        var w = nums(el.getAttribute("data-spring")).map(parseFloat), n = w[3] || 16;
        tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: F(3), ease: "none" }, at(w[0] || 0));
        tl.fromTo(el, { x: w[1] || 0, y: w[2] || 0 }, { x: 0, y: 0, duration: F(n), immediateRender: false,
          ease: function (p) { return 1 - Math.exp(-7 * p) * Math.cos(10 * p); } }, at(w[0] || 0));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-grow]"), function (el) {
        // a bar grows to its size from its foot ("f0 frames"), or from its left end ("f0 frames x")
        var w = nums(el.getAttribute("data-grow")), across = w[2] === "x";
        tl.set(el, { transformOrigin: across ? "0% 50%" : "50% 100%" }, 0);
        tl.fromTo(el, across ? { scaleX: 0 } : { scaleY: 0 }, across ? { scaleX: 1, duration: F(parseFloat(w[1] || 14)), ease: "szPush" }
          : { scaleY: 1, duration: F(parseFloat(w[1] || 14)), ease: "szPush" }, at(parseFloat(w[0] || 0)));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-wipe]"), function (el) {
        var w = nums(el.getAttribute("data-wipe"));
        tl.fromTo(el, { clipPath: "inset(0% 100% 0% 0% round 18px)" }, { clipPath: "inset(0% 0% 0% 0% round 18px)", duration: F(parseFloat(w[1] || 24)), ease: "szSwing" }, at(parseFloat(w[0] || 0)));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-move]"), function (el) {
        var w = nums(el.getAttribute("data-move"));
        tl.fromTo(el, { x: 0, y: 0 }, { x: parseFloat(w[0]), y: parseFloat(w[1]), duration: F(parseFloat(w[3]) - parseFloat(w[2])), ease: w[4] || "szSwing", immediateRender: false }, at(parseFloat(w[2])));
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-turn]"), function (el) {
        var w = nums(el.getAttribute("data-turn"));
        tl.fromTo(el, { rotation: parseFloat(w[0]) }, { rotation: parseFloat(w[1]), duration: F(parseFloat(w[2] || 40)), ease: "szIn" }, t0);
      });
      Array.prototype.forEach.call(sc.querySelectorAll("[data-count]"), function (el) {
        var w = nums(el.getAttribute("data-count")).map(parseFloat), box = { v: w[0] };
        var commas = el.hasAttribute("data-comma");                       // 2,500 and not 2500
        tl.fromTo(box, { v: w[0] }, { v: w[1], duration: F(w[3] - w[2]), ease: "sine.inOut", immediateRender: false,
          onUpdate: function () { el.textContent = commas ? Math.round(box.v).toLocaleString("en-US") : String(Math.round(box.v)); } }, at(w[2]));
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
        // typed on, letter by letter: "f0 letters-a-frame" (the references type about one letter a frame)
        var w = nums(el.getAttribute("data-type")), f0 = parseFloat(w[0] || 0), rate = parseFloat(w[1] || 1);
        var text = el.textContent, k = 0;
        el.textContent = "";
        var word = null;
        text.split("").forEach(function (ch) {
          if (/\s/.test(ch)) { word = null; el.appendChild(document.createTextNode(ch)); return; }
          if (!word) { word = document.createElement("span"); word.style.cssText = "display:inline-block;white-space:nowrap"; el.appendChild(word); }
          var s = document.createElement("span");
          s.style.display = "inline-block";     // HyperFrames' motion blur loses plain inline letters while anything round them moves
          s.textContent = ch;
          word.appendChild(s);
          tl.set(s, { opacity: 0 }, 0);
          tl.set(s, { opacity: 1 }, at(f0 + k / rate));
          k++;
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
        tl.fromTo(el, { x: 0 }, { x: w[2] || 8, duration: F(w[1] || 14), immediateRender: false,
          ease: function (p) { return Math.sin(p * Math.PI * 2 * cyc) * (1 - p); } }, at(w[0] || 0));
      });
    });

    window.__timelines = window.__timelines || {};
    window.__timelines[id] = tl;
    tl.seek(0);
    return tl;
  }

  window.SZ = { build: build, F: F, FPS: FPS };
})();
