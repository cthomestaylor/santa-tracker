// Where the sleigh is at any moment. Everything here is a pure function of the
// clock, so a reload or a locked phone never restarts the flight.
(function (global) {
  'use strict';

  var RAD = Math.PI / 180;
  var MIN = 60000;

  // Route shape: the pole, ten cities that get closer to home, then home.
  // RANKS picks cities by how near they are to home (0 = nearest).
  var RANKS = [85, 60, 40, 25, 16, 10, 6, 3, 1, 0];
  // Minutes before arrival at which each stop is reached (the pole is left at 90).
  var OFFSETS = [90, 75, 62, 50, 40, 31, 23, 16, 10, 6, 3, 0];
  var DWELL = 0.1; // share of each leg spent sitting at the stop
  var IDLE_LEG_MS = 50000;

  function toVec(p) {
    var la = p.lat * RAD;
    var lo = p.lng * RAD;
    return [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)];
  }

  // Point a fraction t of the way from a to b along the great circle.
  function slerp(a, b, t) {
    var va = toVec(a);
    var vb = toVec(b);
    var dot = Math.max(-1, Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
    var ang = Math.acos(dot);
    var s = Math.sin(ang);
    var wa;
    var wb;
    if (s < 1e-6) {
      wa = 1 - t;
      wb = t;
    } else {
      wa = Math.sin((1 - t) * ang) / s;
      wb = Math.sin(t * ang) / s;
    }
    var x = wa * va[0] + wb * vb[0];
    var y = wa * va[1] + wb * vb[1];
    var z = wa * va[2] + wb * vb[2];
    return { lat: Math.atan2(z, Math.hypot(x, y)) / RAD, lng: Math.atan2(y, x) / RAD };
  }

  function distMiles(a, b) {
    var dLat = (b.lat - a.lat) * RAD;
    var dLng = (b.lng - a.lng) * RAD;
    var h =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function smooth(u) {
    return u * u * (3 - 2 * u);
  }

  function legProgress(u) {
    var p = (u - DWELL) / (1 - DWELL);
    return smooth(Math.max(0, Math.min(1, p)));
  }

  function buildRoute(home) {
    var near = global.CITIES.filter(function (c) {
      return distMiles(c, home) > 25;
    }).sort(function (a, b) {
      return distMiles(a, home) - distMiles(b, home);
    });
    var stops = [{ name: 'the North Pole', lat: 84, lng: home.lng, pole: true }];
    var used = {};
    RANKS.forEach(function (rank) {
      var c = near[Math.min(rank, near.length - 1)];
      // Never repeat a city; fall back to the next nearest unused one.
      var i = Math.min(rank, near.length - 1);
      while (c && used[c.name] && i > 0) {
        i -= 1;
        c = near[i];
      }
      if (c && !used[c.name]) {
        used[c.name] = true;
        stops.push(c);
      }
    });
    stops.push({ name: home.name, lat: home.lat, lng: home.lng, home: true });
    // If a short city list ever drops a stop, trim the schedule from the far end.
    var offsets = OFFSETS.slice(OFFSETS.length - stops.length);
    return { stops: stops, offsets: offsets };
  }

  // Position on a route for a given arrival time.
  function routePosition(route, arrival, now) {
    var stops = route.stops;
    var offsets = route.offsets;
    var m = (arrival - now) / MIN;
    if (m >= offsets[0]) {
      return { lat: stops[0].lat, lng: stops[0].lng, last: stops[0], next: stops[1], visited: [] };
    }
    var i = 0;
    while (i < offsets.length - 2 && m <= offsets[i + 1]) {
      i += 1;
    }
    var span = offsets[i] - offsets[i + 1];
    var u = span > 0 ? (offsets[i] - m) / span : 1;
    var p = slerp(stops[i], stops[i + 1], legProgress(u));
    return {
      lat: p.lat,
      lng: p.lng,
      last: stops[i],
      next: stops[i + 1],
      visited: stops.slice(1, i + 1)
    };
  }

  var tourCache = null;
  function tour() {
    if (!tourCache) {
      var byName = {};
      global.CITIES.forEach(function (c) {
        byName[c.name] = c;
      });
      tourCache = global.IDLE_TOUR.map(function (n) {
        return byName[n];
      }).filter(Boolean);
    }
    return tourCache;
  }

  // The endless practice loop flown when no arrival is set.
  function idlePosition(now) {
    var stops = tour();
    var n = stops.length;
    var total = n * IDLE_LEG_MS;
    var t = ((now % total) + total) % total;
    var i = Math.floor(t / IDLE_LEG_MS);
    var u = (t - i * IDLE_LEG_MS) / IDLE_LEG_MS;
    var a = stops[i];
    var b = stops[(i + 1) % n];
    var p = slerp(a, b, legProgress(u));
    var visited = [];
    for (var k = 4; k >= 0; k -= 1) {
      visited.push(stops[(((i - k) % n) + n) % n]);
    }
    return { lat: p.lat, lng: p.lng, last: a, next: b, visited: visited };
  }

  // A slow loop above the house while waiting for everyone to fall asleep.
  function circlePosition(home, now) {
    var ang = ((now % 20000) / 20000) * Math.PI * 2;
    var r = 0.03;
    var stretch = 1 / Math.max(0.2, Math.cos(home.lat * RAD));
    return { lat: home.lat + r * Math.sin(ang), lng: home.lng + r * stretch * Math.cos(ang) };
  }

  global.Flight = {
    slerp: slerp,
    distMiles: distMiles,
    buildRoute: buildRoute,
    routePosition: routePosition,
    idlePosition: idlePosition,
    circlePosition: circlePosition
  };
})(window);
