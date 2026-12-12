// World cities used as stops on the flight. [name, latitude, longitude]
(function (global) {
  'use strict';

  var raw = [
    // North America
    ['New York', 40.71, -74.01], ['Boston', 42.36, -71.06], ['Philadelphia', 39.95, -75.17],
    ['Washington, D.C.', 38.91, -77.04], ['Atlanta', 33.75, -84.39], ['Miami', 25.76, -80.19],
    ['Orlando', 28.54, -81.38], ['Charlotte', 35.23, -80.84], ['Nashville', 36.16, -86.78],
    ['New Orleans', 29.95, -90.07], ['Houston', 29.76, -95.37], ['Dallas', 32.78, -96.8],
    ['San Antonio', 29.42, -98.49], ['Oklahoma City', 35.47, -97.52], ['Kansas City', 39.1, -94.58],
    ['St. Louis', 38.63, -90.2], ['Chicago', 41.88, -87.63], ['Detroit', 42.33, -83.05],
    ['Cleveland', 41.5, -81.69], ['Pittsburgh', 40.44, -80.0], ['Indianapolis', 39.77, -86.16],
    ['Minneapolis', 44.98, -93.27], ['Omaha', 41.26, -95.93], ['Denver', 39.74, -104.99],
    ['Salt Lake City', 40.76, -111.89], ['Phoenix', 33.45, -112.07], ['Las Vegas', 36.17, -115.14],
    ['Los Angeles', 34.05, -118.24], ['San Diego', 32.72, -117.16], ['San Francisco', 37.77, -122.42],
    ['Portland', 45.52, -122.68], ['Seattle', 47.61, -122.33], ['Boise', 43.62, -116.2],
    ['Albuquerque', 35.08, -106.65], ['Billings', 45.78, -108.5], ['Memphis', 35.15, -90.05],
    ['Anchorage', 61.22, -149.9], ['Honolulu', 21.31, -157.86], ['Toronto', 43.65, -79.38],
    ['Montreal', 45.5, -73.57], ['Vancouver', 49.28, -123.12], ['Calgary', 51.05, -114.07],
    ['Winnipeg', 49.9, -97.14], ['Halifax', 44.65, -63.58], ['Mexico City', 19.43, -99.13],
    ['Havana', 23.11, -82.37], ['San Juan', 18.47, -66.11],
    // South America
    ['Bogotá', 4.71, -74.07], ['Lima', -12.05, -77.04], ['Santiago', -33.45, -70.67],
    ['Buenos Aires', -34.6, -58.38], ['São Paulo', -23.55, -46.63], ['Rio de Janeiro', -22.91, -43.17],
    ['Caracas', 10.48, -66.9], ['Quito', -0.18, -78.47],
    // Europe
    ['Reykjavik', 64.15, -21.94], ['Dublin', 53.35, -6.26], ['London', 51.51, -0.13],
    ['Paris', 48.86, 2.35], ['Madrid', 40.42, -3.7], ['Lisbon', 38.72, -9.14],
    ['Rome', 41.9, 12.5], ['Berlin', 52.52, 13.4], ['Amsterdam', 52.37, 4.9],
    ['Oslo', 59.91, 10.75], ['Stockholm', 59.33, 18.07], ['Helsinki', 60.17, 24.94],
    ['Warsaw', 52.23, 21.01], ['Vienna', 48.21, 16.37], ['Athens', 37.98, 23.73],
    ['Istanbul', 41.01, 28.98], ['Kyiv', 50.45, 30.52], ['Moscow', 55.76, 37.62],
    ['Rovaniemi', 66.5, 25.73],
    // Africa
    ['Cairo', 30.04, 31.24], ['Lagos', 6.52, 3.38], ['Nairobi', -1.29, 36.82],
    ['Johannesburg', -26.2, 28.05], ['Cape Town', -33.92, 18.42], ['Casablanca', 33.57, -7.59],
    ['Accra', 5.6, -0.19], ['Addis Ababa', 9.03, 38.74],
    // Asia
    ['Dubai', 25.2, 55.27], ['Tehran', 35.69, 51.39], ['Karachi', 24.86, 67.01],
    ['Delhi', 28.61, 77.21], ['Mumbai', 19.08, 72.88], ['Dhaka', 23.81, 90.41],
    ['Bangkok', 13.76, 100.5], ['Singapore', 1.35, 103.82], ['Jakarta', -6.21, 106.85],
    ['Manila', 14.6, 120.98], ['Hong Kong', 22.32, 114.17], ['Shanghai', 31.23, 121.47],
    ['Beijing', 39.9, 116.41], ['Seoul', 37.57, 126.98], ['Tokyo', 35.68, 139.69],
    ['Ulaanbaatar', 47.89, 106.91], ['Novosibirsk', 55.01, 82.94], ['Vladivostok', 43.12, 131.89],
    // Oceania
    ['Sydney', -33.87, 151.21], ['Melbourne', -37.81, 144.96], ['Brisbane', -27.47, 153.03],
    ['Perth', -31.95, 115.86], ['Auckland', -36.85, 174.76], ['Suva', -18.14, 178.44],
    ['Port Moresby', -9.44, 147.18]
  ];

  global.CITIES = raw.map(function (c) {
    return { name: c[0], lat: c[1], lng: c[2] };
  });

  // The loop flown when no arrival is set: east to west, the way Santa travels.
  global.IDLE_TOUR = [
    'Auckland', 'Sydney', 'Tokyo', 'Beijing', 'Singapore', 'Delhi', 'Dubai', 'Moscow',
    'Cairo', 'Nairobi', 'Johannesburg', 'Rome', 'Paris', 'London', 'Reykjavik',
    'Rio de Janeiro', 'Buenos Aires', 'Lima', 'Mexico City', 'Miami', 'New York',
    'Toronto', 'Chicago', 'Denver', 'Los Angeles', 'Vancouver', 'Anchorage', 'Honolulu'
  ];
})(window);
