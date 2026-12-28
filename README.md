# SillTrace

[Open SillTrace](https://loaff123.github.io/silltrace/) · [简体中文](#简体中文)

Point B sits at 0.15 m in the San Francisco Bay sample. At a hypothetical stage of 1.59 m, no path through the grid connects it to A. One centimetre higher, a route opens. Which cells would you check before trusting that result?

SillTrace maps the lowest connecting stage from one source to every cell. It shows a shortest route at that stage, marks the cells shared by **all** routes at that stage and lets you test a single exclusion. The browser and CLI run locally, with no runtime packages or uploads.

**Use this for terrain screening and teaching.** The example uses real USGS heights and illustrative endpoints. It does not predict flooding, simulate drainage or establish that a location is safe. Narrow barriers, culverts, water surfaces and paths outside the crop can change the answer. The centimetre step is numerical precision only.

## Try it

Node 24 runs the included example offline.

```sh
node cli.mjs demo
```

For the interface, run `python3 -m http.server 8000 --bind 127.0.0.1` here and open [the local page](http://127.0.0.1:8000/). To serve the lean static package, use the same command in its unpacked directory.

1. At 1.59 m, 10,645 cells are at or below the stage. Only 8,920 connect to A. The amber cells include B. Click **Set this stage** to reach 1.60 m.
2. **Exclude R25 C47** tests a missing terrain connection. The threshold rises to 1.66 m. Restore it, then allow diagonal links. First connection falls to 1.58 m. Diagonal links may squeeze between two excluded cells.
3. Click the map or move with arrow keys. Press Enter to set B. For precise inspection on a phone use row and column. Rows run south, columns east. The route uses the fewest grid steps among paths at the threshold. The profile is indexed by step, so diagonal and axial steps take equal horizontal space.
4. Use **Import grid** to try the small hand-checkable example. Save the grid before reloading. The report and CSV describe thresholds independently of the slider. The slider changes the current classification.

## Files and verification

```sh
node cli.mjs solve examples/pass.json > pass-report.json
node cli.mjs verify examples/pass.json pass-report.json
node cli.mjs csv examples/bay.json > cells.csv
node cli.mjs asc examples/bay.json > first-cm-EPSG-26910.asc
node --test test.mjs
python3 -I -B reference.py
node benchmark.mjs
```

The small [input](examples/pass.json) connects at 90 cm along cells 0, 4, 5, 6, 7, 3. The verifier recomputes the canonical result. It rejects the [damaged report](evidence/damaged.json), which jumps across a cell.

| Grid JSON | Meaning |
|---|---|
| width, height | Integers from 1 to 512 each |
| z | Row-major integer centimetres from −1,200,000 to 1,200,000. Use null for an excluded cell |
| source, target | Valid zero-based cell IDs. The top left is 0. ID = row index × width + column index |
| neighbors | 4 for shared edges, 8 to allow corners. A cell at exactly the stage qualifies |
| blocked | null or one unmasked internal cell ID other than the endpoints. Add permanent exclusions with null heights |
| geo (optional) | North-up square cells. x and y give the lower left outer corner, cell gives spacing in horizontal CRS units, epsg is the horizontal code. See [the sample](examples/bay.json). The application trusts these metadata |

JSON reports use flat IDs and null for unavailable or unreachable thresholds. CSV coordinates start at 1 and identify the reason for missing values. The GIS export for grids with geo metadata is an ASCII grid of **first connection in cm**, with −9999999 for missing values. Assign the EPSG code indicated in the filename when opening in GIS. The bay sample uses EPSG 26910 horizontally and NAVD88 heights. The code does not convert vertical datums. Browser input limit 8 MiB, CLI 16 MiB per file.

On the four-neighbour sample, 101 stage counts took a median 9.663 ms including index construction, compared with 35.915 ms for separate fills. A single fill took only 0.321 ms. For one fixed stage a direct fill is simpler and faster here. See the [technical report](REPORT.md) for methods, assumptions, raw measurements, data licence and browser checks.

## 简体中文

湾区样例中的 B 点高程只有 0.15 米。在假设水位 1.59 米时，低地中仍有 1,725 个格点无法连到指定水源 A。升至 1.60 米，B 才首次连通。SillTrace 可以找出这一水位下所有路径都经过的格点，并逐个模拟排除后的变化。

在项目目录运行 `node cli.mjs demo` 即可离线复现。网页可用 `python3 -m http.server 8000 --bind 127.0.0.1` 启动，打开 [本地页面](http://127.0.0.1:8000/) 后切换简体中文。计算在浏览器本地进行，无需上传。

- 点击“跳至此水位”，再排除第 25 行第 47 列，连通门槛升至 1.66 米。恢复后允许斜向连通，门槛降至 1.58 米。
- 点击地图或用方向键选格，按回车设置目标 B。也可输入行列号。连线始终表示首次连通时的一条最短路径，剖面横轴为步数。刷新前请导出网格。
- 输入参见[小样例](examples/pass.json)。长宽各限 1 至 512。高程为整数厘米，按行存储，缺失值写 null。JSON 格点编号从 0 开始，界面和 CSV 的行列号从 1 开始。可选 geo 指定左下角、正方形格宽和水平坐标系。ASC 为首次连通水位，单位厘米，导入 GIS 时按文件名指定 EPSG。
- 复现命令见上方。独立程序用多次搜索及逐格删除核查最优路径和必经格。单一水位直接搜索更快。验证记录、限制和数据来源见[技术报告](REPORT.md)。

**仅用于静态地形筛查和教学。** USGS 高程来自真实地形，端点、水位和排除试验均为假设。没有模拟流速、潮汐、排水设施或图外路径。厘米步长不代表测量精度。结果不能用于洪水预报、工程设计或安全判断。
