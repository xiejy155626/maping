# 溯水而上：这片水，来自哪里？

世界流域探索 · 中国科学院大学《现代地图学·互联网地图学》2026 课程项目。

作者：谢景怡，202528007610010。学院/研究所：作者尚未提供。

目标仓库：https://github.com/xiejy155626/maping

在线演示：https://xiejy155626.github.io/maping/ （GitHub Actions 已成功发布，验证记录见 docs/VERIFICATION.md。）

## 科学问题

一个河流位置的来水来自哪里？上游集水区如何跨越行政管理边界？沿干流下移，两点的集水区怎样嵌套？作品使用真实 Global Watersheds API 数据，连接全球六大洲的八个河流位置。两组上下游案例分别是汉江襄阳—武汉、莱茵河科布伦茨—波恩；其余为密西西比河、亚马孙河、尼罗河、墨累河。

河流预设展示出口的上游汇水范围。名称搜索包含 1,060 条命名河流，并从 729 个湖泊条目中只列出 3 个已有独立来源证明入湖河流的案例，支持中英文和部分异体字。河流点击“溯水而上”后按真实概化河线从下游端展开到数据中的上游端；长江另叠加 2,560 个已缓存的上游河网支流片段，按 Strahler 级别显示支流环境。没有可靠下游锚点的河流先要求用户选定哪一端为下游，不按坐标顺序猜流向。湖泊保持完整湖面，再展开已核验入湖河流；无补给证据的湖泊不进入搜索结果，也不把湖面当作集水区。详见 docs/WATER-SEARCH.md。

## 本地运行

需要 Node.js 22.13+、npm。无需密钥，无需 Python 就能运行已有预设。

```sh
npm ci
npm run dev
```

按终端输出打开 localhost 地址，不能双击 index.html 使用 file://。

```sh
npm test
npm run build
npm run preview
```

## 使用

- 首页不显示固定位置列表、不自动选中任何河流；输入河流/湖泊名称并选择结果，地图自动定位；“重置世界”返回全球，“定位流域”恢复结果范围。
- 搜索后选择河流或“有补给的湖泊”，右侧点击“溯水而上”。长江用河口锚点连接长江、金沙江、通天河、沱沱河四个真实命名河段，从河口向数据上游端回溯，保留制图断口；同时以青色虚线分阶段展示 2,560 个上游支流片段，并明确拓扑未逐段核实。其他河流若源数据没有流向字段，必须由用户选择下游端。湖泊先显示完整湖面，再展开有独立来源的入湖河流。动画支持暂停、跳过、重播和切点取消，不表示流速。
- A/B 模式未输入名称时直接列出八个有集水区分析的出口；点选 A 后自动进入 B，两个出口选定即显示共同集水区、A 独有、B 独有及面积。普通单点模式不展示这张固定推荐表。异洲比较通常交集为 0；上下游嵌套时上游独有范围为 0。
- “卫星·行政地名”把真实卫星影像、省州界、地区名和省会/首府合并在一张图中，并保留地形与 NASA 备用底图；右侧按命名河线、湖面或上游集水区列出实际相交名单，支持点击定位。中国 33 个省级区域来自用户提供的 ADCODE93/99 历史教学数据，来源和坐标系说明缺失，只能作课程对照，不能解释为权威划界。详见 docs/ADMIN-REGIONS.md。
- GeoJSON 导出原始分析几何、完整河网、出口、比较结果和方法元数据。PNG 在当前地图范围绘制已成功加载且满足 CORS 的真实在线瓦片、本地 NASA 影像、核心矢量、比例尺、图例、来源和署名；不可用瓦片不会污染整张 Canvas。
- 手机控制区位于地图下方，结果为底部抽屉。Tab、Enter、Space 操作主要控件，地图可用方向键和 +/-。尊重 prefers-reduced-motion。
- 默认只读取本地静态数据。打开“全球自由选点”并验证浏览器接口后才允许点击—确认查询；在线结果明确标为未经人工核验，暂不参与采用 EPSG:6933 的本地比较。

## 数据与可复现处理

全部原始资料存放于 `data/`，浏览器静态发布副本存放于 `public/data/`。

