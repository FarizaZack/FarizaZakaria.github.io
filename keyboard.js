/* Mini shortcut keyboard — behaviour layer.
   Vanilla JS, self-contained IIFE. The keys are plain <a> links,
   so everything here is enhancement only: pointer tilt on the
   board, press/spring animation classes, and an idle float that
   runs only while the keyboard is on screen. Respects reduced
   motion. Removable: delete this file + keyboard.css + the
   .kbwrap block in index.html. */

(function () {
	var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	var wrap = document.getElementById('kbWrap');
	var scene = document.getElementById('kbScene');
	var board = document.getElementById('kbBoard');
	if (!wrap || !scene || !board) return;

	/* ---------- interaction layer ----------
	   The 3D board is visual-only (pointer-events: none in CSS):
	   Chromium hit-tests rotated preserve-3d subtrees with geometry
	   that does not match what it paints (verified: phantom and
	   missing hit zones). getBoundingClientRect DOES return the
	   painted projection, so a flat transparent pad is placed over
	   each cap and forwards hover, press and click to the real key.
	   Keyboard users still operate the real links directly. */
	var hits = document.createElement('div');
	hits.className = 'kb__hits';
	hits.setAttribute('aria-hidden', 'true');
	wrap.appendChild(hits); /* last child: sits above the 3D scene */

	var keys = [].slice.call(board.querySelectorAll('.kb__key'));
	var entries = keys.map(function (k) {
		function down() {
			k.classList.remove('is-up');
			k.classList.add('is-down');
		}
		function up() {
			if (!k.classList.contains('is-down')) return;
			k.classList.remove('is-down');
			if (!reduced) {
				k.classList.add('is-up');
				setTimeout(function () { k.classList.remove('is-up'); }, 450);
			}
		}
		/* keyboard access: show the same press on Enter (real link) */
		k.addEventListener('keydown', function (e) {
			if (e.key === 'Enter' && !e.repeat) down();
		});
		k.addEventListener('keyup', function (e) {
			if (e.key === 'Enter') up();
		});
		return { k: k, down: down, up: up, quad: null };
	});

	/* measure each cap's PAINTED quadrilateral by probing its four
	   corners with zero-size markers (getBoundingClientRect returns
	   painting-accurate projected positions). Coordinates are stored
	   relative to the wrapper, which cancels the hero entrance
	   transform and the idle float. Quads are expanded ~10% around
	   their centroid for easier aiming. */
	function measure() {
		var w = wrap.getBoundingClientRect();
		entries.forEach(function (en) {
			var cap = en.k.querySelector('.kb__face--top');
			if (!cap) return;
			var corners = [['0', '0'], ['100%', '0'], ['100%', '100%'], ['0', '100%']].map(function (c) {
				var m = document.createElement('span');
				m.style.cssText = 'position:absolute;width:0;height:0;left:' + c[0] + ';top:' + c[1] + ';';
				cap.appendChild(m);
				var r = m.getBoundingClientRect();
				cap.removeChild(m);
				return [r.left - w.left, r.top - w.top];
			});
			var cx = 0, cy = 0;
			corners.forEach(function (p) { cx += p[0] / 4; cy += p[1] / 4; });
			en.quad = corners.map(function (p) {
				return [cx + (p[0] - cx) * 1.1, cy + (p[1] - cy) * 1.1];
			});
		});
	}
	function inQuad(q, x, y) {
		var sign = 0;
		for (var i = 0; i < 4; i++) {
			var a = q[i], b = q[(i + 1) % 4];
			var cr = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
			if (cr !== 0) {
				var s = cr > 0 ? 1 : -1;
				if (sign === 0) sign = s;
				else if (s !== sign) return false;
			}
		}
		return true;
	}
	function keyAt(cx, cy) {
		var w = wrap.getBoundingClientRect();
		var x = cx - w.left, y = cy - w.top;
		/* front row last in DOM = painted nearest, so test in reverse */
		for (var i = entries.length - 1; i >= 0; i--) {
			if (entries[i].quad && inQuad(entries[i].quad, x, y)) return entries[i];
		}
		return null;
	}

	var cur = null;
	hits.addEventListener('pointermove', function (e) {
		var en = keyAt(e.clientX, e.clientY);
		if (en !== cur) {
			if (cur) { cur.k.classList.remove('is-hover'); cur.up(); }
			cur = en;
			if (cur) cur.k.classList.add('is-hover');
			hits.style.cursor = cur ? 'pointer' : '';
		}
	});
	hits.addEventListener('pointerleave', function () {
		if (cur) { cur.k.classList.remove('is-hover'); cur.up(); cur = null; hits.style.cursor = ''; }
	});
	hits.addEventListener('pointerdown', function (e) {
		var en = keyAt(e.clientX, e.clientY);
		if (en) en.down();
	});
	hits.addEventListener('pointerup', function (e) {
		var en = keyAt(e.clientX, e.clientY);
		if (en) en.up();
	});
	hits.addEventListener('click', function (e) {
		var en = keyAt(e.clientX, e.clientY);
		if (en) { e.preventDefault(); en.k.click(); }
	});

	measure();
	window.addEventListener('load', measure);
	window.addEventListener('resize', measure);
	setTimeout(measure, 1800); /* after the hero entrance settles */

	if (reduced) return; /* no tilt, no idle float */

	/* ---------- pointer tilt (rAF-throttled, like the ledger grid) ---------- */
	var raf = null, px = 0, py = 0, over = false;
	var MAX = 2.5; /* degrees — kept small so keys don't shift away from the cursor */
	function applyTilt() {
		raf = null;
		var r = wrap.getBoundingClientRect();
		var dx = (px - (r.left + r.width / 2)) / (r.width / 2);   /* -1 … 1 */
		var dy = (py - (r.top + r.height / 2)) / (r.height / 2);
		dx = Math.max(-1, Math.min(1, dx));
		dy = Math.max(-1, Math.min(1, dy));
		wrap.style.setProperty('--tx', (dx * MAX).toFixed(2) + 'deg');
		wrap.style.setProperty('--ty', (-dy * MAX).toFixed(2) + 'deg');
	}
	wrap.addEventListener('pointermove', function (e) {
		if (e.pointerType === 'touch') return;
		px = e.clientX; py = e.clientY;
		if (!over) { over = true; scene.classList.remove('is-settle'); }
		if (!raf) raf = requestAnimationFrame(applyTilt);
	});
	wrap.addEventListener('pointerleave', function () {
		over = false;
		scene.classList.add('is-settle'); /* eased return to rest */
		wrap.style.setProperty('--tx', '0deg');
		wrap.style.setProperty('--ty', '0deg');
	});

	/* ---------- idle float, only while visible ---------- */
	if ('IntersectionObserver' in window) {
		var io = new IntersectionObserver(function (entries) {
			wrap.classList.toggle('is-idle', entries[0].isIntersecting);
		}, { threshold: 0.2 });
		io.observe(wrap);
	} else {
		wrap.classList.add('is-idle');
	}
})();
