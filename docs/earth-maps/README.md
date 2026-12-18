# Maps for the Earth on the home page

`bake.py` makes the four small images in `public/assets/earth/` from open data. You only need it to change the maps.

| File to download, and the name `bake.py` expects | Used for | Source |
| --- | --- | --- |
| [countries-50m.json](https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json) → `countries.json` | Coastlines and borders | Natural Earth (public domain), packaged by world-atlas |
| [dnb_land_ocean_ice.2012.3600x1800.jpg](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/79000/79765/dnb_land_ocean_ice.2012.3600x1800.jpg) → `lights.jpg` | City lights | NASA Earth Observatory / NOAA NGDC, Suomi NPP, 2012 |
| [earth-topology.png](https://cdn.jsdelivr.net/npm/three-globe@2.31.0/example/img/earth-topology.png) → `topo.png` | Mountains | Packaged by three-globe (MIT) |

```sh
pip install numpy pillow
python bake.py folder-with-the-downloads ../../public/assets/earth
```

It also writes `hosts.txt` (the bright places listed in `globe.js`) and `preview.png`; delete them from `assets/earth/` afterwards. The disputed line between Morocco and Western Sahara is not drawn.
