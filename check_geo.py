"""Optional GDAL round trip for every cell centre and threshold in the bay example."""
import json
from pathlib import Path
import subprocess
import tempfile


with tempfile.TemporaryDirectory() as temp:
    grid = Path(temp)/'first.asc'
    cli = ['node', 'cli.mjs']
    fixture = 'examples/bay.json'
    grid.write_bytes(subprocess.check_output([*cli,'asc',fixture]))
    levels = json.loads(subprocess.check_output([*cli,'solve',fixture]))['levels']
    xyz = subprocess.check_output(['gdal_translate','-q','-of','XYZ',grid,'/vsistdout/'],text=True)
    rows = xyz.splitlines()
    assert len(rows) == len(levels) == 21600
    for i,row in enumerate(rows):
        x,y,v = map(float,row.split())
        assert x == 566015 + (i%180)*30
        assert y == 4155885 - (i//180)*30
        assert v == levels[i]
    print('GDAL verified 21600 cell centres and values')
