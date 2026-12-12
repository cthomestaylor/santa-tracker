(function () {
  'use strict';

  var F = window.Flight;
  var MESSAGES = window.MESSAGES;
  var STORE_KEY = 'santa-tracker-v1';
  var MIN = 60000;
  var EXPIRE_MS = 10 * 60 * MIN; // a finished visit clears itself by morning
  var HOLD_MS = 2000;
  var RADIO_MS = 8000;

  function $(id) {
    return document.getElementById(id);
  }

  // ---------- Saved settings ----------

  function loadState() {
    var s = { home: null, family: '', kids: [], mode: 'auto', arrival: null, seen: false };
    try {
      var raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (raw.home && isFinite(raw.home.lat) && isFinite(raw.home.lng)) {
          s.home = {
            name: String(raw.home.name || 'our town'),
            lat: Number(raw.home.lat),
            lng: Number(raw.home.lng)
          };
        }
        if (typeof raw.family === 'string') s.family = raw.family;
        if (Array.isArray(raw.kids)) {
          s.kids = raw.kids
            .filter(function (k) {
              return k && typeof k.name === 'string' && k.name;
            })
            .map(function (k) {
              return { name: k.name, asleep: !!k.asleep };
            });
        }
        if (raw.mode === 'scout' || raw.mode === 'santa') s.mode = raw.mode;
        if (typeof raw.arrival === 'number' && isFinite(raw.arrival)) s.arrival = raw.arrival;
        s.seen = !!raw.seen;
      }
    } catch (e) {
      // Unreadable or blocked storage: start fresh.
    }
    return s;
  }

  var state = loadState();

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (e) {
      // Private browsing may refuse; the tracker still works until the tab closes.
    }
  }

  // ---------- Small helpers ----------

  function autoMode(d) {
    var dec = d.getMonth() === 11;
    if (dec && d.getDate() === 24) return 'santa';
    if (dec && d.getDate() === 25 && d.getHours() < 8) return 'santa';
    return 'scout';
  }

  function currentMode(now) {
    return state.mode === 'auto' ? autoMode(new Date(now)) : state.mode;
  }

  function nearLng(lng, ref) {
    return lng + 360 * Math.round((ref - lng) / 360);
  }

  function wrapLng(lng) {
    return ((((lng + 180) % 360) + 360) % 360) - 180;
  }

  var useKm = (function () {
    var m = /-([A-Za-z]{2})$/.exec(navigator.language || '');
    return !!m && ['US', 'GB', 'LR', 'MM'].indexOf(m[1].toUpperCase()) === -1;
  })();

  function formatDist(miles) {
    var v = useKm ? miles * 1.609344 : miles;
    var one = useKm ? 'km' : 'mile';
    var many = useKm ? 'km' : 'miles';
    if (v < 1) return 'less than 1 ' + one;
    var n = Math.round(v);
    return n.toLocaleString() + ' ' + (n === 1 ? one : many);
  }

  function formatCountdown(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    var ss = (s < 10 ? '0' : '') + s;
    if (h > 0) return h + ':' + (m < 10 ? '0' : '') + m + ':' + ss;
    return m + ':' + ss;
  }

  function formatClock(d) {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function sleepsUntilChristmas(now) {
    var d = new Date(now);
    var today = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var xmas = new Date(d.getFullYear(), 11, 25);
    if (today > xmas) xmas = new Date(d.getFullYear() + 1, 11, 25);
    return Math.round((xmas - today) / 86400000);
  }

  function joinNames(names) {
    if (names.length <= 1) return names.join('');
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  function houseName() {
    return state.family ? 'the ' + state.family + ' house' : 'your house';
  }

  // ---------- Where is he right now ----------

  var routeCache = null;

  function getRoute() {
    var h = state.home;
    var key = h.lat + ',' + h.lng + ',' + h.name;
    if (!routeCache || routeCache.key !== key) {
      routeCache = { key: key, route: F.buildRoute(h) };
    }
    return routeCache.route;
  }

  function snapshot(now) {
    var mode = currentMode(now);
    var home = state.home;
    var p;
    if (!home || !state.arrival) {
      p = F.idlePosition(now);
      return { stage: 'idle', mode: mode, pos: p, last: p.last, next: p.next, visited: p.visited };
    }
    var route = getRoute();
    if (now < state.arrival) {
      p = F.routePosition(route, state.arrival, now);
      return {
        stage: 'enroute',
        mode: mode,
        pos: p,
        last: p.last,
        next: p.next,
        visited: p.visited,
        remaining: state.arrival - now
      };
    }
    var cities = route.stops.slice(1, -1);
    var awake = state.kids.filter(function (k) {
      return !k.asleep;
    });
    if (awake.length) {
      return {
        stage: 'circling',
        mode: mode,
        pos: F.circlePosition(home, now),
        last: home,
        next: home,
        visited: cities
      };
    }
    return {
      stage: 'landed',
      mode: mode,
      pos: { lat: home.lat, lng: home.lng },
      last: home,
      next: home,
      visited: cities
    };
  }

  function desiredZoom(s, miles) {
    if (s.stage === 'idle') return 3;
    if (s.stage === 'circling' || s.stage === 'landed') return 11;
    if (s.remaining > 30 * MIN) return 3;
    if (s.remaining > 15 * MIN) return 4;
    if (miles > 1500) return 4;
    if (miles > 600) return 5;
    if (miles > 250) return 6;
    if (miles > 100) return 7;
    if (miles > 40) return 8;
    if (miles > 15) return 9;
    if (miles > 5) return 10;
    return 11;
  }

  // ---------- Map ----------

  var map = L.map('map', {
    zoomControl: false,
    attributionControl: false,
    worldCopyJump: false,
    minZoom: 2,
    maxZoom: 15
  });
  L.control.attribution({ position: 'topright', prefix: false }).addTo(map);
  // Esri's dark canvas map: free to use with attribution, no key needed.
  var ESRI = 'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/';
  L.tileLayer(ESRI + 'World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 16,
    maxNativeZoom: 16,
    attribution: 'Map &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors'
  }).addTo(map);
  // Place names, drawn over the base map.
  L.tileLayer(ESRI + 'World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 16,
    maxNativeZoom: 16
  }).addTo(map);
  map.setView([40, -40], 3);

  function sleighSvg(mode) {
    var santa = mode === 'santa';
    var body = santa ? '#d62f2f' : '#2fa866';
    var s =
      '<svg viewBox="0 0 120 70" width="96" height="56" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">';
    if (santa) {
      s += '<path d="M58 36 Q72 30 86 34" stroke="#ffd76a" stroke-width="1.5" fill="none"/>';
      s +=
        '<g stroke="#8a5a2b" stroke-width="2.4" stroke-linecap="round"><path d="M88 40l-4 11"/><path d="M93 41l1 11"/><path d="M100 40l5 10"/><path d="M96 41l-1 11"/></g>';
      s += '<ellipse cx="94" cy="36" rx="10" ry="5.5" fill="#a9713a"/>';
      s += '<path d="M101 33l5-8" stroke="#a9713a" stroke-width="5" stroke-linecap="round"/>';
      s += '<ellipse cx="108" cy="23" rx="5" ry="3.6" fill="#a9713a"/>';
      s +=
        '<g stroke="#e8d3a8" stroke-width="1.6" stroke-linecap="round" fill="none"><path d="M105 20l-3-8m1 3l-4-2"/><path d="M108 19l1-8m0 3l4-3"/></g>';
      s += '<circle cx="113.5" cy="23" r="2.4" fill="#ff3b3b"/>';
      s += '<circle cx="22" cy="26" r="9" fill="#8a5a2b"/>';
    } else {
      s += '<path d="M60 34h16" stroke="#ffd76a" stroke-width="2" stroke-linecap="round"/>';
      s += '<circle cx="82" cy="34" r="10" fill="#ffe89a" opacity=".3"/>';
      s += '<circle cx="82" cy="34" r="5" fill="#ffe89a"/>';
    }
    // Runners
    s +=
      '<path d="M12 52q-5-1-5-6M12 52h44q8 0 10-8" stroke="#ffd76a" stroke-width="2.6" fill="none" stroke-linecap="round"/>';
    s += '<path d="M22 44v8M46 44v8" stroke="#ffd76a" stroke-width="2"/>';
    // Rider
    s += '<circle cx="38" cy="27" r="9" fill="' + body + '"/>';
    s += '<circle cx="40" cy="16" r="5.5" fill="#f3c9a5"/>';
    if (santa) s += '<ellipse cx="41.5" cy="20" rx="5" ry="3.6" fill="#fff"/>';
    s += '<polygon points="34,13 46,13 33,2" fill="' + body + '"/>';
    s += '<rect x="33.5" y="11.5" width="13" height="3" rx="1.5" fill="#fff"/>';
    s += '<circle cx="32.5" cy="2.8" r="2.4" fill="#fff"/>';
    // Sleigh body
    s +=
      '<path d="M14 28q0 16 12 16h28q8 0 8-8v-4h-8q-2 6-8 6h-18q-8 0-8-10z" fill="' +
      body +
      '" stroke="#ffd76a" stroke-width="1.2"/>';
    s += '</svg>';
    return s;
  }

  function sleighIcon(mode) {
    return L.divIcon({
      className: 'sleigh-icon',
      html:
        '<div class="sleigh-flip"><div class="sleigh-tilt"><div class="sleigh-bob">' +
        sleighSvg(mode) +
        '</div></div></div>',
      iconSize: [96, 56],
      iconAnchor: [48, 30]
    });
  }

  var iconMode = currentMode(Date.now());
  var santaMarker = L.marker([84, 0], {
    icon: sleighIcon(iconMode),
    interactive: false,
    keyboard: false,
    zIndexOffset: 1000
  }).addTo(map);

  var trailLines = [0.18, 0.4, 0.75].map(function (opacity) {
    return L.polyline([], {
      color: '#ffd76a',
      weight: 3,
      opacity: opacity,
      dashArray: '2 9',
      lineCap: 'round',
      interactive: false
    }).addTo(map);
  });
  var trail = [];
  var lastTrailAt = 0;

  var giftLayer = L.layerGroup().addTo(map);
  var giftKey = '';

  var homeMarker = null;
  var homeLabelEl = null;

  function ensureHomeMarker() {
    if (!state.home) {
      if (homeMarker) {
        map.removeLayer(homeMarker);
        homeMarker = null;
      }
      return;
    }
    if (!homeMarker) {
      var wrap = document.createElement('div');
      wrap.className = 'home-icon';
      var glow = document.createElement('div');
      glow.className = 'home-glow';
      glow.textContent = '🏠';
      homeLabelEl = document.createElement('div');
      homeLabelEl.className = 'home-label';
      wrap.appendChild(glow);
      wrap.appendChild(homeLabelEl);
      homeMarker = L.marker([state.home.lat, state.home.lng], {
        icon: L.divIcon({ className: '', html: wrap, iconSize: [140, 64], iconAnchor: [70, 20] }),
        draggable: true,
        keyboard: false,
        zIndexOffset: 500
      }).addTo(map);
      homeMarker.dragging.disable();
      homeMarker.on('dragend', function () {
        var ll = homeMarker.getLatLng();
        state.home.lat = Math.max(-80, Math.min(80, ll.lat));
        state.home.lng = wrapLng(ll.lng);
        save();
      });
    }
    homeLabelEl.textContent = state.home.name;
  }

  // ---------- Following the sleigh ----------

  var follow = true;
  var pinMode = false;
  var zooming = false;
  var ownZoomAt = 0; // when this code last asked for a zoom

  // Leaflet starts an animated zoom a frame late, so a zoom is "ours" if we
  // asked for one moments ago. Any other zoom is the viewer exploring.
  function ownZoom(center, z) {
    ownZoomAt = Date.now();
    map.setView(center, z, { animate: true });
  }

  map.on('dragstart', function () {
    if (!pinMode) follow = false;
  });
  map.on('zoomstart', function () {
    zooming = true;
    if (Date.now() - ownZoomAt > 500) follow = false;
  });
  map.on('zoomend', function () {
    zooming = false;
  });

  // How far, in pixels, the map centre sits from the point being followed.
  var viewShift = { x: 0, y: 0 };

  function measureLayout() {
    var card = document.getElementById('card').getBoundingClientRect();
    var top = document.getElementById('topbar').getBoundingClientRect().height;
    document.documentElement.style.setProperty('--card-h', Math.round(card.height) + 'px');
    if (card.right < window.innerWidth - 40) {
      // Card sits at the side: only shift when it takes a real share of the width.
      viewShift.x = window.innerWidth < 1100 ? -Math.round(card.right / 2) : 0;
      viewShift.y = -Math.round(top / 2);
    } else {
      viewShift.x = 0;
      viewShift.y = Math.round((card.height - top) / 2);
    }
  }

  var disp = null; // where the sleigh is drawn (longitude kept continuous across the date line)
  var cam = null; // the smooth point the map follows and distances are measured from
  var prevCarrier = null;
  var catchUp = null;
  var facing = 1;
  var tilt = 0;
  var lastFrameAt = 0;
  var current = null;

  // ---------- Darting from house to house ----------

  var HOP_MS = 750; // one house every three quarters of a second
  var HOP_FLY = 0.6; // share of that spent in the air
  var HOP_PX = 75; // how far a hop reaches on screen, whatever the zoom
  var hop = { k: null, from: null, to: null, arc: 0, dropped: true };

  function rand(k, salt) {
    var x = Math.sin(k * 12.9898 + salt * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  // A house somewhere within reach of the flight path, different for every hop.
  function housePoint(center, radiusMiles, k) {
    var ang = rand(k, 1) * Math.PI * 2;
    var r = radiusMiles * (0.4 + 0.6 * Math.sqrt(rand(k, 2)));
    var cos = Math.max(0.2, Math.cos((center.lat * Math.PI) / 180));
    return {
      lat: Math.max(-80, Math.min(82, center.lat + (r / 69) * Math.sin(ang))),
      lng: center.lng + (r / (69 * cos)) * Math.cos(ang)
    };
  }

  function hopTarget(now, carrier, s) {
    var k = Math.floor(now / HOP_MS);
    if (hop.k !== k) {
      var cos = Math.max(0.2, Math.cos((carrier.lat * Math.PI) / 180));
      var milesPerPx = (24901 * cos) / (256 * Math.pow(2, map.getZoom()));
      var radius = HOP_PX * milesPerPx;
      if (s.stage === 'enroute' && state.home) {
        // The hops tighten as he closes in, so he finishes exactly on the house.
        var toHome = F.distMiles({ lat: carrier.lat, lng: wrapLng(carrier.lng) }, state.home);
        radius = Math.min(radius, toHome * 0.45);
      }
      hop.from = hop.k === k - 1 && hop.to ? hop.to : { lat: carrier.lat, lng: carrier.lng };
      hop.to = housePoint(carrier, radius, k);
      hop.k = k;
      hop.dropped = false;
    }
    var p = Math.min(1, (now - k * HOP_MS) / HOP_MS / HOP_FLY);
    var e = 1 - Math.pow(1 - p, 3);
    hop.arc = Math.sin(Math.PI * p);
    if (p >= 1 && !hop.dropped) {
      hop.dropped = true;
      dropGift(hop.to, s.mode);
    }
    return {
      lat: hop.from.lat + (hop.to.lat - hop.from.lat) * e,
      lng: hop.from.lng + (hop.to.lng - hop.from.lng) * e
    };
  }

  // A present (or a scout's star) pops up at each house and fades away.
  function dropGift(at, mode) {
    var m = L.marker([at.lat, at.lng], {
      icon: L.divIcon({
        className: 'pop-icon',
        html: '<span>' + (mode === 'santa' ? '🎁' : '⭐') + '</span>',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      }),
      interactive: false,
      keyboard: false
    }).addTo(map);
    setTimeout(function () {
      map.removeLayer(m);
    }, 9000);
  }

  function shiftWorld(by) {
    disp.lng += by;
    cam.lng += by;
    if (prevCarrier) prevCarrier.lng += by;
    if (hop.from) hop.from.lng += by;
    if (hop.to) hop.to.lng += by;
    trail.forEach(function (pt) {
      pt[1] += by;
    });
    // In pin mode the house stays where it is, so the view must too.
    if (!follow && !pinMode) {
      var c = map.getCenter();
      map.setView([c.lat, c.lng + by], map.getZoom(), { animate: false });
    }
  }

  function frame() {
    var now = Date.now();
    var s = snapshot(now);
    current = s;
    var sinceLast = lastFrameAt ? Math.min(1, (now - lastFrameAt) / 1000) : 0.016;

    // The carrier is the smooth flight path. The camera follows it, and the
    // sleigh darts between houses scattered around it.
    var carrier = { lat: s.pos.lat, lng: prevCarrier ? nearLng(s.pos.lng, prevCarrier.lng) : s.pos.lng };
    var before = disp ? { lat: disp.lat, lng: disp.lng } : null;

    // A sudden jump in the flight path (new arrival time, "he sped up") is flown, not teleported.
    // Measured in miles on the globe, with room for normal flying speed and slow frames.
    if (prevCarrier && disp && F.distMiles(prevCarrier, carrier) > 35 + 800 * sinceLast) {
      catchUp = { t0: now, dLat: disp.lat - carrier.lat, dLng: disp.lng - carrier.lng };
      hop.k = null;
      hop.to = null;
    }
    prevCarrier = carrier;

    var hopping = s.stage === 'idle' || s.stage === 'enroute';
    var target = hopping ? hopTarget(now, carrier, s) : carrier;
    if (!hopping) {
      hop.k = null;
      hop.to = null;
      hop.arc = 0;
    }

    var left = 0;
    if (catchUp) {
      var u = Math.min(1, (now - catchUp.t0) / 2200);
      left = 1 - u * u * (3 - 2 * u);
      if (u >= 1) catchUp = null;
    }
    var offLat = catchUp ? catchUp.dLat * left : 0;
    var offLng = catchUp ? catchUp.dLng * left : 0;
    disp = { lat: target.lat + offLat, lng: target.lng + offLng };
    cam = { lat: carrier.lat + offLat, lng: carrier.lng + offLng };

    if (disp.lng > 360) shiftWorld(-360);
    else if (disp.lng < -360) shiftWorld(360);

    santaMarker.setLatLng([Math.max(-84, Math.min(84, disp.lat)), disp.lng]);

    // Face the way he is flying, with a little nose-up or nose-down.
    var dt = Math.min(0.1, (now - lastFrameAt) / 1000) || 0.016;
    lastFrameAt = now;
    var wantTilt = 0;
    if (before) {
      var dLng = disp.lng - before.lng;
      var dLat = disp.lat - before.lat;
      if (Math.abs(dLng) > 1e-7) facing = dLng > 0 ? 1 : -1;
      if (Math.abs(dLng) + Math.abs(dLat) > 1e-7) {
        wantTilt = Math.max(-22, Math.min(22, (Math.atan2(dLat, Math.abs(dLng)) * 180) / Math.PI));
      }
    }
    tilt += (wantTilt - tilt) * Math.min(1, dt * 3);
    var el = santaMarker.getElement();
    if (el) {
      var flipEl = el.firstChild;
      if (flipEl) {
        flipEl.classList.toggle('left', facing < 0);
        // Each hop is a little leap: up off the roof, over, and down onto the next.
        flipEl.firstChild.style.transform =
          'translateY(' + (-14 * hop.arc).toFixed(1) + 'px) rotate(' + (-tilt).toFixed(1) + 'deg)';
      }
    }

    if (s.mode !== iconMode) {
      iconMode = s.mode;
      santaMarker.setIcon(sleighIcon(iconMode));
    }

    if (now - lastTrailAt > 80) {
      lastTrailAt = now;
      trail.push([Math.max(-84, Math.min(84, disp.lat)), disp.lng]);
      if (trail.length > 60) trail.shift();
      var third = Math.ceil(trail.length / 3);
      trailLines[0].setLatLngs(trail.slice(0, third + 1));
      trailLines[1].setLatLngs(trail.slice(third, 2 * third + 1));
      trailLines[2].setLatLngs(trail.slice(2 * third));
    }

    if (follow && !pinMode && !zooming && now - ownZoomAt > 400) {
      var atHome = s.stage === 'circling' || s.stage === 'landed';
      var center = atHome
        ? [state.home.lat, nearLng(state.home.lng, disp.lng)]
        : [Math.max(-80, Math.min(80, cam.lat)), cam.lng];
      var miles = state.home ? F.distMiles({ lat: cam.lat, lng: wrapLng(cam.lng) }, state.home) : 0;
      var z = desiredZoom(s, miles);
      // Centre him in the part of the map the card does not cover.
      if (viewShift.x || viewShift.y) {
        var shifted = map.unproject(map.project(center, z).add([viewShift.x, viewShift.y]), z);
        center = [shifted.lat, shifted.lng];
      }
      if (map.getZoom() !== z) {
        ownZoom(center, z);
      } else {
        map.setView(center, z, { animate: false });
      }
    }

    requestAnimationFrame(frame);
  }

  // ---------- Kids' screen text ----------

  var els = {
    clock: $('clock'),
    headline: $('headline'),
    big: $('big'),
    facts: $('facts'),
    kids: $('kids'),
    rule: $('rule'),
    radio: $('radio-text'),
    hush: $('hush'),
    hushTitle: $('hush-title'),
    hushSub: $('hush-sub'),
    btnFind: $('btn-find'),
    btnFindLabel: $('btn-find-label'),
    btnHome: $('btn-home'),
    card: $('card')
  };

  function setText(el, text) {
    if (el.textContent !== text) el.textContent = text;
  }

  function setFacts(parts) {
    // parts: alternating plain and bold strings, built with DOM nodes so names stay text.
    var key = parts.join('|');
    if (els.facts.dataset.key === key) return;
    els.facts.dataset.key = key;
    els.facts.textContent = '';
    parts.forEach(function (part, i) {
      if (i % 2) {
        var b = document.createElement('b');
        b.textContent = part;
        els.facts.appendChild(b);
      } else {
        els.facts.appendChild(document.createTextNode(part));
      }
    });
  }

  function renderChips() {
    var key = state.kids
      .map(function (k) {
        return k.name + ':' + k.asleep;
      })
      .join('|');
    if (els.kids.dataset.key === key) return;
    els.kids.dataset.key = key;
    els.kids.textContent = '';
    state.kids.forEach(function (k) {
      var chip = document.createElement('span');
      chip.className = 'chip ' + (k.asleep ? 'asleep' : 'awake');
      var name = document.createElement('span');
      name.textContent = k.name;
      var st = document.createElement('small');
      st.textContent = k.asleep ? 'Asleep 💤' : 'Awake';
      chip.appendChild(name);
      chip.appendChild(st);
      els.kids.appendChild(chip);
    });
  }

  var radioAt = 0;
  var radioStage = '';
  var radioLast = '';

  function radioBank(s) {
    var bank = MESSAGES[s.mode] || MESSAGES.santa;
    if (s.stage === 'enroute') {
      if (s.remaining > 30 * MIN) return bank.far;
      if (s.remaining > 10 * MIN) return bank.mid;
      return bank.near;
    }
    return bank[s.stage] || bank.idle;
  }

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function updateRadio(s, now, miles) {
    var bank = radioBank(s);
    var stageKey = s.mode + ':' + s.stage + ':' + bank.length + ':' + bank[0];
    if (stageKey === radioStage && now - radioAt < RADIO_MS) return;
    var awake = state.kids.filter(function (k) {
      return !k.asleep;
    });
    var asleep = state.kids.filter(function (k) {
      return k.asleep;
    });
    var ctx = {
      city: s.last && !s.last.home ? s.last.name : '',
      next: s.next && !s.next.home ? s.next.name : '',
      town: state.home ? state.home.name : '',
      house: state.home ? houseName() : '',
      miles: state.home ? formatDist(miles) : '',
      kid: awake.length ? pick(awake).name : '',
      sleeper: asleep.length ? pick(asleep).name : ''
    };
    var lines = [];
    bank.forEach(function (tpl) {
      var ok = true;
      var out = tpl.replace(/\{(\w+)\}/g, function (_, k) {
        if (!ctx[k]) ok = false;
        return ctx[k] || '';
      });
      if (ok) lines.push(out);
    });
    if (!lines.length) return;
    var choices = lines.filter(function (l) {
      return l !== radioLast;
    });
    var line = pick(choices.length ? choices : lines);
    radioAt = now;
    radioStage = stageKey;
    radioLast = line;
    els.radio.classList.add('fade');
    setTimeout(function () {
      els.radio.textContent = line;
      els.radio.classList.remove('fade');
    }, 350);
  }

  function updateGifts(s) {
    var ref = disp ? disp.lng : 0;
    var emoji = s.mode === 'santa' ? '🎁' : '⭐';
    var key =
      emoji +
      Math.round(ref / 360) +
      s.visited
        .map(function (c) {
          return c.name;
        })
        .join('|');
    if (key === giftKey) return;
    giftKey = key;
    giftLayer.clearLayers();
    s.visited.forEach(function (c) {
      L.marker([c.lat, nearLng(c.lng, ref)], {
        icon: L.divIcon({ className: 'gift-icon', html: emoji, iconSize: [20, 20], iconAnchor: [10, 10] }),
        interactive: false,
        keyboard: false
      }).addTo(giftLayer);
    });
  }

  function tick() {
    var now = Date.now();

    // A visit that finished long ago clears itself, ready for the next night.
    if (state.arrival && now - state.arrival > EXPIRE_MS) {
      resetVisit();
      if (!panel.hidden) renderPanelKids();
    }

    var s = current || snapshot(now);
    var who = s.mode === 'santa' ? 'Santa' : 'The scout elf';
    var town = state.home ? state.home.name : '';
    var here = cam ? { lat: cam.lat, lng: wrapLng(cam.lng) } : s.pos;
    var miles = state.home ? F.distMiles(here, state.home) : 0;
    var awake = state.kids
      .filter(function (k) {
        return !k.asleep;
      })
      .map(function (k) {
        return k.name;
      });

    setText(els.clock, formatClock(new Date(now)));
    setText(els.btnFindLabel, s.mode === 'santa' ? 'Find Santa' : 'Find the scout');
    els.btnFind.classList.toggle('attn', !follow);
    els.btnHome.hidden = !state.home;
    document.title = s.mode === 'santa' ? 'Santa Tracker' : 'Santa Tracker: Scout Patrol';

    var bigClass = '';
    var rule = '';

    if (s.stage === 'idle') {
      var sleeps = sleepsUntilChristmas(now);
      setText(
        els.headline,
        s.mode === 'santa' ? 'Santa is flying around the world' : 'Scout elves are on patrol tonight'
      );
      bigClass = 'words';
      setText(
        els.big,
        sleeps === 0 ? 'Merry Christmas!' : sleeps + (sleeps === 1 ? ' sleep' : ' sleeps') + ' until Christmas'
      );
      setFacts(['Last seen over ', s.last.name, ' · next stop ', s.next.name]);
      if (state.kids.length) {
        rule =
          s.mode === 'santa'
            ? 'Santa only visits when everyone is asleep.'
            : 'The scouts tell Santa who goes to bed on time.';
      }
    } else if (s.stage === 'enroute') {
      setText(els.headline, (s.mode === 'santa' ? 'Santa arrives in ' : 'The scout elf arrives over ') + town + ' in');
      setText(els.big, formatCountdown(s.remaining));
      setFacts([
        s.last.pole ? 'Getting ready at ' : 'Last seen over ',
        s.last.name,
        ' · ',
        formatDist(miles),
        ' from ' + town
      ]);
      if (awake.length) {
        rule =
          s.mode === 'santa'
            ? 'Santa cannot land until everyone is asleep.'
            : 'The scout checks every bed and reports to Santa.';
      } else if (state.kids.length) {
        rule = s.mode === 'santa' ? 'Everyone is asleep. Santa can land!' : 'Everyone is asleep. Great report coming!';
      }
    } else if (s.stage === 'circling') {
      setText(els.headline, who + ' is circling above ' + town + '!');
      bigClass = 'words pulse';
      setText(els.big, 'Waiting for ' + joinNames(awake));
      setFacts(['Right above ', houseName(), '']);
      rule =
        s.mode === 'santa'
          ? 'Santa cannot land until everyone is asleep.'
          : 'The scout is writing down who is still awake.';
    } else {
      setText(els.headline, who + ' is at ' + houseName());
      bigClass = 'words';
      setText(els.big, 'Shh...');
      setFacts(['', '', '']);
    }

    els.big.className = bigClass;
    setText(els.rule, rule);
    renderChips();

    var landed = s.stage === 'landed';
    if (landed) {
      if (s.mode === 'santa') {
        setText(els.hushTitle, 'Shh... Santa is here.');
        setText(els.hushSub, 'Everyone at ' + houseName() + ' is asleep. Stay in bed. No peeking!');
      } else {
        setText(els.hushTitle, 'Everyone is asleep.');
        setText(els.hushSub, 'Scout report sent to Santa: all in bed on time at ' + houseName() + '. Good night!');
      }
    }
    els.hush.hidden = !landed;

    updateRadio(s, now, miles);
    updateGifts(s);

    if (homeMarker && state.home && !pinMode) {
      homeMarker.setLatLng([state.home.lat, nearLng(state.home.lng, disp ? disp.lng : 0)]);
    }

    if (!panel.hidden) updatePanelStatus(now);
  }

  // Keep the map buttons clear of the card, whatever its height.
  if (window.ResizeObserver) {
    new ResizeObserver(measureLayout).observe(els.card);
  }
  window.addEventListener('resize', measureLayout);
  measureLayout();

  // iOS ignores user-scalable=no, so stop pinches outside the map from zooming the whole page.
  document.addEventListener('gesturestart', function (e) {
    if (!e.target.closest || !e.target.closest('#map')) e.preventDefault();
  });

  els.btnFind.addEventListener('click', function () {
    follow = true;
  });
  els.btnHome.addEventListener('click', function () {
    if (!state.home) return;
    follow = false;
    ownZoom([state.home.lat, nearLng(state.home.lng, disp ? disp.lng : 0)], 11);
  });

  // ---------- Parent panel ----------

  var panel = $('panel');
  var pTown = $('p-town');
  var pResults = $('p-results');
  var pHomeStatus = $('p-home-status');
  var pFamily = $('p-family');
  var pKids = $('p-kids');
  var pKidName = $('p-kid-name');
  var pArrivalStatus = $('p-arrival-status');
  var pCustom = $('p-custom');
  var pinBanner = $('pin-banner');

  function resetVisit() {
    state.arrival = null;
    state.kids.forEach(function (k) {
      k.asleep = false;
    });
    save();
  }

  function setHome(name, lat, lng) {
    state.home = { name: name, lat: lat, lng: wrapLng(lng) };
    save();
    ensureHomeMarker();
    renderHomeStatus();
  }

  function renderHomeStatus() {
    setText(
      pHomeStatus,
      state.home ? 'Home is set: ' + state.home.name + ' ✓' : 'No home set yet. Search for your town first.'
    );
  }

  function resultsMessage(text) {
    pResults.textContent = '';
    var p = document.createElement('div');
    p.className = 'msg';
    p.textContent = text;
    pResults.appendChild(p);
  }

  var searching = false;
  var searchedText = null; // what was last searched for, so it is not mistaken for a new label

  function searchTown() {
    var q = pTown.value.trim();
    if (!q || searching) return;
    searching = true;
    searchedText = q;
    resultsMessage('Searching...');
    var url =
      'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(q);
    var options = { headers: { Accept: 'application/json' } };
    var giveUp = null;
    if (window.AbortController) {
      var ctl = new AbortController();
      options.signal = ctl.signal;
      giveUp = setTimeout(function () {
        ctl.abort();
      }, 10000);
    }
    fetch(url, options)
      .then(function (r) {
        if (!r.ok) throw new Error('search failed');
        return r.json();
      })
      .then(function (list) {
        pResults.textContent = '';
        if (!Array.isArray(list) || !list.length) {
          resultsMessage('No match. Try adding the state or country, or place the pin on the map.');
          return;
        }
        list.forEach(function (item) {
          var lat = parseFloat(item.lat);
          var lng = parseFloat(item.lon);
          if (!isFinite(lat) || !isFinite(lng)) return;
          var label = String(item.display_name || q);
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = label;
          btn.addEventListener('click', function () {
            var name = String(item.name || label.split(',')[0]).trim() || q;
            pTown.value = name;
            searchedText = null;
            pResults.textContent = '';
            setHome(name, lat, lng);
          });
          pResults.appendChild(btn);
        });
      })
      .catch(function () {
        resultsMessage('Search is not working right now. Place the pin on the map instead.');
      })
      .then(function () {
        clearTimeout(giveUp);
        searching = false;
      });
  }

  // A label typed without searching renames the saved home; a search that was
  // never picked from does not.
  function applyTypedTownName() {
    var name = pTown.value.trim().slice(0, 40);
    if (!state.home || !name || name === state.home.name || name === searchedText) return;
    state.home.name = name;
    save();
    ensureHomeMarker();
    renderHomeStatus();
  }

  $('p-search').addEventListener('click', searchTown);
  pTown.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchTown();
    }
  });

  pFamily.addEventListener('input', function () {
    state.family = pFamily.value.trim().slice(0, 30);
    save();
  });

  function renderPanelKids() {
    pKids.textContent = '';
    $('p-kids-hint').hidden = state.kids.length > 0;
    state.kids.forEach(function (k, i) {
      var row = document.createElement('div');
      row.className = 'kid-row';
      var name = document.createElement('span');
      name.className = 'kid-name';
      name.textContent = k.name;
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'kid-toggle' + (k.asleep ? ' asleep' : '');
      toggle.textContent = k.asleep ? 'Asleep 💤' : 'Awake';
      toggle.setAttribute('aria-label', k.name + ' is ' + (k.asleep ? 'asleep' : 'awake') + '. Tap to change.');
      toggle.addEventListener('click', function () {
        k.asleep = !k.asleep;
        save();
        renderPanelKids();
      });
      var remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'kid-remove';
      remove.textContent = '✕';
      remove.setAttribute('aria-label', 'Remove ' + k.name);
      remove.addEventListener('click', function () {
        state.kids.splice(i, 1);
        save();
        renderPanelKids();
      });
      row.appendChild(name);
      row.appendChild(toggle);
      row.appendChild(remove);
      pKids.appendChild(row);
    });
  }

  function addKid() {
    var name = pKidName.value.trim().slice(0, 20);
    if (!name || state.kids.length >= 8) return;
    state.kids.push({ name: name, asleep: false });
    save();
    pKidName.value = '';
    renderPanelKids();
  }

  $('p-kid-add').addEventListener('click', addKid);
  pKidName.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      addKid();
    }
  });

  function renderMode() {
    Array.prototype.forEach.call($('p-mode').children, function (btn) {
      btn.classList.toggle('on', btn.dataset.mode === state.mode);
    });
  }

  $('p-mode').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-mode]');
    if (!btn) return;
    state.mode = btn.dataset.mode;
    save();
    renderMode();
  });

  var arrivalNotice = null; // a short-lived message that outranks the usual status line

  function updatePanelStatus(now) {
    var text;
    if (arrivalNotice && now < arrivalNotice.until) {
      text = arrivalNotice.text;
    } else if (!state.arrival) {
      text = 'No arrival set. Pick how long until he gets to your town.';
    } else if (now < state.arrival) {
      text =
        'Arrives at ' +
        formatClock(new Date(state.arrival)) +
        ' (' +
        formatCountdown(state.arrival - now) +
        ' from now).';
    } else {
      var anyAwake = state.kids.some(function (k) {
        return !k.asleep;
      });
      text = anyAwake
        ? 'He is circling. Mark everyone asleep above to let him land.'
        : 'He has landed. Reset when you are done.';
    }
    setText(pArrivalStatus, text);
  }

  function setArrival(minutes) {
    if (!state.home) {
      arrivalNotice = { text: 'Set your town first (step 1), then pick a time.', until: Date.now() + 8000 };
      updatePanelStatus(Date.now());
      pTown.focus();
      return;
    }
    if (!isFinite(minutes) || minutes <= 0) return;
    arrivalNotice = null;
    state.arrival = Date.now() + Math.min(minutes, 24 * 60) * MIN;
    save();
    follow = true;
    updatePanelStatus(Date.now());
  }

  $('p-presets').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-min]');
    if (btn) setArrival(Number(btn.dataset.min));
  });
  $('p-custom-set').addEventListener('click', function () {
    setArrival(parseFloat(pCustom.value));
    pCustom.value = '';
  });
  $('p-faster').addEventListener('click', function () {
    if (!state.arrival) return;
    var now = Date.now();
    if (state.arrival <= now) return;
    state.arrival = Math.min(state.arrival, Math.max(now + 30000, state.arrival - 5 * MIN));
    save();
    updatePanelStatus(now);
  });
  $('p-slower').addEventListener('click', function () {
    if (!state.arrival) return;
    var now = Date.now();
    state.arrival = Math.max(state.arrival, now) + 10 * MIN;
    save();
    updatePanelStatus(now);
  });
  $('p-reset').addEventListener('click', function () {
    resetVisit();
    renderPanelKids();
    updatePanelStatus(Date.now());
  });

  function openPanel() {
    if (pinMode) return;
    pTown.value = state.home ? state.home.name : pTown.value;
    pFamily.value = state.family;
    searchedText = null;
    arrivalNotice = null;
    pResults.textContent = '';
    renderHomeStatus();
    renderPanelKids();
    renderMode();
    updatePanelStatus(Date.now());
    panel.hidden = false;
    panel.scrollTop = 0;
  }

  function closePanel() {
    applyTypedTownName();
    panel.hidden = true;
    if (!state.seen) {
      state.seen = true;
      save();
    }
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    map.invalidateSize();
  }

  $('p-close').addEventListener('click', closePanel);

  // Placing the house by hand, for when search fails or picks the wrong spot.
  $('p-pin').addEventListener('click', function () {
    var isNew = !state.home;
    if (isNew) {
      var c = map.getCenter();
      setHome(pTown.value.trim().slice(0, 40) || 'our town', Math.max(-80, Math.min(80, c.lat)), c.lng);
    }
    closePanel();
    pinMode = true;
    follow = false;
    document.body.classList.add('pin-mode');
    pinBanner.hidden = false;
    var ll = [state.home.lat, state.home.lng];
    homeMarker.setLatLng(ll);
    homeMarker.dragging.enable();
    // A brand-new pin starts zoomed out so the parent can see where on Earth it is.
    map.setView(ll, isNew ? 4 : Math.max(map.getZoom(), 9), { animate: false });
  });

  $('pin-done').addEventListener('click', function () {
    pinMode = false;
    homeMarker.dragging.disable();
    document.body.classList.remove('pin-mode');
    pinBanner.hidden = true;
    follow = true;
    openPanel();
  });

  // The secret way in: press and hold the title.
  var title = $('title');
  var holdTimer = null;

  function cancelHold() {
    clearTimeout(holdTimer);
    holdTimer = null;
  }

  title.addEventListener('pointerdown', function () {
    cancelHold();
    holdTimer = setTimeout(openPanel, HOLD_MS);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (name) {
    title.addEventListener(name, cancelHold);
  });
  title.addEventListener('contextmenu', function (e) {
    e.preventDefault();
  });

  // ---------- Keep the screen on while it is being watched ----------

  var wakeLock = null;

  function keepAwake() {
    if (!navigator.wakeLock || document.visibilityState !== 'visible') return;
    navigator.wakeLock
      .request('screen')
      .then(function (lock) {
        wakeLock = lock;
      })
      .catch(function () {
        // Not allowed right now (low battery, no gesture yet). Harmless.
      });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && !(wakeLock && !wakeLock.released)) keepAwake();
  });
  document.addEventListener('pointerdown', function once() {
    document.removeEventListener('pointerdown', once);
    keepAwake();
  });

  // ---------- Start ----------

  ensureHomeMarker();
  requestAnimationFrame(frame);
  tick();
  setInterval(tick, 250);
  keepAwake();

  if (!state.seen || location.hash === '#setup') openPanel();

  window.SantaTracker = { autoMode: autoMode };
})();
