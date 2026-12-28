# From low ground to a connected route

At the example stage of 159 cm, a height-only mask includes 1,725 cells with no route to the source. Those cells are isolated **within this grid**. They could receive water from elsewhere. Both counts include existing water surfaces.

## Scope and precedent

The [NOAA viewer](https://coast.noaa.gov/slr/index.html) distinguishes connected and unconnected low areas and warns about unresolved drainage features. Its water levels use a different reference from this example. [GRASS r.lake](https://grass.osgeo.org/grass-stable/manuals/r.lake.html) documents seeded filling at a chosen stage. [Priority-Flood](https://doi.org/10.1016/j.cageo.2013.04.024) is prior work on terrain depressions. These establish the problem and algorithm family. The need for a small tool combining threshold maps, unavoidable cells and exclusion replay is a workflow hypothesis. No vendor performance comparison or field validation was attempted.

## Data and rebuild

The [USGS 3DEP 1 arc-second collection](https://data.usgs.gov/datacatalog/data/USGS%3A35f9c4d4-b113-4c8d-8691-47c428c29a5b) uses NAD83 coordinates and NAVD88 heights in metres here. [USGS usage terms](https://www.usgs.gov/3dep-product-news) allow unrestricted use. The derived bay grid is provided with this attribution, without endorsement. Source tile n38w123, SHA-256 `9b00c16eeb5defde2296e103ec7efd126923fc9f3e976b14a79259e301584af8`. The current endpoint may be replaced. Normal tests need only the included extract.

```sh
curl -fL 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1/TIFF/current/n38w123/USGS_1_n38w123.tif' -o ../bay.tif
python3 -I -B terrain.py ../bay.tif > ../bay.json
cmp examples/bay.json ../bay.json
python3 -I -B check_geo.py
```

GDAL 3.10.3 warps the full-resolution raster with nearest neighbours into EPSG 26910, bounds (566000, 4152300) to (571400, 4155900). A 30 m cell is a sample of a bare-earth model. Integer centimetres preserve small numerical differences after rounding. They do not resolve narrow features or quantify vertical uncertainty. Source and target were chosen to illustrate sensitivity. Blocking a pixel removes a graph vertex, with no claim about actual infrastructure. Edges of the grid are closed.

## Computation

The CLI and UI call the same module. Each finite cell is a vertex. At stage h a cell is eligible if z ≤ h. In eight-neighbour mode diagonal edges may pass between two masks. A route's cost is its maximum elevation, endpoints included.

1. Start a min-heap at the source's own height. Pop the smallest level L, then insert each undiscovered neighbour v at max(L, z[v]). First discovery is final here. Any route giving v a lower value would have to leave the already popped set through a frontier vertex with a smaller key, contradicting the pop order. This relies on all entries into v having the same height constraint.
2. A breadth-first search in the source component at the target's threshold gives a shortest witness P. It has no edge joining nonconsecutive vertices, since that would shorten it. All distances count steps. No path means no required cells. A coincident target has a one-vertex path.
3. Remove P conceptually and visit each remaining connected component of the eligible source graph. Record its first and last neighbouring indices on P. Its connected interior bypasses every strictly intermediate index. Conversely, a route avoiding an internal index must cross from smaller to greater indices via some off-path component, because P has no chord. Range additions followed by a prefix sum find exactly the uncovered internal vertices. They are mandatory even if longer paths are allowed. A required cell need not be a local high point.
4. Recompute after one exclusion. The dropdown displays at most 500 candidates. CSV contains the full set. A different target, stage policy or mask changes what is required. The CLI verifies by deterministic recomputation. Optional geographic metadata and input identity should be checked separately.

For N cells and bounded degree the heap pass uses O(N log N) time and O(N) memory. The remaining path and component passes are linear. Sorted thresholds and heights support count queries in O(log N) after preprocessing. The interactive map scans all cells to colour them at each new stage, so counts-only timings do not represent frame rates. Processing is synchronous. Large grids may pause the UI. Use numeric coordinates where pixels merge.

## Checks and trade-offs

| Gate | Result |
|---|---|
| At least 1,500 independent cases with zero mismatches | [2,064 cases](evidence/reference.json), 32,386 cells, 10,302 stage fills, 17,522 deletion fills. Python seed 20261228. All four output mutations rejected |
| Real example, 101 stages under both adjacency rules | Every cell matched an independent FIFO search at each stage. Every internal cell of the witness was separately excluded at the threshold, 151 and 127 trials. 11 and 4 required respectively |
| Under 5 seconds per 512 × 512 solve and 384 MiB peak RSS | 84.308 ms with 4 neighbours and 99.509 ms with 8. Synthetic seed 17408. Peak 94,344 KiB over benchmark process. Threshold checked above and immediately below onset |
| Damaged export and edge behaviour | 26 Node tests, including an illegal jump, negative zero round trip, no route, corner contact and a longer detour. GDAL recovered all 21,600 raster centres and values |
| Browser and packaging | [Four widths](evidence/browser.txt), two languages, touch emulation, keyboard, downloads, invalid and missing data, 512² grid. [12 axe scans](evidence/axe.txt) found no violations. Incomplete contrast results checked separately with computed colours, minimum ratio 6.72 |

[Raw timings](evidence/benchmark.json) use Node 24.22.3 on one CPU thread, AMD EPYC 9V74. One warm-up per method and eight measured runs rotating the order. The same terrain and 101 equally spaced stages from −50 to 350 cm are used for the three sweeps. Each run builds its own data structures. The fourth column of timings below is a separate single-stage check at 159 cm. The raw rows are stage, low count, connected count.

| Neighbours | Height scan ms | Repeated fill ms | Index plus queries ms | One fill ms | Stages with excess low cells |
|---|---:|---:|---:|---:|---:|
| 4 | 14.203 | 35.915 | 9.663 | 0.321 | 95 |
| 8 | 13.942 | 39.111 | 10.498 | 0.442 | 88 |

These are implementation-specific medians. Height scanning answers a different question. Direct fill is competitive for a few stages. The observed 2 cm shift between neighbourhoods can be far smaller than source error. Numerical agreement tests implementation, not physical predictions.

Review found language switching changed a pending exclusion, and signed zero could break CLI verification. Regression tests cover both fixes. Startup failure now allows a fallback grid and manual import. Physical phones, screen readers, other browser engines and engineering use remain untested.

## Reproduce browser and builds

After the README tests, use Chromium on PATH and the versions in runtime.lock. Choose unused output paths.

```sh
python3 -m venv ../env
. ../env/bin/activate
python -m pip install -r requirements.txt
npm ci --prefix qa --ignore-scripts --no-audit --no-fund
python -I -B a11y.py
python -I -B browser.py ../shots
python -I -B release.py ../SillTrace.zip
python -I -B release.py --site ../SillTrace-site.zip
```

Rebuilds use an explicit file list, fixed ZIP metadata and an embedded source manifest. Run `sha256sum -c MANIFEST.sha256` in the unpacked source. Code and original graphics use [MIT](LICENSE). The website ships no third-party code. Test-only dependencies include Playwright (Apache-2.0), greenlet (MIT and PSF), pyee (MIT), typing_extensions (PSF-2.0) and axe-core (MPL-2.0). GDAL is an optional external tool.
