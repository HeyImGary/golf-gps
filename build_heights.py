"""Download ground heights for a course (Environment Agency 1 m lidar, Open Government Licence): python build_heights.py west-end

Only needed once: the hills don't move. Needs numpy and pillow. Pass a saved GeoTIFF to skip the download."""
import io, json, sys, urllib.request
import numpy as np
from PIL import Image

(S, N, W, E), FILE = {"west-end": ((53.7247, 53.7333, -1.9126, -1.8984), "heights.json"),
                      "outlane": ((53.6497, 53.6582, -1.8757, -1.8545), "outlane-heights.json"),
                      "willow-valley": ((53.6995, 53.7140, -1.7610, -1.7430), "willow-valley-heights.json"),
                      "baildon": ((53.8560, 53.8690, -1.7970, -1.7690), "baildon-heights.json"),
                      "bradford-moor": ((53.7995, 53.8060, -1.7330, -1.7230), "bradford-moor-heights.json")}[sys.argv[1]]
CRS = "http://www.opengis.net/def/crs/EPSG/0/4326"
URL = ("https://environment.data.gov.uk/spatialdata/lidar-composite-digital-terrain-model-dtm-1m/wcs"
       "?service=WCS&version=2.0.1&request=GetCoverage"
       "&coverageId=13787b9a-26a4-4775-8523-806d13af58fc__Lidar_Composite_Elevation_DTM_1m"
       f"&format=image/tiff;application=geotiff&subset=Lat({S - .0002},{N + .0002})&subset=Long({W - .0004},{E + .0004})"
       f"&subsettingCrs={CRS}&outputCrs={CRS}")
raw = open(sys.argv[2], "rb").read() if len(sys.argv) > 2 else urllib.request.urlopen(URL, timeout=90).read()
image = Image.open(io.BytesIO(raw))
dlon, _, _, lon0, _, dlat, _, lat0 = image.tag_v2[34264][:8]  # where each pixel sits on the ground
ground = np.array(image)

rows, cols = 100, 100  # about 10 m apart
lats, lons = np.linspace(S, N, rows), np.linspace(W, E, cols)
metres = ground[((lats - lat0) / dlat).astype(int)][:, ((lons - lon0) / dlon).astype(int)]
assert 30 < metres.min() and metres.max() < 400, "Some heights are missing or wrong"
with open(FILE, "w") as f:
    json.dump({"s": S, "n": N, "w": W, "e": E, "metres": [[round(float(m), 1) for m in row] for row in metres]}, f, separators=(",", ":"))
print("Saved. Heights from", metres.min(), "to", metres.max(), "metres")
