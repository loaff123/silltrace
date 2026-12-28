"""Recreate the offline grid from a locally supplied USGS GeoTIFF with GDAL 3.10.3."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

source = Path(sys.argv[1]).resolve()
assert hashlib.sha256(source.read_bytes()).hexdigest() == '9b00c16eeb5defde2296e103ec7efd126923fc9f3e976b14a79259e301584af8'
with tempfile.TemporaryDirectory() as tmp:
    tile = Path(tmp)/'clip.tif'
    subprocess.run(['gdalwarp','-q','-t_srs','EPSG:26910','-te','566000','4152300','571400','4155900','-tr','30','30','-r','near','-ovr','NONE','-et','0',source,tile],check=True)
    rows = subprocess.check_output(['gdal_translate','-q','-of','XYZ',tile,'/vsistdout/'],text=True)
z = [round(float(line.split()[2])*100) for line in rows.splitlines()]
assert len(z)==21600 and min(z)>-5000
print(json.dumps(dict(width=180,height=120,z=z,source=1949,target=5421,neighbors=4,blocked=None,geo=dict(x=566000,y=4152300,cell=30,epsg=26910)),separators=(',',':')))
