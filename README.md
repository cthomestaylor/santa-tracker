# Santa Tracker

A live map of Santa's flight that parents control, for getting kids into bed.

## For parents

1. Open the link on your phone or tablet. The first visit opens **Parent controls**.
2. Search for your town, add your kids' names, and pick how many minutes until he arrives.
3. Tap **Back to the tracker** and hand the screen to the kids.

To get back to the controls later, **press and hold "North Pole Flight Control" at the top for two seconds.** There is no visible button, so the kids will not find it.

While he is on the way you can:

- Mark each kid **Awake** or **Asleep**. He circles above the town and cannot land until everyone is asleep.
- Tap **He sped up** or **Slow him down** to move the arrival time.
- Tap **Reset** to send him back on patrol.

Before Christmas Eve the visitor is a **scout elf** who reports to Santa. On December 24 it becomes **Santa** himself. You can force either one under "Who is flying tonight".

Tip: use your browser's "Add to Home Screen" so it opens full screen like an app.

## Privacy

There is no server and no tracking. Names and settings are stored in your browser on your device only. The page loads map images from Esri, and the town search sends the town you type to OpenStreetMap's search service.

## Running it locally

It is a plain static site with no build step:

```
python3 -m http.server 8123
```

Then open `http://localhost:8123`.

## Credits

Map © Esri, HERE, Garmin, © OpenStreetMap contributors. Map library: Leaflet.