```text
data/raw/*.geojson             API 原始响应，未简化
data/raw/*.meta.json           参数、URL、状态、字节、耗时、时间、SHA256、响应头
data/raw/rejected/             武汉与维克斯堡首轮误匹配的原始结果
data/context/                 自然海陆与 Natural Earth 内部行政线原始下载与来源记录
data/validation.json           位置检查、投影面积、全部比较面积恒等式
public/data/*.json             显示用简化数据与点清单
public/data/analysis/          GeoJSON 导出用原始分析数据
public/data/comparisons/       36 组交集/差集（含同点），原始几何计算
scripts/fetch_data.py          顺序获取，成功缓存，间隔 3 秒，无自动重试
scripts/fetch_context.py       海陆与内部行政线获取与筛选
scripts/fetch_basemaps.py      NASA GIBS 十二张真实影像顺序缓存与溯源
data/basemaps/                NASA WMS 请求、边界、时间、响应头及 SHA256
public/data/basemaps/         本地真实 NASA JPEG 与地理范围清单
scripts/prepare_data.py        原始几何分析、显示简化、比较预计算与质检
scripts/prepare_admin.py       国外 ADM1 原始相交、显示副本与省州名单
scripts/prepare_china_admin.py 中国 33 个省级教学边界处理与相交名单补充
data/admin1/                 一级行政区原始 ZIP、获取与处理记录
public/data/admin1/          名单索引、分区和内部边界显示资源
scripts/prepare_world_water.py 全球真实河流与湖泊底图预处理
public/data/world-water/      世界水系显示 GeoJSON、gzip 与来源记录
```

```sh
python -m pip install -r requirements.txt
python scripts/fetch_data.py
python scripts/fetch_context.py
python scripts/prepare_data.py
python scripts/prepare_water_catalog.py
python scripts/build_trace_reaches.py
python scripts/prepare_admin.py
python scripts/prepare_china_admin.py
python scripts/prepare_places.py
python scripts/fetch_basemaps.py
python scripts/prepare_world_water.py
python scripts/prepare_client.py
```

网络环境需要直连时，获取脚本可用 `--direct`；它只忽略本机代理环境变量，不是跨域代理。重新运行读取已成功且参数一致的缓存；参数改变时旧响应进入 rejected。失败存 .error.json，需要人工检查后再次运行，不会自动密集重试。

API 文档把 lat/lng 的范围描述对调：本项目 lat=纬度，lng=经度；GeoJSON 为 [经度,纬度]；Leaflet 视图为 [纬度,经度]。`precision=low`、`simplify=false`、`beautify=false`。数据获取日期为 2026-12-03，不能当成水文观测年份。

本地原始几何经 pyproj 从 WGS84 转 EPSG:6933 世界等积投影，必要时 Shapely make_valid；GEOS 做交集与差集，平方米 / 1,000,000 得 km²。面积不是按经纬度平面计算。只对显示副本做 150 m 拓扑保持简化，不用于面积。所有 36 组均验证 A=交集+A独有、B=交集+B独有（误差 <0.01 km²）。显示 Web Mercator 只用于浏览；它不参与面积分析。

在线临时结果使用 Turf 球面测地面积，和本地椭球等积面积方法不同，因此不混用于比较。在线查询顺序请求两个端点，60 秒超时，可取消，15 秒最小间隔，浏览器会话缓存四位小数坐标的成功响应；自由点的河流匹配需要人工复核。若浏览器不支持跨域，禁用在线功能，不使用公共代理。自有代理方案见 docs/PROXY.md。

API 的 outlet_lat/outlet_lng 可能回显点击位置，而不是独立吸附后的河心。地图区分选择实心点、API 虚线出口圈、真实河网上最近点。最近点是质量辅助，不冒充 API 返回出口；量化记录不能代替详细岸线抽检。误匹配纠正过程见 docs/VIBE-MAPPING.md。

## 世界版图表达

默认“世界水系图”不请求外部瓦片，直接叠加 Natural Earth 1:10m 的真实全球河流中心线和湖面。底图包含 1,201 个 `River` 要素、1,355 个湖面要素，排除湖中线与运河；小比例尺数据用于世界尺度浏览，不宣称覆盖每条地方小河或完整水文调查。显示副本按 0.075° 做拓扑保持简化，原始河湖几何、面积、A/B 交集与差集仍使用未简化数据。

第二种“卫星·行政地名”将 Natural Earth 一级行政线与用户提供的历史中国省级教学边界半透明叠加在 Esri 真实卫星影像上，并显示真实首府点；另有地形晕渲和 NASA GIBS Blue Marble 本地缓存模式。在线瓦片失败不影响世界河湖底图、搜索河湖、核心集水区和 A/B 计算。NASA 复合影像不是实时观测。该中国数据缺少可确认来源与坐标系说明，不能用于标准地图合规或法定划界。若课程要求权威世界标准地图背景，仍需接入有合规审图号的底图并核查。详见 docs/CHECKLIST.md。

## GitHub Pages

1. 将本目录内容放在 `xiejy155626/maping` 仓库根目录并推送到 main。
2. GitHub 仓库 Settings → Pages → Source 选择 GitHub Actions。
3. `.github/workflows/pages.yml` 自动 npm ci、测试、生产构建、上传并部署 dist。
4. Actions 成功后访问 https://xiejy155626.github.io/maping/ 。

Vite `base:'./'`，数据路径基于 `import.meta.env.BASE_URL`，没有 `/data/...` 根路径；支持 `/maping/` 仓库子路径。无需服务端路由。

## 课程交付

- docs/ISSUE-SUBMISSION.md：老师指定格式的提交文案；缺失署名单位及未验证项如实保留。
- docs/VIBE-MAPPING.md：AI 协作与数据/制图纠偏日志，区分用户决策与自动检查。
- docs/CHECKLIST.md：10 项规范实际状态。
- docs/VERIFICATION.md：测试证据、截图、发布状态。
- DATA-LICENSE.md：各数据来源与许可边界；源代码 MIT 不覆盖第三方数据。

课程要求：https://github.com/Jianghao/ucasmap/blob/gh-pages/docs/assignment-2026.md

## 真实底图修订

世界水系默认底图来自 Natural Earth 1:10m 原始物理矢量，不使用生成式图像或手绘河线。卫星与地形服务来自 Esri，NASA GIBS 复合影像作为有限区域的本地备用背景。原始 ZIP、SHA256、要素数量、过滤规则和简化参数均保留在 `data/water-catalog/` 与 `public/data/world-water/`。

## 河流与湖泊搜索

左侧输入名称并按 Enter 或选择结果。普通模式只返回名称匹配的河流；集水区分析出口只在 A/B 比较模式显示，避免把少量样本做成“重要点位”推荐。湖泊仅返回已有核验入湖河流的案例。目录未覆盖全部小河小湖；可手动联网查找更多名称，但结果只供定位。不会绕过跨域限制。

原始 Natural Earth 压缩包与处理记录在 data/water-catalog/；静态目录和逐条几何在 public/data/water/。先运行 `prepare_water_catalog.py` 重建，再运行 `build_trace_reaches.py` 写出来源可追溯的多河段回溯组合与长江支流网络，最后运行 `prepare_client.py` 生成可校验压缩副本。湖泊面积用原始概化多边形经 EPSG:6933 计算。

## 省级行政区域

行政区模式使用真实 Natural Earth 一级行政多边形，并把省州界、地区名和首府点合并到卫星影像上。中国 33 个省级区域来自用户提供的 ADCODE93/99 历史教学数据；原始 ZIP、SHA256、范围检查和生成记录保存在本地。湖面相交与集水区覆盖分别标注，口径不是沿水流先后顺序，也不是法定权属认定。中国教学边界来源与坐标系说明缺失，概化误差和最小相交阈值可能遗漏小范围；页面和导出均保留警告。

## 加载优化与搜索式入口

首页取消固定的八个位置列表与全部点位标记，也不默认显示汉江分析。后台已有的真实出口数据继续用于可复现的集水区分析。普通单点模式只在名称匹配时显示“集水区分析出口”；进入 A/B 模式后，为让比较入口可直接操作，会明确列出八个可比较出口，并在选择 A 后自动切到 B。普通命名河线、湖面不冒充可划分的上游集水区。

运行 python scripts/prepare_world_water.py 与 python scripts/prepare_client.py 生成全球河流/湖泊显示层、轻量名称索引、368 个行政显示分块、全球粗览与可校验 gzip。浏览器用 DecompressionStream 解码，旧浏览器/编码文件失败则回退普通 JSON；缓存 URL 包含内容哈希，避免更新后误读旧数据。行政模式按视野加载 10° 分块，缩小时加载 18 km 简化粗览；仅改变显示，原始统计、分析与导出几何不变。已创建的图层和影像备用层在切换中复用，避免重建全球图层。

实测资源：搜索传输 1,843,030 → 298,384 字节；行政全球初次矢量 11,397,855 → 525,699 字节（另约 3 KB 分块索引），局部视野只请求相应分块。本机 50 次同排名查询从约 1,441 ms 降至 35 ms；约 41 倍是搜索计算加速，不是公网打开速度承诺。首次在线 Esri 服务仍受网络影响，本地 NASA 背景可用。详情见 docs/PERFORMANCE.md。

## 地名参照图

“卫星·行政地名”在真实影像上合并显示省州界、主要地区名和省会/首府；右侧继续给出水体坐标范围、附近城市与行政区名单。城市仅作地理参照，不代表河湖属于其行政辖区；距离起点是资料定位点，非整条河线或湖岸。7,342 个真实城市点本地缓存，不需在线地理编码或密钥。原始来源、首府筛选、距离算法和验证见 docs/PLACE-REFERENCE.md。A/B 集水区分析不变。
